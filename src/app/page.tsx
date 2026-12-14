'use client';

import { useMemo, useState } from 'react';
import { activity as initialActivity, boards as initialBoards, posts as initialPosts } from '@/lib/demo-data';
import { Board, Post } from '@/lib/types';
import { Icon } from '@/components/icons';
import { RichEditor } from '@/components/rich-editor';

type View = 'home' | 'boards' | 'bookmarks' | 'archive' | 'settings';

const avatarClass: Record<Post['avatar'], string> = { peach: '', teal: 'teal', gold: '', lavender: 'teal' };

export default function StaffroomApp() {
  const [view, setView] = useState<View>('home');
  const [boards, setBoards] = useState(initialBoards);
  const [posts, setPosts] = useState(initialPosts);
  const [selectedBoardId, setSelectedBoardId] = useState('general');
  const [showComposer, setShowComposer] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [toast, setToast] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [bookmarked, setBookmarked] = useState<string[]>(['p5']);

  const selectedBoard = boards.find((board) => board.id === selectedBoardId) ?? boards[0];
  const selectedPosts = posts.filter((post) => post.boardId === selectedBoard.id);
  const filteredPosts = selectedPosts.filter((post) => `${post.title} ${post.body} ${post.author}`.toLowerCase().includes(globalSearch.toLowerCase()));

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(''), 2800);
  }

  function openBoard(boardId: string) {
    setSelectedBoardId(boardId);
    setView('boards');
    setShowMobileNav(false);
    setBoards((current) => current.map((board) => board.id === boardId ? { ...board, unread: 0 } : board));
  }

  function toggleSubscription(boardId: string) {
    setBoards((current) => current.map((board) => board.id === boardId ? { ...board, subscribed: !board.subscribed, subscribers: board.subscribers + (board.subscribed ? -1 : 1) } : board));
    notify(selectedBoard.subscribed ? `Unsubscribed from ${selectedBoard.name}` : `Subscribed to ${selectedBoard.name}`);
  }

  function publishPost(title: string, body: string) {
    const newPost: Post = { id: `p-${Date.now()}`, boardId: selectedBoard.id, title, body: body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), author: 'Elena Torres', initials: 'ET', avatar: 'peach', published: 'Just now', time: 'now', replies: 0, unread: false };
    setPosts((current) => [newPost, ...current]);
    setShowComposer(false);
    notify('Your post was published to the board');
  }

  const visibleActivity = useMemo(() => initialActivity.filter((item) => `${item.title} ${item.body} ${item.boardName}`.toLowerCase().includes(globalSearch.toLowerCase())), [globalSearch]);

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Icon name="message" size={18} stroke={2.1} /></span><span><span className="brand-name">staffroom</span><span className="brand-sub">Staff communication</span></span></div>
      <button className="mobile-menu" onClick={() => setShowMobileNav((open) => !open)}><Icon name="menu" size={21} /></button>
      <div className="nav-links" style={showMobileNav ? { display: 'block', position: 'absolute', top: 65, left: 0, right: 0, zIndex: 10, padding: '12px 16px 15px', background: 'var(--navy)' } : undefined}>
        <p className="nav-label">Workspace</p>
        <NavItem icon="home" label="Overview" active={view === 'home'} onClick={() => { setView('home'); setShowMobileNav(false); }} />
        <NavItem icon="boards" label="Message boards" active={view === 'boards'} count={boards.reduce((total, board) => total + board.unread, 0)} onClick={() => { setView('boards'); setShowMobileNav(false); }} />
        <NavItem icon="bookmark" label="Saved posts" active={view === 'bookmarks'} onClick={() => { setView('bookmarks'); setShowMobileNav(false); }} />
        <p className="nav-label" style={{ marginTop: 28 }}>Your school</p>
        <NavItem icon="archive" label="Past school years" active={view === 'archive'} onClick={() => { setView('archive'); setShowMobileNav(false); }} />
        <NavItem icon="settings" label="Preferences" active={view === 'settings'} onClick={() => { setView('settings'); setShowMobileNav(false); }} />
      </div>
      <div className="sidebar-spacer" />
      <div className="school-switcher"><span className="school-switcher-label">Current school year</span><strong>2025–2026 <span style={{ float: 'right', color: '#90adaa' }}>⌄</span></strong></div>
      <div className="user-mini"><span className="avatar">ET</span><span><span className="user-mini-name">Elena Torres</span><span className="user-mini-role">Teacher · Riverside School</span></span><span className="user-menu">•••</span></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="breadcrumb"><strong>Riverside School</strong><span style={{ margin: '0 8px', color: '#b3bdbc' }}>/</span>{view === 'home' ? 'Overview' : view === 'boards' ? selectedBoard.name : view === 'archive' ? 'Past school years' : view === 'bookmarks' ? 'Saved posts' : 'Preferences'}</div><div className="top-actions"><div className="search-box" style={{ width: 215 }}><Icon name="search" size={14} /><input value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Search Staffroom" /></div><button className="top-icon-btn" title="Notifications" onClick={() => notify('You have 8 unread notifications')}><Icon name="bell" size={17} /><span className="notification-dot" /></button><button className="top-icon-btn" title="Your profile"><span className="avatar teal" style={{ width: 26, height: 26, fontSize: 9 }}>ET</span></button></div></header>

      {view === 'home' && <Dashboard boards={boards} activity={visibleActivity} openBoard={openBoard} onNewPost={() => { setSelectedBoardId('general'); setShowComposer(true); }} />}
      {view === 'boards' && <BoardView board={selectedBoard} posts={filteredPosts} search={globalSearch} bookmarked={bookmarked} onSearch={setGlobalSearch} onSubscribe={() => toggleSubscription(selectedBoard.id)} onBookmark={(id) => setBookmarked((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} onNewPost={() => setShowComposer(true)} />}
      {view === 'bookmarks' && <Bookmarks posts={posts.filter((post) => bookmarked.includes(post.id))} openBoard={openBoard} />}
      {view === 'archive' && <Archive onOpen={() => notify('Archived content is available in read-only mode')} />}
      {view === 'settings' && <Preferences notify={notify} />}
    </main>

    {showComposer && <Composer board={selectedBoard} close={() => setShowComposer(false)} publish={publishPost} />}
    {toast && <div className="toast">{toast}</div>}
  </div>;
}

function NavItem({ icon, label, active, count, onClick }: { icon: string; label: string; active?: boolean; count?: number; onClick: () => void }) {
  return <button className={`nav-link ${active ? 'active' : ''}`} onClick={onClick}><span className="nav-icon"><Icon name={icon} size={16} /></span>{label}{count ? <span className="nav-count">{count}</span> : null}</button>;
}

function Dashboard({ boards, activity, openBoard, onNewPost }: { boards: Board[]; activity: (typeof initialActivity); openBoard: (id: string) => void; onNewPost: () => void }) {
  return <section className="page-content"><div className="page-heading"><div><p className="eyebrow">Monday, September 15, 2025</p><h1>Good morning, Elena <span aria-hidden="true">✦</span></h1><p>Here’s what’s happening across your staff community today.</p></div><button className="primary-btn" onClick={onNewPost}><Icon name="plus" size={15} stroke={2.1} /> New post</button></div>
    <div className="year-tabs"><button className="year-tab active">2025–2026</button><button className="year-tab"><span className="archive-dot" />2024–2025</button><button className="year-tab"><span className="archive-dot" />2023–2024</button><button className="year-tab" style={{ color: '#aeb9b7' }}>+ Add year</button></div>
    <div className="stats-grid"><Stat icon="message" label="Unread activity" value="10" note="across 3 boards" /><Stat icon="boards" label="My boards" value="5" note="4 subscribed" /><Stat icon="chart" label="Your activity" value="24" note="posts this term" /><Stat icon="clock" label="Last visit" value="8:42" note="this morning" /></div>
    <div className="dashboard-grid"><div><Panel title="Recent activity" subtitle="The latest from your subscribed boards" link="View all activity"><div>{activity.map((item) => <ActivityItem key={item.id} activity={item} onClick={() => openBoard(item.boardId)} />)}</div></Panel><Panel title="My message boards" subtitle="Your subscribed conversations"><div>{boards.filter((board) => board.subscribed).map((board) => <BoardRow key={board.id} board={board} onClick={() => openBoard(board.id)} />)}</div></Panel></div><div><Panel title="School-wide announcements" subtitle="Important updates from administration"><div className="announcement"><div className="announcement-top"><Icon name="pin" size={12} /> Pinned announcement</div><h3>Welcome back, Riverside team!</h3><p>We’re looking forward to a brilliant year together. Please take a moment to read through the updated staff handbook before Friday.</p><div className="announcement-footer"><span>Elena Torres · Principal</span><span>Sep 2</span></div></div><button className="panel-link" style={{ margin: '0 19px 16px' }}>View all announcements <Icon name="arrow" size={11} /></button></Panel><Panel title="Explore boards" subtitle="Find a conversation to join"><div>{boards.filter((board) => !board.subscribed).map((board) => <BoardRow key={board.id} board={board} onClick={() => openBoard(board.id)} />)}</div><div style={{ padding: '12px 19px 16px' }}><button className="secondary-btn" style={{ width: '100%', justifyContent: 'center' }}><Icon name="boards" size={14} /> Browse all boards</button></div></Panel></div></div>
  </section>;
}

function Stat({ icon, label, value, note }: { icon: string; label: string; value: string; note: string }) { return <div className="stat-card"><span className="stat-label">{label}</span><span className="stat-icon"><Icon name={icon} size={17} /></span><div className="stat-value">{value}<span className="stat-note">{note}</span></div></div>; }
function Panel({ title, subtitle, link, children }: { title: string; subtitle?: string; link?: string; children: React.ReactNode }) { return <div className="panel"><div className="panel-header"><div><div className="panel-title">{title}</div>{subtitle && <div className="panel-subtitle">{subtitle}</div>}</div>{link && <button className="panel-link">{link} <Icon name="arrow" size={11} /></button>}</div>{children}</div>; }
function ActivityItem({ activity, onClick }: { activity: (typeof initialActivity)[number]; onClick: () => void }) { return <button className="activity-item" style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 0 }} onClick={onClick}><span className={`dot ${activity.unread ? 'unread' : ''}`} /><span className="avatar" style={{ width: 29, height: 29, fontSize: 9 }}>{activity.initials}</span><span className="activity-copy"><span className="activity-title">{activity.title}</span><span className="activity-meta"><strong>{activity.author}</strong><span>in {activity.boardName}</span><span>·</span><span>{activity.replies} replies</span></span><span className="activity-preview">{activity.body}</span></span><span className="activity-time">{activity.time}</span></button>; }
function BoardRow({ board, onClick }: { board: Board; onClick: () => void }) { return <button className="board-row" style={{ width: '100%', textAlign: 'left', border: 0, background: 'transparent' }} onClick={onClick}><span className={`board-colour ${board.colour}`}>{board.initials}</span><span className="board-row-copy"><span className="board-row-title">{board.name}</span><span className="board-row-meta">{board.subscribers} members · Active {board.lastActivity}</span></span>{board.unread > 0 && <span className="unread-count">{board.unread} new</span>}<span className="board-chevron"><Icon name="arrow" size={14} /></span></button>; }

