export type Role = 'teacher' | 'admin';
export type NotificationFrequency = 'immediate' | 'daily' | 'none';

export type Board = {
  id: string;
  name: string;
  description: string;
  category: string;
  colour: 'mint' | 'gold' | 'lilac' | 'blue' | 'coral';
  owner: string;
  initials: string;
  subscribers: number;
  unread: number;
  lastActivity: string;
  subscribed: boolean;
  archived?: boolean;
  locked?: boolean;
  ownerId?: string;
  schoolYearId?: string;
  notificationFrequency?: 'immediate' | 'daily' | 'none';
};

export type Post = {
  id: string;
  boardId: string;
  authorId?: string;
  title: string;
  body: string;
  author: string;
  initials: string;
  avatar: 'peach' | 'teal' | 'gold' | 'lavender';
  published: string;
  time: string;
  replies: number;
  pinned?: boolean;
  unread?: boolean;
  contentHtml?: string;
};

export type Activity = Post & { boardName: string; boardColour: Board['colour'] };
