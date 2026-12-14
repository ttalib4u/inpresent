import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "../db";

async function main() {
  const [username, displayName, password] = process.argv.slice(2);
  if (!username || !displayName || !password) {
    console.log('Usage: npm run create-admin -- <username> "<Display Name>" \'<password>\'');
    process.exit(1);
  }
  if (password.length < 8) {
    console.log("Password must be at least 8 characters");
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (username, display_name, password_hash, role) VALUES ($1, $2, $3, 'admin')`,
    [username, displayName, hash]
  );
  console.log(`Admin "${username}" created`);
  await pool.end();
}

main().catch((err) => {
  console.error(err.code === "23505" ? "That username already exists" : err);
  process.exit(1);
});