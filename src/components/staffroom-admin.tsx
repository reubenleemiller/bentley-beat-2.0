"use client";

import { useEffect, useRef, useState } from "react";
import { RichEditor } from "@/components/rich-editor";
import { Icon, Spinner } from "@/components/icons";
import { FullPageLoader } from "@/components/loading";
import { ConfirmModal } from "@/components/confirm-modal";
import {
  SiteBrand,
  applySiteSettings,
  defaultSiteSettings,
  useSiteSettings,
  type SiteSettings,
} from "@/components/site-settings";

type User = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  staffRole?: string;
  role: "teacher" | "admin";
  status: "active" | "inactive" | "pending_verification";
};
type Board = {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  owner: string;
  archived?: boolean;
  subscribers: number;
};
type Year = { id: string; name: string; archived: boolean };
type Log = {
  id: string;
  action: string;
  administratorId?: string;
  affectedUserId?: string;
  resourceId?: string | string[];
  createdAt: string;
};
type Announcement = {
  id: string;
  boardName: string;
  title: string;
  preview: string;
  publishedAt: string;
  expiresAt?: string | null;
};
type Tab = "overview" | "users" | "boards" | "years" | "audit" | "site";
type AdminConsoleProps = {
  offline?: {
    siteSettings: SiteSettings;
    lock: () => void;
    returnWorkspace: () => void;
  };
};

