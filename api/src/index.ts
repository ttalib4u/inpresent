import "dotenv/config";
import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import { ZodError } from "zod";
import { pool } from "./db";
import { authRouter } from "./routes/auth";
import { usersRouter } from "./routes/users";
import { imagesRouter } from "./routes/images";
import { adminImagesRouter } from "./routes/adminImages";
import { adminQuestionsRouter } from "./routes/adminQuestions";
import { adminSettingsRouter } from "./routes/adminSettings";

const app = express();
const PORT = Number(process.env.PORT) || 4000;
// Comma-separated list, e.g. "https://inpresent.you.workers.dev,http://localhost:5173"
const WEB_ORIGINS = (process.env.WEB_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(cors({ origin: WEB_ORIGINS }));
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", async (_req, res) => {
  const { rows } = await pool.query<{ now: string }>("SELECT now()");
  res.json({ ok: true, time: new Date().toISOString(), db: rows[0].now });
});

app.use("/api/auth", authRouter);
app.use("/api/admin/users", usersRouter);
app.use("/api/images", imagesRouter);
app.use("/api/admin/images", adminImagesRouter);
app.use("/api/admin", adminQuestionsRouter);
app.use("/api/admin/settings", adminSettingsRouter);

// 404 for unknown API routes
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Error handler: validation errors → 400, everything else → 500
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: err.issues[0]?.message ?? "Invalid input" });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

app.listen(PORT, () => {
  console.log(`InPresent API listening on port ${PORT}, allowing ${WEB_ORIGINS.join(", ")}`);
});