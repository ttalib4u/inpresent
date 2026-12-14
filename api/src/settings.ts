import { pool } from "./db";

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { rows } = await pool.query<{ value: T }>("SELECT value FROM settings WHERE key = $1", [key]);
  return rows[0] ? rows[0].value : fallback;
}

export function commentsOpen(): Promise<boolean> {
  return getSetting<boolean>("comments_open", true);
}