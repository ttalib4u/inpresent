import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { pool } from "../db";
import { createSession, requireAuth, type Role } from "../auth";

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many login attempts. Try again in 15 minutes." },
  skipSuccessfulRequests: true, // only wrong passwords count, so a shared office IP isn't locked out
});

const LoginBody = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

authRouter.post("/login", loginLimiter, async (req, res) => {
  const { username, password } = LoginBody.parse(req.body);

  const { rows } = await pool.query<{
    id: number;
    username: string;
    display_name: string;
    role: Role;
    password_hash: string;
    is_active: boolean;
  }>(
    `SELECT id, username, display_name, role, password_hash, is_active
       FROM users WHERE lower(username) = lower($1)`,
    [username]
  );

  const user = rows[0];
  const ok = user && user.is_active && (await bcrypt.compare(password, user.password_hash));
  if (!user || !ok) {
    res.status(401).json({ error: "Wrong username or password" });
    return;
  }

  const { token, expiresAt } = await createSession(user.id);
  res.json({
    token,
    expiresAt,
    user: { id: user.id, username: user.username, displayName: user.display_name, role: user.role },
  });
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.post("/logout", requireAuth, async (req, res) => {
  await pool.query("DELETE FROM sessions WHERE id = $1", [req.sessionId]);
  res.json({ ok: true });
});