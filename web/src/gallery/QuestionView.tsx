import type { Question } from "../types";
import { fullDate, timeAgo } from "../lib/time";

export function Initial({ name }: { name: string }) {
  return <span className="q-avatar" aria-hidden="true">{name.trim().charAt(0).toUpperCase() || "?"}</span>;
}

/** The question header + text, shared by the public feed and the admin inbox. */
export function QuestionHead({ q }: { q: Question }) {
  return (
    <>
      <div className="q-head">
        <Initial name={q.authorName} />
        <strong>{q.authorName}</strong>
        <time dateTime={q.createdAt} title={fullDate(q.createdAt)}>{timeAgo(q.createdAt)}</time>
      </div>
      <p className="q-body">{q.body}</p>
    </>
  );
}

export default function QuestionView({ q, fresh }: { q: Question; fresh?: boolean }) {
  return (
    <li className={`q${fresh ? " fresh" : ""}`}>
      <QuestionHead q={q} />
      {q.answers.length === 0 ? (
        <span className="awaiting">Awaiting answer</span>
      ) : (
        q.answers.map((a) => (
          <div className="answer" key={a.id}>
            <div className="answer-head">
              <strong>{a.answeredBy ?? "InPresent team"}</strong>
              <time dateTime={a.createdAt} title={fullDate(a.createdAt)}>{timeAgo(a.createdAt)}</time>
            </div>
            <p>{a.body}</p>
          </div>
        ))
      )}
    </li>
  );
}