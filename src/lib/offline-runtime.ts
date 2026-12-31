"use client";

import {
  enqueueOfflineOperation,
  isLocalCopyUnlocked,
  listOfflineOperations,
  listOfflineProfiles,
  markLocalCopyDownloaded,
  readCachedResponse,
  readCachedWorkspace,
  removeOfflineOperation,
  saveCachedResponse,
  updateOfflineOperation,
  updateOfflineIdentity,
  type OfflineOperation,
} from "@/lib/offline-storage";

type CachedUser = {
  id: string;
  email: string;
  name: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  role?: "teacher" | "admin";
  staffRole?: string;
};

let originalFetch: typeof window.fetch | undefined;
let currentUser: CachedUser | null = null;
let localSessionActive = false;
let pendingCache: Array<{ userId?: string; url: string; value: unknown }> = [];
let syncing = false;

const isAuthPath = (path: string) => path.startsWith("/api/auth/");

export type OfflineSyncProgress = {
  total: number;
  completed: number;
  state: "syncing" | "complete" | "waiting" | "sign-in-required" | "failed" | "busy";
};

export type OfflineSyncResult = OfflineSyncProgress;

function responseFromJson(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function responseAsDataUrl(response: Response): Promise<string | null> {
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok || !contentType.startsWith("image/")) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return `data:${contentType};base64,${btoa(binary)}`;
}

const uploadedImageUrl = /(?:(?:https?:\/\/[^/"'\s]+)?\/api\/uploads\/[a-f\d]{24})(?:\?[^"'\s<)]*)?/gi;

function collectUploadedImageUrls(value: unknown, urls: Set<string>): void {
  if (typeof value === "string") {
    for (const match of value.matchAll(uploadedImageUrl)) urls.add(match[0]);
    return;
  }
  if (Array.isArray(value)) value.forEach((item) => collectUploadedImageUrls(item, urls));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => collectUploadedImageUrls(item, urls));
}

function replaceUploadedImageUrls(value: unknown, assets: Map<string, string>): unknown {
  if (typeof value === "string")
    return value.replace(uploadedImageUrl, (url) => assets.get(url) || url);
  if (Array.isArray(value)) return value.map((item) => replaceUploadedImageUrls(item, assets));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceUploadedImageUrls(item, assets)]));
  return value;
}

async function localiseCachedImages(userId: string): Promise<void> {
  if (!originalFetch) return;
  const workspace = await readCachedWorkspace(userId);
  const urls = new Set<string>();
  workspace.forEach((item) => collectUploadedImageUrls(item.value, urls));
  const assets = new Map<string, string>();
  for (const url of urls) {
    try {
      const dataUrl = await responseAsDataUrl(await originalFetch(url, { credentials: "include", cache: "no-store" }));
      if (dataUrl) assets.set(url, dataUrl);
    } catch {
      // Keep a non-image or unavailable URL untouched; the rest of the encrypted
      // workspace remains usable.
    }
  }
  if (!assets.size) return;
  await Promise.all(workspace.map((item) => saveCachedResponse(
    userId,
    item.url,
    replaceUploadedImageUrls(item.value, assets),
  )));
}

function supportedOperation(path: string, method: string, body: any) {
  if (method === "POST" && path === "/api/boards")
    return { type: "board", id: crypto.randomUUID() };
  if (method === "POST" && /^\/api\/boards\/[^/]+\/posts$/.test(path))
    return { type: "post", id: crypto.randomUUID() };
  if (
    method === "POST" &&
    /^\/api\/posts\/[^/]+\/chat$/.test(path) &&
    typeof body?.body === "string"
  )
    return { type: "reply", id: crypto.randomUUID() };
  if (method === "PATCH" && path === "/api/profile")
    return { type: "profile", id: crypto.randomUUID() };
  if (method === "PATCH" && /^\/api\/posts\/[^/]+\/chat\/[^/]+$/.test(path))
    return { type: "reply-update", id: crypto.randomUUID() };
  if (method === "DELETE" && /^\/api\/boards\/[^/]+$/.test(path))
    return { type: "board-delete", id: crypto.randomUUID() };
  if (method === "DELETE" && /^\/api\/boards\/[^/]+\/posts\/[^/]+$/.test(path))
    return { type: "post-delete", id: crypto.randomUUID() };
  if (method === "DELETE" && /^\/api\/posts\/[^/]+\/chat\/[^/]+$/.test(path))
    return { type: "reply-delete", id: crypto.randomUUID() };
  return null;
}

