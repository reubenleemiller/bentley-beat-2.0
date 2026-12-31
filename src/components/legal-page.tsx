'use client';

import { SiteBrand, useSiteSettings } from './site-settings';
import { WorkspaceTopbar } from './workspace-topbar';
import { ProfileMenu, NotificationDrawer, type HeaderUser, type HeaderNotification } from './workspace-header-menus';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useSearchProgress } from './search-progress';

export function LegalPage({ children }: { children: React.ReactNode }) {
  const site = useSiteSettings();
  const pathname = usePathname();
  const [viewer, setViewer] = useState<HeaderUser | null>(null);
  const [online, setOnline] = useState(true);
  const [notifications, setNotifications] = useState<HeaderNotification[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { trackSearch, progress: searchProgress } = useSearchProgress();
  const section = pathname === '/privacy-policy.html' ? 'Privacy policy' : pathname === '/terms-and-conditions.html' ? 'Terms and conditions' : 'About';

  useEffect(() => {
    const controller = new AbortController();
    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    void fetch('/api/auth/me', { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(async data => {
        if (!data?.user) return;
        setViewer({ name: data.user.name, email: data.user.email, avatarUrl: data.user.avatarUrl });
        const response = await fetch('/api/notifications', { signal: controller.signal, cache: 'no-store' });
        if (response.ok) {
          const result = await response.json();
          setNotifications(result.notifications || []);
        }
      })
      .catch(() => undefined);
    const frame = window.requestAnimationFrame(() => window.dispatchEvent(new Event('staffroom-screen-ready')));
    return () => {
      controller.abort();
      window.cancelAnimationFrame(frame);
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    function close(event: PointerEvent) {
      const target = event.target as HTMLElement;
      if (!target.closest('.profile-menu') && !target.closest('[title="Your profile"]')) setProfileOpen(false);
    }
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [profileOpen]);

  async function dismissNotification(id: string) {
    const response = await fetch('/api/notifications/' + encodeURIComponent(id), { method: 'DELETE' }).catch(() => null);
    if (response?.ok) setNotifications(current => current.filter(item => item.id !== id));
  }

  function searchWorkspace(query: string) {
    if (!query.trim()) return;
    void trackSearch(async () => undefined).then(() => {
      window.location.href = '/?q=' + encodeURIComponent(query.trim());
    });
  }
  const brand = <a href="/" className="topbar-brand" aria-label={site.name + ' home'}>
    <SiteBrand settings={site} />
  </a>;

  return (
    <div className="legal-page">
      {searchProgress}
      {viewer ? <WorkspaceTopbar
        siteName={site.name} brand={brand} section={section} online={online}
        search={search} onSearchChange={setSearch} onSearch={searchWorkspace}
        userName={viewer.name} avatarUrl={viewer.avatarUrl} unread={notifications.filter(item => item.status !== 'read').length}
        onNotifications={() => { setNotificationsOpen(current => !current); setProfileOpen(false); }}
        onProfile={() => { setProfileOpen(current => !current); setNotificationsOpen(false); }}
      >
        {profileOpen && <ProfileMenu user={viewer} offline={false} close={() => setProfileOpen(false)}
          setView={() => { window.location.href = '/?panel=preferences'; }}
          logout={() => { window.location.href = '/?panel=signout'; }} />}
      </WorkspaceTopbar> : <header className="topbar">
        <div className="breadcrumb branded-breadcrumb">{brand}<span className="breadcrumb-divider">/</span><span className="breadcrumb-section">{section}</span></div>
        <a href="/login" className="secondary-btn">Sign in</a>
      </header>}
      {notificationsOpen && <NotificationDrawer notifications={notifications} close={() => setNotificationsOpen(false)}
        dismiss={id => void dismissNotification(id)}
        openBoard={(boardId, postId) => {
          const params = new URLSearchParams({ board: boardId });
          if (postId) params.set('post', postId);
          window.location.href = '/?' + params.toString();
        }} />}
      <main className="legal-page-content">
        <article className="legal-page-document">
          <p className="eyebrow">Legal information</p>
          {children}
        </article>
      </main>
      <footer className="legal-page-footer">
        <div className="legal-page-bar">
          <SiteBrand settings={site} />
          {viewer && <a href="/" className="legal-profile-link">Back to workspace</a>}
          <nav className="legal-links" aria-label="Legal information">
            <a href="/privacy-policy.html">Privacy policy</a>
            <span aria-hidden="true">·</span>
            <a href="/terms-and-conditions.html">Terms and conditions</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
