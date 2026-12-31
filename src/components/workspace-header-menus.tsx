'use client';

import { Icon } from './icons';

export type HeaderUser = { name: string; email: string; avatarUrl?: string };
export type HeaderNotification = {
  id: string; boardId: string; postId?: string; boardName: string; postTitle: string;
  type: string; status: string; createdAt: string; authorName?: string; authorAvatarUrl?: string; preview?: string;
};
function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';
}

export function ProfileMenu({
  user,
  setView,
  logout,
  close,
  offline,
  openOfflineProfile,
}: {
  user: HeaderUser;
  setView: (view: "settings") => void;
  logout: () => void;
  close: () => void;
  offline: boolean;
  openOfflineProfile?: () => void;
}) {
  return (
    <div className="profile-menu">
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
          if (offline) {
            openOfflineProfile?.();
            close();
          } else {
            window.location.href = "/profile";
          }
        }}
      >
        <Icon name="user" size={14} /> Profile
      </button>
      <button
        onClick={() => {
          setView("settings");
          close();
        }}
      >
        <Icon name="preferences" size={14} /> Preferences
      </button>
      <button onClick={logout}>
        <Icon name="signout" size={14} /> Sign out
      </button>
    </div>
  );
}
export function NotificationDrawer({
  notifications,
  openBoard,
  dismiss,
  close,
}: {
  notifications: HeaderNotification[];
  openBoard: (id: string, postId?: string) => void;
  dismiss: (id: string) => void;
  close: () => void;
}) {
  return (
    <aside className="notification-drawer" aria-label="Notifications">
      <div className="drawer-header">
        <div>
          <p className="eyebrow">Your activity</p>
          <h2>Notifications</h2>
        </div>
        <button
          className="modal-close"
          onClick={close}
          aria-label="Close notifications"
        >
          <Icon name="close" size={17} />
        </button>
      </div>
      {notifications.length ? (
        notifications.map((notification) => (
          <div className="notification-item" key={notification.id}>
            <button
              className="notification-open"
              onClick={() =>
                openBoard(notification.boardId, notification.postId)
              }
            >
              <span className="notification-item-dot" />
              <span>
                <strong>
                  {notification.authorName
                    ? `${notification.authorName} replied to ${notification.postTitle}`
                    : notification.postTitle}
                </strong>
                <small>
                  {notification.boardName} ·{" "}
                  {new Date(notification.createdAt).toLocaleString()}
                </small>
                {notification.preview && <em>{notification.preview}</em>}
              </span>
            </button>
            <button
              className="notification-dismiss"
              type="button"
              aria-label={`Remove notification for ${notification.postTitle}`}
              onClick={() => dismiss(notification.id)}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        ))
      ) : (
        <div className="empty-state">
          <Icon name="bell" size={22} />
          <h3>Nothing new</h3>
          <p>Notifications about subscribed boards will appear here.</p>
        </div>
      )}
    </aside>
  );
}

