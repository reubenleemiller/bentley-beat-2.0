export type WorkspaceDraft = {
  id: string;
  kind: "board" | "post" | "reply";
  title: string;
  body: string;
  boardId?: string;
  postId?: string;
  category?: string;
  schoolYearId?: string;
  updatedAt: number;
  sync?: "saving" | "saved" | "device" | "error";
};
