import { Router, type Response } from "express";
import { z } from "zod";
import { pool } from "../db";
import { requireAuth, requireAdmin } from "../auth";
import { questionSelect, toQuestion, type QuestionRow } from "../questionQueries";

// Mounted at /api/admin. Admins and members can answer; only admins delete questions.
export const adminQuestionsRouter = Router();

async function sendQuestion(res: Response, questionId: number, status = 200) {
  const { rows } = await pool.query<QuestionRow>(questionSelect("q.id = $1"), [questionId]);
  if (!rows[0]) {
    res.status(404).json({ error: "Question not found" });
    return;
  }
  res.status(status).json({ question: toQuestion(rows[0]) });
}

// Inbox: ?status=unanswered | answered | all
adminQuestionsRouter.get("/questions", requireAuth, async (req, res) => {
  const status = String(req.query.status ?? "unanswered");
  const having =
    status === "unanswered" ? " HAVING count(a.id) = 0" :
    status === "answered" ? " HAVING count(a.id) > 0" : "";

  const [list, counts] = await Promise.all([
    pool.query<QuestionRow>(`${questionSelect("true")}${having} ORDER BY q.created_at DESC LIMIT 300`),
    pool.query<{ unanswered: number; answered: number }>(`
      SELECT count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.id))::int AS unanswered,
             count(*) FILTER (WHERE EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.id))::int AS answered
        FROM questions q`),
  ]);

  res.json({ questions: list.rows.map(toQuestion), counts: counts.rows[0] });
});

// Delete a question (and its answers)
adminQuestionsRouter.delete("/questions/:id", requireAuth, requireAdmin, async (req, res) => {
  const { rowCount } = await pool.query("DELETE FROM questions WHERE id = $1", [Number(req.params.id)]);
  if (!rowCount) {
    res.status(404).json({ error: "Question not found" });
    return;
  }
  res.json({ ok: true });
});

const AnswerBody = z.object({
  body: z.string().trim().min(1, "Write an answer").max(2000, "Answers can be up to 2000 characters"),
});

// Answer a question
adminQuestionsRouter.post("/questions/:id/answers", requireAuth, async (req, res) => {
  const questionId = Number(req.params.id);
  const { body } = AnswerBody.parse(req.body);
  try {
    await pool.query(
      "INSERT INTO answers (question_id, body, answered_by) VALUES ($1, $2, $3)",
      [questionId, body, req.user!.id]
    );
  } catch (err) {
    if ((err as { code?: string }).code === "23503") {
      res.status(404).json({ error: "That question was deleted" });
      return;
    }
    throw err;
  }
  await sendQuestion(res, questionId, 201);
});

// Load an answer and check the user may change it (their own, or any if admin)
async function editableAnswer(req: { params: { id?: string }; user?: { id: number; role: string } }, res: Response) {
  const { rows } = await pool.query<{ question_id: number; answered_by: number | null }>(
    "SELECT question_id, answered_by FROM answers WHERE id = $1",
    [Number(req.params.id)]
  );
  const row = rows[0];
  if (!row) {
    res.status(404).json({ error: "Answer not found" });
    return null;
  }
  if (req.user!.role !== "admin" && row.answered_by !== req.user!.id) {
    res.status(403).json({ error: "You can only change your own answers" });
    return null;
  }
  return row;
}

adminQuestionsRouter.patch("/answers/:id", requireAuth, async (req, res) => {
  const { body } = AnswerBody.parse(req.body);
  const row = await editableAnswer(req, res);
  if (!row) return;
  await pool.query("UPDATE answers SET body = $2, updated_at = now() WHERE id = $1", [Number(req.params.id), body]);
  await sendQuestion(res, row.question_id);
});

adminQuestionsRouter.delete("/answers/:id", requireAuth, async (req, res) => {
  const row = await editableAnswer(req, res);
  if (!row) return;
  await pool.query("DELETE FROM answers WHERE id = $1", [Number(req.params.id)]);
  await sendQuestion(res, row.question_id);
});