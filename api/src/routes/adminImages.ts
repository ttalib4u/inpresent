import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { pool } from "../db";
import { requireAuth, requireAdmin } from "../auth";
import { createUploadUrl, headObject, deleteObject } from "../r2";
import { IMAGE_SELECT, toImage, type ImageRow } from "../imageQueries";

export const adminImagesRouter = Router();
adminImagesRouter.use(requireAuth, requireAdmin);

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};
const MAX_BYTES = 50 * 1024 * 1024; // 50 MB

// 1) Ask for an upload link
const UploadUrlBody = z.object({
  contentType: z.string(),
  sizeBytes: z.number().int().positive(),
});

adminImagesRouter.post("/upload-url", async (req, res) => {
  const { contentType, sizeBytes } = UploadUrlBody.parse(req.body);

  const ext = ALLOWED_TYPES[contentType];
  if (!ext) {
    res.status(400).json({ error: "Only JPG, PNG, WebP, AVIF or GIF images are allowed" });
    return;
  }
  if (sizeBytes > MAX_BYTES) {
    res.status(400).json({ error: "Image is larger than 50 MB" });
    return;
  }

  const key = `images/${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
  const uploadUrl = await createUploadUrl(key, contentType);
  res.json({ key, uploadUrl });
});

// 2) Confirm upload and save details
const CreateImage = z.object({
  key: z.string().regex(/^images\/\d{4}\/[0-9a-f-]{36}\.(jpg|png|webp|avif|gif)$/, "Invalid upload key"),
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().max(5000).default(""),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});

adminImagesRouter.post("/", async (req, res) => {
  const body = CreateImage.parse(req.body);

  const head = await headObject(body.key);
  if (!head) {
    res.status(400).json({ error: "Upload not found in storage. Please try again." });
    return;
  }
  if (head.size > MAX_BYTES) {
    await deleteObject(body.key);
    res.status(400).json({ error: "Image is larger than 50 MB" });
    return;
  }

  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO images (r2_key, title, description, content_type, size_bytes, width, height, sort_order, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7,
             COALESCE((SELECT max(sort_order) FROM images), 0) + 1, $8)
     RETURNING id`,
    [body.key, body.title, body.description, head.contentType, head.size,
     body.width ?? null, body.height ?? null, req.user!.id]
  );

  const result = await pool.query<ImageRow>(`${IMAGE_SELECT} WHERE i.id = $1`, [rows[0].id]);
  res.status(201).json({ image: toImage(result.rows[0]) });
});

// List all (including hidden)
adminImagesRouter.get("/", async (_req, res) => {
  const { rows } = await pool.query<ImageRow>(`${IMAGE_SELECT} ORDER BY i.sort_order, i.id`);
  res.json({ images: rows.map(toImage) });
});

// Edit details / publish toggle
const UpdateImage = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).optional(),
  isPublished: z.boolean().optional(),
});

adminImagesRouter.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const body = UpdateImage.parse(req.body);

  const { rowCount } = await pool.query(
    `UPDATE images SET
        title        = COALESCE($2, title),
        description  = COALESCE($3, description),
        is_published = COALESCE($4, is_published),
        updated_at   = now()
      WHERE id = $1`,
    [id, body.title ?? null, body.description ?? null, body.isPublished ?? null]
  );
  if (!rowCount) {
    res.status(404).json({ error: "Image not found" });
    return;
  }

  const result = await pool.query<ImageRow>(`${IMAGE_SELECT} WHERE i.id = $1`, [id]);
  res.json({ image: toImage(result.rows[0]) });
});

// Delete (database row + file in R2)
adminImagesRouter.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { rows } = await pool.query<{ r2_key: string }>(
    "DELETE FROM images WHERE id = $1 RETURNING r2_key",
    [id]
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Image not found" });
    return;
  }

  try {
    await deleteObject(rows[0].r2_key);
  } catch (err) {
    console.error("R2 delete failed for", rows[0].r2_key, err);
  }
  res.json({ ok: true });
});

// Save a new order: { ids: [3, 1, 2, ...] } – every image id, in the order they should appear
const ReorderBody = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(1000),
});

adminImagesRouter.put("/order", async (req, res) => {
  const { ids } = ReorderBody.parse(req.body);
  if (new Set(ids).size !== ids.length) {
    res.status(400).json({ error: "The order contains the same image twice" });
    return;
  }

  // One statement: each id gets its position in the array (1, 2, 3, ...)
  await pool.query(
    `UPDATE images AS i
        SET sort_order = o.pos, updated_at = now()
       FROM unnest($1::int[]) WITH ORDINALITY AS o(id, pos)
      WHERE i.id = o.id`,
    [ids]
  );

  const { rows } = await pool.query<ImageRow>(`${IMAGE_SELECT} ORDER BY i.sort_order, i.id`);
  res.json({ images: rows.map(toImage) });
});