async function applyQueuedDeletion(userId: string, path: string): Promise<void> {
  const board = path.match(/^\/api\/boards\/([^/]+)$/);
  if (board) {
    const cached = await readCachedResponse<{ boards?: Array<Record<string, unknown>> }>(userId, "/api/boards");
    if (cached?.boards)
      await saveCachedResponse(userId, "/api/boards", {
        ...cached,
        boards: cached.boards.filter((item) => item.id !== board[1]),
      });
    return;
  }

  const post = path.match(/^\/api\/boards\/([^/]+)\/posts\/([^/]+)$/);
  if (post) {
    const url = `/api/boards/${post[1]}/posts`;
    const cached = await readCachedResponse<{ posts?: Array<Record<string, unknown>> }>(userId, url);
    if (cached?.posts)
      await saveCachedResponse(userId, url, {
        ...cached,
        posts: cached.posts.filter((item) => item.id !== post[2]),
      });
    return;
  }

  const reply = path.match(/^\/api\/posts\/([^/]+)\/chat\/([^/]+)$/);
  if (!reply) return;
  const url = `/api/posts/${reply[1]}/chat`;
  const cached = await readCachedResponse<{ messages?: Array<Record<string, unknown>> }>(userId, url);
  if (cached?.messages)
    await saveCachedResponse(userId, url, {
      ...cached,
      messages: cached.messages.filter((item) => item.id !== reply[2]),
    });
}

async function saveOfflineRequest(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body: Record<string, unknown>,
  id: string,
): Promise<Response> {
  if (!currentUser) throw new Error("Sign in before saving offline changes.");
  const operation = await enqueueOfflineOperation({
    id,
    userId: currentUser.id,
    url: path,
    method,
    body,
  });
  window.dispatchEvent(new CustomEvent("offline-operation-queued", { detail: operation }));
  const cachedIdentity = await readCachedResponse<{ user?: CachedUser }>(
    currentUser.id,
    "/api/offline-profile",
  );
  const localAvatarUrl = cachedIdentity?.user?.avatarUrl || currentUser.avatarUrl || "";

  if (method === "DELETE") {
    await applyQueuedDeletion(currentUser.id, path);
    return responseFromJson({ ok: true, queued: true }, 202);
  }

  if (path === "/api/boards") {
    const board = {
      ...body,
      id,
      ownerId: currentUser.id,
      owner: currentUser.name,
      initials: currentUser.name.slice(0, 2).toUpperCase(),
      subscribers: 1,
      unread: 0,
      archived: false,
      locked: false,
    };
    const cached = await readCachedResponse<{ boards?: Array<Record<string, unknown>> }>(currentUser.id, path);
    await saveCachedResponse(currentUser.id, path, {
      ...(cached || {}),
      boards: [board, ...(cached?.boards || []).filter((item) => item.id !== id)],
    });
    return responseFromJson({
      queued: true,
      board,
    }, 202);
  }
  if (path.endsWith("/posts")) {
    const boardId = path.split("/")[3];
    const post = {
      ...body,
      id,
      boardId,
      authorId: currentUser.id,
      authorName: currentUser.name,
      authorAvatarUrl: localAvatarUrl,
      searchText: String(body.contentHtml || "").replace(/<[^>]*>/g, " ").trim(),
      replyCount: 0,
      createdAt: new Date().toISOString(),
      publishedAt: body.status === "published" ? new Date().toISOString() : null,
    };
    const cached = await readCachedResponse<{ posts?: Array<Record<string, unknown>> }>(currentUser.id, path);
    await saveCachedResponse(currentUser.id, path, {
      ...(cached || {}),
      posts: [post, ...(cached?.posts || []).filter((item) => item.id !== id)],
    });
    return responseFromJson({
      queued: true,
      post,
    }, 202);
  }
  if (path.endsWith("/chat")) {
    const message = {
      id,
      postId: path.split("/")[3],
      authorId: currentUser.id,
      authorName: currentUser.name,
      authorAvatarUrl: localAvatarUrl,
      body: body.body,
      createdAt: new Date().toISOString(),
    };
    const cached = await readCachedResponse<{ messages?: Array<Record<string, unknown>> }>(currentUser.id, path);
    await saveCachedResponse(currentUser.id, path, {
      ...(cached || {}),
      messages: [...(cached?.messages || []).filter((item) => item.id !== id), message],
    });
    return responseFromJson({
      queued: true,
      message,
    }, 202);
  }
  const replyUpdate = path.match(/^\/api\/posts\/([^/]+)\/chat\/([^/]+)$/);
  if (method === "PATCH" && replyUpdate) {
    const url = `/api/posts/${replyUpdate[1]}/chat`;
    const cached = await readCachedResponse<{ messages?: Array<Record<string, unknown>> }>(currentUser.id, url);
    const existing = cached?.messages?.find((item) => item.id === replyUpdate[2]);
    const message = {
      ...existing,
      ...body,
      id: replyUpdate[2],
      postId: replyUpdate[1],
      editedAt: new Date().toISOString(),
    };
    if (cached?.messages)
      await saveCachedResponse(currentUser.id, url, {
        ...cached,
        messages: cached.messages.map((item) => item.id === replyUpdate[2] ? message : item),
      });
    return responseFromJson({ queued: true, message }, 202);
  }
  const firstName = typeof body.firstName === "string" ? body.firstName : currentUser.firstName || "";
  const lastName = typeof body.lastName === "string" ? body.lastName : currentUser.lastName || "";
  const nextUser = {
    ...currentUser,
    ...body,
    firstName,
    lastName,
    name: `${firstName} ${lastName}`.trim() || currentUser.name,
  };
  currentUser = nextUser;
  await saveCachedResponse(nextUser.id, "/api/offline-profile", { user: nextUser });
  await updateOfflineIdentity({ userId: nextUser.id, email: nextUser.email, name: nextUser.name });
  return responseFromJson({
    queued: true,
    user: nextUser,
  }, 202);
}

