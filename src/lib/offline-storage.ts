"use client";

const DATABASE = "staffroom-offline";
const VERSION = 1;
const ITERATIONS = 310_000;
const keys = new Map<string, CryptoKey>();

export type OfflineProfile = {
  userId: string;
  email: string;
  name: string;
  enabled: boolean;
  pendingCount: number;
  downloadedAt?: number;
  snapshotVersion?: number;
  salt: string;
  verifier: Ciphertext;
};

export type OfflineOperation = {
  id: string;
  userId: string;
  url: string;
  method: "POST" | "PATCH" | "DELETE";
  body: Record<string, unknown>;
  createdAt: number;
  status: "pending" | "failed";
  lastError?: string;
};

type Ciphertext = { iv: string; data: string };
type StoredRecord = Ciphertext & {
  id: string;
  userId: string;
  kind: "cache" | "operation";
  updatedAt: number;
};

function secureCrypto(): Crypto {
  const browserCrypto = globalThis.crypto;
  if (!globalThis.isSecureContext || !browserCrypto?.subtle)
    throw new Error(
      "Encrypted local copies require a secure HTTPS connection. Use a Netlify deploy or configure HTTPS for Netlify Dev.",
    );
  return browserCrypto;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("profiles", { keyPath: "userId" });
      request.result.createObjectStore("records", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Unable to open local storage."));
  });
}

function idb<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Local storage request failed."));
  });
}

function completed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error || new Error("Local storage transaction failed."));
  });
}

function encode(data: Uint8Array): string {
  let text = "";
  data.forEach((value) => (text += String.fromCharCode(value)));
  return btoa(text);
}

function decode(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (value) => value.charCodeAt(0));
}

function arrayBuffer(value: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(value.byteLength);
  copy.set(value);
  return copy.buffer;
}

async function deriveKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const browserCrypto = secureCrypto();
  const material = await browserCrypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
  return browserCrypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: arrayBuffer(salt), iterations: ITERATIONS },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function encrypt(value: unknown, key: CryptoKey): Promise<Ciphertext> {
  const browserCrypto = secureCrypto();
  const iv = browserCrypto.getRandomValues(new Uint8Array(12));
  const data = await browserCrypto.subtle.encrypt({ name: "AES-GCM", iv: arrayBuffer(iv) }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { iv: encode(iv), data: encode(new Uint8Array(data)) };
}

async function decrypt<T>(cipher: Ciphertext, key: CryptoKey): Promise<T> {
  const data = await secureCrypto().subtle.decrypt(
    { name: "AES-GCM", iv: arrayBuffer(decode(cipher.iv)) },
    key,
    arrayBuffer(decode(cipher.data)),
  );
  return JSON.parse(new TextDecoder().decode(data)) as T;
}

async function profile(userId: string): Promise<OfflineProfile | undefined> {
  const db = await openDb();
  const result = await idb(db.transaction("profiles", "readonly").objectStore("profiles").get(userId));
  db.close();
  return result as OfflineProfile | undefined;
}

async function saveProfile(value: OfflineProfile): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("profiles", "readwrite");
  tx.objectStore("profiles").put(value);
  await completed(tx);
  db.close();
}

async function records(userId: string): Promise<StoredRecord[]> {
  const db = await openDb();
  const result = await idb(db.transaction("records", "readonly").objectStore("records").getAll());
  db.close();
  return (result as StoredRecord[]).filter((value) => value.userId === userId);
}

async function saveRecord(value: StoredRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("records", "readwrite");
  tx.objectStore("records").put(value);
  await completed(tx);
  db.close();
}

export async function listOfflineProfiles(): Promise<OfflineProfile[]> {
  const db = await openDb();
  const result = await idb(db.transaction("profiles", "readonly").objectStore("profiles").getAll());
  db.close();
  return (result as OfflineProfile[]).filter((value) => value.enabled);
}

