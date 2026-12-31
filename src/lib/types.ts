export type Role = "teacher" | "admin";
export type NotificationFrequency = "immediate" | "daily" | "none";

export type Board = {
  id: string;
  name: string;
  description: string;
  category: string;
  colour: "mint" | "gold" | "lilac" | "blue" | "coral";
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
  notificationFrequency?: "immediate" | "daily" | "none";
  allThreadReplies?: boolean;
};

export type Post = {
  id: string;
  status?: "draft" | "published";
  boardId: string;
  authorId?: string;
  title: string;
  body: string;
  author: string;
  initials: string;
  avatar: "peach" | "teal" | "gold" | "lavender";
  avatarUrl?: string;
  published: string;
  time: string;
  replies: number;
  pinned?: boolean;
  unread?: boolean;
  contentHtml?: string;
  replySearchPreview?: string;
};

export type Activity = Post & {
  boardName: string;
  boardColour: Board["colour"];
};
