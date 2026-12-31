'use client';

import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';

type Props = {
  siteName: string;
  brand?: ReactNode;
  section: string;
  online: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  onSearch: (query: string) => void;
  onNotifications: () => void;
  onProfile: () => void;
  userName: string;
  avatarUrl?: string;
  unread?: number;
  extraStatus?: ReactNode;
  children?: ReactNode;
};

export function WorkspaceTopbar({ siteName, brand, section, online, search, onSearchChange, onSearch, onNotifications, onProfile, userName, avatarUrl, unread = 0, extraStatus, children }: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!searchOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    input.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      trigger.current?.focus();
    };
  }, [searchOpen]);
  const initials = userName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';
  return <header className="topbar">
    <div className={'breadcrumb' + (brand ? ' branded-breadcrumb' : '')}>{brand || <strong>{siteName}</strong>}<span className="breadcrumb-divider">/</span><span className="breadcrumb-section">{section}</span></div>
    <div className="top-actions">
      <span className={'status-pill connection-status ' + (online ? 'online' : 'offline')}>{online ? 'Online' : 'Offline'}</span>
      {extraStatus}
      <button ref={trigger} type="button" className="top-icon-btn header-search-trigger" title={'Search ' + siteName}
        aria-label={'Search ' + siteName} aria-haspopup="dialog" aria-expanded={searchOpen}
        onClick={() => { setDraft(search); setSearchOpen(true); }}>
        <Icon name="search" size={17} />
      </button>
      {searchOpen && createPortal(
        <div className="header-search-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
          <div ref={dialog} className="header-search-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}
            onKeyDown={event => {
              if (event.key === 'Escape') { event.preventDefault(); setSearchOpen(false); }
              if (event.key === 'Tab') {
                const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input') || []);
                if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items[items.length - 1]?.focus(); }
                else if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0]?.focus(); }
              }
            }}>
            <div className="header-search-heading">
              <h2 id={titleId}>Search {siteName}</h2>
              <button type="button" className="modal-close" aria-label="Close search" onClick={() => setSearchOpen(false)}><Icon name="close" size={18} /></button>
            </div>
            <form onSubmit={event => {
              event.preventDefault();
              const query = draft.trim();
              if (!query) return;
              onSearchChange(query);
              setSearchOpen(false);
              onSearch(query);
            }}>
              <label className="search-box header-search-input">
                <Icon name="search" size={17} />
                <input ref={input} value={draft} onChange={event => setDraft(event.target.value)}
                  placeholder="Search boards, posts and replies" aria-label="Search boards, posts and replies" />
              </label>
              <div className="header-search-footer">
                <button type="button" className="secondary-btn" onClick={() => setSearchOpen(false)}>Cancel</button>
                <button type="submit" className="primary-btn" disabled={!draft.trim()}>Search</button>
              </div>
            </form>
          </div>
        </div>, document.body
      )}
      <button className="top-icon-btn" title="Notifications" aria-label="Notifications" onClick={onNotifications}>
        <Icon name="bell" size={17} />
        {unread > 0 && <span className="notification-dot" aria-label={unread + ' unread notifications'}>{unread > 99 ? '99+' : unread}</span>}
      </button>
      <button className="top-icon-btn" title="Your profile" aria-label="Your profile" onClick={onProfile}>
        <span className={'avatar teal' + (avatarUrl ? ' has-avatar-image' : '')} style={{ width: 26, height: 26, fontSize: 9 }}>{avatarUrl ? <img src={avatarUrl} alt="" /> : initials}</span>
      </button>
    </div>
    {children}
  </header>;
}
