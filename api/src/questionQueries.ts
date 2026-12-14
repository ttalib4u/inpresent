import { publicUrl } from "./r2";

/** One row per question, with its answers as a JSON array (oldest first). */
export function questionSelect(where: string): string {
  return `
    SELECT q.id,
           q.image_id    AS "imageId",
           i.title       AS "imageTitle",
           i.r2_key      AS "imageKey",
           q.author_name AS "authorName",
           q.body,
           q.created_at  AS "createdAt",
           COALESCE(
             json_agg(
               json_build_object(
                 'id', a.id,
                 'body', a.body,
                 'createdAt', a.created_at,
                 'answeredBy', u.display_name,
                 'answeredById', a.answered_by
               ) ORDER BY a.created_at
             ) FILTER (WHERE a.id IS NOT NULL),
             '[]'::json
           ) AS answers
      FROM questions q
      JOIN images i ON i.id = q.image_id
      LEFT JOIN answers a ON a.question_id = q.id
      LEFT JOIN users u ON u.id = a.answered_by
     WHERE ${where}
     GROUP BY q.id, i.id`;
}

export type AnswerJson = {
  id: number;
  body: string;
  createdAt: string;
  answeredBy: string | null;
  answeredById: number | null;
};

export type QuestionRow = {
  id: number;
  imageId: number;
  imageTitle: string;
  imageKey: string;
  authorName: string;
  body: string;
  createdAt: string;
  answers: AnswerJson[];
};

export function toQuestion({ imageKey, ...rest }: QuestionRow) {
  return { ...rest, imageUrl: publicUrl(imageKey) };
}