export async function enableLocalCopy(input: { userId: string; email: string; name: string; pin: string }): Promise<void> {
  if (!/^\d{8}$/.test(input.pin)) throw new Error("Use an 8-digit PIN.");
  const previous = await profile(input.userId);
  const salt = secureCrypto().getRandomValues(new Uint8Array(16));
  const key = await deriveKey(input.pin, salt);
  await saveProfile({
    userId: input.userId,
    email: input.email,
    name: input.name,
    enabled: true,
    pendingCount: previous?.pendingCount || 0,
    salt: encode(salt),
    verifier: await encrypt("staffroom-offline-v1", key),
  });
  keys.set(input.userId, key);
}

export async function unlockLocalCopy(userId: string, pin: string): Promise<void> {
  const saved = await profile(userId);
  if (!saved?.enabled) throw new Error("No local copy is enabled for this account.");
  const key = await deriveKey(pin, decode(saved.salt));
  if ((await decrypt<string>(saved.verifier, key)) !== "staffroom-offline-v1") throw new Error("That PIN is incorrect.");
  keys.set(userId, key);
}

export function isLocalCopyUnlocked(userId: string): boolean {
  return keys.has(userId);
}

export function lockLocalCopy(userId: string): void {
  keys.delete(userId);
}

export async function changeLocalPin(userId: string, oldPin: string, newPin: string): Promise<void> {
  if (!/^\d{8}$/.test(newPin)) throw new Error("Use an 8-digit PIN.");
  const saved = await profile(userId);
  if (!saved?.enabled) throw new Error("Enable a local copy before setting a PIN.");
  const oldKey = await deriveKey(oldPin, decode(saved.salt));
  await decrypt(saved.verifier, oldKey);
  const oldRecords = await Promise.all((await records(userId)).map(async (record) => ({
    record,
    value: await decrypt<unknown>(record, oldKey),
  })));
  const salt = secureCrypto().getRandomValues(new Uint8Array(16));
  const newKey = await deriveKey(newPin, salt);
  const updatedProfile = {
    ...saved,
    salt: encode(salt),
    verifier: await encrypt("staffroom-offline-v1", newKey),
  };
  const updatedRecords = await Promise.all(oldRecords.map(async ({ record, value }) => ({
    ...record,
    ...await encrypt(value, newKey),
    updatedAt: Date.now(),
  })));
  const db = await openDb();
  const tx = db.transaction(["profiles", "records"], "readwrite");
  tx.objectStore("profiles").put(updatedProfile);
  updatedRecords.forEach((record) => tx.objectStore("records").put(record));
  await completed(tx);
  db.close();
  keys.set(userId, newKey);
}

export async function updateOfflineIdentity(input: { userId: string; email: string; name: string }): Promise<void> {
  const saved = await profile(input.userId);
  if (saved) await saveProfile({ ...saved, email: input.email, name: input.name });
}

export async function markLocalCopyDownloaded(userId: string): Promise<void> {
  const saved = await profile(userId);
  if (!saved) return;
  await saveProfile({ ...saved, downloadedAt: Date.now(), snapshotVersion: 2 });
  window.dispatchEvent(new CustomEvent("offline-copy-downloaded"));
}

export async function saveCachedResponse(userId: string, url: string, value: unknown): Promise<void> {
  const key = keys.get(userId);
  const saved = await profile(userId);
  if (!key || !saved?.enabled) return;
  await saveRecord({
    id: `${userId}|cache|${url}`,
    userId,
    kind: "cache",
    ...await encrypt(value, key),
    updatedAt: Date.now(),
  });
}

export async function readCachedResponse<T>(userId: string, url: string): Promise<T | undefined> {
  const key = keys.get(userId);
  if (!key) return undefined;
  const item = (await records(userId)).find((value) => value.id === `${userId}|cache|${url}`);
  return item ? decrypt<T>(item, key) : undefined;
}

