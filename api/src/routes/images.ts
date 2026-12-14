import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { pool } from "../db";
import { IMAGE_SELECT, toImage, type ImageRow } from "../imageQueries";
import { questionSelect, toQuestion, type QuestionRow } from "../questionQueries";
import { commentsOpen } from "../settings";
import { verifyTurnstile } from "../turnstile";

export const imagesRouter = Router();

// All published images, in order
imagesRouter.get("/", async (_req, res) => {
  const { rows } = await pool.query<ImageRow>(
    `${IMAGE_SELECT} WHERE i.is_published ORDER BY i.sort_order, i.id`
  );
  res.json({ images: rows.map(toImage) });
});

// Question feed for one image (newest first)
imagesRouter.get("/:id/questions", async (req, res) => {
  const imageId = Number(req.params.id);
  if (!Number.isInteger(imageId)) {
    res.status(400).json({ error: "Invalid image id" });
    return;
  }

  const [result, open] = await Promise.all([
    pool.query<QuestionRow>(
      `${questionSelect("q.image_id = $1 AND NOT q.is_hidden AND i.is_published")} ORDER BY q.created_at DESC`,
      [imageId]
    ),
    commentsOpen(),
  ]);

  res.json({ questions: result.rows.map(toQuestion), commentsOpen: open });
});

// Post a question
const askLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 100, // colleagues in one office share an IP address, so keep this generous
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "You've posted a lot of questions in a short time. Wait a few minutes and try again." },
});

const AskBody = z.object({
  authorName: z.string().trim().min(1, "Enter your name").max(60, "Names can be up to 60 characters"),
  body: z.string().trim().min(3, "Write your question").max(1000, "Questions can be up to 1000 characters"),
  turnstileToken: z.string().min(1, "Wait for the security check to finish, then post again"),
});

imagesRouter.post("/:id/questions", askLimiter, async (req, res) => {
  const imageId = Number(req.params.id);
  const body = AskBody.parse(req.body);

  if (!(await commentsOpen())) {
    res.status(403).json({ error: "Questions are closed." });
    return;
  }

  const image = await pool.query("SELECT 1 FROM images WHERE id = $1 AND is_published", [imageId]);
  if (!image.rowCount) {
    res.status(404).json({ error: "Image not found" });
    return;
  }

  if (!(await verifyTurnstile(body.turnstileToken, req.ip))) {
    res.status(400).json({ error: "The security check didn't pass. Try posting again." });
    return;
  }

  const { rows } = await pool.query<{ id: number }>(
    "INSERT INTO questions (image_id, author_name, body) VALUES ($1, $2, $3) RETURNING id",
    [imageId, body.authorName, body.body]
  );

  const result = await pool.query<QuestionRow>(questionSelect("q.id = $1"), [rows[0].id]);
  res.status(201).json({ question: toQuestion(result.rows[0]) });
});