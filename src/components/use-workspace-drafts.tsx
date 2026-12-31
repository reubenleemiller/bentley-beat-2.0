"use client";

import { useCallback, useEffect, useState } from "react";
import type { WorkspaceDraft } from "@/lib/workspace-drafts";

export type DraftInput = Omit<WorkspaceDraft, "updatedAt" | "sync">;
const timers = new Map<string, number>();
const writes = new Map<string, Promise<void>>();
const memory = new Map<string, unknown>();
const keyFor = (user: string) => "staffroom-drafts:" + user;
const deletedKey = (user: string) => keyFor(user) + ":deleted";

function read<T>(key: string, fallback: T): T {
  if (memory.has(key)) return memory.get(key) as T;
  try { return JSON.parse(localStorage.getItem(key) || "null") as T || fallback; }
  catch { return fallback; }
}
function write(key: string, value: unknown) {
  let persisted = true;
  try { localStorage.setItem(key, JSON.stringify(value)); memory.delete(key); }
  catch { memory.set(key, value); persisted = false; }
  window.dispatchEvent(new CustomEvent("workspace-drafts-changed"));
  return persisted;
}
function enqueue(key: string, operation: () => Promise<void>) {
  const next = (writes.get(key) || Promise.resolve()).catch(() => {}).then(operation);
  writes.set(key, next);
  void next.finally(() => { if (writes.get(key) === next) writes.delete(key); }).catch(() => {});
  return next;
}
function schedule(user: string, draft: WorkspaceDraft) {
  const key = user + ":" + draft.id;
  const old = timers.get(key);
  if (old) window.clearTimeout(old);
  timers.set(key, window.setTimeout(() => {
    timers.delete(key);
    enqueue(key, async () => {
      let saved = false;
      try {
        const { sync: _, ...payload } = draft;
        const response = await fetch("/api/workspace-drafts", {
          method: "PUT", headers: { "content-type": "application/json", "x-workspace-user": user }, body: JSON.stringify(payload)
        });
        saved = response.ok;
      } catch { /* Keep the device copy for a later sync. */ }
      const items = read<WorkspaceDraft[]>(keyFor(user), []);
      if (items.some(item => item.id === draft.id && item.updatedAt === draft.updatedAt)) {
        write(keyFor(user), items.map(item => item.id === draft.id ? { ...item, sync: saved ? "saved" : item.sync === "error" ? "error" : "device" } : item));
      }
    });
  }, 600));
}
function removeRemote(user: string, id: string) {
  return enqueue(user + ":" + id, async () => {
    try {
      const response = await fetch("/api/workspace-drafts?id=" + encodeURIComponent(id), { method: "DELETE", headers: { "x-workspace-user": user } });
      if (response.ok) write(deletedKey(user), read<string[]>(deletedKey(user), []).filter(item => item !== id));
    } catch { /* Retry when the connection returns. */ }
  });
}

export function useWorkspaceDrafts(userId?: string) {
  const [drafts, setDrafts] = useState<WorkspaceDraft[]>([]);
  useEffect(() => {
    if (!userId) { setDrafts([]); return; }
    let active = true;
    const refresh = () => { if (active) setDrafts(read(keyFor(userId), [])); };
    const sync = async () => {
      try {
        const response = await fetch("/api/workspace-drafts", { cache: "no-store", headers: { "x-workspace-user": userId } });
        if (!response.ok || !active) return;
        const remote: WorkspaceDraft[] = (await response.json()).drafts || [];
        if (!active) return;
        const deleted = read<string[]>(deletedKey(userId), []);
        const local = read<WorkspaceDraft[]>(keyFor(userId), []);
        const merged = new Map(remote.filter(item => !deleted.includes(item.id)).map(item => [item.id, { ...item, sync: "saved" as const } as WorkspaceDraft]));
        for (const item of local) {
          if (deleted.includes(item.id)) continue;
          const other = merged.get(item.id);
          if (!other || item.updatedAt >= other.updatedAt) merged.set(item.id, item);
        }
        const items = Array.from(merged.values());
        write(keyFor(userId), items);
        items.filter(item => item.sync !== "saved").forEach(item => schedule(userId, item));
        deleted.forEach(id => removeRemote(userId, id));
      } catch { /* Local drafts remain available while offline. */ }
    };
    refresh();
    void sync();
    window.addEventListener("workspace-drafts-changed", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("online", sync);
    return () => {
      active = false;
      window.removeEventListener("workspace-drafts-changed", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("online", sync);
    };
  }, [userId]);

  const updateDraft = useCallback((input: DraftInput) => {
    if (!userId) return;
    const draft: WorkspaceDraft = { ...input, updatedAt: Date.now(), sync: "saving" };
    const current = read<WorkspaceDraft[]>(keyFor(userId), []);
    const items = [draft, ...current.filter(item => item.id !== draft.id)];
    if (!write(keyFor(userId), items)) {
      draft.sync = "error";
      write(keyFor(userId), items);
    }
    schedule(userId, draft);
  }, [userId]);

  const removeDraft = useCallback((id: string) => {
    if (!userId) return Promise.resolve();
    const key = userId + ":" + id;
    const timer = timers.get(key);
    if (timer) { window.clearTimeout(timer); timers.delete(key); }
    write(deletedKey(userId), Array.from(new Set([...read<string[]>(deletedKey(userId), []), id])));
    write(keyFor(userId), read<WorkspaceDraft[]>(keyFor(userId), []).filter(item => item.id !== id));
    return removeRemote(userId, id);
  }, [userId]);
  return { drafts, updateDraft, removeDraft };
}

export function DraftSaveStatus({ draft }: { draft?: WorkspaceDraft }) {
  if (!draft) return <span className="draft-save-status">Not saved yet</span>;
  return <span className="draft-save-status" role="status">
    {draft.sync === "saving" ? "Saving…" : draft.sync === "error" ? "Unable to save" : draft.sync === "device" ? "Saved on this device" : "Saved"}
  </span>;
}