export async function readCachedWorkspace(userId: string): Promise<Array<{ url: string; value: unknown }>> {
  const key = keys.get(userId);
  if (!key) throw new Error("Unlock the local copy first.");
  return Promise.all((await records(userId)).filter((item) => item.kind === "cache").map(async (item) => ({
    url: item.id.slice(`${userId}|cache|`.length),
    value: await decrypt(item, key),
  })));
}

export async function enqueueOfflineOperation(input: Omit<OfflineOperation, "createdAt" | "status">): Promise<OfflineOperation> {
  const key = keys.get(input.userId);
  const saved = await profile(input.userId);
  if (!key || !saved?.enabled) throw new Error("Unlock the local copy before making offline changes.");
  const operation: OfflineOperation = { ...input, createdAt: Date.now(), status: "pending" };
  await saveRecord({
    id: `${input.userId}|operation|${input.id}`,
    userId: input.userId,
    kind: "operation",
    ...await encrypt(operation, key),
    updatedAt: Date.now(),
  });
  await saveProfile({ ...saved, pendingCount: saved.pendingCount + 1 });
  window.dispatchEvent(new CustomEvent("offline-queue-change"));
  return operation;
}

export async function listOfflineOperations(userId: string): Promise<OfflineOperation[]> {
  const key = keys.get(userId);
  if (!key) throw new Error("Unlock the local copy first.");
  const queued = await Promise.all((await records(userId)).filter((item) => item.kind === "operation").map((item) => decrypt<OfflineOperation>(item, key)));
  const priority = (operation: OfflineOperation) =>
    operation.url === "/api/boards"
      ? 0
      : operation.url.endsWith("/posts")
        ? 1
        : operation.url.endsWith("/chat")
          ? 2
          : 3;
  return queued.sort(
    (a, b) => a.createdAt - b.createdAt || priority(a) - priority(b),
  );
}

export async function updateOfflineOperation(operation: OfflineOperation): Promise<void> {
  const key = keys.get(operation.userId);
  if (!key) throw new Error("Unlock the local copy first.");
  await saveRecord({
    id: `${operation.userId}|operation|${operation.id}`,
    userId: operation.userId,
    kind: "operation",
    ...await encrypt(operation, key),
    updatedAt: Date.now(),
  });
  window.dispatchEvent(new CustomEvent("offline-queue-change"));
}

export async function removeOfflineOperation(userId: string, operationId: string): Promise<void> {
  const saved = await profile(userId);
  const db = await openDb();
  const tx = db.transaction("records", "readwrite");
  tx.objectStore("records").delete(`${userId}|operation|${operationId}`);
  await completed(tx);
  db.close();
  if (saved) await saveProfile({ ...saved, pendingCount: Math.max(0, saved.pendingCount - 1) });
  window.dispatchEvent(new CustomEvent("offline-queue-change"));
}

export async function clearLocalCopy(userId: string): Promise<void> {
  const saved = await profile(userId);
  const savedRecords = await records(userId);
  const db = await openDb();
  const tx = db.transaction(["profiles", "records"], "readwrite");
  if (saved) tx.objectStore("profiles").put({ ...saved, enabled: false, pendingCount: 0 });
  savedRecords.forEach((record) => tx.objectStore("records").delete(record.id));
  await completed(tx);
  db.close();
  keys.delete(userId);
  window.dispatchEvent(new CustomEvent("offline-queue-change"));
}

export async function clearDownloadedWorkspace(userId: string): Promise<void> {
  const saved = await profile(userId);
  const savedRecords = await records(userId);
  const db = await openDb();
  const tx = db.transaction(["profiles", "records"], "readwrite");
  if (saved) {
    const { downloadedAt: _downloadedAt, snapshotVersion: _snapshotVersion, ...retained } = saved;
    tx.objectStore("profiles").put({ ...retained, enabled: true, pendingCount: 0 });
  }
  savedRecords.forEach((record) => tx.objectStore("records").delete(record.id));
  await completed(tx);
  db.close();
  window.dispatchEvent(new CustomEvent("offline-queue-change"));
  window.dispatchEvent(new CustomEvent("offline-copy-downloaded"));
}
