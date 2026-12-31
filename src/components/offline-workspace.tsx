"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { RichEditor } from "@/components/rich-editor";
import { Icon } from "@/components/icons";
import { StaffroomApp } from "@/components/staffroom-app";
import { AdminConsole } from "@/components/staffroom-admin";
import { defaultSiteSettings, SiteBrand, type SiteSettings, useSiteSettings } from "@/components/site-settings";
import { activateOfflineUser, deactivateOfflineUser } from "@/lib/offline-runtime";
import {
  enqueueOfflineOperation,
  lockLocalCopy,
  listOfflineOperations,
  listOfflineProfiles,
  readCachedWorkspace,
  unlockLocalCopy,
  type OfflineOperation,
  type OfflineProfile,
} from "@/lib/offline-storage";

type CachedBoard = { id: string; name: string; description?: string; category?: string; schoolYearId?: string; initials?: string; colour?: string; owner?: string; subscribers?: number; unread?: number; archived?: boolean; locked?: boolean };
type CachedPost = { id: string; boardId: string; title: string; contentHtml?: string; searchText?: string; authorName?: string; authorId?: string; createdAt?: string; publishedAt?: string; replyCount?: number };
type CachedReply = { id: string; postId: string; authorName?: string; body: string; createdAt?: string };
type CachedIdentity = { id: string; email: string; name: string; firstName?: string; lastName?: string; avatarUrl?: string; role?: "teacher" | "admin"; staffRole?: string };
type OfflineAdminData = { users: Array<{ id: string; name: string; email: string; role?: string; status?: string }>; years: Array<{ id: string; name: string; archived?: boolean }>; logs: Array<{ id: string; action?: string; createdAt?: string; administratorName?: string }>; announcements: Array<{ id: string; title?: string; createdAt?: string }> };
type WorkspaceView = "boards" | "board" | "admin";
type AdminTab = "overview" | "users" | "boards" | "years" | "audit";

const stripHtml = (value = "") => value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const initials = (value: string) => value.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString("en-CA", { month: "short", day: "numeric" }) : "Saved locally";

function SyncBadge({ operation }: { operation?: OfflineOperation }) {
  if (!operation) return null;
  return <span className={`status-pill offline-change-badge ${operation.status === "failed" ? "failed" : ""}`}>{operation.status === "failed" ? operation.lastError || "Needs attention" : "Waiting to sync"}</span>;
}

type LocalSession = { profile: OfflineProfile; identity: CachedIdentity; siteSettings: SiteSettings };

