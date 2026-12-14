import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { pool } from "./db";

export type Role = "admin" | "member";

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionId?: string;
    }
  }
}

const SESSION_DAYS = 7;

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: number) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await pool.query(
    "INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)",
    [hashToken(token), userId, expiresAt]
  );
  return { token, expiresAt };
}

function readToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = readToken(req);
  if (!token) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }

  const sessionId = hashToken(token);
  const { rows } = await pool.query<{
    id: number;
    username: string;
    display_name: string;
    role: Role;
  }>(
    `SELECT u.id, u.username, u.display_name, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expires_at > now() AND u.is_active`,
    [sessionId]
  );

  const row = rows[0];
  if (!row) {
    res.status(401).json({ error: "Session expired, please log in again" });
    return;
  }

  req.user = { id: row.id, username: row.username, displayName: row.display_name, role: row.role };
  req.sessionId = sessionId;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (req.user?.role !== "admin") {
    res.status(403).json({ error: "Admins only" });
    return;
  }
  next();
}