function BoardView({ board, posts, search, onSearch, onSubscribe, onBookmark, bookmarked, onNewPost }: { board: Board; posts: Post[]; search: string; onSearch: (value: string) => void; onSubscribe: () => void; onBookmark: (id: string) => void; bookmarked: string[]; onNewPost: () => void }) {
  return <section className="page-content"><div className="board-page-head"><div className="board-title-wrap"><span className={`board-colour ${board.colour}`}>{board.initials}</span><div><div className="eyebrow" style={{ marginBottom: 6 }}>{board.category} <span style={{ color: '#adb8b6', margin: '0 5px' }}>·</span> {board.subscribers} members</div><h1>{board.name}</h1><p>{board.description}</p></div></div><div className="board-actions"><button className={board.subscribed ? 'subscribed' : ''} onClick={onSubscribe}>{board.subscribed ? <><Icon name="check" size={13} /> Subscribed</> : 'Subscribe'}</button><button title="Board settings"><Icon name="settings" size={15} /></button><button onClick={onNewPost} title="New post"><Icon name="plus" size={15} /></button></div></div><div className="board-layout"><div><div className="search-box" style={{ width: '100%', marginBottom: 15 }}><Icon name="search" size={14} /><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder={`Search ${board.name}`} /></div>{posts.map((post) => <PostCard key={post.id} post={post} bookmarked={bookmarked.includes(post.id)} onBookmark={() => onBookmark(post.id)} />)}{posts.length === 0 && <div className="panel empty-state"><Icon name="search" size={24} /><h3>No posts found</h3><p>Try a different search term or clear your board search.</p></div>}</div><div><div className="panel side-panel"><h3 className="side-heading">About this board</h3><div className="people-row"><span className="avatar teal">ET</span><span className="avatar">MC</span><span className="avatar" style={{ background: '#e9d6a8' }}>JB</span><span className="people-copy">{board.subscribers} people are here</span></div><div className="detail-line"><Icon name="user" size={13} /> Owner <strong>{board.owner}</strong></div><div className="detail-line"><Icon name="bell" size={13} /> Notifications <strong>Daily digest</strong></div><div className="detail-line"><Icon name="clock" size={13} /> Created <strong>Aug 28, 2025</strong></div></div><div className="panel side-panel"><h3 className="side-heading">Board shortcuts</h3><button className="panel-link" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}><Icon name="bookmark" size={13} /> Saved posts</button><button className="panel-link" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="bell" size={13} /> Notification preferences</button></div></div></div></section>;
}