async function cacheResponse(userId: string, url: string, value: unknown) {
  if (isLocalCopyUnlocked(userId)) {
    await saveCachedResponse(userId, url, value);
    return;
  }
  pendingCache = [...pendingCache.filter((item) => item.url !== url), { userId, url, value }].slice(-60);
}

async function reconcileOfflineOperation(
  userId: string,
  operation: OfflineOperation,
  response: Response,
): Promise<void> {
  const result = await response.clone().json();
  if (operation.url === "/api/boards" && result.board) {
    const url = "/api/boards";
    const cached = await readCachedResponse<{ boards?: Array<{ id: string }> }>(userId, url);
    const boards = (cached?.boards || []).filter((board) => board.id !== result.board.id);
    await saveCachedResponse(userId, url, {
      ...(cached || {}),
      boards: [result.board, ...boards],
    });
    return;
  }
  const postPath = operation.url.match(/^\/api\/boards\/([^/]+)\/posts$/);
  if (postPath && result.post) {
    const url = `${operation.url}`;
    const cached = await readCachedResponse<{ posts?: Array<{ id: string }> }>(userId, url);
    const posts = (cached?.posts || []).filter((post) => post.id !== result.post.id);
    await saveCachedResponse(userId, url, { ...cached, posts: [result.post, ...posts] });
    return;
  }
  const replyPath = operation.url.match(/^\/api\/posts\/([^/]+)\/chat$/);
  if (replyPath && result.message) {
    const url = operation.url;
    const cached = await readCachedResponse<{ messages?: Array<{ id: string }> }>(userId, url);
    const messages = (cached?.messages || []).filter((message) => message.id !== result.message.id);
    await saveCachedResponse(userId, url, { ...cached, messages: [...messages, result.message] });
    return;
  }
  if (operation.url === "/api/profile" && result.user) {
    await updateOfflineIdentity({
      userId,
      email: result.user.email,
      name: result.user.name,
    });
  }
}

