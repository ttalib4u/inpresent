import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../db";
import { requireAuth, requireAdmin } from "../auth";

export const usersRouter = Router();
usersRouter.use(requireAuth, requireAdmin);

const USER_COLUMNS = `id, username, display_name AS "displayName", role,
  is_active AS "isActive", created_at AS "createdAt"`;

usersRouter.get("/", async (_req, res) => {
  const { rows } = await pool.query(`SELECT ${USER_COLUMNS} FROM users ORDER BY created_at`);
  res.json({ users: rows });
});

const CreateUser = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, "Username can only use letters, numbers, . _ -"),
  displayName: z.string().trim().min(1, "Name is required").max(60),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.enum(["admin", "member"]).default("member"),
});

usersRouter.post("/", async (req, res) => {
  const body = CreateUser.parse(req.body);
  const hash = await bcrypt.hash(body.password, 12);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (username, display_name, password_hash, role)
       VALUES ($1, $2, $3, $4) RETURNING ${USER_COLUMNS}`,
      [body.username, body.displayName, hash, body.role]
    );
    res.status(201).json({ user: rows[0] });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      res.status(409).json({ error: "That username is already taken" });
      return;
    }
    throw err;
  }
});

const UpdateUser = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  password: z.string().min(8, "Password must be at least 8 characters").optional(),
  role: z.enum(["admin", "member"]).optional(),
  isActive: z.boolean().optional(),
});

usersRouter.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid user id" });
    return;
  }
  const body = UpdateUser.parse(req.body);

  if (id === req.user!.id && (body.isActive === false || body.role === "member")) {
    res.status(400).json({ error: "You can't deactivate or demote your own account" });
    return;
  }

  const hash = body.password ? await bcrypt.hash(body.password, 12) : null;
  const { rows } = await pool.query(
    `UPDATE users SET
        display_name  = COALESCE($2, display_name),
        password_hash = COALESCE($3, password_hash),
        role          = COALESCE($4, role),
        is_active     = COALESCE($5, is_active)
      WHERE id = $1
      RETURNING ${USER_COLUMNS}`,
    [id, body.displayName ?? null, hash, body.role ?? null, body.isActive ?? null]
  );

  if (!rows[0]) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  // Password change or deactivation logs that user out everywhere (except your own current session)
  if (body.password || body.isActive === false) {
    await pool.query("DELETE FROM sessions WHERE user_id = $1 AND id <> $2", [id, req.sessionId]);
  }

  res.json({ user: rows[0] });
});