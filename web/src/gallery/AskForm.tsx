import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import type { Question } from "../types";
import Turnstile from "../components/Turnstile";

const NAME_KEY = "inpresent_name";
const MAX = 1000;

function savedName(): string {
  try { return localStorage.getItem(NAME_KEY) ?? ""; } catch { return ""; }
}

export default function AskForm({ imageId, onPosted }: { imageId: number; onPosted: (q: Question) => void }) {
  const [name, setName] = useState(savedName);
  const [body, setBody] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      setError("The security check is still running. Try again in a moment.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { question } = await api<{ question: Question }>(`/api/images/${imageId}/questions`, {
        method: "POST",
        body: JSON.stringify({ authorName: name, body, turnstileToken: token }),
      });
      try { localStorage.setItem(NAME_KEY, name.trim()); } catch { /* ignore */ }
      setBody("");
      onPosted(question);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setResetKey((k) => k + 1); // tokens work once, so get a new one
    }
  }

  return (
    <form className="ask" onSubmit={onSubmit}>
      <label className="field">
        <span className="field-label">Your question</span>
        <textarea
          className="input"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={MAX}
          rows={3}
          required
          placeholder="What would you like to know about this image?"
        />
      </label>
      <div className="ask-row">
        <label className="field ask-name">
          <span className="field-label">Your name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoComplete="name" />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy || !body.trim() || !name.trim()}>
          {busy ? "Posting…" : "Post question"}
        </button>
      </div>
      {body.length > MAX - 100 && <span className="meta">{MAX - body.length} characters left</span>}
      <Turnstile onToken={setToken} resetKey={resetKey} />
      {error && <p className="notice">{error}</p>}
    </form>
  );
}