async function authenticated(user: CachedUser | null) {
  currentUser = user;
  if (!user) return;
  const profiles = await listOfflineProfiles();
  const profile = profiles.find((item) => item.userId === user.id);
  const offlineProfile = { user };
  if (isLocalCopyUnlocked(user.id)) {
    await saveCachedResponse(user.id, "/api/offline-profile", offlineProfile);
  } else {
    pendingCache = [
      ...pendingCache.filter((item) => item.url !== "/api/offline-profile"),
      { userId: user.id, url: "/api/offline-profile", value: offlineProfile },
    ].slice(-60);
  }
  window.dispatchEvent(new CustomEvent("offline-authenticated", {
    detail: { user, profile, unlocked: isLocalCopyUnlocked(user.id) },
  }));
  if (isLocalCopyUnlocked(user.id)) {
    await cachePendingResponses(user.id);
  }
  void syncOfflineChanges(user.id);
}

export async function activateOfflineUser(user: CachedUser): Promise<void> {
  localSessionActive = true;
  await authenticated(user);
}

export function deactivateOfflineUser(): void {
  currentUser = null;
  localSessionActive = false;
}

export async function cachePendingResponses(userId: string): Promise<void> {
  const waiting = pendingCache.filter((item) => !item.userId || item.userId === userId);
  pendingCache = pendingCache.filter((item) => !waiting.includes(item));
  await Promise.all(waiting.map((item) => saveCachedResponse(userId, item.url, item.value)));
}

export async function warmOfflineWorkspace(userId: string, requireSuccess = false): Promise<void> {
  if (!originalFetch || !currentUser || currentUser.id !== userId || !isLocalCopyUnlocked(userId)) {
    if (requireSuccess) throw new Error("Unlock your local workspace before syncing.");
    return;
  }
  try {
    await saveCachedResponse(userId, "/api/offline-profile", { user: currentUser });
    const boardsResponse = await originalFetch("/api/boards", { credentials: "include", cache: "no-store" });
    if (!boardsResponse.ok) {
      if (requireSuccess) throw new Error("Unable to refresh the workspace. Sign in and try again.");
      return;
    }
    const boards = await boardsResponse.json();
    await saveCachedResponse(userId, "/api/boards", boards);
    await Promise.all([
      "/api/school-years",
      "/api/announcements",
      "/api/bookmarks",
      "/api/notifications",
      "/api/staff-directory",
    ].map(async (url) => {
      const response = await originalFetch!(url, { credentials: "include", cache: "no-store" });
      if (!response.ok && requireSuccess) throw new Error("Unable to refresh " + url + ".");
      if (response.ok) await saveCachedResponse(userId, url, await response.json());
    }));
    const settingsResponse = await originalFetch("/api/site-settings", { credentials: "include", cache: "no-store" });
    if (!settingsResponse.ok && requireSuccess) throw new Error("Unable to refresh workspace settings.");
    if (settingsResponse.ok) {
      const settings = await settingsResponse.json();
      if (settings?.settings?.logoUrl) {
        const localLogo = await responseAsDataUrl(await originalFetch("/api/site-logo", { credentials: "include", cache: "no-store" }));
        if (localLogo) settings.settings.logoUrl = localLogo;
      }
      await saveCachedResponse(userId, "/api/site-settings", settings);
    }
    if (currentUser.role === "admin") {
      await Promise.all([
        "/api/admin/users",
        "/api/admin/audit-logs",
        "/api/admin/announcements",
        "/api/admin/audit-digest",
        "/api/admin/site-settings",
      ].map(async (url) => {
        const response = await originalFetch!(url, { credentials: "include", cache: "no-store" });
        if (!response.ok && requireSuccess) throw new Error("Unable to refresh " + url + ".");
        if (response.ok) await saveCachedResponse(userId, url, await response.json());
      }));
    }
    const boardIds: string[] = ((boards as { boards?: Array<{ id?: string }> }).boards || [])
      .map((board) => board.id)
      .filter((id): id is string => typeof id === "string");
    const postResponses = await Promise.all(boardIds.map(async (boardId) => {
      const url = `/api/boards/${boardId}/posts`;
      const response = await originalFetch!(url, { credentials: "include", cache: "no-store" });
      if (!response.ok && requireSuccess) throw new Error("Unable to refresh " + url + ".");
      if (!response.ok) return { posts: [] as Array<{ id?: string }> };
      const value = await response.json();
      await saveCachedResponse(userId, url, value);
      return value as { posts?: Array<{ id?: string }> };
    }));
    const postIds = postResponses.flatMap((value) => value.posts || []).map((post) => post.id).filter((id: unknown): id is string => typeof id === "string");
    await Promise.all(postIds.map(async (postId) => {
      const url = `/api/posts/${postId}/chat`;
      const response = await originalFetch!(url, { credentials: "include", cache: "no-store" });
      if (!response.ok && requireSuccess) throw new Error("Unable to refresh " + url + ".");
      if (response.ok) await saveCachedResponse(userId, url, await response.json());
    }));
    await localiseCachedImages(userId);
    await markLocalCopyDownloaded(userId);
  } catch (error) {
    if (requireSuccess) throw error;
    // A partially warmed encrypted cache is still useful; the next signed-in
    // request or unlock event will attempt the remaining responses again.
  }
}

