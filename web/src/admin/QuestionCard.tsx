import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { fullDate, timeAgo } from "../lib/time";
import type { Answer, Question } from "../types";
import type { User } from "../auth/AuthContext";
import { QuestionHead } from "../gallery/QuestionView";

type Props = {
  question: Question;
  user: User;
  onChange: (q: Question) => void;
  onDelete: (id: number) => void;
};

function AnswerEditor({
  initial = "",
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  submitLabel: string;
  onSubmit: (body: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit(body);
      setBody("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="composer" onSubmit={submit}>
      <textarea
        className="input"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        maxLength={2000}
        placeholder="Write an answer…"
        required
        disabled={busy}
      />
      {error && <p className="notice">{error}</p>}
      <div className="composer-actions">
        {onCancel && (
          <button type="button" className="btn btn-quiet" onClick={onCancel} disabled={busy}>Cancel</button>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy || !body.trim()}>
          {busy ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default function QuestionCard({ question: q, user, onChange, onDelete }: Props) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const isAdmin = user.role === "admin";
  const canChange = (a: Answer) => isAdmin || a.answeredById === user.id;

  async function postAnswer(body: string) {
    const { question } = await api<{ question: Question }>(`/api/admin/questions/${q.id}/answers`, {
      method: "POST",
      body: JSON.stringify({ body }),
    });
    setAdding(false);
    onChange(question);
  }

  async function saveEdit(answerId: number, body: string) {
    const { question } = await api<{ question: Question }>(`/api/admin/answers/${answerId}`, {
      method: "PATCH",
      body: JSON.stringify({ body }),
    });
    setEditingId(null);
    onChange(question);
  }

  async function removeAnswer(a: Answer) {
    if (!confirm("Delete this answer?")) return;
    setError("");
    try {
      const { question } = await api<{ question: Question }>(`/api/admin/answers/${a.id}`, { method: "DELETE" });
      onChange(question);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function removeQuestion() {
    if (!confirm(`Delete ${q.authorName}'s question and all its answers?`)) return;
    setError("");
    try {
      await api(`/api/admin/questions/${q.id}`, { method: "DELETE" });
      onDelete(q.id);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <li className="inbox-item">
      <Link to={`/image/${q.imageId}`} target="_blank" className="inbox-thumb" title="Open this image on the site">
        <img src={q.imageUrl} alt="" loading="lazy" />
        <span>{q.imageTitle}</span>
      </Link>

      <div className="inbox-body">
        <div>
          <QuestionHead q={q} />
        </div>

        {q.answers.map((a) =>
          editingId === a.id ? (
            <AnswerEditor
              key={a.id}
              initial={a.body}
              submitLabel="Save answer"
              onSubmit={(body) => saveEdit(a.id, body)}
              onCancel={() => setEditingId(null)}
            />
          ) : (
            <div className="answer" key={a.id}>
              <div className="answer-head">
                <strong>{a.answeredBy ?? "Former team member"}</strong>
                <time dateTime={a.createdAt} title={fullDate(a.createdAt)}>{timeAgo(a.createdAt)}</time>
                {canChange(a) && (
                  <span className="answer-tools">
                    <button type="button" className="text-btn" onClick={() => setEditingId(a.id)}>Edit</button>
                    <button type="button" className="text-btn danger" onClick={() => removeAnswer(a)}>Delete</button>
                  </span>
                )}
              </div>
              <p>{a.body}</p>
            </div>
          )
        )}

        {error && <p className="notice">{error}</p>}

        {q.answers.length === 0 || adding ? (
          <AnswerEditor
            submitLabel={q.answers.length ? "Add answer" : "Post answer"}
            onSubmit={postAnswer}
            onCancel={adding ? () => setAdding(false) : undefined}
          />
        ) : null}

        <div className="inbox-foot">
          {q.answers.length > 0 && !adding && (
            <button type="button" className="text-btn" onClick={() => setAdding(true)}>Add another answer</button>
          )}
          {isAdmin && (
            <button type="button" className="text-btn danger" onClick={removeQuestion}>Delete question</button>
          )}
        </div>
      </div>
    </li>
  );
}