export function OfflineWorkspace() {
  const [profiles, setProfiles] = useState<OfflineProfile[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<OfflineProfile | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [session, setSession] = useState<LocalSession | null>(null);
  const [screen, setScreen] = useState<"workspace" | "admin" | "profile">("workspace");

  useEffect(() => {
    void listOfflineProfiles().then((items) => {
      setProfiles(items);
      setSelectedProfile(items[0] || null);
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Unable to read local copies."))
      .finally(() => window.dispatchEvent(new Event("staffroom-screen-ready")));
  }, []);

  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (!selectedProfile) return;
    setError("");
    try {
      await unlockLocalCopy(selectedProfile.userId, pin);
      const snapshot = await readCachedWorkspace(selectedProfile.userId);
      const cached = <T,>(url: string) => snapshot.find((item) => item.url === url)?.value as T | undefined;
      const identity = cached<{ user?: CachedIdentity }>("/api/offline-profile")?.user;
      if (!identity) throw new Error("This local copy has no saved workspace identity. Sign in and refresh the local workspace first.");
      const savedSettings = cached<{ settings?: Partial<SiteSettings> }>("/api/site-settings")?.settings;
      const siteSettings: SiteSettings = {
        ...defaultSiteSettings,
        ...(savedSettings || {}),
        colors: { ...defaultSiteSettings.colors, ...(savedSettings?.colors || {}) },
      };
      await activateOfflineUser(identity);
      setPin("");
      setScreen("workspace");
      setSession({ profile: selectedProfile, identity, siteSettings });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to unlock this local copy.");
    }
  }

  if (!session)
    return <OfflineUnlock profiles={profiles} selectedProfile={selectedProfile} setSelectedProfile={setSelectedProfile} pin={pin} setPin={setPin} error={error} unlock={unlock} />;

  const lock = () => {
    lockLocalCopy(session.profile.userId);
    deactivateOfflineUser();
    setSession(null);
  };
  const openProfile = () => {
    if (navigator.onLine) {
      window.location.assign("/profile");
      return;
    }
    setScreen("profile");
  };
  if (screen === "admin") return <AdminConsole offline={{
    siteSettings: session.siteSettings,
    lock,
    returnWorkspace: () => setScreen("workspace"),
  }} />;
  if (screen === "profile") return <OfflineProfileSnapshot
    identity={session.identity}
    site={session.siteSettings}
    back={() => setScreen("workspace")}
  />;
  return <StaffroomApp offline={{
    siteSettings: session.siteSettings,
    lock,
    openAdmin: () => setScreen("admin"),
    openProfile,
  }} />;
}

function OfflineProfileSnapshot({ identity, site, back }: { identity: CachedIdentity; site: SiteSettings; back: () => void }) {
  const avatar = identity.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const [firstName, setFirstName] = useState(identity.firstName || identity.name.split(/\s+/)[0] || "");
  const [lastName, setLastName] = useState(identity.lastName || identity.name.split(/\s+/).slice(1).join(" "));
  const [message, setMessage] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ firstName, lastName }) });
    const data = await response.json().catch(() => ({}));
    setMessage(response.ok ? (data.queued ? "Profile change saved locally and waiting to sync." : "Profile updated.") : data.error || "Unable to save profile changes.");
  }
  return <main className="profile-page"><header className="profile-topbar"><SiteBrand settings={site} /><button className="secondary-btn" onClick={back}><Icon name="arrow" size={13} /> Back to workspace</button></header><section className="profile-card"><div className="profile-heading"><div className="profile-avatar-large">{identity.avatarUrl ? <img src={identity.avatarUrl} alt="Your profile" /> : avatar}</div><div><p className="eyebrow">Your account</p><h1>Profile</h1><p>Edit your saved details; offline changes wait for the same signed-in account.</p></div></div><form onSubmit={(event) => void save(event)}><div className="form-grid"><div className="form-group"><label className="form-label">First name</label><input className="form-input" value={firstName} onChange={(event) => setFirstName(event.target.value)} required /></div><div className="form-group"><label className="form-label">Last name</label><input className="form-input" value={lastName} onChange={(event) => setLastName(event.target.value)} required /></div></div><div className="form-group"><label className="form-label">School email</label><input className="form-input" value={identity.email} disabled /></div><div className="form-group"><label className="form-label">Role</label><input className="form-input" value={identity.staffRole || (identity.role === "admin" ? "Administrator" : "Teacher")} disabled /></div>{message && <p className={message.includes("Unable") ? "auth-error" : "auth-notice"}>{message}</p>}<button className="primary-btn" disabled={!firstName.trim() || !lastName.trim()}>Save profile changes</button></form></section></main>;
}

