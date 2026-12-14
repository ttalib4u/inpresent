import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Question } from "../types";
import AskForm from "./AskForm";
import QuestionView from "./QuestionView";
import { useOnline } from "../lib/useOnline";

type Feed = { questions: Question[]; commentsOpen: boolean };

const POLL_MS = 15_000; // new questions and answers appear without a refresh

export default function Discussion({ imageId, initialCount }: { imageId: number; initialCount: number }) {
  // Feeds are kept per image, so going back to an image shows its questions instantly
  const [feeds, setFeeds] = useState<Record<number, Feed>>({});
  const [error, setError] = useState("");
  const [freshId, setFreshId] = useState<number | null>(null);
  const feed = feeds[imageId];
  const online = useOnline();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const d = await api<Feed>(`/api/images/${imageId}/questions`);
        if (cancelled) return;
        setFeeds((f) => ({ ...f, [imageId]: d }));
        setError("");
      } catch (err) {
        if (!cancelled) setError((err as Error).message);
      }
    }

    load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
}, [imageId, online]); // reloads as soon as the connection comes back

  function onPosted(q: Question) {
    setFreshId(q.id);
    setFeeds((f) => {
      const current = f[imageId] ?? { questions: [], commentsOpen: true };
      return { ...f, [imageId]: { ...current, questions: [q, ...current.questions] } };
    });
  }

  const count = feed ? feed.questions.length : initialCount;

  return (
    <section className="discussion" aria-labelledby="discussion-title">
      <header className="discussion-head">
        <h2 id="discussion-title">Questions</h2>
        <span className="pill">{count}</span>
      </header>

      {!online && (
        <p className="closed-note">
          You're offline. {feed ? "These are the questions from your last visit. " : ""}
          You can ask a question when you're back online.
        </p>
      )}
      {online && feed && !feed.commentsOpen && (
        <p className="closed-note">Questions are closed. You can still read the answers below.</p>
      )}
      {online && (!feed || feed.commentsOpen) && <AskForm key={imageId} imageId={imageId} onPosted={onPosted} />}

      {online && error && <p className="notice">Couldn't load questions: {error}</p>}
      {!feed && online && !error && <p className="empty-note">Loading questions…</p>}
      {feed && feed.questions.length === 0 && (
        <p className="empty-note">No questions yet. Ask the first one about this image.</p>
      )}

      {feed && feed.questions.length > 0 && (
        <ol className="feed">
          {feed.questions.map((q) => (
            <QuestionView key={q.id} q={q} fresh={q.id === freshId} />
          ))}
        </ol>
      )}
    </section>
  );
}