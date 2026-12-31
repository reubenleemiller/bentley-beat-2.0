"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RichEditor } from "@/components/rich-editor";
import { LegalLinks } from "@/components/legal-links";
import { WorkspaceTopbar } from "@/components/workspace-topbar";
import { useSearchProgress } from "@/components/search-progress";
import { ProfileMenu, NotificationDrawer } from "@/components/workspace-header-menus";
import { RichHtml } from "@/components/rich-html";
import { SyncOfflineButton } from "@/components/sync-offline-button";
import { DraftSaveStatus, useWorkspaceDrafts, type DraftInput } from "@/components/use-workspace-drafts";
import type { WorkspaceDraft } from "@/lib/workspace-drafts";
import {
  SiteBrand,
  useSiteSettings,
  type SiteSettings,
} from "@/components/site-settings";
import { Icon, Spinner } from "@/components/icons";
import { FullPageLoader } from "@/components/loading";
import { ConfirmModal } from "@/components/confirm-modal";
import { ThreadChat } from "@/components/thread-chat";
import { PushNotificationSettings } from "@/components/push-notification-settings";
import { GoogleAccountSettings } from "@/components/google-account-settings";
import { Board, Post } from "@/lib/types";
import {
  clearLocalCopy,
  listOfflineOperations,
  listOfflineProfiles,
  type OfflineProfile,
} from "@/lib/offline-storage";

type View = "home" | "boards" | "bookmarks" | "archive" | "settings" | "search";
type User = {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  staffRole?: string;
  email: string;
  role: "teacher" | "admin";
  notificationDelivery?: "email" | "push";
};
type SchoolYear = {
  id: string;
  name: string;
  archived: boolean;
  startDate: string;
  endDate: string;
};
type Activity = Post & { boardName: string; boardColour: Board["colour"] };
type Announcement = {
  id: string;
  boardId: string;
  boardName: string;
  title: string;
  preview: string;
  contentHtml?: string;
  authorName: string;
  publishedAt: string;
};
type Notification = {
  id: string;
  boardId: string;
  postId?: string;
  boardName: string;
  postTitle: string;
  type: string;
  status: string;
  createdAt: string;
  authorName?: string;
  authorAvatarUrl?: string;
  preview?: string;
};
type SearchResult = {
  id: string;
  postId?: string;
  name?: string;
  description?: string;
  title?: string;
  searchText?: string;
  boardId?: string;
  authorName?: string;
  publishedAt?: string;
  replySearchPreview?: string;
  postTitle?: string;
  body?: string;
};

type StaffroomAppProps = {
  offline?: {
    siteSettings: SiteSettings;
    lock: () => void;
    openAdmin: () => void;
    openProfile: () => void;
  };
};

function PendingSyncBadge() {
  return <span className="status-pill offline-change-badge">Waiting to sync</span>;
}