function LegacyOfflineWorkspace() {
  const site = useSiteSettings();
  const [profiles, setProfiles] = useState<OfflineProfile[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<OfflineProfile | null>(null);
  const [profile, setProfile] = useState<OfflineProfile | null>(null);
  const [identity, setIdentity] = useState<CachedIdentity | null>(null);
  const [admin, setAdmin] = useState<OfflineAdminData>({ users: [], years: [], logs: [], announcements: [] });
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [boards, setBoards] = useState<CachedBoard[]>([]);
  const [posts, setPosts] = useState<CachedPost[]>([]);
  const [savedReplies, setSavedReplies] = useState<CachedReply[]>([]);
  const [operations, setOperations] = useState<OfflineOperation[]>([]);
  const [view, setView] = useState<WorkspaceView>("boards");
  const [adminTab, setAdminTab] = useState<AdminTab>("overview");
  const [selectedBoardId, setSelectedBoardId] = useState("");
  const [selectedPostId, setSelectedPostId] = useState("");
  const [replyText, setReplyText] = useState("");
  const [showBoardComposer, setShowBoardComposer] = useState(false);
  const [showPostComposer, setShowPostComposer] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [newBoardDescription, setNewBoardDescription] = useState("");
  const [newPostTitle, setNewPostTitle] = useState("");
  const [newPostBody, setNewPostBody] = useState("");

  useEffect(() => {
    void listOfflineProfiles().then((items) => {
      setProfiles(items);
      setSelectedProfile(items[0] || null);
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Unable to read local copies."));
  }, []);

  const selectedBoard = boards.find((board) => board.id === selectedBoardId);
  const selectedPosts = useMemo(() => posts.filter((post) => post.boardId === selectedBoardId), [posts, selectedBoardId]);
  const operationFor = (id: string) => operations.find((operation) => operation.id === id);
  const hasAdminCopy = Boolean(admin.users.length || admin.years.length || admin.logs.length || admin.announcements.length);
  const canViewAdmin = identity?.role === "admin" || hasAdminCopy;

  async function loadCopy(user: OfflineProfile) {
    const snapshot = await readCachedWorkspace(user.userId);
    const cached = <T,>(url: string) => snapshot.find((item) => item.url === url)?.value as T | undefined;
    const cachedBoards = cached<{ boards?: CachedBoard[] }>("/api/boards")?.boards || [];
    const cachedPosts = snapshot.flatMap((item) => /^\/api\/boards\/[^/]+\/posts$/.test(item.url) ? ((item.value as { posts?: CachedPost[] }).posts || []) : []);
    const cachedReplies = snapshot.flatMap((item) => /^\/api\/posts\/[^/]+\/chat$/.test(item.url) ? ((item.value as { messages?: CachedReply[] }).messages || []) : []);
    const localIdentity = cached<{ user?: CachedIdentity }>("/api/offline-profile")?.user;
    const queued = await listOfflineOperations(user.userId);
    const localBoards = queued.filter((operation) => operation.url === "/api/boards").map((operation) => ({ id: operation.id, name: String(operation.body.name || "New board"), description: String(operation.body.description || ""), category: String(operation.body.category || "Community"), schoolYearId: String(operation.body.schoolYearId || "current"), initials: initials(String(operation.body.name || "New board")), colour: "mint", owner: user.name, subscribers: 1 }));
    const localPosts = queued.filter((operation) => operation.url.endsWith("/posts")).map((operation) => ({ id: operation.id, boardId: operation.url.split("/")[3], title: String(operation.body.title || "New post"), contentHtml: String(operation.body.contentHtml || ""), searchText: stripHtml(String(operation.body.contentHtml || "")), authorName: user.name, authorId: user.userId, createdAt: new Date(operation.createdAt).toISOString() }));
    setIdentity({ id: user.userId, email: user.email, name: user.name, ...localIdentity });
    setAdmin({ users: cached<{ users?: OfflineAdminData["users"] }>("/api/admin/users")?.users || [], years: cached<{ schoolYears?: OfflineAdminData["years"] }>("/api/school-years")?.schoolYears || [], logs: cached<{ logs?: OfflineAdminData["logs"] }>("/api/admin/audit-logs")?.logs || [], announcements: cached<{ announcements?: OfflineAdminData["announcements"] }>("/api/admin/announcements")?.announcements || [] });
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
    try { await unlockLocalCopy(selectedProfile.userId, pin); setPin(""); await loadCopy(selectedProfile); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to unlock this local copy."); }
  }

  async function createBoard(event: FormEvent) {
    event.preventDefault();
    if (!profile || !newBoardName.trim() || !newBoardDescription.trim()) return;
    const id = crypto.randomUUID();
    try {
      await enqueueOfflineOperation({ id, userId: profile.userId, url: "/api/boards", method: "POST", body: { name: newBoardName.trim(), description: newBoardDescription.trim(), category: "Community", schoolYearId: "current" } });
      setNewBoardName(""); setNewBoardDescription(""); setShowBoardComposer(false);
      await loadCopy(profile); setSelectedBoardId(id); setView("board"); setNotice("Board saved on this device.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to save the board locally."); }
  }

  async function createPost(event: FormEvent) {
    event.preventDefault();
    if (!profile || !selectedBoard || !newPostTitle.trim() || !stripHtml(newPostBody)) return;
    const id = crypto.randomUUID();
    try {
      await enqueueOfflineOperation({ id, userId: profile.userId, url: `/api/boards/${selectedBoard.id}/posts`, method: "POST", body: { title: newPostTitle.trim(), contentHtml: newPostBody, status: "published" } });
      setNewPostTitle(""); setNewPostBody(""); setShowPostComposer(false);
      await loadCopy(profile); setSelectedPostId(id); setNotice("Post saved on this device.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to save the post locally."); }
  }

  async function addReply(event: FormEvent) {
    event.preventDefault();
    const selectedPost = posts.find((post) => post.id === selectedPostId);
    if (!profile || !selectedPost || !replyText.trim()) return;
    const id = crypto.randomUUID();
    try {
      await enqueueOfflineOperation({ id, userId: profile.userId, url: `/api/posts/${selectedPost.id}/chat`, method: "POST", body: { body: replyText.trim() } });
      setReplyText(""); await loadCopy(profile); setNotice("Reply saved on this device.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to save the reply locally."); }
  }

  if (!profile) return <OfflineUnlock profiles={profiles} selectedProfile={selectedProfile} setSelectedProfile={setSelectedProfile} pin={pin} setPin={setPin} error={error} unlock={unlock} />;

  return <div className="app-shell offline-app-shell">
    <aside className="sidebar"><SiteBrand settings={site} /><div className="sidebar-navigation is-open"><p className="nav-label">Workspace</p><OfflineNav active={view === "boards" || view === "board"} icon="boards" label="Message boards" onClick={() => setView("boards")} /><button className="sidebar-create" onClick={() => setShowBoardComposer(true)}><Icon name="plus" size={14} /> Create a board</button><p className="nav-label" style={{ marginTop: 28 }}>Your school</p>{canViewAdmin && <OfflineNav active={view === "admin"} icon="admin" label="Admin console" onClick={() => setView("admin")} />}<OfflineNav icon="settings" label="Profile & sync" onClick={() => { window.location.href = "/profile"; }} /><div className="sidebar-spacer" /><div className="school-switcher"><span className="school-switcher-label">Local copy</span><strong>{identity?.staffRole || (identity?.role === "admin" ? "Administrator" : "Staff member")}</strong></div><div className="user-mini"><span className="avatar teal">{identity?.avatarUrl ? <img src={identity.avatarUrl} alt="" /> : initials(profile.name)}</span><span><span className="user-mini-name">{profile.name}</span><span className="user-mini-role">{profile.email}</span></span></div></div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb"><span>Local copy</span><span style={{ margin: "0 8px", color: "#b3bdbc" }}>/</span><strong>{view === "admin" ? "Admin console" : "Message boards"}</strong></div><div className="top-actions"><span className="status-pill">Saved locally</span></div></header>{(error || notice) && <p className={error ? "auth-error offline-workspace-notice" : "auth-notice offline-workspace-notice"}>{error || notice}</p>}{view === "admin" ? <OfflineAdmin admin={admin} boards={boards} tab={adminTab} setTab={setAdminTab} /> : view === "board" && selectedBoard ? <OfflineBoard board={selectedBoard} posts={selectedPosts} replies={savedReplies} operations={operations} selectedPostId={selectedPostId} setSelectedPostId={setSelectedPostId} replyText={replyText} setReplyText={setReplyText} addReply={addReply} onBack={() => setView("boards")} onNewPost={() => setShowPostComposer(true)} operationFor={operationFor} /> : <OfflineBoardDirectory boards={boards} operationFor={operationFor} openBoard={(id) => { setSelectedBoardId(id); setSelectedPostId(""); setView("board"); }} onNewBoard={() => setShowBoardComposer(true)} />}</main>
    {showBoardComposer && <OfflineBoardComposer name={newBoardName} description={newBoardDescription} setName={setNewBoardName} setDescription={setNewBoardDescription} submit={createBoard} close={() => setShowBoardComposer(false)} />}{showPostComposer && selectedBoard && <OfflinePostComposer title={newPostTitle} body={newPostBody} setTitle={setNewPostTitle} setBody={setNewPostBody} submit={createPost} close={() => setShowPostComposer(false)} />}
  </div>;
}

function OfflineUnlock({ profiles, selectedProfile, setSelectedProfile, pin, setPin, error, unlock }: { profiles: OfflineProfile[]; selectedProfile: OfflineProfile | null; setSelectedProfile: (profile: OfflineProfile | null) => void; pin: string; setPin: (value: string) => void; error: string; unlock: (event: FormEvent) => Promise<void> }) { return <main className="offline-page"><section className="offline-card"><div className="offline-brand-mark" aria-hidden="true"><Icon name="brand" size={24} /></div><p className="eyebrow">Offline workspace</p><h1>Unlock your local copy</h1>{profiles.length ? <form onSubmit={(event) => void unlock(event)}><label className="form-label" htmlFor="offline-profile">Account</label><select className="form-input" id="offline-profile" value={selectedProfile?.userId || ""} onChange={(event) => setSelectedProfile(profiles.find((item) => item.userId === event.target.value) || null)}>{profiles.map((item) => <option key={item.userId} value={item.userId}>{item.email}</option>)}</select><label className="form-label" htmlFor="offline-pin">8-digit PIN</label><input autoFocus className="form-input" id="offline-pin" inputMode="numeric" maxLength={8} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 8))} pattern="\d{8}" type="password" value={pin} required />{error && <p className="auth-error">{error}</p>}<button className="primary-btn" type="submit" disabled={pin.length !== 8}>Unlock</button></form> : <p>No local copy is available on this device. Connect to the internet and sign in to load your workspace.</p>}<a className="panel-link offline-signin-link" href="/login">Sign in when online</a></section></main>; }

function OfflineNav({ active, icon, label, onClick }: { active?: boolean; icon: string; label: string; onClick: () => void }) { return <button className={`nav-link ${active ? "active" : ""}`} onClick={onClick}><span className="nav-icon"><Icon name={icon} size={16} /></span><span className="nav-text">{label}</span></button>; }

function OfflineBoardDirectory({ boards, operationFor, openBoard, onNewBoard }: { boards: CachedBoard[]; operationFor: (id: string) => OfflineOperation | undefined; openBoard: (id: string) => void; onNewBoard: () => void }) { return <section className="page-content board-directory"><div className="page-heading"><div><p className="eyebrow">Your staff workspace</p><h1>Message boards</h1><p>Browse your saved conversations and continue working without a connection.</p></div><button className="primary-btn" onClick={onNewBoard}><Icon name="plus" size={14} /> Create board</button></div><div className="board-directory-grid">{boards.map((board) => <button key={board.id} className="board-directory-card" onClick={() => openBoard(board.id)}><span className={`board-colour ${board.colour || "mint"}`}>{board.initials || initials(board.name)}</span><span className="board-directory-copy"><strong>{board.name}</strong><small>{stripHtml(board.description)}</small><em>{board.subscribers || 0} members</em><SyncBadge operation={operationFor(board.id)} /></span>{board.unread ? <span className="unread-count">{board.unread} new</span> : null}</button>)}{!boards.length && <div className="panel empty-state"><Icon name="boards" size={25} /><h3>No saved boards</h3><p>Sign in and open boards to save them on this device.</p></div>}</div></section>; }

function OfflineBoard({ board, posts, replies, operations, selectedPostId, setSelectedPostId, replyText, setReplyText, addReply, onBack, onNewPost, operationFor }: { board: CachedBoard; posts: CachedPost[]; replies: CachedReply[]; operations: OfflineOperation[]; selectedPostId: string; setSelectedPostId: (id: string) => void; replyText: string; setReplyText: (value: string) => void; addReply: (event: FormEvent) => Promise<void>; onBack: () => void; onNewPost: () => void; operationFor: (id: string) => OfflineOperation | undefined }) {
  const selectedPost = posts.find((post) => post.id === selectedPostId); const repliesForPost = replies.filter((reply) => reply.postId === selectedPostId); const queuedReplies = operations.filter((operation) => operation.url === `/api/posts/${selectedPostId}/chat`);
  return <section className="page-content"><div className="board-page-head"><div className="board-title-wrap"><span className={`board-colour ${board.colour || "mint"}`}>{board.initials || initials(board.name)}</span><div><div className="eyebrow" style={{ marginBottom: 6 }}>{board.category || "Community"}<span style={{ color: "#adb8b6", margin: "0 5px" }}>·</span>{board.subscribers || 0} members</div><h1>{board.name}</h1><p className="board-description">{stripHtml(board.description)}</p></div></div><div className="board-actions"><button onClick={onBack}>Boards</button><button onClick={onNewPost} title="New post" aria-label="New post"><Icon name="plus" size={15} /></button></div></div><div className="board-layout"><div>{posts.map((post) => <article className="post-card" key={post.id}><div className="post-header"><span className="avatar">{initials(post.authorName || "Staff member")}</span><span className="post-author"><span className="post-author-name">{post.authorName || "Staff member"}</span><span className="post-date">{dateLabel(post.publishedAt || post.createdAt)}</span></span><SyncBadge operation={operationFor(post.id)} /></div><h2 className="post-title">{post.title}</h2><p className="post-body">{post.searchText || stripHtml(post.contentHtml)}</p><div className="post-footer"><button onClick={() => setSelectedPostId(post.id)}><Icon name="message" size={13} /> {post.replyCount || 0} replies</button></div>{selectedPost?.id === post.id && <div className="offline-thread"><h3 className="side-heading">Replies</h3>{repliesForPost.map((reply) => <div className="thread-message" key={reply.id}><strong>{reply.authorName || "Staff member"}</strong><span>{reply.body}</span></div>)}{queuedReplies.map((operation) => <div className="thread-message" key={operation.id}><strong>You</strong><span>{String(operation.body.body || "")}</span><SyncBadge operation={operation} /></div>)}<form className="thread-compose" onSubmit={(event) => void addReply(event)}><textarea value={replyText} onChange={(event) => setReplyText(event.target.value)} placeholder="Write a reply…" aria-label="Write a reply" /><button className="primary-btn" disabled={!replyText.trim()} type="submit">Reply</button></form></div>}</article>)}{!posts.length && <div className="panel empty-state"><Icon name="message" size={24} /><h3>No posts saved</h3><p>Start the conversation on this board.</p></div>}</div><div><div className="panel side-panel"><h3 className="side-heading">About this board</h3><div className="detail-line"><Icon name="user" size={13} /> Owner <strong>{board.owner || "Staff owner"}</strong></div><div className="detail-line"><Icon name="clock" size={13} /> Status <strong>{board.locked ? "Locked" : board.archived ? "Archived" : "Active"}</strong></div></div></div></div></section>;
}

function OfflineAdmin({ admin, boards, tab, setTab }: { admin: OfflineAdminData; boards: CachedBoard[]; tab: AdminTab; setTab: (tab: AdminTab) => void }) { return <section className="page-content"><div className="page-heading"><div><p className="eyebrow">Administrator workspace</p><h1>School operations</h1><p>Saved administrative data is available for reference. Administrative changes require sign-in.</p></div></div><div className="year-tabs">{(["overview", "users", "boards", "years", "audit"] as AdminTab[]).map((item) => <button className={`year-tab ${tab === item ? "active" : ""}`} key={item} onClick={() => setTab(item)}>{item === "users" ? `Users · ${admin.users.length}` : item === "boards" ? `Boards · ${boards.length}` : item === "years" ? "School years" : item === "audit" ? "Audit log" : "Overview"}</button>)}</div>{tab === "overview" && <div className="board-directory-grid offline-admin-summary"><div className="panel"><p className="eyebrow">Staff</p><h2>{admin.users.length}</h2><p>Saved staff records</p></div><div className="panel"><p className="eyebrow">Boards</p><h2>{boards.length}</h2><p>Saved message boards</p></div><div className="panel"><p className="eyebrow">Updates</p><h2>{admin.announcements.length}</h2><p>Saved announcements</p></div></div>}{tab === "users" && <OfflineList title="Staff" empty="No staff data was saved on this device." items={admin.users.map((user) => <div className="detail-line" key={user.id}><span><strong>{user.name}</strong><small>{user.email}</small></span><strong>{user.role || user.status || "Staff"}</strong></div>)} />}{tab === "boards" && <OfflineBoardDirectory boards={boards} operationFor={() => undefined} openBoard={() => undefined} onNewBoard={() => undefined} />}{tab === "years" && <OfflineList title="School years" empty="No school-year data was saved on this device." items={admin.years.map((year) => <div className="detail-line" key={year.id}><strong>{year.name}</strong><strong>{year.archived ? "Archived" : "Active"}</strong></div>)} />}{tab === "audit" && <OfflineList title="Recent administrator actions" empty="No audit data was saved on this device." items={admin.logs.map((log) => <div className="detail-line" key={log.id}><span><strong>{log.action || "Administrator action"}</strong><small>{dateLabel(log.createdAt)}</small></span><strong>{log.administratorName || ""}</strong></div>)} />}</section>; }

function OfflineList({ title, empty, items }: { title: string; empty: string; items: React.ReactNode[] }) { return <section className="panel offline-admin-list"><h2 className="panel-title">{title}</h2>{items.length ? items : <p>{empty}</p>}</section>; }

function OfflineBoardComposer({ name, description, setName, setDescription, submit, close }: { name: string; description: string; setName: (value: string) => void; setDescription: (value: string) => void; submit: (event: FormEvent) => Promise<void>; close: () => void }) { return <div className="modal-backdrop"><form className="modal" onSubmit={(event) => void submit(event)}><div className="modal-header"><div><h2>Create a message board</h2><p>Save a board locally and sync it after signing in.</p></div><button className="modal-close" onClick={close} type="button"><Icon name="close" size={18} /></button></div><div className="modal-body"><div className="form-group"><label className="form-label">Board name</label><input className="form-input" value={name} onChange={(event) => setName(event.target.value)} required /></div><div className="form-group"><label className="form-label">Description</label><textarea className="form-input" value={description} onChange={(event) => setDescription(event.target.value)} required /></div></div><div className="modal-footer"><button className="secondary-btn" type="button" onClick={close}>Cancel</button><button className="primary-btn" disabled={!name.trim() || !description.trim()}>Create board</button></div></form></div>; }

function OfflinePostComposer({ title, body, setTitle, setBody, submit, close }: { title: string; body: string; setTitle: (value: string) => void; setBody: (value: string) => void; submit: (event: FormEvent) => Promise<void>; close: () => void }) { return <div className="modal-backdrop"><form className="modal" onSubmit={(event) => void submit(event)}><div className="modal-header"><div><h2>New message</h2><p>Save this message locally and sync it after signing in.</p></div><button className="modal-close" onClick={close} type="button"><Icon name="close" size={18} /></button></div><div className="modal-body"><div className="form-group"><label className="form-label">Title</label><input className="form-input" value={title} onChange={(event) => setTitle(event.target.value)} required /></div><RichEditor initialContent={body} onChange={setBody} /></div><div className="modal-footer"><button className="secondary-btn" type="button" onClick={close}>Cancel</button><button className="primary-btn" disabled={!title.trim() || !stripHtml(body)}>Save message</button></div></form></div>; }