export function AdminConsole({ offline }: AdminConsoleProps = {}) {
  const globalSite = useSiteSettings(offline?.siteSettings, !offline);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(globalSite);
  const [showProfile, setShowProfile] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [years, setYears] = useState<Year[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditNextOffset, setAuditNextOffset] = useState<number | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [announcementHistory, setAnnouncementHistory] = useState<
    Announcement[]
  >([]);
  const [tab, setTab] = useState<Tab>("overview");
  const [message, setMessage] = useState("");
  const [boardName, setBoardName] = useState("");
  const [boardDescription, setBoardDescription] = useState("");
  const [yearName, setYearName] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: "board" | "year";
    id: string;
    label: string;
  } | null>(null);
  const [confirmUserDelete, setConfirmUserDelete] = useState<User | null>(null);
  const [confirmBulkUsers, setConfirmBulkUsers] = useState<User[]>([]);
  const [confirmAnnouncementDelete, setConfirmAnnouncementDelete] = useState<
    string[] | null
  >(null);
  const [confirmClearAudit, setConfirmClearAudit] = useState(false);
  const [auditDigestEnabled, setAuditDigestEnabled] = useState(false);
  const [dirtySections, setDirtySections] = useState<Record<string, boolean>>(
    {},
  );
  const [pendingNavigation, setPendingNavigation] = useState<
    (() => void) | null
  >(null);
  const hasUnsavedChanges = Object.values(dirtySections).some(Boolean);
  function markDirty(section: string) {
    setDirtySections((current) =>
      current[section] ? current : { ...current, [section]: true },
    );
  }
  function navigateAway(action: () => void) {
    if (hasUnsavedChanges) setPendingNavigation(() => action);
    else action();
  }
  function leaveWithoutSaving() {
    const action = pendingNavigation;
    setPendingNavigation(null);
    setDirtySections({});
    action?.();
  }
  useEffect(() => {
    setSiteSettings(globalSite);
  }, [
    globalSite.name,
    globalSite.logoUrl,
    globalSite.bannerHtml,
    globalSite.theme,
  ]);

  async function load() {
    const meResponse = await fetch("/api/auth/me");
    const me = await meResponse.json();
    if (!me.user || me.user.role !== "admin") {
      window.location.href = "/";
      return;
    }
    setUser(me.user);
    const [
      userData,
      boardData,
      yearData,
      logData,
      announcementData,
      auditDigestData,
      siteData,
    ] = await Promise.all([
      fetch("/api/admin/users").then((res) => res.json()),
      fetch("/api/boards").then((res) => res.json()),
      fetch("/api/school-years").then((res) => res.json()),
      fetch("/api/admin/audit-logs").then((res) => res.json()),
      fetch("/api/admin/announcements").then((res) => res.json()),
      fetch("/api/admin/audit-digest").then((res) => res.json()),
      fetch("/api/admin/site-settings").then((res) => res.json()),
    ]);
    setUsers(userData.users || []);
    setBoards(boardData.boards || []);
    setYears(yearData.schoolYears || []);
    setLogs(logData.logs || []);
    setAuditTotal(logData.total ?? (logData.logs || []).length);
    setAuditNextOffset(logData.nextOffset ?? null);
    setAnnouncementHistory(announcementData.announcements || []);
    setAuditDigestEnabled(Boolean(auditDigestData.enabled));
    if (siteData.settings && !offline) setSiteSettings(siteData.settings);
    setDirtySections({});
  }
  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, []);
  async function run(key: string, action: () => Promise<void>) {
    if (offline) {
      setMessage("Administrative changes require an online signed-in session. This is your encrypted local snapshot.");
      return;
    }
    setBusyKey(key);
    try {
      await action();
    } finally {
      setBusyKey("");
    }
  }
  async function updateUser(input: {
    userId: string;
    role?: string;
    status?: string;
  }) {
    await run(`user-${input.userId}`, async () => {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        setMessage((await response.json()).error || "Unable to update user");
        return;
      }
      await load();
      setMessage("User updated");
    });
  }
  async function deleteUser(id: string) {
    const target = users.find((item) => item.id === id);
    if (target) setConfirmUserDelete(target);
  }
  async function performUserDelete() {
    if (!confirmUserDelete) return;
    const target = confirmUserDelete;
    setConfirmUserDelete(null);
    await run(`delete-user-${target.id}`, async () => {
      const response = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: target.id }),
      });
      if (!response.ok) {
        setMessage((await response.json()).error || "Unable to delete user");
        return;
      }
      await load();
      setMessage("Staff account deleted");
    });
  }
  async function performBulkUserDelete() {
    if (!confirmBulkUsers.length) return;
    const ids = confirmBulkUsers.map((item) => item.id);
    setConfirmBulkUsers([]);
    await run("bulk-delete-users", async () => {
      const response = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userIds: ids }),
      });
      if (!response.ok) {
        setMessage(
          (await response.json()).error || "Unable to remove selected users",
        );
        return;
      }
      await load();
      setMessage(`${ids.length} staff account(s) removed`);
    });
  }
  async function updateBoard(id: string, input: Record<string, unknown>) {
    await run(`board-${id}`, async () => {
      const response = await fetch(`/api/boards/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        setMessage((await response.json()).error || "Unable to update board");
        return;
      }
      await load();
      setMessage("Board updated");
    });
  }
  async function deleteBoard(id: string) {
    const board = boards.find((item) => item.id === id);
    if (board) setConfirmDelete({ kind: "board", id, label: board.name });
  }
  async function createBoard(event: React.FormEvent) {
    event.preventDefault();
    await run("create-board", async () => {
      const response = await fetch("/api/boards", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: boardName,
          description: boardDescription,
          category: "Community",
          schoolYearId: years.find((year) => !year.archived)?.id || "current",
        }),
      });
      if (!response.ok) {
        setMessage((await response.json()).error || "Unable to create board");
        return;
      }
      setBoardName("");
      setBoardDescription("");
      await load();
      setMessage("Board created");
    });
  }
  async function updateYear(id: string, archived: boolean) {
    await run(`year-${id}`, async () => {
      const response = await fetch(`/api/school-years/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ archived }),
      });
      if (!response.ok) {
        setMessage(
          (await response.json()).error || "Unable to update school year",
        );
        return;
      }
      await load();
      setMessage(archived ? "School year archived" : "School year restored");
    });
  }
  async function deleteYear(id: string) {
    const year = years.find((item) => item.id === id);
    if (year) setConfirmDelete({ kind: "year", id, label: year.name });
  }
  async function performDelete() {
    if (!confirmDelete) return;
    const { kind, id } = confirmDelete;
    setConfirmDelete(null);
    await run(
      `${kind === "board" ? "delete-board" : "delete-year"}-${id}`,
      async () => {
        const response = await fetch(
          kind === "board" ? `/api/boards/${id}` : `/api/school-years/${id}`,
          { method: "DELETE" },
        );
        if (!response.ok) {
          setMessage(
            (await response.json()).error || `Unable to delete ${kind}`,
          );
          return;
        }
        await load();
        setMessage(`${kind === "board" ? "Board" : "School year"} deleted`);
      },
    );
  }
  async function createYear(event: React.FormEvent) {
    event.preventDefault();
    if (!yearName.trim()) return;
    await run("create-year", async () => {
      const start = new Date(`${yearName.slice(0, 4)}-09-01`);
      const end = new Date(`${Number(yearName.slice(0, 4)) + 1}-06-30`);
      const response = await fetch("/api/school-years", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: yearName,
          startDate: start.toISOString(),
          endDate: end.toISOString(),
        }),
      });
      if (!response.ok) {
        setMessage(
          (await response.json()).error || "Unable to create school year",
        );
        return;
      }
      setYearName("");
      await load();
      setMessage("School year created");
    });
  }
  async function createAnnouncement(input: {
    boardIds: string[];
    title: string;
    contentHtml: string;
  }) {
    await run("announcement", async () => {
      const response = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (response.ok) {
        await load();
        setMessage("Announcement published");
      } else
        setMessage(
          (await response.json()).error || "Unable to publish announcement",
        );
    });
  }
  function requestDeleteAnnouncements(ids: string[]) {
    if (ids.length) setConfirmAnnouncementDelete(ids);
  }
  async function performDeleteAnnouncements() {
    if (!confirmAnnouncementDelete?.length) return;
    const ids = confirmAnnouncementDelete;
    setConfirmAnnouncementDelete(null);
    await run("delete-announcements", async () => {
      const response = await fetch("/api/admin/announcements", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) {
        setMessage(
          (await response.json()).error || "Unable to delete announcements",
        );
        return;
      }
      await load();
      setMessage(
        `${ids.length} announcement${ids.length === 1 ? "" : "s"} deleted`,
      );
    });
  }
  async function fetchAudit(append = false) {
    if (offline) return;
    setAuditLoading(true);
    setAuditError('');
    try {
      const offset = append ? auditNextOffset : 0;
      if (offset === null) return;
      const response = await fetch('/api/admin/audit-logs?offset=' + offset, { cache: 'no-store' });
      if (!response.ok) throw new Error('Unable to load audit events.');
      const data = await response.json();
      setLogs(current => append ? [...current, ...(data.logs || []).filter((log: Log) => !current.some(item => item.id === log.id))] : data.logs || []);
      setAuditTotal(data.total ?? 0);
      setAuditNextOffset(data.nextOffset ?? null);
    } catch {
      setAuditError('Unable to load audit events. Please refresh.');
    } finally {
      setAuditLoading(false);
    }
  }

  useEffect(() => {
    if (tab === 'audit' && !offline) void fetchAudit();
  }, [tab, offline]);

  async function clearAudit() {
    await run("clear-audit", async () => {
      const response = await fetch("/api/admin/audit-logs", {
        method: "DELETE",
      });
      if (!response.ok) {
        setMessage(
          (await response.json()).error || "Unable to clear audit events",
        );
        return;
      }
      setLogs([]);
      setAuditTotal(0);
      setAuditNextOffset(null);
      setConfirmClearAudit(false);
      setMessage("Audit events cleared");
    });
  }
  async function updateAuditDigest(enabled: boolean) {
    await run("audit-digest", async () => {
      const response = await fetch("/api/admin/audit-digest", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      if (!response.ok) {
        setMessage(
          (await response.json()).error || "Unable to update audit digest",
        );
        return;
      }
      setAuditDigestEnabled(enabled);
      setDirtySections({});
      setMessage(
        enabled ? "Daily audit digest enabled" : "Daily audit digest disabled",
      );
    });
  }
  async function updateSiteSettings(input: SiteSettings) {
    await run("site-settings", async () => {
      const response = await fetch("/api/admin/site-settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error || "Unable to update site settings");
        return;
      }
      setSiteSettings(data.settings);
      applySiteSettings(data.settings);
      setDirtySections({});
      setMessage("Site settings saved");
    });
  }
  async function inviteStaff(
    emails: string[],
    role: "teacher" | "admin" = "teacher",
    staffRole = role === "admin" ? "Administrator" : "Teacher",
    boardIds: string[] = [],
  ) {
    let result: { invited?: string[]; skipped?: string[]; failed?: string[] } =
      {};
    await run(role === "admin" ? "admin-invite" : "staff-invite", async () => {
      const response = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emails, role, staffRole, boardIds }),
      });
      result = await response.json();
      if (!response.ok) {
        setMessage("Unable to send invitations");
        return;
      }
      setMessage(
        `${result.invited?.length || 0} ${role === "admin" ? "administrator" : "staff"} invitation(s) sent · ${result.skipped?.length || 0} skipped · ${result.failed?.length || 0} failed`,
      );
    });
    return result;
  }

  if (loading || !user)
    return <FullPageLoader />;
  return (
    <>
      <div className="main-area" style={{ minHeight: "100vh" }}>
        <header className="topbar">
          <div className="breadcrumb admin-breadcrumb">
            <SiteBrand settings={siteSettings} className="admin-top-brand" />
            <span
              className="admin-breadcrumb-separator"
              style={{ margin: "0 8px", color: "#b3bdbc" }}
            >
              /
            </span>
            <span className="admin-breadcrumb-label">Admin console</span>
          </div>
          <div className="top-actions">
            <button
              className="secondary-btn admin-back-button"
              aria-label="Back to workspace"
              title="Back to workspace"
              onClick={() =>
                navigateAway(() => {
                  if (offline) offline.returnWorkspace();
                  else window.location.href = "/";
                })
              }
            >
              <Icon name="arrow" size={13} />
              <span className="admin-back-label">
                Back to {siteSettings.name}
              </span>
            </button>
            <button
              className="top-icon-btn"
              title="Your profile"
              aria-label="Your profile"
              onClick={() => setShowProfile((current) => !current)}
            >
              <span
                className="avatar teal"
                style={{ width: 26, height: 26, fontSize: 9 }}
              >
                {user?.avatarUrl ? (
                  <img src={user.avatarUrl} alt="" />
                ) : user ? (
                  user.name.slice(0, 2).toUpperCase()
                ) : (
                  ""
                )}
              </span>
            </button>
          </div>
          {showProfile && user && (
            <AdminProfileMenu
              user={user}
              close={() => setShowProfile(false)}
              navigate={navigateAway}
              offline={offline}
            />
          )}
        </header>
        <section
          className="page-content"
          onChangeCapture={() => markDirty("admin-form")}
          onInputCapture={() => markDirty("admin-form")}
        >
          <div className="page-heading">
            <div>
              <p className="eyebrow">Administrator workspace</p>
              <h1>School operations</h1>
              <p>
                Manage staff access, boards, school years, announcements, and
                the audit trail.
              </p>
            </div>
          </div>
          <div className="year-tabs" style={{ overflowX: "auto" }}>
            {(
              ["overview", "users", "boards", "years", "audit", "site"] as Tab[]
            ).map((item) => (
              <button
                key={item}
                className={`year-tab ${tab === item ? "active" : ""}`}
                onClick={() => navigateAway(() => setTab(item))}
              >
                {item === "overview"
                  ? "Overview"
                  : item === "users"
                    ? `Users · ${users.length}`
                    : item === "boards"
                      ? `Boards · ${boards.length}`
                      : item === "years"
                        ? "School years"
                        : item === "audit"
                          ? "Audit log"
                          : "Site settings"}
              </button>
            ))}
          </div>
          {message && (
            <div className="status-pill" style={{ marginBottom: 15 }}>
              {message}
            </div>
          )}
          {tab === "overview" && (
            <Overview
              navigateToTab={(nextTab) =>
                navigateAway(() => setTab(nextTab))
              }
              users={users}
              boards={boards}
              years={years}
              logs={logs}
              announcements={announcementHistory}
              createAnnouncement={createAnnouncement}
              requestDeleteAnnouncements={requestDeleteAnnouncements}
              busy={
                busyKey === "announcement" || busyKey === "delete-announcements"
              }
            />
          )}
          {tab === "site" && (
            <SiteSettingsForm
              settings={siteSettings}
              save={updateSiteSettings}
              busy={busyKey === "site-settings"}
            />
          )}
          {tab === "users" && (
            <UserManagement
              users={users}
              boards={boards}
              updateUser={updateUser}
              deleteUser={deleteUser}
              inviteStaff={inviteStaff}
              bulkRemove={(ids) =>
                setConfirmBulkUsers(
                  users.filter((item) => ids.includes(item.id)),
                )
              }
              currentUserId={user.id}
              busyKey={busyKey}
            />
          )}
          {tab === "boards" && (
            <BoardManagement
              boards={boards}
              users={users}
              updateBoard={updateBoard}
              createBoard={createBoard}
              boardName={boardName}
              setBoardName={setBoardName}
              boardDescription={boardDescription}
              setBoardDescription={setBoardDescription}
              busyKey={busyKey}
              deleteBoard={deleteBoard}
            />
          )}
          {tab === "years" && (
            <YearManagement
              years={years}
              yearName={yearName}
              setYearName={setYearName}
              createYear={createYear}
              updateYear={updateYear}
              deleteYear={deleteYear}
              busyKey={busyKey}
            />
          )}
          {tab === "audit" && (
            <Audit
              logs={logs}
              total={auditTotal}
              hasMore={auditNextOffset !== null}
              loading={auditLoading}
              error={auditError}
              refresh={() => void fetchAudit()}
              loadMore={() => void fetchAudit(true)}
              clearAudit={() => setConfirmClearAudit(true)}
              busy={busyKey === "clear-audit"}
              auditDigestEnabled={auditDigestEnabled}
              updateAuditDigest={(enabled) => void updateAuditDigest(enabled)}
              auditDigestBusy={busyKey === "audit-digest"}
            />
          )}
        </section>
      </div>
      {confirmDelete && (
        <ConfirmModal
          title={`Delete ${confirmDelete.kind === "board" ? "message board" : "school year"}?`}
          message={
            confirmDelete.kind === "board"
              ? "This will hide the board and its posts from the workspace."
              : "Only an empty school year can be deleted."
          }
          busy={busyKey.startsWith("delete-")}
          onConfirm={() => void performDelete()}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
      {confirmUserDelete && (
        <ConfirmModal
          title="Delete this staff account?"
          message={`This permanently removes ${confirmUserDelete.name}'s account and personal notification data. Their authored posts and audit history are retained.`}
          confirmLabel="Delete account"
          busy={busyKey === `delete-user-${confirmUserDelete.id}`}
          onConfirm={() => void performUserDelete()}
          onCancel={() => setConfirmUserDelete(null)}
        />
      )}
      {confirmBulkUsers.length > 0 && (
        <ConfirmModal
          title={`Remove ${confirmBulkUsers.length} staff account${confirmBulkUsers.length === 1 ? "" : "s"}?`}
          message="This permanently removes the selected accounts and their personal notification data. Authored posts and audit history are retained."
          confirmLabel="Remove accounts"
          busy={busyKey === "bulk-delete-users"}
          onConfirm={() => void performBulkUserDelete()}
          onCancel={() => setConfirmBulkUsers([])}
        />
      )}
      {confirmAnnouncementDelete && (
        <ConfirmModal
          title={`Delete ${confirmAnnouncementDelete.length === 1 ? "this announcement" : `${confirmAnnouncementDelete.length} announcements`}?`}
          message="This removes the selected announcement(s) from the staff workspace and keeps the deletion in the audit trail."
          confirmLabel={
            confirmAnnouncementDelete.length === 1
              ? "Delete announcement"
              : "Delete announcements"
          }
          busy={busyKey === "delete-announcements"}
          onConfirm={() => void performDeleteAnnouncements()}
          onCancel={() => setConfirmAnnouncementDelete(null)}
        />
      )}
      {confirmClearAudit && (
        <ConfirmModal
          title="Are you sure?"
          message="This will permanently clear all audit events from the administrator console."
          confirmLabel="Clear audit events"
          busy={busyKey === "clear-audit"}
          onConfirm={() => void clearAudit()}
          onCancel={() => setConfirmClearAudit(false)}
        />
      )}
      {pendingNavigation && (
        <ConfirmModal
          title="Are you sure?"
          message="Save settings before leaving? You have unsaved changes."
          confirmLabel="Leave without saving"
          onConfirm={leaveWithoutSaving}
          onCancel={() => setPendingNavigation(null)}
        />
      )}
    </>
  );
}

function AdminProfileMenu({
  user,
  close,
  navigate,
  offline,
}: {
  user: User;
  close: () => void;
  navigate: (action: () => void) => void;
  offline?: AdminConsoleProps["offline"];
}) {
  async function logout() {
    if (offline) {
      offline.lock();
      return;
    }
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }
  return (
    <div className="profile-menu">
      <div className="profile-menu-user">
        <span className="avatar teal">
          {user.avatarUrl ? (
            <img src={user.avatarUrl} alt="" />
          ) : (
            user.name.slice(0, 2).toUpperCase()
          )}
        </span>
        <span>
          <strong>{user.name}</strong>
          <small>{user.email}</small>
        </span>
      </div>
      <button
        onClick={() =>
          navigate(() => {
            if (offline) offline.returnWorkspace();
            else window.location.href = "/profile";
          })
        }
      >
        <Icon name="user" size={14} /> Profile
      </button>
      <button
        onClick={() =>
          navigate(() => {
            if (offline) offline.returnWorkspace();
            else window.location.href = "/";
          })
        }
      >
        <Icon name="home" size={14} /> Back to workspace
      </button>
      <button onClick={() => navigate(() => void logout())}>
        <Icon name="signout" size={14} /> Sign out
      </button>
      <button className="profile-menu-dismiss" onClick={close}>
        Close
      </button>
    </div>
  );
}
function InviteForm({
  inviteStaff,
  busy,
  boards,
}: {
  inviteStaff: (
    emails: string[],
    role: "teacher" | "admin",
    staffRole?: string,
    boardIds?: string[],
  ) => Promise<unknown>;
  busy: boolean;
  boards: Board[];
}) {
  const [emails, setEmails] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [role, setRole] = useState<"teacher" | "admin">("teacher");
  const [staffRole, setStaffRole] = useState("Teacher");
  const [boardIds, setBoardIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  function addEmails(values: string[]) {
    const clean = values
      .map((value) => value.trim().toLowerCase())
      .filter((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));
    setEmails((current) => [...new Set([...current, ...clean])]);
  }
  function addDraft() {
    if (!draft.trim()) return;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.trim())) {
      addEmails([draft]);
      setDraft("");
      setError("");
    } else setError("Enter a valid email address.");
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    addDraft();
    const values =
      draft.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.trim())
        ? [...emails, draft.trim().toLowerCase()]
        : emails;
    if (!values.length) return;
    const result = (await inviteStaff(
      [...new Set(values)],
      role,
      staffRole.trim() || (role === "admin" ? "Administrator" : "Teacher"),
      boardIds,
    )) as {
      invited?: string[];
    };
    if (result.invited?.length) {
      setEmails((current) =>
        current.filter((email) => !result.invited?.includes(email)),
      );
      setDraft("");
    }
  }
  async function importCsv(file: File) {
    addEmails(
      (await file.text()).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ||
        [],
    );
  }
  function toggleBoard(id: string) {
    setBoardIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }
  function downloadTemplate() {
    const blob = new Blob(["email\nperson@school.org\n"], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "staff-invitation-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <form
      className="admin-invite-form"
      onSubmit={(event) => void submit(event)}
    >
      <div>
        <div className="panel-title">Invite accounts</div>
        <div className="panel-subtitle">
          Bulk invite staff or administrators. Administrator invitations include
          a randomly generated temporary password and one-time sign-in link.
        </div>
      </div>
      <div className="invite-chip-input">
        <select
          className="form-input"
          aria-label="Account role"
          value={role}
          onChange={(event) => {
            const next = event.target.value as "teacher" | "admin";
            setRole(next);
            setStaffRole(next === "admin" ? "Administrator" : "Teacher");
          }}
        >
          <option value="teacher">Staff member</option>
          <option value="admin">Administrator</option>
        </select>
        <input
          className="form-input"
          value={staffRole}
          maxLength={60}
          onChange={(event) => setStaffRole(event.target.value)}
          placeholder="Display role, e.g. Educational Assistant"
          aria-label="Display role"
        />
        <div className="invite-board-assignments">
          <span>Automatically add invitees to message boards</span>
          <div>
            {boards
              .filter((board) => !board.archived)
              .map((board) => (
                <label key={board.id}>
                  <input
                    type="checkbox"
                    checked={boardIds.includes(board.id)}
                    onChange={() => toggleBoard(board.id)}
                  />{" "}
                  {board.name}
                </label>
              ))}
          </div>
        </div>
        <div className="invite-chips">
          {emails.map((email) => (
            <span className="email-chip" key={email}>
              {email}
              <button
                type="button"
                aria-label={`Remove ${email}`}
                onClick={() =>
                  setEmails((current) =>
                    current.filter((item) => item !== email),
                  )
                }
              >
                <Icon name="close" size={14} />
              </button>
            </span>
          ))}
          <input
            value={draft}
            onChange={(event) => {
              const parts = event.target.value.split(/[,;\n]/);
              if (parts.length > 1) {
                addEmails(parts.slice(0, -1));
                setDraft(parts.at(-1) || "");
              } else setDraft(event.target.value);
              setError("");
            }}
            onKeyDown={(event) => {
              if (
                event.key === "Tab" ||
                event.key === "," ||
                event.key === "Enter"
              ) {
                event.preventDefault();
                addDraft();
              } else if (event.key === "Backspace" && !draft && emails.length) {
                event.preventDefault();
                setEmails((current) => current.slice(0, -1));
              }
            }}
            onBlur={addDraft}
            placeholder={
              emails.length ? "Add another email" : "person@school.org"
            }
          />
        </div>
        {error && <small className="invite-error">{error}</small>}
      </div>
      <div className="invite-actions">
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importCsv(file);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          className="secondary-btn"
          onClick={downloadTemplate}
        >
          Download CSV template
        </button>
        <button
          type="button"
          className="secondary-btn"
          onClick={() => fileRef.current?.click()}
        >
          Import CSV
        </button>
        <BusyButton
          className="primary-btn"
          type="submit"
          busy={busy}
          disabled={!emails.length && !draft.trim()}
        >
          <Icon name="send" size={13} /> Send invitations
        </BusyButton>
      </div>
    </form>
  );
}
function SiteSettingsForm({
  settings,
  save,
  busy,
}: {
  settings: SiteSettings;
  save: (settings: SiteSettings) => Promise<void>;
  busy: boolean;
}) {
  const presets: Record<string, SiteSettings["colors"]> = {
    mint: {
      ink: "#19252c",
      muted: "#718087",
      paper: "#fbfcfa",
      surface: "#ffffff",
      navy: "#18353d",
      teal: "#238985",
      coral: "#e77c61",
      gold: "#f3b665",
    },
    ocean: {
      ink: "#19252c",
      muted: "#637985",
      paper: "#f7fbfd",
      surface: "#ffffff",
      navy: "#153b54",
      teal: "#1976a8",
      coral: "#e06f5d",
      gold: "#e8b45f",
    },
    sunset: {
      ink: "#33252a",
      muted: "#806b6e",
      paper: "#fffaf8",
      surface: "#ffffff",
      navy: "#4b2930",
      teal: "#a05245",
      coral: "#df7057",
      gold: "#d9a44d",
    },
    lavender: {
      ink: "#282638",
      muted: "#756f85",
      paper: "#fbfaff",
      surface: "#ffffff",
      navy: "#332d4f",
      teal: "#7564a8",
      coral: "#d7778b",
      gold: "#d3aa5b",
    },
  };
  const [name, setName] = useState(settings.name);
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl);
  const [bannerHtml, setBannerHtml] = useState(settings.bannerHtml || "");
  const [theme, setTheme] = useState(settings.theme);
  const [colors, setColors] = useState(
    settings.theme === "custom"
      ? settings.colors
      : presets[settings.theme] || defaultSiteSettings.colors,
  );
  const colorFields: Array<[keyof SiteSettings["colors"], string]> = [
    ["navy", "Navigation and headings"],
    ["teal", "Accent"],
    ["coral", "Primary buttons"],
    ["gold", "Highlights"],
    ["ink", "Body text"],
    ["muted", "Muted text"],
    ["paper", "Page background"],
    ["surface", "Card background"],
  ];
  useEffect(() => {
    setName(settings.name);
    setLogoUrl(settings.logoUrl);
    setBannerHtml(settings.bannerHtml || "");
    setTheme(settings.theme);
    setColors(
      settings.theme === "custom"
        ? settings.colors
        : presets[settings.theme] || defaultSiteSettings.colors,
    );
  }, [settings]);
  function preview(next: Partial<SiteSettings>) {
    applySiteSettings({ ...settings, ...next, colors: next.colors || colors });
  }
  return (
    <form
      className="panel site-settings-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save({
          name: name.trim(),
          logoUrl: logoUrl.trim(),
          bannerHtml,
          theme,
          colors,
        });
      }}
    >
      <div className="panel-header">
        <div>
          <div className="panel-title">Site branding and theme</div>
          <div className="panel-subtitle">
            Customize the name, logo, banner, and every core interface color.
          </div>
        </div>
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="site-name">
          Site name
        </label>
        <input
          id="site-name"
          className="form-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="site-logo">
          Logo URL
        </label>
        <input
          id="site-logo"
          className="form-input"
          value={logoUrl}
          onChange={(event) => setLogoUrl(event.target.value)}
          placeholder="https://… or /logo.png"
        />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="site-theme">
          Starting palette
        </label>
        <select
          id="site-theme"
          className="form-input"
          value={theme}
          onChange={(event) => {
            const value = event.target.value as SiteSettings["theme"];
            const nextColors =
              value === "custom" ? colors : presets[value] || colors;
            setTheme(value);
            setColors(nextColors);
            preview({ theme: value, colors: nextColors });
          }}
        >
          <option value="mint">Mint</option>
          <option value="ocean">Ocean</option>
          <option value="sunset">Sunset</option>
          <option value="lavender">Lavender</option>
          <option value="custom">Custom colors</option>
        </select>
      </div>
      <div className="site-color-grid">
        {colorFields.map(([key, label]) => (
          <label className="site-color-field" key={key}>
            <span>{label}</span>
            <input
              type="color"
              value={colors[key]}
              onChange={(event) => {
                const nextColors = { ...colors, [key]: event.target.value };
                setColors(nextColors);
                setTheme("custom");
                preview({ theme: "custom", colors: nextColors });
              }}
            />
          </label>
        ))}
      </div>
      <div className="form-group">
        <label className="form-label">Workspace banner</label>
        <RichEditor
          initialContent={bannerHtml || "<p></p>"}
          onChange={setBannerHtml}
        />
      </div>
      <BusyButton
        className="primary-btn"
        type="submit"
        busy={busy}
        disabled={!name.trim()}
      >
        <Icon name="save" size={13} /> Save site settings
      </BusyButton>
    </form>
  );
}
function BusyButton({
  busy,
  className = "secondary-btn",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button
      {...props}
      className={`${className} ${busy ? "button-loading" : ""}`}
      disabled={busy || props.disabled}
    >
      <span className="button-label">{children}</span>
      {busy && <Spinner />}
    </button>
  );
}
function Overview({
  navigateToTab,
  users,
  boards,
  years,
  logs,
  announcements,
  createAnnouncement,
  requestDeleteAnnouncements,
  busy,
}: {
  navigateToTab: (tab: Tab) => void;
  users: User[];
  boards: Board[];
  years: Year[];
  logs: Log[];
  announcements: Announcement[];
  createAnnouncement: (input: {
    boardIds: string[];
    title: string;
    contentHtml: string;
  }) => Promise<void>;
  requestDeleteAnnouncements: (ids: string[]) => void;
  busy: boolean;
}) {
  const [selectedBoards, setSelectedBoards] = useState<string[]>([]);
  const [selectedAnnouncements, setSelectedAnnouncements] = useState<string[]>(
    [],
  );
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("<p></p>");
  useEffect(() => {
    setSelectedAnnouncements((current) =>
      current.filter((id) =>
        announcements.some((announcement) => announcement.id === id),
      ),
    );
  }, [announcements]);
  function toggleAnnouncement(id: string) {
    setSelectedAnnouncements((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }
  function toggleAllAnnouncements() {
    setSelectedAnnouncements(
      selectedAnnouncements.length === announcements.length
        ? []
        : announcements.map((announcement) => announcement.id),
    );
  }
  return (
    <>
      <div className="stats-grid">
        <button
          type="button"
          className="stat-card stat-card-button"
          onClick={() => navigateToTab("users")}
        >
          <span className="stat-label">Active staff</span>
          <div className="stat-value">
            {users.filter((user) => user.status === "active").length}
          </div>
        </button>
        <button
          type="button"
          className="stat-card stat-card-button"
          onClick={() => navigateToTab("boards")}
        >
          <span className="stat-label">Message boards</span>
          <div className="stat-value">{boards.length}</div>
        </button>
        <button
          type="button"
          className="stat-card stat-card-button"
          onClick={() => navigateToTab("years")}
        >
          <span className="stat-label">Active school years</span>
          <div className="stat-value">
            {years.filter((year) => !year.archived).length}
          </div>
        </button>
        <button
          type="button"
          className="stat-card stat-card-button"
          onClick={() => navigateToTab("audit")}
        >
          <span className="stat-label">Audit events</span>
          <div className="stat-value">{logs.length}</div>
        </button>
      </div>
      <form
        className="panel"
        style={{ padding: 20, marginTop: 18 }}
        onSubmit={async (event) => {
          event.preventDefault();
          if (
            !selectedBoards.length ||
            !title.trim() ||
            !content.replace(/<[^>]*>/g, "").trim()
          )
            return;
          await createAnnouncement({
            boardIds: selectedBoards,
            title,
            contentHtml: content,
          });
          setTitle("");
          setContent("<p></p>");
        }}
      >
        <h3 className="side-heading">Publish school-wide announcement</h3>
        <p className="panel-subtitle" style={{ marginBottom: 14 }}>
          Pin an important message to selected active boards.
        </p>
        <div className="form-group">
          <label className="form-label" htmlFor="announcement-title">
            Title
          </label>
          <input
            className="form-input"
            id="announcement-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
          />
        </div>
        <div className="form-group">
          <label className="form-label">Message</label>
          <RichEditor
            key={content === "<p></p>" ? "empty" : "filled"}
            initialContent={content}
            onChange={setContent}
          />
        </div>
        <div className="form-group">
          <span className="form-label">Publish to boards</span>
          {boards.length ? (
            boards.map((board) => (
              <label
                key={board.id}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 7,
                  margin: "0 14px 8px 0",
                  color: "var(--muted)",
                  fontSize: 11,
                }}
              >
                <input
                  type="checkbox"
                  checked={selectedBoards.includes(board.id)}
                  onChange={(event) =>
                    setSelectedBoards((current) =>
                      event.target.checked
                        ? [...current, board.id]
                        : current.filter((id) => id !== board.id),
                    )
                  }
                />
                {board.name}
              </label>
            ))
          ) : (
            <span className="panel-subtitle">Create a board first.</span>
          )}
        </div>
        <BusyButton
          className="primary-btn"
          type="submit"
          busy={busy}
          disabled={
            !boards.length ||
            !title.trim() ||
            !content.replace(/<[^>]*>/g, "").trim()
          }
        >
          <Icon name="pin" size={13} /> Publish announcement
        </BusyButton>
      </form>
      <div className="panel announcement-history" style={{ marginTop: 18 }}>
        <div className="panel-header">
          <div>
            <div className="panel-title">Announcement history</div>
            <div className="panel-subtitle">
              Previously published school-wide announcements.
            </div>
          </div>
          <div className="announcement-history-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={toggleAllAnnouncements}
              disabled={!announcements.length}
            >
              {selectedAnnouncements.length === announcements.length &&
              announcements.length
                ? "Clear selection"
                : "Select all"}
            </button>
            <BusyButton
              type="button"
              className="secondary-btn danger-action"
              busy={busy}
              disabled={!selectedAnnouncements.length}
              onClick={() => requestDeleteAnnouncements(selectedAnnouncements)}
            >
              Delete selected
              {selectedAnnouncements.length
                ? ` · ${selectedAnnouncements.length}`
                : ""}
            </BusyButton>
          </div>
        </div>
        {announcements.length ? (
          announcements.map((announcement) => (
            <div
              className={`announcement-history-item ${selectedAnnouncements.includes(announcement.id) ? "row-selected" : ""}`}
              key={announcement.id}
            >
              <input
                type="checkbox"
                aria-label={`Select ${announcement.title}`}
                checked={selectedAnnouncements.includes(announcement.id)}
                onChange={() => toggleAnnouncement(announcement.id)}
                disabled={busy}
              />
              <div>
                <strong>{announcement.title}</strong>
                <small>
                  {announcement.boardName} ·{" "}
                  {new Date(announcement.publishedAt).toLocaleString()}
                </small>
                <p>{announcement.preview}</p>
              </div>
              <div className="announcement-history-item-actions">
                <span className="status-pill">Published</span>
                <BusyButton
                  type="button"
                  className="secondary-btn danger-action"
                  busy={busy}
                  onClick={() => requestDeleteAnnouncements([announcement.id])}
                >
                  Delete
                </BusyButton>
              </div>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <Icon name="archive" size={22} />
            <h3>No past announcements</h3>
            <p>Published announcements will appear here.</p>
          </div>
        )}
      </div>
    </>
  );
}
function UserManagement({
  users,
  boards,
  updateUser,
  deleteUser,
  inviteStaff,
  bulkRemove,
  currentUserId,
  busyKey,
}: {
  users: User[];
  boards: Board[];
  updateUser: (input: {
    userId: string;
    role?: string;
    status?: string;
    staffRole?: string;
  }) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  inviteStaff: (emails: string[]) => Promise<unknown>;
  bulkRemove: (ids: string[]) => void;
  currentUserId: string;
  busyKey: string;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const selectable = users.filter(
    (user) =>
      user.id !== currentUserId &&
      (user.role !== "admin" ||
        users.filter(
          (item) => item.role === "admin" && item.status === "active",
        ).length > 1),
  );
  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }
  function toggleAll() {
    setSelected(
      selected.length === selectable.length
        ? []
        : selectable.map((user) => user.id),
    );
  }
  return (
    <div className="panel">
      <InviteForm
        inviteStaff={inviteStaff}
        boards={boards}
        busy={busyKey === "staff-invite" || busyKey === "admin-invite"}
      />
      <div className="panel-header">
        <div>
          <div className="panel-title">Staff accounts</div>
          <div className="panel-subtitle">
            Role and account status changes are audited.
          </div>
        </div>
        <div className="user-bulk-actions">
          <button type="button" className="secondary-btn" onClick={toggleAll}>
            {selected.length === selectable.length && selectable.length
              ? "Clear selection"
              : "Select all"}
          </button>
          <BusyButton
            className="secondary-btn danger-action"
            busy={busyKey === "bulk-delete-users"}
            disabled={!selected.length}
            onClick={() => bulkRemove(selected)}
          >
            Bulk remove{selected.length ? ` · ${selected.length}` : ""}
          </BusyButton>
        </div>
      </div>
      {users.length ? (
        users.map((user) => (
          <div
            className={`board-row ${selected.includes(user.id) ? "row-selected" : ""}`}
            key={user.id}
          >
            <input
              type="checkbox"
              aria-label={`Select ${user.name}`}
              checked={selected.includes(user.id)}
              disabled={
                !selectable.some((item) => item.id === user.id) ||
                busyKey === "bulk-delete-users"
              }
              onChange={() => toggle(user.id)}
            />
            <span className="avatar teal">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" />
              ) : (
                user.name.slice(0, 2).toUpperCase()
              )}
            </span>
            <span className="board-row-copy">
              <span className="board-row-title">{user.name}</span>
              <span className="board-row-meta">{user.email}</span>
            </span>
            <select
              className="form-input"
              style={{ width: 120, padding: 7 }}
              value={user.role}
              disabled={
                busyKey === `user-${user.id}` ||
                busyKey === `delete-user-${user.id}`
              }
              onChange={(event) =>
                void updateUser({ userId: user.id, role: event.target.value })
              }
            >
              <option value="teacher">Teacher</option>
              <option value="admin">Admin</option>
            </select>
            <input
              className="form-input staff-role-input"
              defaultValue={
                user.staffRole ||
                (user.role === "admin" ? "Administrator" : "Teacher")
              }
              aria-label={`Display role for ${user.name}`}
              disabled={busyKey === `user-${user.id}`}
              onBlur={(event) => {
                const staffRole = event.target.value.trim();
                if (
                  staffRole &&
                  staffRole !==
                    (user.staffRole ||
                      (user.role === "admin" ? "Administrator" : "Teacher"))
                )
                  void updateUser({ userId: user.id, staffRole });
              }}
            />
            <select
              className="form-input"
              style={{ width: 145, padding: 7 }}
              value={user.status}
              disabled={
                busyKey === `user-${user.id}` ||
                busyKey === `delete-user-${user.id}`
              }
              onChange={(event) =>
                void updateUser({ userId: user.id, status: event.target.value })
              }
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="pending_verification">Pending</option>
            </select>
            <BusyButton
              className="secondary-btn danger-action"
              busy={busyKey === `delete-user-${user.id}`}
              onClick={() => void deleteUser(user.id)}
            >
              Delete
            </BusyButton>
            {busyKey === `user-${user.id}` && <Spinner />}
          </div>
        ))
      ) : (
        <div className="empty-state">
          <h3>No staff accounts yet</h3>
          <p>Verified staff registrations will appear here.</p>
        </div>
      )}
    </div>
  );
}
function BoardManagement({
  boards,
  users,
  updateBoard,
  createBoard,
  boardName,
  setBoardName,
  boardDescription,
  setBoardDescription,
  busyKey,
  deleteBoard,
}: {
  boards: Board[];
  users: User[];
  updateBoard: (id: string, input: Record<string, unknown>) => Promise<void>;
  createBoard: (event: React.FormEvent) => Promise<void>;
  boardName: string;
  setBoardName: (value: string) => void;
  boardDescription: string;
  setBoardDescription: (value: string) => void;
  busyKey: string;
  deleteBoard: (id: string) => Promise<void>;
}) {
  return (
    <div className="dashboard-grid">
      <div className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">All message boards</div>
            <div className="panel-subtitle">
              Administrators can edit, archive, and transfer ownership.
            </div>
          </div>
        </div>
        {boards.length ? (
          boards.map((board) => (
            <div className="board-row" key={board.id}>
              <span className="board-row-copy">
                <span className="board-row-title">{board.name}</span>
                <span className="board-row-meta">
                  {board.subscribers} subscribers · {board.owner}
                </span>
              </span>
              <select
                className="form-input"
                style={{ width: 150, padding: 7 }}
                defaultValue={board.ownerId}
                disabled={busyKey === `board-${board.id}`}
                onChange={(event) =>
                  void updateBoard(board.id, { ownerId: event.target.value })
                }
              >
                {users
                  .filter((user) => user.status === "active")
                  .map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}
                    </option>
                  ))}
              </select>
              <BusyButton
                busy={busyKey === `board-${board.id}`}
                onClick={() =>
                  void updateBoard(board.id, { archived: !board.archived })
                }
              >
                {board.archived ? "Restore" : "Archive"}
              </BusyButton>
              <BusyButton
                className="secondary-btn danger-action"
                busy={busyKey === `delete-board-${board.id}`}
                onClick={() => void deleteBoard(board.id)}
              >
                Delete
              </BusyButton>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <h3>No boards yet</h3>
            <p>Create the first board for your staff community.</p>
          </div>
        )}
      </div>
      <form className="panel" style={{ padding: 20 }} onSubmit={createBoard}>
        <h3 className="side-heading">Create a board</h3>
        <div className="form-group">
          <label className="form-label" htmlFor="admin-board-name">
            Name
          </label>
          <input
            className="form-input"
            id="admin-board-name"
            value={boardName}
            onChange={(event) => setBoardName(event.target.value)}
            required
          />
        </div>
        <div className="form-group">
          <label className="form-label">Description</label>
          <RichEditor
            initialContent={boardDescription || "<p></p>"}
            onChange={setBoardDescription}
          />
        </div>
        <BusyButton
          className="primary-btn"
          type="submit"
          busy={busyKey === "create-board"}
          disabled={
            !boardName.trim() ||
            !boardDescription.replace(/<[^>]*>/g, "").trim()
          }
        >
          <Icon name="plus" size={13} /> Create board
        </BusyButton>
      </form>
    </div>
  );
}
function YearManagement({
  years,
  yearName,
  setYearName,
  createYear,
  updateYear,
  deleteYear,
  busyKey,
}: {
  years: Year[];
  yearName: string;
  setYearName: (value: string) => void;
  createYear: (event: React.FormEvent) => Promise<void>;
  updateYear: (id: string, archived: boolean) => Promise<void>;
  deleteYear: (id: string) => Promise<void>;
  busyKey: string;
}) {
  return (
    <div className="dashboard-grid">
      <div className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">School years</div>
            <div className="panel-subtitle">
              Archive historical content or delete empty years.
            </div>
          </div>
        </div>
        {years.length ? (
          years.map((year) => (
            <div className="board-row" key={year.id}>
              <span className="board-row-copy">
                <span className="board-row-title">{year.name}</span>
                <span className="board-row-meta">
                  {year.archived ? "Archived" : "Active"}
                </span>
              </span>
              <BusyButton
                busy={busyKey === `year-${year.id}`}
                onClick={() => void updateYear(year.id, !year.archived)}
              >
                {year.archived ? "Restore" : "Archive"}
              </BusyButton>
              <BusyButton
                className="secondary-btn danger-action"
                busy={busyKey === `delete-year-${year.id}`}
                onClick={() => void deleteYear(year.id)}
              >
                Delete
              </BusyButton>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <h3>No school years configured</h3>
            <p>Create one to organize boards.</p>
          </div>
        )}
      </div>
      <form className="panel" style={{ padding: 20 }} onSubmit={createYear}>
        <h3 className="side-heading">Create school year</h3>
        <label className="form-label" htmlFor="year-name">
          Label
        </label>
        <input
          className="form-input"
          id="year-name"
          value={yearName}
          onChange={(event) => setYearName(event.target.value)}
          placeholder="2025–2026"
          required
        />
        <BusyButton
          className="primary-btn"
          style={{ marginTop: 14 }}
          type="submit"
          busy={busyKey === "create-year"}
        >
          <Icon name="plus" size={13} /> Add school year
        </BusyButton>
      </form>
    </div>
  );
}
function Audit({
  logs,
  total,
  hasMore,
  loading,
  error,
  refresh,
  loadMore,
  clearAudit,
  busy,
  auditDigestEnabled,
  updateAuditDigest,
  auditDigestBusy,
}: {
  logs: Log[];
  total: number;
  hasMore: boolean;
  loading: boolean;
  error: string;
  refresh: () => void;
  loadMore: () => void;
  clearAudit: () => void;
  busy: boolean;
  auditDigestEnabled: boolean;
  updateAuditDigest: (enabled: boolean) => void;
  auditDigestBusy: boolean;
}) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <div className="panel-title">Audit log</div>
          <div className="panel-subtitle">Showing {logs.length} of {total} recorded actions.</div>
        </div>
        <div className="audit-actions">
          <button type="button" className="secondary-btn" disabled={loading} onClick={refresh}>Refresh</button>
          <label className="audit-digest-toggle">
            <input
              type="checkbox"
              checked={auditDigestEnabled}
              disabled={auditDigestBusy}
              onChange={(event) => updateAuditDigest(event.target.checked)}
            />{" "}
            Daily email digest
          </label>
          <BusyButton
            className="secondary-btn danger-action"
            busy={busy}
            disabled={!logs.length}
            onClick={clearAudit}
          >
            Clear audit events
          </BusyButton>
        </div>
      </div>
      {error && <p role="status">{error}</p>}
      {logs.length ? (
        logs.map((log) => (
          <div className="activity-item" key={log.id}>
            <span className="dot" />
            <span className="activity-copy">
              <span className="activity-title">
                {log.action.replaceAll("_", " ")}
              </span>
              <span className="activity-meta">
                {log.administratorId ? 'Administrator ' + log.administratorId : 'System'}
                {log.resourceId && ' · Resource ' + (Array.isArray(log.resourceId) ? log.resourceId.join(', ') : log.resourceId)}
                {log.affectedUserId && ' · User ' + log.affectedUserId}
                {' · '}{new Date(log.createdAt).toLocaleString()}
              </span>
            </span>
          </div>
        ))
      ) : (
        <div className="empty-state">
          <h3>No administrative activity yet</h3>
          <p>Changes made in the admin console will be recorded here.</p>
        </div>
      )}
      {hasMore && <button type="button" className="secondary-btn" disabled={loading} onClick={loadMore}>{loading ? 'Loading…' : 'Load more'}</button>}
    </div>
  );
}
