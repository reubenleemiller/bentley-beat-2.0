import { SessionUser } from './auth';

export function canManageBoard(user: SessionUser, board: { ownerId: string }) { return user.role === 'admin' || user.id === board.ownerId; }
export function canManagePost(user: SessionUser, post: { authorId: string }) { return user.role === 'admin' || user.id === post.authorId; }
export function canPublish(board: { archived?: boolean; locked?: boolean }, user: SessionUser) { return user.role === 'admin' || (!board.archived && !board.locked); }
