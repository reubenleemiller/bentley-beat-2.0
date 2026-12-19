"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  activateOfflineUser,
  syncOfflineChanges,
} from "@/lib/offline-runtime";
import {
  enqueueOfflineOperation,
  listOfflineOperations,
  listOfflineProfiles,
  readCachedWorkspace,
  removeOfflineOperation,
  unlockLocalCopy,
  type OfflineOperation,
  type OfflineProfile,
} from "@/lib/offline-storage";

type CachedBoard = {
  id: string;
  name: string;
  description?: string;
  schoolYearId?: string;
};
type CachedPost = {
  id: string;
  boardId: string;
  title: string;
  contentHtml?: string;
  searchText?: string;
  authorName?: string;
  authorId?: string;
  createdAt?: string;
  publishedAt?: string;
};
type CachedReply = {
  id: string;
  postId: string;
  authorName?: string;
  body: string;
  createdAt?: string;
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[character] || character);

export function OfflineWorkspace() {
  const [profiles, setProfiles] = useState<OfflineProfile[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<OfflineProfile | null>(null);
  const [profile, setProfile] = useState<OfflineProfile | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [boards, setBoards] = useState<CachedBoard[]>([]);
  const [posts, setPosts] = useState<CachedPost[]>([]);
  const [savedReplies, setSavedReplies] = useState<CachedReply[]>([]);
  const [operations, setOperations] = useState<OfflineOperation[]>([]);
  const [selectedBoardId, setSelectedBoardId] = useState("");
  const [selectedPostId, setSelectedPostId] = useState("");
  const [replyText, setReplyText] = useState("");
  const [newBoardName, setNewBoardName] = useState("");
  const [newBoardDescription, setNewBoardDescription] = useState("");
  const [newPostTitle, setNewPostTitle] = useState("");
  const [newPostBody, setNewPostBody] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  useEffect(() => {
    void listOfflineProfiles().then((items) => {
      setProfiles(items);
      setSelectedProfile(items[0] || null);
    }).catch((caught) => {
      setError(caught instanceof Error ? caught.message : "Unable to read local copies.");
    });
  }, []);

  const selectedPost = posts.find((post) => post.id === selectedPostId);
  const selectedBoard = boards.find((board) => board.id === selectedBoardId);
  const selectedPosts = useMemo(
    () => posts.filter((post) => post.boardId === selectedBoardId),
    [posts, selectedBoardId],
  );

  async function loadCopy(user: OfflineProfile) {
    const snapshot = await readCachedWorkspace(user.userId);
    const boardData = snapshot.find((item) => item.url === "/api/boards")?.value as
      | { boards?: CachedBoard[] }
      | undefined;
    const cachedBoards = boardData?.boards || [];
    const cachedPosts = snapshot.flatMap((item) => {
      if (!/^\/api\/boards\/[^/]+\/posts$/.test(item.url)) return [];
      return ((item.value as { posts?: CachedPost[] }).posts || []);
    });
    const cachedReplies = snapshot.flatMap((item) => {
      if (!/^\/api\/posts\/[^/]+\/chat$/.test(item.url)) return [];
      return ((item.value as { messages?: CachedReply[] }).messages || []);
    });
    const queued = await listOfflineOperations(user.userId);
    const localBoards = queued
      .filter((operation) => operation.url === "/api/boards")
      .map((operation) => ({
        id: operation.id,
        name: String(operation.body.name || "New board"),
        description: String(operation.body.description || ""),
        schoolYearId: String(operation.body.schoolYearId || "current"),
      }));
    const localPosts = queued
      .filter((operation) => operation.url.endsWith("/posts"))
      .map((operation) => ({
        id: operation.id,
        boardId: operation.url.split("/")[3],
        title: String(operation.body.title || "New post"),
        contentHtml: String(operation.body.contentHtml || ""),
        searchText: String(operation.body.contentHtml || "").replace(/<[^>]*>/g, " "),
        authorName: user.name,
        authorId: user.userId,
        createdAt: new Date(operation.createdAt).toISOString(),
      }));
    const localProfile = snapshot.find((item) => item.url === "/api/offline-profile")?.value as
      | { user?: { firstName?: string; lastName?: string; name?: string } }
      | undefined;
    const nameParts = (localProfile?.user?.name || user.name).split(/\s+/);
    setFirstName(localProfile?.user?.firstName || nameParts[0] || "");
    setLastName(localProfile?.user?.lastName || nameParts.slice(1).join(" "));
    setBoards([...cachedBoards, ...localBoards.filter((board) => !cachedBoards.some((item) => item.id === board.id))]);
    setPosts([...cachedPosts, ...localPosts.filter((post) => !cachedPosts.some((item) => item.id === post.id))]);
    setSavedReplies(cachedReplies);
    setOperations(queued);
    setSelectedBoardId(cachedBoards[0]?.id || localBoards[0]?.id || "");
    setProfile(user);
    await activateOfflineUser({ id: user.userId, email: user.email, name: user.name });
  }

  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (!selectedProfile) return;
    setError("");
    try {
      await unlockLocalCopy(selectedProfile.userId, pin);
      setPin("");
      await loadCopy(selectedProfile);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to unlock this local copy.");
    }
  }

  async function refreshQueue() {
    if (!profile) return;
    setOperations(await listOfflineOperations(profile.userId));
  }

  async function createBoard(event: FormEvent) {
    event.preventDefault();
    if (!profile || !newBoardName.trim() || !newBoardDescription.trim()) return;
    const id = crypto.randomUUID();
    try {
      await enqueueOfflineOperation({
        id,
        userId: profile.userId,
        url: "/api/boards",
        method: "POST",
        body: {
          name: newBoardName.trim(),
          description: newBoardDescription.trim(),
          category: "Community",
          schoolYearId: "current",
        },
      });
      setNewBoardName("");
      setNewBoardDescription("");
      await loadCopy(profile);
      setSelectedBoardId(id);
      setNotice("Board saved on this device and queued to sync.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the board locally.");
    }
  }

  async function createPost(event: FormEvent) {
    event.preventDefault();
    if (!profile || !selectedBoard || !newPostTitle.trim() || !newPostBody.trim()) return;
    const id = crypto.randomUUID();
    try {
      await enqueueOfflineOperation({
        id,
        userId: profile.userId,
        url: `/api/boards/${selectedBoard.id}/posts`,
        method: "POST",
        body: {
          title: newPostTitle.trim(),
          contentHtml: `<p>${escapeHtml(newPostBody.trim()).replace(/\n/g, "<br>")}</p>`,
          status: "published",
        },
      });
      setNewPostTitle("");
      setNewPostBody("");
      await loadCopy(profile);
      setSelectedPostId(id);
      setNotice("Post saved on this device and queued to sync.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the post locally.");
    }
  }

  async function addReply(event: FormEvent) {
    event.preventDefault();
    if (!profile || !selectedPost || !replyText.trim()) return;
    const id = crypto.randomUUID();
    try {
      await enqueueOfflineOperation({
        id,
        userId: profile.userId,
        url: `/api/posts/${selectedPost.id}/chat`,
        method: "POST",
        body: { body: replyText.trim() },
      });
      setReplyText("");
      await refreshQueue();
      setNotice("Reply saved on this device and queued to sync.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the reply locally.");
    }
  }

  async function updateProfile(event: FormEvent) {
    event.preventDefault();
    if (!profile || !firstName.trim() || !lastName.trim()) return;
    try {
      await enqueueOfflineOperation({
        id: crypto.randomUUID(),
        userId: profile.userId,
        url: "/api/profile",
        method: "PATCH",
        body: { firstName: firstName.trim(), lastName: lastName.trim() },
      });
      setNotice("Profile change saved on this device and queued to sync.");
      await refreshQueue();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save profile changes locally.");
    }
  }

  async function removeOperation(operationId: string) {
    if (!profile) return;
    await removeOfflineOperation(profile.userId, operationId);
    await refreshQueue();
    setNotice("Queued change removed.");
  }

  if (!profile) {
    return (
      <main className="offline-page">
        <section className="offline-card">
          <div className="offline-brand-mark" aria-hidden="true">✦</div>
          <p className="eyebrow">Offline workspace</p>
          <h1>Unlock your local copy</h1>
          {profiles.length ? (
            <form onSubmit={unlock}>
              <label className="form-label" htmlFor="offline-profile">Account</label>
              <select
                className="form-input"
                id="offline-profile"
                value={selectedProfile?.userId || profiles[0]?.userId || ""}
                onChange={(event) => {
                  setSelectedProfile(profiles.find((item) => item.userId === event.target.value) || null);
                  setPin("");
                  setError("");
                }}
              >
                {profiles.map((item) => <option key={item.userId} value={item.userId}>{item.email}</option>)}
              </select>
              <label className="form-label" htmlFor="offline-pin">8-digit PIN</label>
              <input
                autoFocus
                className="form-input"
                id="offline-pin"
                inputMode="numeric"
                maxLength={8}
                onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
                pattern="\d{8}"
                type="password"
                value={pin}
                required
              />
              {error && <p className="auth-error">{error}</p>}
              <button className="primary-btn" type="submit" disabled={pin.length !== 8}>Unlock</button>
            </form>
          ) : (
            <p>No local copy is available on this device. Connect to the internet and sign in to load your workspace.</p>
          )}
          <a className="panel-link offline-signin-link" href="/login">Sign in when online</a>
        </section>
      </main>
    );
  }

  const waiting = operations.filter((operation) => operation.status === "pending").length;
  const failed = operations.filter((operation) => operation.status === "failed").length;
  const repliesForPost = operations.filter(
    (operation) => operation.url === `/api/posts/${selectedPostId}/chat`,
  );
  const savedRepliesForPost = savedReplies.filter((reply) => reply.postId === selectedPostId);

  return (
    <main className="offline-page offline-workspace-page">
      <header className="offline-topbar">
        <div>
          <p className="eyebrow">Local copy · {profile.email}</p>
          <h1>{profile.name}</h1>
        </div>
        <span className="offline-sync-count">{waiting} waiting · {failed} failed</span>
      </header>
      {(error || notice) && <p className={error ? "auth-error" : "auth-notice"}>{error || notice}</p>}
      <div className="offline-layout">
        <aside className="offline-sidebar">
          <h2>Message boards</h2>
          {boards.map((board) => (
            <button
              className={board.id === selectedBoardId ? "offline-list-item selected" : "offline-list-item"}
              key={board.id}
              onClick={() => { setSelectedBoardId(board.id); setSelectedPostId(""); }}
            >
              {board.name}
            </button>
          ))}
          <form className="offline-form" onSubmit={(event) => void createBoard(event)}>
            <h3>New board</h3>
            <input className="form-input" placeholder="Board name" value={newBoardName} onChange={(event) => setNewBoardName(event.target.value)} required />
            <textarea className="form-input" placeholder="Description" value={newBoardDescription} onChange={(event) => setNewBoardDescription(event.target.value)} required />
            <button className="secondary-btn" type="submit">Save board offline</button>
          </form>
          <form className="offline-form" onSubmit={(event) => void updateProfile(event)}>
            <h3>Profile name</h3>
            <input className="form-input" value={firstName} onChange={(event) => setFirstName(event.target.value)} aria-label="First name" required />
            <input className="form-input" value={lastName} onChange={(event) => setLastName(event.target.value)} aria-label="Last name" required />
            <button className="secondary-btn" type="submit">Save profile offline</button>
          </form>
        </aside>
        <section className="offline-content">
          {selectedBoard ? (
            <>
              <p className="eyebrow">{selectedBoard.name}</p>
              <h2>{selectedBoard.description}</h2>
              <form className="offline-form" onSubmit={(event) => void createPost(event)}>
                <h3>New post</h3>
                <input className="form-input" placeholder="Post title" value={newPostTitle} onChange={(event) => setNewPostTitle(event.target.value)} required />
                <textarea className="form-input" placeholder="Write a message" value={newPostBody} onChange={(event) => setNewPostBody(event.target.value)} required />
                <button className="primary-btn" type="submit">Save post offline</button>
              </form>
              <div className="offline-post-list">
                {selectedPosts.map((post) => (
                  <button
                    className={post.id === selectedPostId ? "offline-post selected" : "offline-post"}
                    key={post.id}
                    onClick={() => setSelectedPostId(post.id)}
                  >
                    <strong>{post.title}</strong>
                    <span>{post.authorName || "Staff member"}</span>
                    <span>{post.searchText || post.contentHtml?.replace(/<[^>]*>/g, " ")}</span>
                  </button>
                ))}
                {!selectedPosts.length && <p>No posts are saved for this board yet.</p>}
              </div>
              {selectedPost && (
                <section className="offline-replies">
                  <h3>Replies to {selectedPost.title}</h3>
                  {savedRepliesForPost.map((reply) => (
                    <p className="offline-pending-reply" key={reply.id}>
                      {reply.body}
                      <small>{reply.authorName || "Staff member"}</small>
                    </p>
                  ))}
                  {repliesForPost.map((operation) => (
                    <p className={operation.status === "failed" ? "offline-failed-reply" : "offline-pending-reply"} key={operation.id}>
                      {String(operation.body.body || "")}
                      <small>{operation.status === "failed" ? operation.lastError : "Waiting to sync"}</small>
                    </p>
                  ))}
                  <form className="offline-form" onSubmit={(event) => void addReply(event)}>
                    <textarea className="form-input" placeholder="Write a reply" value={replyText} onChange={(event) => setReplyText(event.target.value)} required />
                    <button className="primary-btn" type="submit">Save reply offline</button>
                  </form>
                </section>
              )}
            </>
          ) : (
            <p>Select a board or create one to start a local draft.</p>
          )}
        </section>
      </div>
      <section className="offline-queue">
        <h2>Pending changes</h2>
        {!operations.length && <p>Everything on this device is synced.</p>}
        {operations.map((operation) => (
          <div className="offline-queue-item" key={operation.id}>
            <div>
              <strong>{operation.method} {operation.url}</strong>
              <span>{operation.status === "failed" ? operation.lastError : "Waiting to sync"}</span>
            </div>
            {operation.status === "failed" && (
              <button className="secondary-btn" onClick={() => void removeOperation(operation.id)}>Remove</button>
            )}
          </div>
        ))}
        <button className="secondary-btn" onClick={() => profile && void syncOfflineChanges(profile.userId)}>
          Sync now
        </button>
      </section>
    </main>
  );
}