function PostCard({ post, bookmarked, onBookmark }: { post: Post; bookmarked: boolean; onBookmark: () => void }) { return <article className={`post-card ${post.pinned ? 'pinned' : ''}`}><div className="post-header"><span className={`avatar ${avatarClass[post.avatar]}`}>{post.initials}</span><span className="post-author"><span className="post-author-line"><span className="post-author-name">{post.author}</span>{post.pinned && <span className="pin-label"><Icon name="pin" size={9} /> Pinned</span>}</span><span className="post-date">{post.published} at {post.time}</span></span><button className="top-icon-btn"><Icon name="more" size={16} /></button></div><h2 className="post-title">{post.title}</h2><p className="post-body">{post.body}</p><div className="post-footer"><button><Icon name="message" size={13} /> {post.replies} replies</button><button onClick={onBookmark} style={{ color: bookmarked ? 'var(--teal)' : undefined }}><Icon name="bookmark" size={13} /> {bookmarked ? 'Saved' : 'Save'}</button><span className="post-more">•••</span></div></article>; }

function Bookmarks({ posts, openBoard }: { posts: Post[]; openBoard: (id: string) => void }) { return <section className="page-content"><div className="page-heading"><div><p className="eyebrow">Your library</p><h1>Saved posts</h1><p>Keep useful conversations close at hand.</p></div></div><div style={{ maxWidth: 800 }}>{posts.map((post) => <button key={post.id} className="panel" style={{ width: '100%', padding: 20, marginBottom: 12, textAlign: 'left', border: 0 }} onClick={() => openBoard(post.boardId)}><div className="activity-title">{post.title}</div><div className="activity-meta" style={{ marginTop: 6 }}><strong>{post.author}</strong><span>·</span><span>{post.published}</span></div><div className="activity-preview">{post.body}</div></button>)}{posts.length === 0 && <div className="panel empty-state"><Icon name="bookmark" size={24} /><h3>Your saved posts will appear here</h3><p>Save a post from any board to find it quickly later.</p></div>}</div></section>; }
function Archive({ onOpen }: { onOpen: () => void }) { return <section className="page-content"><div className="page-heading"><div><p className="eyebrow">Your school history</p><h1>Past school years</h1><p>Browse previous conversations and resources in read-only mode.</p></div></div><div className="dashboard-grid"><div><Panel title="Archived years" subtitle="Historical content is preserved"><button className="board-row" style={{ width: '100%', textAlign: 'left', border: 0, background: 'transparent' }} onClick={onOpen}><span className="board-colour blue">24</span><span className="board-row-copy"><span className="board-row-title">2024–2025</span><span className="board-row-meta">12 boards · Archived June 30, 2025</span></span><span className="status-pill">Read only</span><span className="board-chevron"><Icon name="arrow" size={14} /></span></button><button className="board-row" style={{ width: '100%', textAlign: 'left', border: 0, background: 'transparent' }} onClick={onOpen}><span className="board-colour lilac">23</span><span className="board-row-copy"><span className="board-row-title">2023–2024</span><span className="board-row-meta">10 boards · Archived June 28, 2024</span></span><span className="status-pill">Read only</span><span className="board-chevron"><Icon name="arrow" size={14} /></span></button></Panel></div><div className="panel empty-state"><Icon name="archive" size={26} /><h3>Nothing gets lost</h3><p>Archived boards, posts, files, and authorship are kept available for your reference.</p></div></div></section>; }
function Preferences({ notify }: { notify: (message: string) => void }) { return <section className="page-content"><div className="page-heading"><div><p className="eyebrow">Make Staffroom yours</p><h1>Preferences</h1><p>Choose how you stay in the loop across your school community.</p></div></div><div className="panel" style={{ maxWidth: 760 }}><div className="panel-header"><div><div className="panel-title">Email notifications</div><div className="panel-subtitle">Your settings are saved per message board.</div></div><span className="status-pill">All changes saved</span></div><div style={{ padding: '4px 19px 10px' }}>{initialBoards.slice(0, 4).map((board, index) => <div className="board-row" key={board.id} style={{ paddingLeft: 0, paddingRight: 0 }}><span className={`board-colour ${board.colour}`}>{board.initials}</span><span className="board-row-copy"><span className="board-row-title">{board.name}</span><span className="board-row-meta">{index === 0 ? 'Immediate notifications' : index === 1 ? 'Daily digest at 4:00 PM' : 'No email notifications'}</span></span><select className="form-input" style={{ width: 160, padding: '7px 8px', fontSize: 10 }} defaultValue={index === 0 ? 'immediate' : index === 1 ? 'daily' : 'none'} onChange={() => notify('Notification preference updated')}><option value="immediate">Immediate</option><option value="daily">Daily digest</option><option value="none">No emails</option></select></div>)}</div><div className="modal-footer" style={{ borderTop: '1px solid var(--line)' }}><button className="secondary-btn" onClick={() => notify('Digest preview sent to your inbox')}><Icon name="send" size={13} /> Send me a test digest</button></div></div></section>; }

function Composer({ board, close, publish }: { board: Board; close: () => void; publish: (title: string, body: string) => void }) { const [title, setTitle] = useState(''); const [body, setBody] = useState(''); return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><div className="modal"><div className="modal-header"><div><h2>New post in {board.name}</h2><p>Share something useful with your colleagues.</p></div><button className="modal-close" onClick={close}><Icon name="close" size={18} /></button></div><div className="modal-body"><div className="form-group"><label className="form-label" htmlFor="post-title">Title</label><input id="post-title" className="form-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Give your post a clear title" autoFocus /></div><div className="form-group"><label className="form-label">Message</label><RichEditor onChange={setBody} /></div><div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#81908f', fontSize: 10 }}><Icon name="bell" size={13} /> {board.subscribers} subscribed members will be notified according to their preferences.</div></div><div className="modal-footer"><button className="secondary-btn" onClick={close}>Save draft</button><button className="primary-btn" disabled={!title.trim() || !body.replace(/<[^>]*>/g, '').trim()} onClick={() => publish(title, body)}><Icon name="send" size={13} /> Publish post</button></div></div></div>; }