export function StaffroomApp({ offline }: StaffroomAppProps = {}) {
  const site = useSiteSettings(offline?.siteSettings, !offline);
  const [user, setUser] = useState<User | null>(null);
  const { drafts, updateDraft, removeDraft } = useWorkspaceDrafts(user?.id);
  const [activeDraft, setActiveDraft] = useState<WorkspaceDraft | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [schoolYears, setSchoolYears] = useState<SchoolYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState("all");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [replyPreview, setReplyPreview] = useState<Notification | null>(null);
  const [view, setView] = useState<View>("home");
  const [selectedBoardId, setSelectedBoardId] = useState("");
  const [highlightPostId, setHighlightPostId] = useState("");
  const [showComposer, setShowComposer] = useState(false);
  const [showBoardComposer, setShowBoardComposer] = useState(false);
  const [showBoardSettings, setShowBoardSettings] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [pendingDeletePost, setPendingDeletePost] = useState<Post | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [logoutProfile, setLogoutProfile] = useState<OfflineProfile | null>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [boardSearch, setBoardSearch] = useState("");
  const [boardSearchPostIds, setBoardSearchPostIds] = useState<string[]>([]);
  const [boardReplySearchPreviews, setBoardReplySearchPreviews] = useState<
    Record<string, string>
  >({});
  const [searchResults, setSearchResults] = useState<{
    query: string;
    boardId?: string;
    boards: SearchResult[];
    posts: SearchResult[];
    replies: SearchResult[];
  } | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const { trackSearch, progress: searchProgress } = useSearchProgress();
  const searchRequest = useRef(0);
  const [bookmarked, setBookmarked] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const initialNavigationHandled = useRef(false);
  const [pendingOfflineIds, setPendingOfflineIds] = useState<string[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const knownNotificationIds = useRef(new Set<string>());
  const dismissedNotificationIds = useRef(new Set<string>());
  const notificationPreviewTimer = useRef<number>();

  const selectedBoard = boards.find((board) => board.id === selectedBoardId);
  const visibleBoards =
    selectedYearId === "all"
      ? boards
      : boards.filter(
          (board) =>
            !board.schoolYearId || board.schoolYearId === selectedYearId,
        );
  const selectedPosts = posts.filter(
    (post) => post.boardId === selectedBoardId && post.status !== "draft",
  );
  const filteredPosts = boardSearch.trim()
    ? selectedPosts
        .filter((post) => boardSearchPostIds.includes(post.id))
        .map((post) => ({
          ...post,
          replySearchPreview: boardReplySearchPreviews[post.id],
        }))
    : selectedPosts;
  const activity = useMemo<Activity[]>(
    () =>
      posts.filter(post => post.status !== "draft").slice(0, 8).map((post) => {
        const board = boards.find((item) => item.id === post.boardId);
        return {
          ...post,
          boardName: board?.name || "Message board",
          boardColour: board?.colour || "mint",
        };
      }),
    [posts, boards],
  );
  const unreadNotificationCount = notifications.filter(
    (item) => item.status !== "read",
  ).length;

  function closeReplyPreview() {
    if (notificationPreviewTimer.current)
      window.clearTimeout(notificationPreviewTimer.current);
    setReplyPreview(null);
  }
  function showReplyPreview(notification: Notification) {
    if (notificationPreviewTimer.current)
      window.clearTimeout(notificationPreviewTimer.current);
    setReplyPreview(notification);
    notificationPreviewTimer.current = window.setTimeout(
      () => setReplyPreview(null),
      8000,
    );
  }
  function syncNotifications(
    incoming: Notification[],
    options: { initial?: boolean } = {},
  ) {
    const visible = incoming.filter(
      (notification) => !dismissedNotificationIds.current.has(notification.id),
    );
    if (!options.initial && document.visibilityState === "visible") {
      const newReply = visible.find(
        (notification) =>
          notification.type === "thread_reply" &&
          !knownNotificationIds.current.has(notification.id),
      );
      if (newReply) showReplyPreview(newReply);
    }
    incoming.forEach((notification) =>
      knownNotificationIds.current.add(notification.id),
    );
    setNotifications(visible);
  }
  async function refreshNotifications() {
    const response = await fetch("/api/notifications", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    syncNotifications(data.notifications || []);
  }

  async function refreshOverview() {
    const [boardsResponse, announcementsResponse, notificationsResponse] =
      await Promise.all([
        fetch("/api/boards", { cache: "no-store" }),
        fetch("/api/announcements", { cache: "no-store" }),
        fetch("/api/notifications", { cache: "no-store" }),
      ]);
    if (!boardsResponse.ok) return;
    const boardData = await boardsResponse.json();
    const nextBoards = boardData.boards || [];
    const subscribed = nextBoards
      .filter((board: Board) => board.subscribed)
      .slice(0, 12);
    const postResponses = await Promise.all(
      subscribed.map((board: Board) =>
        fetch(`/api/boards/${board.id}/posts`, { cache: "no-store" })
          .then((response) => response.ok ? response.json() : { posts: [] })
          .catch(() => ({ posts: [] })),
      ),
    );
    const refreshedBoardIds = new Set(subscribed.map((board: Board) => board.id));
    const refreshedPosts = postResponses
      .flatMap((data) => data.posts || [])
      .sort(
        (a: any, b: any) =>
          new Date(b.publishedAt || b.createdAt).getTime() -
          new Date(a.publishedAt || a.createdAt).getTime(),
      )
      .slice(0, 30)
      .map(mapPost);

    setBoards(nextBoards);
    if (announcementsResponse.ok) {
      const announcementData = await announcementsResponse.json();
      setAnnouncements(announcementData.announcements || []);
    }
    if (notificationsResponse.ok) {
      const notificationData = await notificationsResponse.json();
      syncNotifications(notificationData.notifications || []);
    }
    setPosts((current) => [
      ...refreshedPosts,
      ...current.filter((post) => !refreshedBoardIds.has(post.boardId)),
    ]);
  }

  async function loadWorkspace() {
    const responses = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/boards"),
      fetch("/api/school-years"),
      fetch("/api/announcements"),
      fetch("/api/bookmarks"),
      fetch("/api/notifications"),
    ]);
    const me = await responses[0].json();
    if (!me.user) {
      window.location.href = "/login";
      return;
    }
    const boardData = await responses[1].json();
    const years = responses[2].ok
      ? await responses[2].json()
      : { schoolYears: [] };
    const announcementData = responses[3].ok
      ? await responses[3].json()
      : { announcements: [] };
    const bookmarkData = responses[4].ok
      ? await responses[4].json()
      : { posts: [] };
    const notificationData = responses[5].ok
      ? await responses[5].json()
      : { notifications: [] };
    setUser(me.user);
    setBoards(boardData.boards || []);
    setSchoolYears(years.schoolYears || []);
    setSelectedYearId((current) =>
      current === "all" && years.schoolYears?.length
        ? years.schoolYears.find((year: SchoolYear) => !year.archived)?.id ||
          years.schoolYears[0].id
        : current,
    );
    setAnnouncements(announcementData.announcements || []);
    syncNotifications(notificationData.notifications || [], { initial: true });
    let initialPosts = (bookmarkData.posts || []).map(mapPost);
    if (offline) {
      const boardPosts = await Promise.all((boardData.boards || []).map((board: Board) =>
        fetch(`/api/boards/${board.id}/posts`)
          .then((response) => response.ok ? response.json() : { posts: [] })
          .catch(() => ({ posts: [] })),
      ));
      initialPosts = Array.from(new Map([
        ...boardPosts.flatMap((data) => (data.posts || []).map(mapPost)),
        ...initialPosts,
      ].map((post) => [post.id, post])).values());
    }
    setPosts(initialPosts);
    setBookmarked((bookmarkData.posts || []).map((post: Post) => post.id));
    setSelectedBoardId((current) => current || boardData.boards?.[0]?.id || "");
  }

  useEffect(() => {
    void loadWorkspace()
      .catch(() => setToast("Unable to load your workspace data"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!offline) return;
    const refresh = () => {
      void loadWorkspace().catch(() => setToast("Unable to refresh your workspace data"));
    };
    window.addEventListener("offline-workspace-refreshed", refresh);
    return () => window.removeEventListener("offline-workspace-refreshed", refresh);
  }, [offline]);

  useEffect(() => {
    if (loading || !user || initialNavigationHandled.current) return;
    initialNavigationHandled.current = true;
    const params = new URLSearchParams(window.location.search);
    const query = params.get("q");
    if (query?.trim()) {
      setGlobalSearch(query);
      void runSearch(query);
    }
    const panel = params.get("panel");
    if (panel === "notifications") setShowNotifications(true);
    if (panel === "preferences") setView("settings");
    if (panel === "signout") void logout();
    const board = params.get("board");
    if (board) {
      setSelectedBoardId(board);
      setHighlightPostId(params.get("post") || "");
      setView("boards");
    }
    if (query || panel || board) {
      params.delete("q");
      params.delete("panel");
      params.delete("board");
      params.delete("post");
      const remaining = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (remaining ? "?" + remaining : ""));
    }
  }, [loading, user]);

  useEffect(() => {
    if (!loading && user)
      window.dispatchEvent(new Event("staffroom-screen-ready"));
  }, [loading, user]);

  useEffect(() => {
    const appBadge = navigator as Navigator & {
      setAppBadge?: (contents?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (unreadNotificationCount > 0)
      void appBadge.setAppBadge?.(unreadNotificationCount).catch(() => {});
    else void appBadge.clearAppBadge?.().catch(() => {});
  }, [unreadNotificationCount]);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (!user || offline || view === "home") return;
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshNotifications();
    }, 4000);
    return () => window.clearInterval(poll);
  }, [offline, user?.id, view]);

  useEffect(() => {
    if (!user || offline || view !== "home") return;
    const refresh = () => {
      if (document.visibilityState === "visible") void refreshOverview();
    };
    refresh();
    const poll = window.setInterval(refresh, 3000);
    window.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener("visibilitychange", refresh);
    };
  }, [offline, user?.id, view]);

  useEffect(() => {
    if (!offline || !user) return;
    const refresh = () => {
      void listOfflineOperations(user.id)
        .then((operations) => setPendingOfflineIds(operations.map((operation) => operation.id)))
        .catch(() => setPendingOfflineIds([]));
    };
    refresh();
    window.addEventListener("offline-queue-change", refresh);
    return () => window.removeEventListener("offline-queue-change", refresh);
  }, [offline, user?.id]);

  useEffect(() => {
    if (offline || !selectedBoardId || !boardSearch.trim()) {
      setBoardSearchPostIds([]);
      setBoardReplySearchPreviews({});
      return;
    }
    let cancelled = false;
    const query = boardSearch.trim();
    const timer = window.setTimeout(() => {
      void trackSearch(async () => {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(query)}&boardId=${encodeURIComponent(selectedBoardId)}`,
        );
        return response.ok ? response.json() : { posts: [] as SearchResult[] };
      })
      .then((data) => {
        if (cancelled) return;
        const posts = data.posts || [];
        setBoardSearchPostIds(posts.map((post: SearchResult) => post.id));
        setBoardReplySearchPreviews(
          Object.fromEntries(
            posts
              .filter((post: SearchResult) => post.replySearchPreview)
              .map((post: SearchResult) => [
                post.id,
                post.replySearchPreview || "",
              ]),
          ),
        );
      }).catch(() => {
        if (!cancelled) {
          setBoardSearchPostIds([]);
          setBoardReplySearchPreviews({});
        }
      });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [boardSearch, offline, selectedBoardId, trackSearch]);

  useEffect(
    () => () => {
      if (notificationPreviewTimer.current)
        window.clearTimeout(notificationPreviewTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!boards.length) return;
    const linkedBoard = new URLSearchParams(window.location.search).get(
      "board",
    );
    const linkedPost = new URLSearchParams(window.location.search).get("post");
    if (linkedBoard && boards.some((board) => board.id === linkedBoard)) {
      setSelectedBoardId(linkedBoard);
      setHighlightPostId(linkedPost || "");
      setView("boards");
    }
    if (offline) return;
    const subscribed = boards.filter((board) => board.subscribed).slice(0, 12);
    void Promise.all(
      subscribed.map((board) =>
        fetch(`/api/boards/${board.id}/posts`)
          .then((response) => (response.ok ? response.json() : { posts: [] }))
          .catch(() => ({ posts: [] })),
      ),
    ).then((responses) => {
      const recent = responses
        .flatMap((data) => data.posts || [])
        .sort(
          (a: any, b: any) =>
            new Date(b.publishedAt || b.createdAt).getTime() -
            new Date(a.publishedAt || a.createdAt).getTime(),
        )
        .slice(0, 30);
      setPosts((current) =>
        Array.from(
          new Map(
            [...current, ...recent.map(mapPost)].map((post) => [post.id, post]),
          ).values(),
        ),
      );
    });
  }, [boards.length, offline]);

  useEffect(() => {
    if (showNotifications && !offline) {
      void fetch("/api/notifications", { method: "POST" });
      setNotifications((current) =>
        current.map((item) => ({ ...item, status: "read" })),
      );
    }
  }, [offline, showNotifications]);

  useEffect(() => {
    if (offline || view !== "boards" || !selectedBoardId) return;
    async function loadPosts() {
      const response = await fetch(`/api/boards/${selectedBoardId}/posts`);
      const data = await response.json();
      if (response.ok)
        setPosts((current) => [
          ...current.filter((post) => post.boardId !== selectedBoardId),
          ...(data.posts || []).map(mapPost),
        ]);
      await fetch(`/api/boards/${selectedBoardId}/read`, { method: "POST" });
      setBoards((current) =>
        current.map((board) =>
          board.id === selectedBoardId ? { ...board, unread: 0 } : board,
        ),
      );
    }
    void loadPosts();
  }, [offline, view, selectedBoardId]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  }
  async function runSearch(query = globalSearch, boardId?: string) {
    const term = query.trim();
    if (!term) return;
    const requestId = ++searchRequest.current;
    setSearchLoading(true);
    setSearchResults({
      query: term,
      boardId,
      boards: [],
      posts: [],
      replies: [],
    });
    setView("search");
    try {
      const data = await trackSearch(async () => {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(term)}${boardId ? `&boardId=${encodeURIComponent(boardId)}` : ""}`,
        );
        if (!response.ok) throw new Error("Search is unavailable.");
        return response.json();
      });
      if (requestId === searchRequest.current) setSearchResults({
        query: term, boardId, boards: data.boards || [], posts: data.posts || [], replies: data.replies || [],
      });
    } catch {
      if (requestId === searchRequest.current) notify("Unable to complete the search. Please try again.");
    } finally {
      if (requestId === searchRequest.current) setSearchLoading(false);
    }
  }
  function openDraft(draft: WorkspaceDraft) {
    if (draft.kind === "board") {
      setActiveDraft(draft);
      setShowBoardComposer(true);
    } else if (draft.kind === "post" && draft.boardId) {
      if (draft.postId) openBoard(draft.boardId, draft.postId);
      else {
        setActiveDraft(draft);
        setSelectedBoardId(draft.boardId);
        setShowComposer(true);
      }
    } else if (draft.kind === "reply" && draft.boardId && draft.postId) {
      openBoard(draft.boardId, draft.postId);
    }
  }
  function openBoard(boardId: string, postId?: string) {
    setSelectedBoardId(boardId);
    setHighlightPostId(postId || "");
    setView("boards");
    setShowNotifications(false);
  }
  async function dismissNotification(notificationId: string) {
    dismissedNotificationIds.current.add(notificationId);
    const response = await fetch(`/api/notifications/${notificationId}`, {
      method: "DELETE",
    });
    if (response.ok)
      setNotifications((current) =>
        current.filter((item) => item.id !== notificationId),
      );
    else {
      dismissedNotificationIds.current.delete(notificationId);
      notify("Unable to remove notification");
    }
    if (replyPreview?.id === notificationId) closeReplyPreview();
  }
  async function toggleBookmark(postId: string) {
    const saved = bookmarked.includes(postId);
    const response = await fetch(`/api/posts/${postId}/bookmark`, {
      method: saved ? "DELETE" : "POST",
    });
    if (response.ok)
      setBookmarked((current) =>
        saved ? current.filter((id) => id !== postId) : [...current, postId],
      );
    return response.ok;
  }
  async function toggleSubscription() {
    if (!selectedBoard) return;
    const response = selectedBoard.subscribed
      ? await fetch(`/api/boards/${selectedBoard.id}/subscribe`, {
          method: "DELETE",
        })
      : await fetch(`/api/boards/${selectedBoard.id}/subscribe`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ notificationFrequency: "immediate" }),
        });
    if (!response.ok) {
      notify("Unable to update your subscription");
      return;
    }
    setBoards((current) =>
      current.map((board) =>
        board.id === selectedBoard.id
          ? {
              ...board,
              subscribed: !board.subscribed,
              subscribers: board.subscribers + (board.subscribed ? -1 : 1),
              notificationFrequency: board.subscribed ? "none" : "immediate",
            }
          : board,
      ),
    );
    notify(
      selectedBoard.subscribed
        ? `Unsubscribed from ${selectedBoard.name}`
        : `Subscribed to ${selectedBoard.name}`,
    );
  }
  async function savePost(
    title: string,
    body: string,
    status: "draft" | "published",
  ) {
    if (!selectedBoard) return;
    const response = await fetch(`/api/boards/${selectedBoard.id}/posts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, contentHtml: body, status }),
    });
    const data = await response.json();
    if (!response.ok) {
      notify(data.error || "Unable to save post");
      throw new Error(data.error || "Unable to save post.");
    }
    if (status === "published")
      setPosts((current) => [mapPost(data.post), ...current]);
    setShowComposer(false);
    setActiveDraft(null);
    notify(data.queued
      ? "Your post is saved on this device and will sync when online"
      : status === "published"
        ? "Your post was published"
        : "Your draft was saved");
  }
  async function createBoard(input: {
    name: string;
    description: string;
    category: string;
    schoolYearId: string;
  }) {
    const response = await fetch("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await response.json();
    if (!response.ok) {
      notify(data.error || "Unable to create board");
      throw new Error(data.error || "Unable to create board.");
    }
    setShowBoardComposer(false);
    setActiveDraft(null);
    if (data.queued) {
      setBoards((current) => [data.board, ...current.filter((item) => item.id !== data.board.id)]);
      setSelectedBoardId(data.board.id);
      setView("boards");
      notify("Message board saved locally and queued to sync");
      return;
    }
    try {
      await loadWorkspace();
    } catch {
      notify("Board created. Refresh the workspace to see the latest changes.");
    }
    setSelectedBoardId(data.board.id);
    setView("boards");
    notify("Message board created");
  }
  async function updateBoard(input: { name: string; description: string }) {
    if (!selectedBoard) return;
    const response = await fetch(`/api/boards/${selectedBoard.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await response.json();
    if (!response.ok) {
      notify(data.error || "Unable to update board");
      return;
    }
    setShowBoardSettings(false);
    await loadWorkspace();
    notify("Board updated");
  }
  async function deleteBoard() {
    if (!selectedBoard) return;
    const response = await fetch(`/api/boards/${selectedBoard.id}`, {
      method: "DELETE",
    });
    const data = await response.json();
    if (!response.ok) {
      notify(data.error || "Unable to delete board");
      return;
    }
    setSelectedBoardId("");
    setView("boards");
    setShowBoardSettings(false);
    await loadWorkspace();
    notify("Board deleted");
  }
  async function deletePost(post: Post) {
    setPendingDeletePost(post);
  }
  async function confirmDeletePost() {
    if (!pendingDeletePost) return;
    setDeleteBusy(true);
    const post = pendingDeletePost;
    const response = await fetch(
      `/api/boards/${post.boardId}/posts/${post.id}`,
      { method: "DELETE" },
    );
    const data = await response.json();
    if (!response.ok) notify(data.error || "Unable to delete message");
    else {
      setPosts((current) => current.filter((item) => item.id !== post.id));
      notify("Message deleted");
    }
    setDeleteBusy(false);
    setPendingDeletePost(null);
  }
  async function confirmLogout(removeLocalCopy: boolean) {
    if (offline) {
      offline.lock();
      return;
    }
    setLogoutBusy(true);
    try {
      if (removeLocalCopy && user) await clearLocalCopy(user.id);
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login";
    } finally {
      setLogoutBusy(false);
    }
  }
  async function logout() {
    if (offline) {
      offline.lock();
      return;
    }
    if (!user) {
      await confirmLogout(false);
      return;
    }
    const profiles = await listOfflineProfiles().catch(() => []);
    const local = profiles.find((item) => item.userId === user.id);
    if (local) setLogoutProfile(local);
    else await confirmLogout(false);
  }
  useEffect(() => {
    if (!showProfile) return;
    const close = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (
        !target.closest(".profile-menu") &&
        !target.closest('.top-actions [title="Your profile"]') &&
        !target.closest(".user-mini")
      )
        setShowProfile(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [showProfile]);

  if (loading || !user)
    return <FullPageLoader />;

  return (
    <>
      {searchProgress}
      <div className="app-shell">
        <Sidebar
          site={site}
          user={user}
          view={view}
          boards={boards}
          setView={setView}
          logout={logout}
          onNewBoard={() => setShowBoardComposer(true)}
          offline={Boolean(offline)}
          openOfflineAdmin={offline?.openAdmin}
          openOfflineProfile={offline?.openProfile}
        />
        <main className="main-area">
          <WorkspaceTopbar
            siteName={site.name}
            section={view === "home" ? "Overview" : view === "boards" ? selectedBoard?.name || "Message boards" : view === "archive" ? "Past school years" : view === "bookmarks" ? "Saved posts" : view === "search" ? "Search" : "Preferences"}
            online={isOnline}
            search={globalSearch}
            onSearchChange={setGlobalSearch}
            onSearch={query => void runSearch(query)}
            unread={unreadNotificationCount}
            onNotifications={() => { setShowNotifications(current => !current); setShowProfile(false); }}
            onProfile={() => { setShowProfile(current => !current); setShowNotifications(false); }}
            userName={user.name}
            avatarUrl={user.avatarUrl}
            extraStatus={offline ? <><SyncOfflineButton userId={user.id} />{pendingOfflineIds.length > 0 && <span className="status-pill offline-change-badge">{pendingOfflineIds.length} waiting to sync</span>}</> : null}
          >
            {showProfile && (
              <ProfileMenu user={user} setView={setView} logout={logout} close={() => setShowProfile(false)} offline={Boolean(offline)} openOfflineProfile={offline?.openProfile} />
            )}
          </WorkspaceTopbar>
          {showNotifications && (
            <NotificationDrawer
              notifications={notifications}
              openBoard={openBoard}
              dismiss={dismissNotification}
              close={() => setShowNotifications(false)}
            />
          )}
          {replyPreview && (
            <ReplyPreview
              notification={replyPreview}
              open={() => openBoard(replyPreview.boardId, replyPreview.postId)}
              close={closeReplyPreview}
            />
          )}
          {view === "home" && (
            <Dashboard
              drafts={drafts}
              onOpenDraft={openDraft}
              onRemoveDraft={removeDraft}
              site={site}
              user={user}
              boards={visibleBoards}
              activity={activity}
              announcements={announcements}
              schoolYears={schoolYears}
              selectedYearId={selectedYearId}
              onSelectYear={setSelectedYearId}
              openBoard={openBoard}
              onOpenBoards={() => setView("boards")}
              onOpenSaved={() => setView("bookmarks")}
              onOpenProfile={() => {
                window.location.href = "/profile";
              }}
              onNewPost={() =>
                selectedBoard
                  ? setShowComposer(true)
                  : notify("Choose a board before posting")
              }
              onNewBoard={() => setShowBoardComposer(true)}
            />
          )}
          {view === "boards" && (
            <BoardDirectory
              boards={visibleBoards}
              selectedBoardId={selectedBoardId}
              pendingIds={pendingOfflineIds}
              openBoard={openBoard}
              onNewBoard={() => setShowBoardComposer(true)}
            />
          )}
          {view === "boards" && selectedBoard && (
            <BoardView
              drafts={drafts}
              updateDraft={updateDraft}
              removeDraft={removeDraft}
              user={user}
              board={selectedBoard}
              posts={filteredPosts}
              search={boardSearch}
              onSearch={setBoardSearch}
              onSubmitSearch={() =>
                void runSearch(boardSearch, selectedBoard.id)
              }
              onSubscribe={toggleSubscription}
              bookmarked={bookmarked}
              onBookmark={toggleBookmark}
              onDelete={deletePost}
              highlightPostId={highlightPostId}
              onNewPost={() => setShowComposer(true)}
              onSettings={() => setShowBoardSettings(true)}
              pendingIds={pendingOfflineIds}
            />
          )}
          {view === "boards" && !selectedBoard && boards.length === 0 && (
            <BlankPage
              eyebrow="Message boards"
              title="No boards yet"
              copy="Your school has not created any message boards. Create the first one for your staff community."
              onAction={() => setShowBoardComposer(true)}
            />
          )}
          {view === "bookmarks" && (
            <Bookmarks
              posts={posts.filter((post) => bookmarked.includes(post.id))}
              boards={boards}
              openBoard={openBoard}
              onRemove={toggleBookmark}
            />
          )}
          {view === "search" && (
            <SearchResults
              results={searchResults}
              loading={searchLoading}
              boards={boards}
              openBoard={openBoard}
            />
          )}
          {view === "archive" && (
            <Archive
              schoolYears={schoolYears.filter((year) => year.archived)}
            />
          )}
          {view === "settings" && (
            <Preferences
              user={user}
              boards={boards}
              notify={notify}
              onBoardPreferenceChange={(boardId, changes) =>
                setBoards((current) =>
                  current.map((board) =>
                    board.id === boardId ? { ...board, ...changes } : board,
                  ),
                )
              }
            />
          )}
          <LegalLinks className="workspace-legal-links" />
        </main>
        {showComposer && selectedBoard && (
          <Composer
            board={selectedBoard}
            initialDraft={activeDraft?.kind === "post" ? activeDraft : undefined}
            drafts={drafts}
            updateDraft={updateDraft}
            removeDraft={removeDraft}
            close={() => { setShowComposer(false); setActiveDraft(null); }}
            save={savePost}
          />
        )}
        {showBoardComposer && (
          <BoardComposer
            years={schoolYears}
            initialDraft={activeDraft?.kind === "board" ? activeDraft : undefined}
            drafts={drafts}
            updateDraft={updateDraft}
            removeDraft={removeDraft}
            close={() => { setShowBoardComposer(false); setActiveDraft(null); }}
            save={createBoard}
          />
        )}
        {showBoardSettings && selectedBoard && (
          <BoardSettings
            board={selectedBoard}
            close={() => setShowBoardSettings(false)}
            save={updateBoard}
            remove={deleteBoard}
          />
        )}
        {toast && <div className="toast">{toast}</div>}
      </div>
      {pendingDeletePost && (
        <ConfirmModal
          title="Delete this message?"
          message="This removes the message from the board for everyone."
          busy={deleteBusy}
          onConfirm={() => void confirmDeletePost()}
          onCancel={() => setPendingDeletePost(null)}
        />
      )}
      {logoutProfile && (
        <div className="modal-backdrop" role="presentation">
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="logout-local-title">
            <div className="modal-header">
              <div>
                <h2 id="logout-local-title">Keep your local copy?</h2>
                <p>{logoutProfile.pendingCount} pending change(s) are saved on this device.</p>
              </div>
              <button
                className="modal-close"
                disabled={logoutBusy}
                onClick={() => void confirmLogout(false)}
                aria-label="Keep local copy and sign out"
              >
                <Icon name="close" size={14} />
              </button>
            </div>
            <div className="modal-body">
              <p>Your local copy remains encrypted and can be unlocked with your PIN after sign-out.</p>
            </div>
            <div className="modal-footer">
              <button className="secondary-btn" disabled={logoutBusy} onClick={() => setLogoutProfile(null)}>
                Cancel
              </button>
              <button className="secondary-btn danger-action" disabled={logoutBusy} onClick={() => void confirmLogout(true)}>
                Remove local copy and sign out
              </button>
              <button className="primary-btn" disabled={logoutBusy} onClick={() => void confirmLogout(false)}>
                Keep copy and sign out
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export default function WorkspacePage() {
  return <StaffroomApp />;
}

function Sidebar({
  site,
  user,
  view,
  boards,
  setView,
  logout,
  onNewBoard,
  offline,
  openOfflineAdmin,
  openOfflineProfile,
}: {
  site: SiteSettings;
  user: User;
  view: View;
  boards: Board[];
  setView: (view: View) => void;
  logout: () => void;
  onNewBoard: () => void;
  offline: boolean;
  openOfflineAdmin?: () => void;
  openOfflineProfile?: () => void;
}) {
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  function navigateToView(nextView: View) {
    setShowMobileNav(false);
    setView(nextView);
  }
  useEffect(() => {
    if (!showProfileMenu) return;
    const close = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (
        !target.closest(".sidebar-profile-menu") &&
        !target.closest(".user-mini")
      )
        setShowProfileMenu(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [showProfileMenu]);
  return (
    <aside className="sidebar">
      <SiteBrand settings={site} />
      <button
        type="button"
        className="mobile-nav-toggle"
        aria-label={showMobileNav ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={showMobileNav}
        aria-controls="sidebar-navigation"
        onClick={() => setShowMobileNav((current) => !current)}
      >
        <Icon name="menu" size={19} />
      </button>
      <div
        id="sidebar-navigation"
        className={`sidebar-navigation ${showMobileNav ? "is-open" : ""}`}
      >
        <p className="nav-label">Workspace</p>
        <NavItem
          icon="home"
          label="Overview"
          active={view === "home"}
          onClick={() => navigateToView("home")}
        />
        <NavItem
          icon="boards"
          label="Message boards"
          active={view === "boards"}
          count={boards.reduce((total, board) => total + board.unread, 0)}
          onClick={() => navigateToView("boards")}
        />
        <NavItem
          icon="bookmark"
          label="Saved posts"
          active={view === "bookmarks"}
          onClick={() => navigateToView("bookmarks")}
        />
        <button
          className="sidebar-create"
          onClick={() => {
            setShowMobileNav(false);
            onNewBoard();
          }}
        >
          <Icon name="plus" size={14} /> Create a board
        </button>
        <p className="nav-label" style={{ marginTop: 28 }}>
          Your school
        </p>
        {user.role === "admin" && (
          <NavItem
            icon="admin"
            label="Admin console"
            onClick={() => {
              setShowMobileNav(false);
              if (offline) {
                openOfflineAdmin?.();
              } else {
                window.location.href = "/admin";
              }
            }}
          />
        )}
        <NavItem
          icon="archive"
          label="Past school years"
          active={view === "archive"}
          onClick={() => navigateToView("archive")}
        />
        <NavItem
          icon="preferences"
          label="Preferences"
          active={view === "settings"}
          onClick={() => navigateToView("settings")}
        />
        <div className="sidebar-spacer" />
        <div className="school-switcher">
          <span className="school-switcher-label">Signed in as</span>
          <strong>
            {user.role === "admin"
              ? "Administrator"
              : user.staffRole || "Teacher"}
          </strong>
        </div>
        <div
          className="user-mini"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest(".user-menu")) return;
            setShowProfileMenu((current) => !current);
          }}
        >
          <span className="avatar">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" />
            ) : (
              initials(user.name)
            )}
          </span>
          <span>
            <span className="user-mini-name">{user.name}</span>
            <span className="user-mini-role">{user.email}</span>
          </span>
          <button
            className="user-menu"
            aria-label="Sign out"
            title="Sign out"
            onClick={logout}
          >
            <Icon name="signout" size={14} />
          </button>
        </div>
      </div>
      {showProfileMenu && (
        <div className="sidebar-profile-menu profile-menu">
          <div className="profile-menu-user">
            <span className="avatar teal">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" />
              ) : (
                initials(user.name)
              )}
            </span>
            <span>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </span>
          </div>
          <button
            onClick={() => {
              if (offline) openOfflineProfile?.();
              else window.location.href = "/profile";
            }}
          >
            <Icon name="user" size={14} /> Profile
          </button>
          <button
            onClick={() => {
              setView("settings");
              setShowProfileMenu(false);
            }}
          >
            <Icon name="preferences" size={14} /> Preferences
          </button>
          <button onClick={logout}>
            <Icon name="signout" size={14} /> Sign out
          </button>
        </div>
      )}
    </aside>
  );
}
function NavItem({
  icon,
  label,
  active,
  count,
  onClick,
}: {
  icon: string;
  label: string;
  active?: boolean;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      className={`nav-link ${active ? "active" : ""}`}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      <span className="nav-icon">
        <Icon name={icon} size={16} />
      </span>
      <span className="nav-text">{label}</span>
      {count ? <span className="nav-count">{count}</span> : null}
    </button>
  );
}
function ReplyPreview({
  notification,
  open,
  close,
}: {
  notification: Notification;
  open: () => void;
  close: () => void;
}) {
  const avatarText = initials(notification.authorName || "Staff");
  return (
    <aside className="reply-preview" aria-live="polite">
      <button
        type="button"
        className="reply-preview-close"
        onClick={close}
        aria-label="Dismiss reply preview"
      >
        <Icon name="close" size={14} />
      </button>
      <button type="button" className="reply-preview-open" onClick={open}>
        <span className="reply-preview-avatar">
          {notification.authorAvatarUrl ? (
            <img src={notification.authorAvatarUrl} alt="" />
          ) : (
            avatarText
          )}
        </span>
        <span>
          <strong>{notification.authorName || "New reply"}</strong>
          <small>
            replied to {notification.postTitle} · {notification.boardName}
          </small>
          {notification.preview && <em>{notification.preview}</em>}
        </span>
      </button>
      <span className="reply-preview-progress" key={notification.id} />
    </aside>
  );
}

function SearchResults({
  results,
  loading,
  boards,
  openBoard,
}: {
  results: {
    query: string;
    boardId?: string;
    boards: SearchResult[];
    posts: SearchResult[];
    replies: SearchResult[];
  } | null;
  loading: boolean;
  boards: Board[];
  openBoard: (boardId: string, postId?: string) => void;
}) {
  const query = results?.query || "";
  const resultCount =
    (results?.boards.length || 0) +
    (results?.posts.length || 0) +
    (results?.replies.length || 0);
  const boardName = (boardId?: string) =>
    boards.find((board) => board.id === boardId)?.name || "Message board";
  return (
    <section className="page-content search-results-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Search</p>
          <h1>Results for “{query}”</h1>
          <p>
            {loading
              ? "Searching posts, reply threads, and message boards…"
              : `${resultCount} reference${resultCount === 1 ? "" : "s"} found.`}
          </p>
        </div>
      </div>
      {loading ? (
        <div className="panel empty-state">
          <Spinner />
          <p>Searching your staffroom…</p>
        </div>
      ) : resultCount ? (
        <div className="search-results-list">
          {results?.boards.map((board) => (
            <article className="search-result" key={`board-${board.id}`}>
              <span className="search-result-kind">Message board</span>
              <button type="button" onClick={() => openBoard(board.id)}>
                <HighlightedText
                  value={board.name || "Message board"}
                  query={query}
                />
              </button>
              {board.description && (
                <p>
                  <HighlightedText value={board.description} query={query} />
                </p>
              )}
              <a href={`/?board=${encodeURIComponent(board.id)}`}>
                Open reference →
              </a>
            </article>
          ))}
          {results?.posts.map((post) => (
            <article className="search-result" key={`post-${post.id}`}>
              <span className="search-result-kind">
                Post · {boardName(post.boardId)}
              </span>
              <button
                type="button"
                onClick={() => post.boardId && openBoard(post.boardId, post.id)}
              >
                <HighlightedText
                  value={post.title || "Untitled post"}
                  query={query}
                />
              </button>
              {post.searchText && (
                <p>
                  <HighlightedText
                    value={post.searchText.slice(0, 220)}
                    query={query}
                  />
                </p>
              )}
              <a
                href={`/?board=${encodeURIComponent(post.boardId || "")}&post=${encodeURIComponent(post.id)}`}
              >
                Open reference →
              </a>
            </article>
          ))}
          {results?.replies.map((reply) => (
            <article
              className="search-result reply-reference"
              key={`reply-${reply.id}`}
            >
              <span className="search-result-kind">
                Reply · {boardName(reply.boardId)}
              </span>
              <button
                type="button"
                onClick={() =>
                  reply.boardId && openBoard(reply.boardId, reply.postId)
                }
              >
                <HighlightedText
                  value={`Reply to ${reply.postTitle || "post"}`}
                  query={query}
                />
              </button>
              <p>
                <HighlightedText value={reply.body || ""} query={query} />
              </p>
              <a
                href={`/?board=${encodeURIComponent(reply.boardId || "")}&post=${encodeURIComponent(reply.postId || "")}&reply=${encodeURIComponent(reply.id)}`}
              >
                Open reference →
              </a>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel empty-state">
          <Icon name="search" size={24} />
          <h3>No references found</h3>
          <p>Try a different word or a shorter phrase.</p>
        </div>
      )}
    </section>
  );
}

function HighlightedText({ value, query }: { value: string; query: string }) {
  if (!query) return <>{value}</>;
  const parts = value.split(new RegExp(`(${escapeSearchTerm(query)})`, "ig"));
  return (
    <>
      {parts.map((part, index) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark key={`${part}-${index}`}>{part}</mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

function escapeSearchTerm(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function Dashboard({
  drafts,
  onOpenDraft,
  onRemoveDraft,
  site,
  user,
  boards,
  activity,
  announcements,
  schoolYears,
  selectedYearId,
  onSelectYear,
  openBoard,
  onOpenBoards,
  onOpenSaved,
  onOpenProfile,
  onNewPost,
  onNewBoard,
}: {
  drafts: WorkspaceDraft[];
  onOpenDraft: (draft: WorkspaceDraft) => void;
  onRemoveDraft: (id: string) => Promise<void>;
  site: SiteSettings;
  user: User;
  boards: Board[];
  activity: Activity[];
  announcements: Announcement[];
  schoolYears: SchoolYear[];
  selectedYearId: string;
  onSelectYear: (id: string) => void;
  openBoard: (id: string) => void;
  onOpenBoards: () => void;
  onOpenSaved: () => void;
  onOpenProfile: () => void;
  onNewPost: () => void;
  onNewBoard: () => void;
}) {
  const subscribed = boards.filter((board) => board.subscribed);
  const [deletingDraft, setDeletingDraft] = useState<WorkspaceDraft | null>(null);
  const [deletingDraftBusy, setDeletingDraftBusy] = useState(false);
  const available = boards.filter((board) => !board.subscribed);
  const unread = boards.reduce((total, board) => total + board.unread, 0);
  return (
    <section className="page-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Your staff workspace</p>
          <h1>
            Welcome, {firstName(user.name)}
          </h1>
          <p>
            {boards.length
              ? "Here’s what’s happening across your staff community."
              : "Your workspace is ready when your school adds its first board."}
          </p>
          {site.bannerHtml && hasRichContent(site.bannerHtml) && (
            <RichHtml className="workspace-banner" html={site.bannerHtml} />
          )}
        </div>
        <div className="heading-actions">
          <button className="secondary-btn" onClick={onNewBoard}>
            <Icon name="plus" size={15} /> New board
          </button>
          <button className="primary-btn" onClick={onNewPost}>
            <Icon name="plus" size={15} stroke={2.1} /> New post
          </button>
        </div>
      </div>
      {schoolYears.length > 0 && (
        <div className="year-tabs">
          <button
            className={`year-tab ${selectedYearId === "all" ? "active" : ""}`}
            onClick={() => onSelectYear("all")}
          >
            All boards
          </button>
          {schoolYears.map((year) => (
            <button
              key={year.id}
              className={`year-tab ${selectedYearId === year.id ? "active" : ""}`}
              onClick={() => onSelectYear(year.id)}
            >
              {year.archived ? <span className="archive-dot" /> : null}
              {year.name}
            </button>
          ))}
        </div>
      )}
      <div className="stats-grid">
        <Stat
          icon="message"
          label="Unread activity"
          value={String(unread)}
          note={unread ? "needs your attention" : "all caught up"}
          onClick={() => {
            const board = boards.find((item) => item.unread > 0) || boards[0];
            if (board) openBoard(board.id);
          }}
        />
        <Stat
          icon="boards"
          label="Message boards"
          value={String(boards.length)}
          note={`${subscribed.length} subscribed`}
          onClick={onOpenBoards}
        />
        <Stat
          icon="bookmark"
          label="Saved posts"
          value="0"
          note="build your library"
          onClick={onOpenSaved}
        />
        <Stat
          icon="clock"
          label="Your status"
          value="Active"
          note={
            user.role === "admin"
              ? "administrator"
              : user.staffRole || "teacher"
          }
          onClick={onOpenProfile}
        />
      </div>
      {drafts.length > 0 && <section className="workspace-drafts-panel" aria-label="Your drafts">
        <div><h2>Your drafts</h2><p>Only visible to your account until published.</p></div>
        <div className="workspace-draft-list">{drafts.map(draft => <div className="workspace-draft-row" key={draft.id}>
          <button type="button" className="workspace-draft-open" onClick={() => onOpenDraft(draft)}>
            <Icon name={draft.kind === "board" ? "boards" : draft.kind === "reply" ? "message" : "file"} size={16} />
            <span><strong>{draft.title || "Untitled " + draft.kind}</strong><small>{draft.kind} · {new Date(draft.updatedAt).toLocaleDateString()}</small></span>
          </button>
          <DraftSaveStatus draft={draft} />
          <button type="button" className="secondary-btn" onClick={() => setDeletingDraft(draft)}>Delete</button>
        </div>)}</div>
      </section>}
      {deletingDraft && <ConfirmModal title="Delete draft?" message={`“${deletingDraft.title || "Untitled draft"}” will be deleted.`}
        confirmLabel="Delete draft" busy={deletingDraftBusy} onCancel={() => setDeletingDraft(null)}
        onConfirm={() => {
          setDeletingDraftBusy(true);
          void onRemoveDraft(deletingDraft.id).finally(() => {
            setDeletingDraftBusy(false);
            setDeletingDraft(null);
          });
        }} />}
      <div className="dashboard-grid">
        <div>
          <Panel
            title="Recent activity"
            subtitle="The latest from your subscribed boards"
          >
            {activity.length ? (
              activity.map((item) => (
                <ActivityItem
                  key={item.id}
                  activity={item}
                  onClick={() => openBoard(item.boardId)}
                />
              ))
            ) : (
              <EmptyInline
                icon="message"
                title="No recent activity"
                copy="New posts from your subscribed boards will appear here."
              />
            )}
          </Panel>
          <Panel
            title="My message boards"
            subtitle="Your subscribed conversations"
          >
            {subscribed.length ? (
              subscribed.map((board) => (
                <BoardRow
                  key={board.id}
                  board={board}
                  onClick={() => openBoard(board.id)}
                />
              ))
            ) : (
              <EmptyInline
                icon="boards"
                title="No subscriptions yet"
                copy="Browse the available boards and subscribe to the ones you need."
              />
            )}
          </Panel>
        </div>
        <div>
          <Panel
            title="School-wide announcements"
            subtitle="Important updates from administration"
          >
            {announcements.length ? (
              announcements.map((announcement) => (
                <div className="announcement" key={announcement.id}>
                  <div className="announcement-top">
                    <Icon name="pin" size={12} /> {announcement.boardName}
                  </div>
                  <h3>{announcement.title}</h3>
                  {announcement.contentHtml ? (
                    <RichHtml
                      className="announcement-rich-body"
                      html={announcement.contentHtml}
                    />
                  ) : (
                    <p>{announcement.preview}</p>
                  )}
                  <div className="announcement-footer">
                    <span>{announcement.authorName}</span>
                    <span>
                      {new Date(announcement.publishedAt).toLocaleDateString(
                        "en-CA",
                        { month: "short", day: "numeric" },
                      )}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <EmptyInline
                icon="pin"
                title="No announcements yet"
                copy="Pinned updates from your administrators will appear here."
              />
            )}
          </Panel>
          <Panel title="Explore boards" subtitle="Find a conversation to join">
            {available.length ? (
              available.map((board) => (
                <BoardRow
                  key={board.id}
                  board={board}
                  onClick={() => openBoard(board.id)}
                />
              ))
            ) : (
              <EmptyInline
                icon="search"
                title="You’re up to date"
                copy="There are no other active boards to explore right now."
              />
            )}
          </Panel>
        </div>
      </div>
    </section>
  );
}
function Stat({
  icon,
  label,
  value,
  note,
  onClick,
}: {
  icon: string;
  label: string;
  value: string;
  note: string;
  onClick?: () => void;
}) {
  return (
    <button
      className="stat-card stat-card-button"
      onClick={onClick}
      type="button"
    >
      <span className="stat-label">{label}</span>
      <span className="stat-icon">
        <Icon name={icon} size={17} />
      </span>
      <div className="stat-value">
        {value}
        <span className="stat-note">{note}</span>
      </div>
    </button>
  );
}
function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <div className="panel-title">{title}</div>
          {subtitle && <div className="panel-subtitle">{subtitle}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}
function EmptyInline({
  icon,
  title,
  copy,
}: {
  icon: string;
  title: string;
  copy: string;
}) {
  return (
    <div className="empty-state" style={{ padding: "32px 20px" }}>
      <Icon name={icon} size={23} />
      <h3>{title}</h3>
      <p>{copy}</p>
    </div>
  );
}
function ActivityItem({
  activity,
  onClick,
}: {
  activity: Activity;
  onClick: () => void;
}) {
  return (
    <button
      className="activity-item"
      style={{
        width: "100%",
        textAlign: "left",
        background: "transparent",
        border: 0,
      }}
      onClick={onClick}
    >
      <span className={`dot ${activity.unread ? "unread" : ""}`} />
      <span className="avatar" style={{ width: 29, height: 29, fontSize: 9 }}>
        {activity.initials}
      </span>
      <span className="activity-copy">
        <span className="activity-title">{activity.title}</span>
        <span className="activity-meta">
          <strong>{activity.author}</strong>
          <span>in {activity.boardName}</span>
          <span>·</span>
          <span>{activity.replies} replies</span>
        </span>
        <span className="activity-preview">{activity.body}</span>
      </span>
      <span className="activity-time">{activity.time}</span>
    </button>
  );
}
function BoardRow({ board, onClick }: { board: Board; onClick: () => void }) {
  return (
    <button
      className="board-row"
      style={{
        width: "100%",
        textAlign: "left",
        border: 0,
        background: "transparent",
      }}
      onClick={onClick}
    >
      <span className={`board-colour ${board.colour}`}>{board.initials}</span>
      <span className="board-row-copy">
        <span className="board-row-title">{board.name}</span>
        <span className="board-row-meta">
          {board.subscribers} members · {board.lastActivity}
        </span>
      </span>
      {board.unread > 0 && (
        <span className="unread-count">{board.unread} new</span>
      )}
      <span className="board-chevron">
        <Icon name="arrow" size={14} />
      </span>
    </button>
  );
}

function BoardDirectory({
  boards,
  selectedBoardId,
  pendingIds,
  openBoard,
  onNewBoard,
}: {
  boards: Board[];
  selectedBoardId: string;
  pendingIds: string[];
  openBoard: (id: string) => void;
  onNewBoard: () => void;
}) {
  return (
    <section className="page-content board-directory">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Your staff workspace</p>
          <h1>Message boards</h1>
          <p>
            Browse every active conversation and choose which ones to follow.
          </p>
        </div>
        <button className="primary-btn" onClick={onNewBoard}>
          <Icon name="plus" size={14} /> Create board
        </button>
      </div>
      <div className="board-directory-grid">
        {boards.map((board) => (
          <button
            key={board.id}
            className={`board-directory-card ${selectedBoardId === board.id ? "selected" : ""}`}
            onClick={() => openBoard(board.id)}
          >
            <span className={`board-colour ${board.colour}`}>
              {board.initials}
            </span>
            <span className="board-directory-copy">
              <strong>{board.name}</strong>
              <RichHtml
                className="board-description-preview"
                html={descriptionHtml(board.description)}
              />
              <em>
                {board.subscribers} members ·{" "}
                {board.subscribed ? "Subscribed" : "Not subscribed"}
              </em>
              {pendingIds.includes(board.id) && <PendingSyncBadge />}
            </span>
            {board.unread > 0 && (
              <span className="unread-count">{board.unread} new</span>
            )}
          </button>
        ))}
        {boards.length === 0 && (
          <div className="panel empty-state">
            <Icon name="boards" size={25} />
            <h3>No boards yet</h3>
            <p>Create the first board for your school community.</p>
          </div>
        )}
      </div>
    </section>
  );
}

function BoardView({
  drafts,
  updateDraft,
  removeDraft,
  user,
  board,
  posts,
  search,
  onSearch,
  onSubmitSearch,
  onSubscribe,
  onBookmark,
  onDelete,
  bookmarked,
  onNewPost,
  highlightPostId,
  onSettings,
  pendingIds,
}: {
  drafts: WorkspaceDraft[];
  updateDraft: (draft: DraftInput) => void;
  removeDraft: (id: string) => void;
  user: User;
  board: Board;
  posts: Post[];
  search: string;
  onSearch: (value: string) => void;
  onSubmitSearch: () => void;
  onSubscribe: () => void;
  onBookmark: (id: string) => void;
  onDelete: (post: Post) => void;
  bookmarked: string[];
  onNewPost: () => void;
  highlightPostId: string;
  onSettings: () => void;
  pendingIds: string[];
}) {
  useEffect(() => {
    if (!highlightPostId || !posts.some((post) => post.id === highlightPostId))
      return;
    const timer = window.setTimeout(
      () =>
        document
          .getElementById(`post-${highlightPostId}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      80,
    );
    return () => window.clearTimeout(timer);
  }, [highlightPostId, posts]);
  const canManageBoard = user.role === "admin" || board.ownerId === user.id;
  return (
    <section className="page-content">
      <div className="board-page-head">
        <div className="board-title-wrap">
          <span className={`board-colour ${board.colour}`}>
            {board.initials}
          </span>
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>
              {board.category}{" "}
              <span style={{ color: "#adb8b6", margin: "0 5px" }}>·</span>{" "}
              {board.subscribers} members
            </div>
            <h1>{board.name}</h1>
            <RichHtml
              className="board-description"
              html={descriptionHtml(board.description)}
            />
          </div>
        </div>
        <div className="board-actions">
          <button
            className={board.subscribed ? "subscribed" : ""}
            onClick={onSubscribe}
          >
            {board.subscribed ? (
              <>
                <Icon name="check" size={13} /> Subscribed
              </>
            ) : (
              "Subscribe"
            )}
          </button>
          <button onClick={onNewPost} title="New post" aria-label="New post">
            <Icon name="plus" size={15} />
          </button>
          {canManageBoard && (
            <button
              onClick={onSettings}
              title="Board settings"
              aria-label="Board settings"
            >
              <Icon name="settings" size={15} />
            </button>
          )}
        </div>
      </div>
      <div className="board-layout">
        <div>
          <div
            className="search-box"
            style={{ width: "100%", marginBottom: 15 }}
          >
            <Icon name="search" size={14} />
            <input
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onSubmitSearch();
                }
              }}
              placeholder={`Search ${board.name}`}
            />
          </div>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              replyDraft={drafts.find(draft => draft.kind === "reply" && draft.postId === post.id)}
              editDraft={drafts.find(draft => draft.kind === "post" && draft.postId === post.id)}
              updateDraft={updateDraft}
              removeDraft={removeDraft}
              post={post}
              searchQuery={search}
              highlighted={post.id === highlightPostId}
              bookmarked={bookmarked.includes(post.id)}
              canManage={user.role === "admin" || post.authorId === user.id}
              onBookmark={() => onBookmark(post.id)}
              onDelete={() => onDelete(post)}
              pendingSync={pendingIds.includes(post.id)}
            />
          ))}
          {posts.length === 0 && (
            <div className="panel empty-state">
              <Icon name="message" size={24} />
              <h3>No posts yet</h3>
              <p>Be the first person to start a conversation on this board.</p>
            </div>
          )}
        </div>
        <div>
          <div className="panel side-panel">
            <h3 className="side-heading">About this board</h3>
            <div className="people-row">
              <span className="avatar teal">{board.initials}</span>
              <span className="people-copy">
                {board.subscribers} people are here
              </span>
            </div>
            <div className="detail-line">
              <Icon name="user" size={13} /> Owner{" "}
              <strong>{board.owner}</strong>
            </div>
            <div className="detail-line">
              <Icon name="bell" size={13} /> Notifications{" "}
              <strong>{board.subscribed ? "Enabled" : "Off"}</strong>
            </div>
            <div className="detail-line">
              <Icon name="clock" size={13} /> Status{" "}
              <strong>{board.archived ? "Archived" : "Active"}</strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
function PostCard({
  post,
  replyDraft,
  editDraft,
  updateDraft,
  removeDraft,
  searchQuery,
  bookmarked,
  canManage,
  highlighted,
  pendingSync,
  onBookmark,
  onDelete,
}: {
  post: Post;
  replyDraft?: WorkspaceDraft;
  editDraft?: WorkspaceDraft;
  updateDraft: (draft: DraftInput) => void;
  removeDraft: (id: string) => void;
  searchQuery?: string;
  bookmarked: boolean;
  canManage: boolean;
  onBookmark: () => void;
  onDelete: () => void;
  highlighted: boolean;
  pendingSync: boolean;
}) {
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(post.title);
  const [body, setBody] = useState(post.contentHtml || `<p>${post.body}</p>`);
  const [displayTitle, setDisplayTitle] = useState(post.title);
  const [displayBody, setDisplayBody] = useState(post.contentHtml || `<p>${post.body}</p>`);
  const editDraftId = useRef<string | undefined>(editDraft?.id);
  function startEdit() {
    editDraftId.current = editDraft?.id;
    setTitle(editDraft?.title || displayTitle);
    setBody(editDraft?.body || displayBody);
    setEditing(true);
  }
  useEffect(() => {
    if (highlighted && editDraft && canManage) {
      editDraftId.current = editDraft.id;
      setTitle(editDraft.title);
      setBody(editDraft.body);
      setEditing(true);
    }
  }, [highlighted, editDraft?.id, canManage]);
  function persistEdit(nextTitle: string, nextBody: string) {
    editDraftId.current ||= crypto.randomUUID();
    updateDraft({ id: editDraftId.current, kind: "post", boardId: post.boardId, postId: post.id, title: nextTitle, body: nextBody });
  }
  async function handleBookmark() {
    const response = await fetch(`/api/posts/${post.id}/bookmark`, {
      method: bookmarked ? "DELETE" : "POST",
    });
    if (response.ok) onBookmark();
  }
  async function handleDelete() {
    setDeleting(true);
    try {
      await onDelete();
    } finally {
      setDeleting(false);
    }
  }
  async function saveEdit() {
    setSaving(true);
    try {
      const response = await fetch(
        `/api/boards/${post.boardId}/posts/${post.id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title, contentHtml: body }),
        },
      );
      if (response.ok) {
        setDisplayTitle(title);
        setDisplayBody(body);
        setEditing(false);
        if (editDraftId.current) removeDraft(editDraftId.current);
        editDraftId.current = undefined;
      }
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <article
        id={`post-${post.id}`}
        className={`post-card ${post.pinned ? "pinned" : ""} ${highlighted ? "post-highlighted" : ""}`}
      >
        <div className="post-header">
          <span className="avatar">
            {post.avatarUrl ? (
              <img src={post.avatarUrl} alt="" />
            ) : (
              post.initials
            )}
          </span>
          <span className="post-author">
            <span className="post-author-line">
              <span className="post-author-name">{post.author}</span>
              {post.pinned && (
                <span className="pin-label">
                  <Icon name="pin" size={9} /> Pinned
                </span>
              )}
            </span>
            <span className="post-date">
              {post.published} at {post.time}
            </span>
          </span>
          {pendingSync && <PendingSyncBadge />}
        </div>
        <h2 className="post-title">{displayTitle}</h2>
        {displayBody ? (
          <RichHtml className="post-body" html={displayBody} />
        ) : (
          <p className="post-body">{post.body}</p>
        )}
        {post.replySearchPreview && (
          <p className="reply-search-match">
            <Icon name="message" size={12} /> Reply match:{" "}
            <HighlightedText
              value={post.replySearchPreview}
              query={searchQuery || ""}
            />
          </p>
        )}
        <div className="post-footer">
          <button
            onClick={handleBookmark}
            style={{ color: bookmarked ? "var(--teal)" : undefined }}
          >
            <Icon name="bookmark" size={13} /> {bookmarked ? "Saved" : "Save"}
          </button>
          {canManage && (
            <>
              <button onClick={startEdit}>Edit</button>
              <button
                className={`danger-action ${deleting ? "button-loading" : ""}`}
                onClick={handleDelete}
                disabled={deleting || saving}
              >
                <span className="button-label">Delete</span>
                {deleting && <Spinner />}
              </button>
            </>
          )}
        </div>
        <ThreadChat postId={post.id} boardId={post.boardId} postTitle={post.title} initialReplyCount={post.replies}
          draft={replyDraft} updateDraft={updateDraft} removeDraft={removeDraft} openDraft={highlighted} />
      </article>
      {editing && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2>Edit message</h2>
                <p>Update your post and keep the conversation current.</p>
              </div>
              <button className="modal-close" onClick={() => setEditing(false)}>
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Title</label>
                <input
                  className="form-input"
                  value={title}
                  onChange={(event) => { setTitle(event.target.value); persistEdit(event.target.value, body); }}
                />
              </div>
              <RichEditor initialContent={body} autosave saveStatus={editDraft?.sync}
                onChange={value => { setBody(value); persistEdit(title, value); }} />
            </div>
            <div className="modal-footer">
              <button
                className="secondary-btn"
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>
              <button
                className={`primary-btn ${saving ? "button-loading" : ""}`}
                onClick={() => void saveEdit()}
                disabled={saving || deleting || !title.trim()}
                aria-label="Save post changes"
                title="Save post changes"
              >
                <span className="button-label">
                  <Icon name="check" size={15} />
                </span>
                {saving && <Spinner />}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Bookmarks({
  posts,
  boards,
  openBoard,
  onRemove,
}: {
  posts: Post[];
  boards: Board[];
  openBoard: (boardId: string, postId?: string) => void;
  onRemove: (postId: string) => Promise<boolean>;
}) {
  const [busyId, setBusyId] = useState("");
  const groups = boards
    .map((board) => ({
      board,
      posts: posts.filter((post) => post.boardId === board.id),
    }))
    .filter((group) => group.posts.length);
  async function remove(postId: string) {
    setBusyId(postId);
    try {
      await onRemove(postId);
    } finally {
      setBusyId("");
    }
  }
  return (
    <section className="page-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Your library</p>
          <h1>Saved posts</h1>
          <p>Saved conversations organized by message board.</p>
        </div>
      </div>
      <div className="bookmark-groups">
        {groups.map((group) => (
          <div className="panel bookmark-group" key={group.board.id}>
            <div className="panel-header">
              <div>
                <div className="panel-title">{group.board.name}</div>
                <div className="panel-subtitle">
                  {group.posts.length} saved{" "}
                  {group.posts.length === 1 ? "post" : "posts"}
                </div>
              </div>
            </div>
            {group.posts.map((post) => (
              <div key={post.id} className="bookmark-item">
                <button
                  className="bookmark-open"
                  onClick={() => openBoard(post.boardId, post.id)}
                >
                  <span className={`board-colour ${group.board.colour}`}>
                    {group.board.initials}
                  </span>
                  <span className="bookmark-copy">
                    <strong>{post.title}</strong>
                    <small>
                      {post.author} · {post.published}
                    </small>
                    <em>{post.body}</em>
                  </span>
                  <Icon name="arrow" size={14} />
                </button>
                <button
                  className={`bookmark-remove danger-action ${busyId === post.id ? "button-loading" : ""}`}
                  onClick={() => void remove(post.id)}
                  disabled={busyId === post.id}
                  aria-label={`Remove ${post.title} from saved posts`}
                >
                  <span className="button-label">Remove</span>
                  {busyId === post.id && <Spinner />}
                </button>
              </div>
            ))}
          </div>
        ))}
        {posts.length === 0 && (
          <div className="panel empty-state">
            <Icon name="bookmark" size={24} />
            <h3>No saved posts</h3>
            <p>Save a post from any board to find it quickly later.</p>
          </div>
        )}
      </div>
    </section>
  );
}
function Archive({ schoolYears }: { schoolYears: SchoolYear[] }) {
  return (
    <section className="page-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Your school history</p>
          <h1>Past school years</h1>
          <p>Browse previous conversations and resources in read-only mode.</p>
        </div>
      </div>
      {schoolYears.length ? (
        <div className="dashboard-grid">
          <Panel
            title="Archived years"
            subtitle="Historical content is preserved"
          >
            {schoolYears.map((year) => (
              <div className="board-row" key={year.id}>
                <span className="board-colour blue">YR</span>
                <span className="board-row-copy">
                  <span className="board-row-title">{year.name}</span>
                  <span className="board-row-meta">Archived school year</span>
                </span>
                <span className="status-pill">Read only</span>
              </div>
            ))}
          </Panel>
        </div>
      ) : (
        <div className="panel empty-state">
          <Icon name="archive" size={26} />
          <h3>No archived school years</h3>
          <p>
            Historical school years will appear here after an administrator
            archives them.
          </p>
        </div>
      )}
    </section>
  );
}
function Preferences({
  user,
  boards,
  notify,
  onBoardPreferenceChange,
}: {
  user: User;
  boards: Board[];
  notify: (message: string) => void;
  onBoardPreferenceChange: (
    boardId: string,
    changes: Partial<
      Pick<Board, "notificationFrequency" | "allThreadReplies" | "subscribed">
    >,
  ) => void;
}) {
  async function update(
    boardId: string,
    changes: Partial<Pick<Board, "notificationFrequency" | "allThreadReplies">>,
  ) {
    const response = await fetch(`/api/boards/${boardId}/subscribe`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(changes),
    });
    if (!response.ok) {
      notify("Unable to update notification preference");
      return;
    }
    const data = await response.json();
    onBoardPreferenceChange(boardId, {
      notificationFrequency: data.notificationFrequency,
      allThreadReplies: data.allThreadReplies,
      subscribed: data.notificationFrequency !== "none",
    });
    notify("Notification preference updated");
  }
  return (
    <section className="page-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Make your workspace yours</p>
          <h1>Preferences</h1>
          <p>Choose how you stay in the loop across your school community.</p>
        </div>
      </div>
      {user && <section className="panel preferences-profile">
        <div className="panel-header">
          <div><div className="panel-title">Your profile</div><div className="panel-subtitle">Your staff workspace details</div></div>
          <a href="/profile" className="secondary-btn">Edit profile</a>
        </div>
        <div className="preferences-profile-details">
          <span className="profile-avatar-large">{user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials(user.name)}</span>
          <dl>
            <div><dt>Name</dt><dd>{user.name}</dd></div>
            <div><dt>First name</dt><dd>{user.firstName || user.name.split(/\s+/)[0]}</dd></div>
            <div><dt>Last name</dt><dd>{user.lastName || user.name.split(/\s+/).slice(1).join(" ") || "—"}</dd></div>
            <div><dt>School email</dt><dd>{user.email}</dd></div>
            <div><dt>Role</dt><dd>{user.staffRole || (user.role === "admin" ? "Administrator" : "Teacher")}</dd></div>
          </dl>
        </div>
        <GoogleAccountSettings />
      </section>}
      {user && <PushNotificationSettings notify={notify} />}
      <div className="panel" style={{ maxWidth: 760 }}>
        <div className="panel-header">
          <div>
            <div className="panel-title">Notification preferences</div>
            <div className="panel-subtitle">
              Your settings are saved per message board.
            </div>
          </div>
        </div>
        {boards.length ? (
          <div style={{ padding: "4px 19px 10px" }}>
            {boards.map((board) => (
              <div
                className="board-row"
                key={board.id}
                style={{ paddingLeft: 0, paddingRight: 0 }}
              >
                <span className={`board-colour ${board.colour}`}>
                  {board.initials}
                </span>
                <span className="board-row-copy">
                  <span className="board-row-title">{board.name}</span>
                  <span className="board-row-meta">
                    {board.subscribed ? "Subscribed" : "Not subscribed"}
                  </span>
                </span>
                {board.subscribed ? (
                  <>
                    <select
                      className="form-input"
                      style={{ width: 160, padding: "7px 8px", fontSize: 10 }}
                      value={board.notificationFrequency || "immediate"}
                      onChange={(event) =>
                        void update(board.id, {
                          notificationFrequency: event.target
                            .value as Board["notificationFrequency"],
                        })
                      }
                    >
                      <option value="immediate">Immediate</option>
                      <option value="daily">Daily digest</option>
                      <option value="none">No notifications</option>
                    </select>
                    <label className="board-reply-subscription">
                      <input
                        type="checkbox"
                        checked={Boolean(board.allThreadReplies)}
                        onChange={(event) =>
                          void update(board.id, {
                            allThreadReplies: event.target.checked,
                          })
                        }
                      />
                      <span>
                        <strong>All reply threads</strong>
                        <small>
                          Notify me about every reply here.
                        </small>
                      </span>
                    </label>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() =>
                        void update(board.id, {
                          notificationFrequency: "immediate",
                        })
                      }
                    >
                      Subscribe
                    </button>
                    <label className="board-reply-subscription">
                      <input
                        type="checkbox"
                        checked={false}
                        onChange={(event) => {
                          if (!event.target.checked) return;
                          void update(board.id, {
                            notificationFrequency: "immediate",
                            allThreadReplies: true,
                          });
                        }}
                      />
                      <span>
                        <strong>All reply threads</strong>
                        <small>
                          Subscribe and notify me about every reply here.
                        </small>
                      </span>
                    </label>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyInline
            icon="bell"
            title="No board preferences yet"
            copy="Your notification settings will appear here after you subscribe to a board."
          />
        )}
      </div>
    </section>
  );
}
function Composer({
  board,
  initialDraft,
  drafts,
  updateDraft,
  removeDraft,
  close,
  save,
}: {
  board: Board;
  initialDraft?: WorkspaceDraft;
  drafts: WorkspaceDraft[];
  updateDraft: (draft: DraftInput) => void;
  removeDraft: (id: string) => void;
  close: () => void;
  save: (
    title: string,
    body: string,
    status: "draft" | "published",
  ) => Promise<void>;
}) {
  const [draftId] = useState(() => initialDraft?.id || crypto.randomUUID());
  const [title, setTitle] = useState(initialDraft?.title || "");
  const [body, setBody] = useState(initialDraft?.body || "");
  const [error, setError] = useState("");
  const [pendingAction, setPendingAction] = useState<"draft" | "published" | null>(null);
  function persist(nextTitle: string, nextBody: string) {
    if (nextTitle.trim() || nextBody.replace(/<[^>]*>/g, "").trim())
      updateDraft({ id: draftId, kind: "post", boardId: board.id, title: nextTitle, body: nextBody });
  }
  async function submit(status: "draft" | "published") {
    if (status === "draft") { persist(title, body); close(); return; }
    if (!title.trim() || !body.replace(/<[^>]*>/g, "").trim()) return;
    setPendingAction(status);
    setError("");
    try {
      await save(title, body, status);
      removeDraft(draftId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to publish post.");
    } finally {
      setPendingAction(null);
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="modal">
        <div className="modal-header">
          <div>
            <h2>New post in {board.name}</h2>
            <p>Share something useful with your colleagues.</p>
          </div>
          <button className="modal-close" onClick={close}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label className="form-label" htmlFor="post-title">
              Title
            </label>
            <input
              id="post-title"
              className="form-input"
              value={title}
              onChange={(event) => { setTitle(event.target.value); persist(event.target.value, body); }}
              placeholder="Give your post a clear title"
              autoFocus
            />
          </div>
          <div className="form-group">
            <label className="form-label">Message</label>
            <RichEditor initialContent={initialDraft?.body || "<p></p>"} autosave
              saveStatus={drafts.find(item => item.id === draftId)?.sync}
              onChange={value => { setBody(value); persist(title, value); }} />
          </div>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <div className="editor-notice">
            <Icon name="bell" size={13} /> {board.subscribers} subscribed
            members will be notified according to their preferences.
          </div>
        </div>
        <div className="modal-footer">
          <button
            className={`secondary-btn ${pendingAction === "draft" ? "button-loading" : ""}`}
            disabled={Boolean(pendingAction) || (!title.trim() && !body.replace(/<[^>]*>/g, "").trim())}
            onClick={() => submit("draft")}
          >
            <span className="button-label">Save draft</span>
            {pendingAction === "draft" && <Spinner />}
          </button>
          <button
            className={`primary-btn ${pendingAction === "published" ? "button-loading" : ""}`}
            disabled={
              Boolean(pendingAction) || !title.trim() || !body.replace(/<[^>]*>/g, "").trim()
            }
            onClick={() => submit("published")}
          >
            <span className="button-label">
              <Icon name="send" size={13} /> Publish post
            </span>
            {pendingAction === "published" && <Spinner />}
          </button>
        </div>
      </div>
    </div>
  );
}
function BoardComposer({
  years,
  initialDraft,
  drafts,
  updateDraft,
  removeDraft,
  close,
  save,
}: {
  years: SchoolYear[];
  initialDraft?: WorkspaceDraft;
  drafts: WorkspaceDraft[];
  updateDraft: (draft: DraftInput) => void;
  removeDraft: (id: string) => void;
  close: () => void;
  save: (input: {
    name: string;
    description: string;
    category: string;
    schoolYearId: string;
  }) => Promise<void>;
}) {
  const [draftId] = useState(() => initialDraft?.id || crypto.randomUUID());
  const [name, setName] = useState(initialDraft?.title || "");
  const [description, setDescription] = useState(initialDraft?.body || "<p></p>");
  const [category, setCategory] = useState(initialDraft?.category || "Community");
  const [schoolYearId, setSchoolYearId] = useState(
    initialDraft?.schoolYearId || years.find((year) => !year.archived)?.id || "current",
  );
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  function persist(title: string, body: string, nextCategory = category, year = schoolYearId) {
    if (title.trim() || body.replace(/<[^>]*>/g, "").trim())
      updateDraft({ id: draftId, kind: "board", title, body, category: nextCategory, schoolYearId: year });
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !description.replace(/<[^>]*>/g, "").trim()) return;
    setBusy(true);
    setSubmitError("");
    try {
      await save({ name, description, category, schoolYearId });
      removeDraft(draftId);
    } catch {
      setSubmitError("Unable to create the board. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={submit}>
        <div className="modal-header">
          <div>
            <h2>Create a message board</h2>
            <p>You will own this board and can manage it later.</p>
          </div>
          <button type="button" className="modal-close" onClick={close} disabled={busy} aria-label="Close board composer">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label className="form-label" htmlFor="board-name">
              Board name
            </label>
            <input
              id="board-name"
              className="form-input"
              value={name}
              onChange={(event) => { setName(event.target.value); persist(event.target.value, description); }}
              placeholder="e.g. Grade 6 Planning"
              minLength={2}
              required
              autoFocus
            />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <RichEditor
              initialContent={description}
              autosave
              saveStatus={drafts.find(item => item.id === draftId)?.sync}
              onChange={value => { setDescription(value); persist(name, value); }}
            />
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="board-category">
                Category
              </label>
              <input
                id="board-category"
                className="form-input"
                value={category}
                onChange={(event) => { setCategory(event.target.value); persist(name, description, event.target.value); }}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="board-year">
                School year
              </label>
              <select
                id="board-year"
                className="form-input"
                value={schoolYearId}
                onChange={(event) => { setSchoolYearId(event.target.value); persist(name, description, category, event.target.value); }}
              >
                {years
                  .filter((year) => !year.archived)
                  .map((year) => (
                    <option key={year.id} value={year.id}>
                      {year.name}
                    </option>
                  ))}
                <option value="current">Current</option>
              </select>
            </div>
          </div>
        </div>
        <div className="modal-footer">
          {submitError && <p className="auth-error" role="alert">{submitError}</p>}
          <button
            type="button"
            className="secondary-btn"
            onClick={close}
            disabled={busy}
          >
            Cancel
          </button>
          <button type="button" className="secondary-btn" disabled={busy || (!name.trim() && !description.replace(/<[^>]*>/g, "").trim())}
            onClick={() => { persist(name, description); close(); }}>Save draft</button>
          <button
            className="primary-btn"
            aria-busy={busy}
            aria-label="Create board"
            disabled={
              busy ||
              !name.trim() ||
              !description.replace(/<[^>]*>/g, "").trim()
            }
          >
            {busy ? <span className="board-create-spinner" aria-hidden="true"><Icon name="spinner" size={18} /></span> :
              <><Icon name="plus" size={13} /> Create board</>}
          </button>
        </div>
      </form>
    </div>
  );
}
function BlankPage({
  eyebrow,
  title,
  copy,
  onAction,
}: {
  eyebrow: string;
  title: string;
  copy: string;
  onAction?: () => void;
}) {
  return (
    <section className="page-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p>{copy}</p>
        </div>
        {onAction && (
          <button className="primary-btn" onClick={onAction}>
            <Icon name="plus" size={14} /> Create board
          </button>
        )}
      </div>
      <div className="panel empty-state" style={{ maxWidth: 760 }}>
        <Icon name="boards" size={28} />
        <h3>Nothing here yet</h3>
        <p>{copy}</p>
      </div>
    </section>
  );
}
function mapPost(raw: any): Post {
  const date = raw.publishedAt
    ? new Date(raw.publishedAt)
    : new Date(raw.createdAt);
  return {
    id: raw.id,
    status: raw.status,
    boardId: raw.boardId,
    authorId: raw.authorId,
    title: raw.title,
    body:
      raw.searchText ||
      String(raw.contentHtml || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    contentHtml: raw.contentHtml,
    author: raw.authorName || "Staff member",
    initials: initials(raw.authorName || "Staff"),
    avatar: "teal",
    avatarUrl: raw.authorAvatarUrl || undefined,
    published: date.toLocaleDateString("en-CA", {
      month: "short",
      day: "numeric",
    }),
    time: date.toLocaleTimeString("en-CA", {
      hour: "numeric",
      minute: "2-digit",
    }),
    replies: raw.replyCount || 0,
    pinned: Boolean(raw.pinned),
    unread: false,
  };
}
function BoardSettings({
  board,
  close,
  save,
  remove,
}: {
  board: Board;
  close: () => void;
  save: (input: { name: string; description: string }) => Promise<void>;
  remove: () => Promise<void>;
}) {
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(
    descriptionHtml(board.description),
  );
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await save({ name, description });
    } finally {
      setBusy(false);
    }
  }
  async function confirmDelete() {
    setDeleteBusy(true);
    try {
      await remove();
    } finally {
      setDeleteBusy(false);
    }
  }
  return (
    <>
      <div className="modal-backdrop">
        <form className="modal" onSubmit={submit}>
          <div className="modal-header">
            <div>
              <h2>Board settings</h2>
              <p>Update the details staff see on this board.</p>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={close}
              disabled={busy || deleteBusy}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
          <div className="modal-body">
            <div className="form-group">
              <label className="form-label" htmlFor="settings-board-name">
                Board name
              </label>
              <input
                id="settings-board-name"
                className="form-input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Description</label>
              <RichEditor
                initialContent={description}
                onChange={setDescription}
              />
            </div>
          </div>
          <div className="modal-footer">
            <button
              type="button"
              className="secondary-btn danger-action"
              onClick={() => setConfirmingDelete(true)}
              disabled={busy || deleteBusy}
            >
              Delete board
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={close}
              disabled={busy || deleteBusy}
            >
              Cancel
            </button>
            <button
              className={`primary-btn ${busy ? "button-loading" : ""}`}
              disabled={
                busy ||
                deleteBusy ||
                !name.trim() ||
                !description.replace(/<[^>]*>/g, "").trim()
              }
            >
              <span className="button-label">Save changes</span>
              {busy && <Spinner />}
            </button>
          </div>
        </form>
      </div>
      {confirmingDelete && (
        <ConfirmModal
          title="Delete this board?"
          message={`This will hide “${board.name}” and its posts from the workspace. Historical records are retained.`}
          confirmLabel="Delete board"
          busy={deleteBusy}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </>
  );
}
function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
function descriptionHtml(value: string) {
  return /<\/?[a-z][\s\S]*>/i.test(value)
    ? value
    : `<p>${escapeHtml(value)}</p>`;
}
function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character] || character,
  );
}
function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "there";
}
function hasRichContent(html: string) {
  return Boolean(
    html.replace(/<[^>]*>/g, "").trim() ||
    /<(img|table|video|iframe)\b/i.test(html),
  );
}
