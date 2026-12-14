import { Router } from "express";
import { z } from "zod";
import { pool } from "../db";
import { requireAuth, requireAdmin } from "../auth";
import { commentsOpen } from "../settings";

export const adminSettingsRouter = Router();
adminSettingsRouter.use(requireAuth);

adminSettingsRouter.get("/", async (_req, res) => {
  res.json({ commentsOpen: await commentsOpen() });
});

const UpdateSettings = z.object({
  commentsOpen: z.boolean(),
});

adminSettingsRouter.patch("/", requireAdmin, async (req, res) => {
  const body = UpdateSettings.parse(req.body);
  await pool.query(
    `INSERT INTO settings (key, value, updated_at) VALUES ('comments_open', $1::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify(body.commentsOpen)]
  );
  res.json({ commentsOpen: body.commentsOpen });
});