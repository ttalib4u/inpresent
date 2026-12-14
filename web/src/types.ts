export type ImageItem = {
  id: number;
  url: string;
  title: string;
  description: string;
  contentType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  sortOrder: number;
  isPublished: boolean;
  createdAt: string;
  questionCount: number;
};

export type Answer = {
  id: number;
  body: string;
  createdAt: string;
  answeredBy: string | null;
  answeredById: number | null;
};

export type Question = {
  id: number;
  imageId: number;
  imageTitle: string;
  imageUrl: string;
  authorName: string;
  body: string;
  createdAt: string;
  answers: Answer[];
};

export type Account = {
  id: number;
  username: string;
  displayName: string;
  role: "admin" | "member";
  isActive: boolean;
  createdAt: string;
};

