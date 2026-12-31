"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, Spinner } from "./icons";
import { currentOfflineUser } from "@/lib/offline-runtime";
import { listOfflineOperations } from "@/lib/offline-storage";
import { DraftSaveStatus, type DraftInput } from "./use-workspace-drafts";
import type { WorkspaceDraft } from "@/lib/workspace-drafts";

type Message = {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  body: string;
  createdAt: string;
  editedAt?: string;
};
type TypingUser = { userId: string; name: string; avatarUrl?: string };
type Subscription = {
  enabled: boolean;
  watchedUserIds: string[];
  emailAllReplies: boolean;
  originalAuthor?: boolean;
};
type StaffMember = {
  id: string;
  name: string;
  role: "teacher" | "admin";
  avatarUrl?: string;
};
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "?";
const dateLabel = (value: string) =>
  new Date(value).toLocaleString("en-CA", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export function ThreadChat({
  postId,
  boardId,
  postTitle,
  draft: savedDraft,
  updateDraft: saveReplyDraft,
  removeDraft,
  openDraft,
  initialReplyCount,
}: {
  postId: string;
  boardId: string;
  postTitle: string;
  draft?: WorkspaceDraft;
  updateDraft: (draft: DraftInput) => void;
  removeDraft: (id: string) => void;
  openDraft: boolean;
  initialReplyCount: number;
}) {
  const [repliesCollapsed, setRepliesCollapsed] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState<TypingUser[]>([]);
  const [viewerId, setViewerId] = useState("");
  const [draft, setDraft] = useState(savedDraft?.body || "");
  const draftId = useRef<string | undefined>(savedDraft?.id);
  useEffect(() => {
    if (savedDraft && !draftId.current) {
      draftId.current = savedDraft.id;
      setDraft(savedDraft.body);
    }
    if (savedDraft && openDraft) { setComposerOpen(true); setRepliesCollapsed(false); }
  }, [savedDraft, openDraft]);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editingBody, setEditingBody] = useState("");
  const [savingMessageId, setSavingMessageId] = useState("");
  const [deleteMessageId, setDeleteMessageId] = useState("");
  const [deletingMessage, setDeletingMessage] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [directory, setDirectory] = useState<StaffMember[]>([]);
  const [subscription, setSubscription] = useState<Subscription>({
    enabled: false,
    watchedUserIds: [],
    emailAllReplies: false,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [pendingReplies, setPendingReplies] = useState<Record<string, "pending" | "failed">>({});
  const typingTimer = useRef<number>();
  const sendingRef = useRef(false);
  const settingsOpenRef = useRef(false);
  useEffect(() => {
    settingsOpenRef.current = settingsOpen;
  }, [settingsOpen]);
  const loadConversation = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setLoading(true);
      try {
        const response = await fetch(`/api/posts/${postId}/chat`, {
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Unable to load the conversation.");
        setMessages(data.messages || []);
        setTyping(data.typing || []);
        setViewerId(data.viewerId || "");
        // Never overwrite alert choices while the settings dialog is open.
        // Conversation polling continues for messages and typing indicators.
        if (!settingsOpenRef.current)
          setSubscription(
            data.subscription || {
              enabled: false,
              watchedUserIds: [],
              emailAllReplies: false,
            },
          );
        setError("");
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load the conversation.",
        );
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [postId],
  );
  useEffect(() => {
    if (repliesCollapsed || settingsOpen) return;
    void loadConversation(true);
    const poll = window.setInterval(() => void loadConversation(), 3000);
    return () => {
      window.clearInterval(poll);
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      void fetch(`/api/posts/${postId}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ typing: false }),
      });
    };
  }, [repliesCollapsed, settingsOpen, loadConversation, postId]);
  useEffect(() => {
    const refreshPendingReplies = () => {
      const user = currentOfflineUser();
      if (!user) {
        setPendingReplies({});
        return;
      }
      void listOfflineOperations(user.id)
        .then((operations) => {
          const next: Record<string, "pending" | "failed"> = {};
          operations.forEach((operation) => {
            if (operation.url === `/api/posts/${postId}/chat` && operation.method === "POST") {
              next[operation.id] = operation.status;
              return;
            }
            const target = operation.url.match(new RegExp(`^/api/posts/${postId}/chat/([^/]+)$`));
            if (target && (operation.method === "PATCH" || operation.method === "DELETE"))
              next[target[1]] = operation.status;
          });
          setPendingReplies(next);
        })
        .catch(() => setPendingReplies({}));
    };
    refreshPendingReplies();
    window.addEventListener("offline-queue-change", refreshPendingReplies);
    return () => window.removeEventListener("offline-queue-change", refreshPendingReplies);
  }, [postId]);
  useEffect(() => {
    if (!settingsOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !savingSettings) setSettingsOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [settingsOpen, savingSettings]);
  function setTypingState(active: boolean) {
    void fetch(`/api/posts/${postId}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ typing: active }),
    });
  }
  function updateDraft(value: string) {
    setDraft(value);
    if (value.trim()) {
      draftId.current ||= crypto.randomUUID();
      saveReplyDraft({ id: draftId.current, kind: "reply", boardId, postId, title: postTitle, body: value });
    } else if (draftId.current) {
      removeDraft(draftId.current);
      draftId.current = undefined;
    }
    if (value.trim()) {
      setTypingState(true);
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      typingTimer.current = window.setTimeout(
        () => setTypingState(false),
        5000,
      );
    } else setTypingState(false);
  }
  async function sendMessage() {
    const body = draft.trim();
    if (!body || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/posts/${postId}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Unable to send message.");
      setDraft("");
      if (draftId.current) removeDraft(draftId.current);
      draftId.current = undefined;
      setTypingState(false);
      setMessages((current) =>
        current.some((message) => message.id === data.message.id)
          ? current
          : [...current, data.message],
      );
    } catch (sendError) {
      setError(
        sendError instanceof Error
          ? sendError.message
          : "Unable to send message.",
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }
  async function saveMessage(messageId: string) {
    const body = editingBody.trim();
    if (!body) return;
    setSavingMessageId(messageId);
    try {
      const response = await fetch(`/api/posts/${postId}/chat/${messageId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to edit message.");
        return;
      }
      setMessages((current) =>
        current.map((message) =>
          message.id === messageId ? { ...message, ...data.message } : message,
        ),
      );
      setEditingId("");
      setEditingBody("");
    } finally {
      setSavingMessageId("");
    }
  }
  async function deleteMessage() {
    if (!deleteMessageId) return;
    setDeletingMessage(true);
    try {
      const response = await fetch(
        `/api/posts/${postId}/chat/${deleteMessageId}`,
        { method: "DELETE" },
      );
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to delete message.");
        return;
      }
      setMessages((current) =>
        current.filter((message) => message.id !== deleteMessageId),
      );
      setDeleteMessageId("");
    } finally {
      setDeletingMessage(false);
    }
  }
  async function openSettings() {
    setSettingsOpen(true);
    setError("");
    try {
      const [directoryResponse, subscriptionResponse] = await Promise.all([
        fetch("/api/staff-directory"),
        fetch(`/api/posts/${postId}/thread-subscription`),
      ]);
      const directoryData = await directoryResponse.json();
      const subscriptionData = await subscriptionResponse.json();
      if (!directoryResponse.ok || !subscriptionResponse.ok)
        throw new Error(
          directoryData.error ||
            subscriptionData.error ||
            "Unable to load notification settings.",
        );
      setDirectory(directoryData.users || []);
      setSubscription(
        subscriptionData.subscription || {
          enabled: false,
          watchedUserIds: [],
          emailAllReplies: false,
        },
      );
    } catch (settingsError) {
      setError(
        settingsError instanceof Error
          ? settingsError.message
          : "Unable to load notification settings.",
      );
    }
  }
  async function saveSettings() {
    setSavingSettings(true);
    setError("");
    try {
      const response = await fetch(`/api/posts/${postId}/thread-subscription`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(subscription),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Unable to save notification settings.");
      setSubscription(data.subscription);
      setSettingsOpen(false);
    } catch (settingsError) {
      setError(
        settingsError instanceof Error
          ? settingsError.message
          : "Unable to save notification settings.",
      );
    } finally {
      setSavingSettings(false);
    }
  }
  function toggleWatchedUser(id: string) {
    setSubscription((current) => ({
      ...current,
      enabled: current.watchedUserIds.includes(id) ? current.enabled : true,
      watchedUserIds: current.watchedUserIds.includes(id)
        ? current.watchedUserIds.filter((value) => value !== id)
        : [...current.watchedUserIds, id],
    }));
  }
  const groups: Array<[string, StaffMember[]]> = [
    [
      "Administrators",
      directory.filter(
        (person) => person.role === "admin" && person.id !== viewerId,
      ),
    ],
    [
      "Staff",
      directory.filter(
        (person) => person.role !== "admin" && person.id !== viewerId,
      ),
    ],
  ];
  const replyAlertsActive =
    subscription.enabled &&
    (subscription.originalAuthor ||
      subscription.emailAllReplies ||
      subscription.watchedUserIds.length > 0);
  return (
    <div
      className={`thread-chat ${repliesCollapsed ? "is-collapsed" : "is-open"}`}
    >
      <div className="thread-chat-toolbar">
        <button
          type="button"
          className="thread-toggle"
          onClick={() => setRepliesCollapsed((current) => !current)}
          aria-expanded={!repliesCollapsed}
        >
          <Icon name="message" size={13} />{" "}
          {repliesCollapsed
            ? `Show replies${initialReplyCount ? ` · ${initialReplyCount}` : ""}`
            : `Hide replies${initialReplyCount ? ` · ${initialReplyCount}` : ""}`}
        </button>
        {!repliesCollapsed && (
          <button
            type="button"
            className={`thread-settings-button ${replyAlertsActive ? "is-active" : ""}`}
            onClick={() => void openSettings()}
          >
            <Icon name="bell" size={13} />
            {replyAlertsActive ? "Reply alerts on" : "Reply alerts"}
          </button>
        )}
      </div>
      {!repliesCollapsed && (
        <div className="thread-chat-panel">
          {loading ? (
            <div className="thread-empty">
              <Spinner /> Loading conversation…
            </div>
          ) : messages.length ? (
            <div className="thread-messages">
              {messages.map((message) => (
                (() => {
                  const pendingStatus = pendingReplies[message.id];
                  const isOwn = message.authorId === viewerId || message.authorId === currentOfflineUser()?.id;
                  return (
                <div
                  className={`thread-message ${isOwn ? "is-own" : ""}`}
                  key={message.id}
                >
                  <span className="thread-avatar">
                    {message.authorAvatarUrl ? (
                      <img src={message.authorAvatarUrl} alt="" />
                    ) : (
                      initials(message.authorName)
                    )}
                  </span>
                  <div className="thread-message-content">
                    <div className="thread-message-meta">
                      <strong>{message.authorName}</strong>
                      <span>
                        {dateLabel(message.createdAt)}
                        {message.editedAt ? " · edited" : ""}
                      </span>
                      {pendingStatus && (
                        <span className={`status-pill offline-change-badge ${pendingStatus === "failed" ? "failed" : ""}`}>
                          {pendingStatus === "failed" ? "Needs attention" : "Waiting to sync"}
                        </span>
                      )}
                    </div>
                    {editingId === message.id ? (
                      <div className="thread-edit">
                        <textarea
                          value={editingBody}
                          onChange={(event) =>
                            setEditingBody(event.target.value)
                          }
                          aria-label="Edit chat message"
                        />
                        <div>
                          <button
                            type="button"
                            className={
                              savingMessageId === message.id
                                ? "button-loading"
                                : ""
                            }
                            onClick={() => void saveMessage(message.id)}
                            disabled={savingMessageId === message.id}
                            aria-label="Save chat message"
                            title="Save chat message"
                          >
                            <span className="button-label">
                              <Icon name="check" size={13} />
                            </span>
                            {savingMessageId === message.id && <Spinner />}
                          </button>
                          <button
                            type="button"
                            disabled={savingMessageId === message.id}
                            onClick={() => {
                              setEditingId("");
                              setEditingBody("");
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p>{message.body}</p>
                    )}
                    {isOwn &&
                      editingId !== message.id && (
                        <div className="thread-message-actions">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(message.id);
                              setEditingBody(message.body);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteMessageId(message.id)}
                          >
                            Delete
                          </button>
                        </div>
                      )}
                  </div>
                </div>
                  );
                })()
              ))}
            </div>
          ) : (
            <div className="thread-empty">
              No replies yet. Start the conversation.
            </div>
          )}
          {typing.length > 0 && (
            <div className="thread-typing">
              {typing.slice(0, 3).map((person) => (
                <span
                  className="thread-avatar typing-avatar"
                  key={person.userId}
                >
                  {person.avatarUrl ? (
                    <img src={person.avatarUrl} alt="" />
                  ) : (
                    initials(person.name)
                  )}
                </span>
              ))}
              <span>
                <strong>
                  {typing.length === 1
                    ? typing[0].name
                    : `${typing.length} people`}
                </strong>{" "}
                {typing.length === 1 ? "is" : "are"} typing
                <span className="typing-dots">
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            </div>
          )}
          {error && <p className="thread-error">{error}</p>}
          {composerOpen ? (
            <>
              <div className="thread-compose">
                <textarea
                  value={draft}
                  onChange={(event) => updateDraft(event.target.value)}
                  onBlur={() => setTypingState(false)}
                  onKeyDown={(event) => {
                    if (
                      (event.metaKey || event.ctrlKey) &&
                      event.key === "Enter"
                    ) {
                      event.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder="Write a reply…"
                  aria-label="Write a reply"
                />
                {draft.trim() && <DraftSaveStatus draft={savedDraft} />}
                <button
                  type="button"
                  className={`primary-btn thread-send-button ${sending ? "button-loading" : ""}`}
                  onClick={() => void sendMessage()}
                  disabled={!draft.trim() || sending}
                >
                  <span className="button-label">
                    <Icon name="send" size={13} /> Send
                  </span>
                  {sending && <Spinner />}
                </button>
              </div>
              <p className="thread-compose-hint">
                Press Ctrl/Cmd + Enter to send.
              </p>
            </>
          ) : (
            <button
              type="button"
              className="thread-reply-button"
              onClick={() => setComposerOpen(true)}
            >
              <Icon name="message" size={13} /> Reply
            </button>
          )}
        </div>
      )}
      {settingsOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="modal-backdrop"
            role="presentation"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget && !savingSettings)
                setSettingsOpen(false);
            }}
          >
            <section
              className="modal thread-settings-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={`thread-alert-title-${postId}`}
            >
              <div className="modal-header">
                <div>
                  <h2 id={`thread-alert-title-${postId}`}>Reply alerts</h2>
                  <p>
                    Choose whose replies should notify you in this conversation.
                  </p>
                </div>
                <button
                  className="modal-close"
                  onClick={() => setSettingsOpen(false)}
                  disabled={savingSettings}
                  aria-label="Close"
                >
                  <Icon name="close" size={17} />
                </button>
              </div>
              <div className="modal-body">
                <label className="thread-switch">
                  <input
                    type="checkbox"
                    checked={subscription.enabled}
                    onChange={(event) =>
                      setSubscription((current) => ({
                        ...current,
                        enabled: event.target.checked,
                      }))
                    }
                  />
                  <span>
                    <strong>Conversation notifications</strong>
                    <small>
                      {subscription.originalAuthor
                        ? "You started this post. You are subscribed by default, and can opt out here."
                        : "Receive alerts from the people you choose below."}
                    </small>
                  </span>
                </label>
                <label className="thread-switch">
                  <input
                    type="checkbox"
                    checked={subscription.emailAllReplies}
                    onChange={(event) =>
                      setSubscription((current) => ({
                        ...current,
                        emailAllReplies: event.target.checked,
                        enabled: event.target.checked || current.enabled,
                      }))
                    }
                  />
                  <span>
                    <strong>Email me every reply</strong>
                    <small>
                      Send an email for each new chat message in this
                      conversation.
                    </small>
                  </span>
                </label>
                <div className="thread-recipient-heading">
                  <strong>Notify me when these people reply</strong>
                  <span>
                    Send an in-app alert and email for the staff and
                    administrators you select.
                  </span>
                </div>
                {groups.map(([label, people]) =>
                  people.length ? (
                    <section className="thread-person-group" key={label}>
                      <h3>{label}</h3>
                      {people.map((person) => {
                        const watched = subscription.watchedUserIds.includes(
                          person.id,
                        );
                        return (
                          <label
                            className={`thread-person ${watched ? "is-watched" : ""}`}
                            key={person.id}
                          >
                            <input
                              type="checkbox"
                              checked={watched}
                              onChange={() => toggleWatchedUser(person.id)}
                            />
                            <span className="thread-avatar">
                              {person.avatarUrl ? (
                                <img src={person.avatarUrl} alt="" />
                              ) : (
                                initials(person.name)
                              )}
                            </span>
                            <span>
                              <strong>{person.name}</strong>
                              <small>
                                {person.role === "admin"
                                  ? "Administrator"
                                  : "Staff member"}
                                {watched && <em>Reply alerts on</em>}
                              </small>
                            </span>
                          </label>
                        );
                      })}
                    </section>
                  ) : null,
                )}
              </div>
              <div className="modal-footer">
                <button
                  className="secondary-btn"
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  disabled={savingSettings}
                >
                  Cancel
                </button>
                <button
                  className={`primary-btn thread-settings-save ${savingSettings ? "button-loading" : ""}`}
                  type="button"
                  onClick={() => void saveSettings()}
                  disabled={savingSettings}
                >
                  <span className="button-label">Save alerts</span>
                  {savingSettings && <Spinner />}
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
      {deleteMessageId &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="modal-backdrop"
            role="presentation"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget && !deletingMessage)
                setDeleteMessageId("");
            }}
          >
            <section
              className="modal confirm-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={`delete-reply-title-${postId}`}
            >
              <div className="modal-header">
                <div>
                  <h2 id={`delete-reply-title-${postId}`}>
                    Delete this reply?
                  </h2>
                  <p>
                    This permanently removes your reply from this conversation.
                  </p>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setDeleteMessageId("")}
                  disabled={deletingMessage}
                  aria-label="Close"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setDeleteMessageId("")}
                  disabled={deletingMessage}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`primary-btn danger-confirm ${deletingMessage ? "button-loading" : ""}`}
                  onClick={() => void deleteMessage()}
                  disabled={deletingMessage}
                >
                  <span className="button-label">Delete reply</span>
                  {deletingMessage && <Spinner />}
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
    </div>
  );
}
