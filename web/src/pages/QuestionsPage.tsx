import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../auth/AuthContext";
import type { Question } from "../types";
import QuestionCard from "../admin/QuestionCard";

type Status = "unanswered" | "answered" | "all";
type Counts = { unanswered: number; answered: number };

const TABS: { id: Status; label: string }[] = [
  { id: "unanswered", label: "Unanswered" },
  { id: "answered", label: "Answered" },
  { id: "all", label: "All" },
];

export default function QuestionsPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState<Status>("unanswered");
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [counts, setCounts] = useState<Counts>({ unanswered: 0, answered: 0 });
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<{ questions: Question[]; counts: Counts }>(`/api/admin/questions?status=${status}`)
      .then((d) => {
        if (cancelled) return;
        setQuestions(d.questions);
        setCounts(d.counts);
        setError("");
      })
      .catch((err) => !cancelled && setError((err as Error).message));
    return () => {
      cancelled = true;
    };
  }, [status]);

  function switchTab(s: Status) {
    if (s === status) return;
    setQuestions(null);
    setStatus(s);
  }

  // Keep the tab counts right as answers are added or removed
  function onChange(updated: Question) {
    const before = questions?.find((q) => q.id === updated.id);
    const was = (before?.answers.length ?? 0) > 0;
    const now = updated.answers.length > 0;
    if (before && was !== now) {
      setCounts((c) => ({
        unanswered: c.unanswered + (now ? -1 : 1),
        answered: c.answered + (now ? 1 : -1),
      }));
    }
    setQuestions((list) => list?.map((q) => (q.id === updated.id ? updated : q)) ?? null);
  }

  function onDelete(id: number) {
    const q = questions?.find((x) => x.id === id);
    if (q) {
      setCounts((c) =>
        q.answers.length > 0 ? { ...c, answered: c.answered - 1 } : { ...c, unanswered: c.unanswered - 1 }
      );
    }
    setQuestions((list) => list?.filter((x) => x.id !== id) ?? null);
  }

  const countFor = (s: Status) =>
    s === "unanswered" ? counts.unanswered : s === "answered" ? counts.answered : counts.unanswered + counts.answered;

  return (
    <>
      <header className="page-head">
        <h1>Questions</h1>
        <p>Answers appear under the question on the site straight away.</p>
      </header>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={status === t.id}
            className={`tab${status === t.id ? " active" : ""}`}
            onClick={() => switchTab(t.id)}
          >
            {t.label}
            <span className="tab-count">{countFor(t.id)}</span>
          </button>
        ))}
      </div>

      {error && <p className="notice">{error}</p>}
      {!questions && !error && <div className="empty-state">Loading questions…</div>}
      {questions && questions.length === 0 && (
        <div className="empty-state">
          {status === "unanswered" ? "You're all caught up. No questions are waiting for an answer." : "No questions here yet."}
        </div>
      )}

      {questions && questions.length > 0 && user && (
        <ol className="inbox">
          {questions.map((q) => (
            <QuestionCard key={q.id} question={q} user={user} onChange={onChange} onDelete={onDelete} />
          ))}
        </ol>
      )}
    </>
  );
}