type PendingTarget = { operation: OfflineOperation; kind: "board" | "post" | "reply" | "profile"; boardId?: string; postId?: string };

async function pendingTargetForPath(
  path: string,
  method: "PATCH" | "DELETE",
): Promise<PendingTarget | null> {
  if (!currentUser || !isLocalCopyUnlocked(currentUser.id)) return null;
  const operations = await listOfflineOperations(currentUser.id);
  if (path === "/api/profile") {
    if (method !== "PATCH") return null;
    const operation = operations.find((item) => item.url === path && item.method === "PATCH");
    return operation ? { operation, kind: "profile" } : null;
  }
  const board = path.match(/^\/api\/boards\/([^/]+)$/);
  if (board) {
    const operation = operations.find((item) => item.id === board[1] && item.url === "/api/boards");
    return operation ? { operation, kind: "board" } : null;
  }
  const post = path.match(/^\/api\/boards\/([^/]+)\/posts\/([^/]+)$/);
  if (post) {
    const operation = operations.find((item) => item.id === post[2] && item.url === `/api/boards/${post[1]}/posts`);
    return operation ? { operation, kind: "post", boardId: post[1] } : null;
  }
  const reply = path.match(/^\/api\/posts\/([^/]+)\/chat\/([^/]+)$/);
  if (reply) {
    const operation = operations.find((item) => item.id === reply[2] && item.url === `/api/posts/${reply[1]}/chat`);
    return operation ? { operation, kind: "reply", postId: reply[1] } : null;
  }
  return null;
}

async function updatePendingTarget(target: PendingTarget, body: Record<string, unknown>): Promise<Response> {
  const operation = { ...target.operation, body: { ...target.operation.body, ...body } };
  await updateOfflineOperation(operation);
  if (target.kind === "profile") {
    const nextUser = { ...currentUser!, ...body, name: `${body.firstName || currentUser!.firstName || ""} ${body.lastName || currentUser!.lastName || ""}`.trim() || currentUser!.name };
    currentUser = nextUser;
    await saveCachedResponse(operation.userId, "/api/offline-profile", { user: nextUser });
    await updateOfflineIdentity({ userId: operation.userId, email: nextUser.email, name: nextUser.name });
    return responseFromJson({ queued: true, user: nextUser }, 202);
  }
  if (target.kind === "board") {
    const cached = await readCachedResponse<{ boards?: Array<Record<string, unknown>> }>(operation.userId, "/api/boards");
    if (cached?.boards) await saveCachedResponse(operation.userId, "/api/boards", { ...cached, boards: cached.boards.map((board) => board.id === operation.id ? { ...board, ...operation.body } : board) });
    return responseFromJson({ queued: true, board: { ...operation.body, id: operation.id } }, 202);
  }
  if (target.kind === "post") {
    const url = `/api/boards/${target.boardId}/posts`;
    const cached = await readCachedResponse<{ posts?: Array<Record<string, unknown>> }>(operation.userId, url);
    if (cached?.posts) await saveCachedResponse(operation.userId, url, { ...cached, posts: cached.posts.map((post) => post.id === operation.id ? { ...post, ...operation.body } : post) });
    return responseFromJson({ queued: true, post: { ...operation.body, id: operation.id, boardId: target.boardId } }, 202);
  }
  const url = `/api/posts/${target.postId}/chat`;
  const cached = await readCachedResponse<{ messages?: Array<Record<string, unknown>> }>(operation.userId, url);
  if (cached?.messages) await saveCachedResponse(operation.userId, url, { ...cached, messages: cached.messages.map((message) => message.id === operation.id ? { ...message, ...operation.body } : message) });
  return responseFromJson({ queued: true, message: { ...operation.body, id: operation.id, postId: target.postId } }, 202);
}

