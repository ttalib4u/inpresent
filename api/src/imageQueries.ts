import { publicUrl } from "./r2";

export const IMAGE_SELECT = `
  SELECT i.id, i.r2_key, i.title, i.description, i.content_type,
         i.size_bytes::int AS size_bytes, i.width, i.height,
         i.sort_order, i.is_published, i.created_at,
         (SELECT count(*)::int FROM questions q WHERE q.image_id = i.id) AS question_count
    FROM images i`;

export type ImageRow = {
  id: number;
  r2_key: string;
  title: string;
  description: string;
  content_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  sort_order: number;
  is_published: boolean;
  created_at: string;
  question_count: number;
};

export function toImage(r: ImageRow) {
  return {
    id: r.id,
    url: publicUrl(r.r2_key),
    title: r.title,
    description: r.description,
    contentType: r.content_type,
    sizeBytes: r.size_bytes,
    width: r.width,
    height: r.height,
    sortOrder: r.sort_order,
    isPublished: r.is_published,
    createdAt: r.created_at,
    questionCount: r.question_count,
  };
}