async function removePendingTarget(target: PendingTarget): Promise<Response> {
  await removeOfflineOperation(target.operation.userId, target.operation.id);
  if (target.kind === "board") {
    const cached = await readCachedResponse<{ boards?: Array<Record<string, unknown>> }>(target.operation.userId, "/api/boards");
    if (cached?.boards) await saveCachedResponse(target.operation.userId, "/api/boards", { ...cached, boards: cached.boards.filter((board) => board.id !== target.operation.id) });
  } else if (target.kind === "post") {
    const url = `/api/boards/${target.boardId}/posts`;
    const cached = await readCachedResponse<{ posts?: Array<Record<string, unknown>> }>(target.operation.userId, url);
    if (cached?.posts) await saveCachedResponse(target.operation.userId, url, { ...cached, posts: cached.posts.filter((post) => post.id !== target.operation.id) });
  } else if (target.kind === "reply") {
    const url = `/api/posts/${target.postId}/chat`;
    const cached = await readCachedResponse<{ messages?: Array<Record<string, unknown>> }>(target.operation.userId, url);
    if (cached?.messages) await saveCachedResponse(target.operation.userId, url, { ...cached, messages: cached.messages.filter((message) => message.id !== target.operation.id) });
  }
  return responseFromJson({ ok: true, queued: true });
}

async function signedInUserId(): Promise<string | null> {
  if (!originalFetch) return null;
  const response = await originalFetch("/api/auth/me", {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Unable to verify the current account.");
  const result = await response.json();
  return typeof result.user?.id === "string" ? result.user.id : null;
}

export function installOfflineFetch(): void {
  if (typeof window === "undefined" || originalFetch) return;
  originalFetch = window.fetch.bind(window);
  const networkFetch = originalFetch;

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const requestUrl = input instanceof Request ? input.url : String(input);
    const url = new URL(requestUrl, window.location.href);
    const path = `${url.pathname}${url.search}`;
    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const bodyText = typeof init?.body === "string" ? init.body : "";
    let body: any = {};
    if (bodyText) {
      try { body = JSON.parse(bodyText); } catch { body = {}; }
    }

    if (method === "GET" && path.startsWith("/api/") && !isAuthPath(url.pathname)) {
      try {
        const response = await networkFetch(input, init);
        if (response.ok && currentUser && response.headers.get("content-type")?.includes("application/json")) {
          const value = await response.clone().json().catch(() => null);
          if (value !== null) await cacheResponse(currentUser.id, path, value);
        }
        return response;
      } catch (error) {
        if (currentUser && isLocalCopyUnlocked(currentUser.id)) {
          const value = await readCachedResponse(currentUser.id, path);
          if (value !== undefined) return responseFromJson(value);
        }
        throw error;
      }
    }

    // This is only the decrypted local identity used to render the offline
    // workspace. It never reaches the server or authenticates an API call.
    if (method === "GET" && url.pathname === "/api/auth/me" && currentUser && localSessionActive)
      return responseFromJson({ user: currentUser });

    if ((method === "PATCH" || method === "DELETE") && navigator.onLine === false) {
      const target = await pendingTargetForPath(url.pathname, method as "PATCH" | "DELETE");
      if (target) return method === "PATCH"
        ? updatePendingTarget(target, body)
        : removePendingTarget(target);
    }

    const supported = supportedOperation(url.pathname, method, body);
    if (supported && navigator.onLine === false) {
      if (method === "PATCH") {
        const target = await pendingTargetForPath(url.pathname, "PATCH");
        if (target) return updatePendingTarget(target, body);
      }
      return saveOfflineRequest(path, method as "POST" | "PATCH" | "DELETE", body, supported.id);
    }

    try {
      const response = await networkFetch(input, init);
      if (url.pathname === "/api/auth/me") {
        const value = await response.clone().json().catch(() => null);
        await authenticated(value?.user || null);
      }
      return response;
    } catch (error) {
      if (method === "PATCH" || method === "DELETE") {
        const target = await pendingTargetForPath(url.pathname, method as "PATCH" | "DELETE");
        if (target) return method === "PATCH"
          ? updatePendingTarget(target, body)
          : removePendingTarget(target);
      }
      if (supported) return saveOfflineRequest(path, method as "POST" | "PATCH" | "DELETE", body, supported.id);
      throw error;
    }
  };
}

export async function syncOfflineChanges(
  userId: string,
  onProgress?: (progress: OfflineSyncProgress) => void,
): Promise<OfflineSyncResult> {
  const report = (progress: OfflineSyncProgress) => onProgress?.(progress);
  if (syncing) {
    const result = { total: 0, completed: 0, state: "busy" as const };
    report(result);
    return result;
  }
  if (navigator.onLine === false || !originalFetch || !isLocalCopyUnlocked(userId)) {
    const result = { total: 0, completed: 0, state: "waiting" as const };
    report(result);
    return result;
  }
  syncing = true;
  let total = 0;
  let completed = 0;
  try {
    const operations = await listOfflineOperations(userId);
    total = operations.length;
    report({ total, completed, state: "syncing" });
    let activeUserId: string | null;
    try {
      activeUserId = await signedInUserId();
    } catch {
      window.dispatchEvent(new CustomEvent("offline-sync-waiting", { detail: { userId } }));
      const result = { total, completed, state: "waiting" as const };
      report(result);
      return result;
    }
    if (activeUserId !== userId) {
      window.dispatchEvent(new CustomEvent("offline-sign-in-required", {
        detail: { userId, accountMismatch: Boolean(activeUserId) },
      }));
      const result = { total, completed, state: "sign-in-required" as const };
      report(result);
      return result;
    }
    for (const operation of operations) {
      const send = () => originalFetch!(operation.url, {
        method: operation.method,
        headers: {
          "content-type": "application/json",
          "idempotency-key": operation.id,
        },
        body: JSON.stringify(operation.body),
        credentials: "include",
      });
      let response: Response;
      try {
        response = await send();
      } catch {
        window.dispatchEvent(new CustomEvent("offline-sync-waiting", { detail: { userId } }));
        const result = { total, completed, state: "waiting" as const };
        report(result);
        return result;
      }
      if (response.status === 401 || response.redirected) {
        window.dispatchEvent(new CustomEvent("offline-sign-in-required", { detail: { userId } }));
        const result = { total, completed, state: "sign-in-required" as const };
        report(result);
        return result;
      }
      if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        const failed: OfflineOperation = {
          ...operation,
          status: "failed",
          lastError: details.error || `Sync failed (${response.status}).`,
        };
        await updateOfflineOperation(failed);
        window.dispatchEvent(new CustomEvent("offline-operation-failed", { detail: failed }));
        const result = { total, completed, state: "failed" as const };
        report(result);
        return result;
      }
      try {
        await reconcileOfflineOperation(userId, operation, response);
      } catch (error) {
        const failed: OfflineOperation = {
          ...operation,
          status: "failed",
          lastError: error instanceof Error
            ? `Saved remotely, but the local copy could not be updated: ${error.message}`
            : "Saved remotely, but the local copy could not be updated.",
        };
        await updateOfflineOperation(failed);
        window.dispatchEvent(new CustomEvent("offline-operation-failed", { detail: failed }));
        const result = { total, completed, state: "failed" as const };
        report(result);
        return result;
      }
      await removeOfflineOperation(userId, operation.id);
      completed += 1;
      report({ total, completed, state: "syncing" });
      window.dispatchEvent(new CustomEvent("offline-operation-synced", { detail: operation }));
    }
    const result = { total, completed, state: "complete" as const };
    report(result);
    return result;
  } finally {
    syncing = false;
  }
}

export function currentOfflineUser(): CachedUser | null {
  return currentUser;
}
