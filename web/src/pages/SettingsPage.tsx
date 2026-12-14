import { useEffect, useState } from "react";
import { api } from "../lib/api";

export default function SettingsPage() {
  const [commentsOpen, setCommentsOpen] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ commentsOpen: boolean }>("/api/admin/settings")
      .then((d) => setCommentsOpen(d.commentsOpen))
      .catch((err) => setError((err as Error).message));
  }, []);

  async function toggle() {
    if (commentsOpen === null) return;
    const next = !commentsOpen;
    if (!next && !confirm("Stop accepting new questions on every image? People can still read existing questions and answers.")) return;
    setSaving(true);
    setError("");
    try {
      const d = await api<{ commentsOpen: boolean }>("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({ commentsOpen: next }),
      });
      setCommentsOpen(d.commentsOpen);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <h1>Settings</h1>
        <p>These apply to the whole site.</p>
      </header>

      {error && <p className="notice">{error}</p>}

      <section className="setting">
        <div className="setting-text">
          <h2>Accept new questions</h2>
          <p>
            When this is off, the question form disappears from every image. Questions and answers
            already posted stay visible, and your team can still answer them here.
          </p>
          {commentsOpen !== null && (
            <span className={`setting-state${commentsOpen ? " on" : ""}`}>
              {commentsOpen ? "Open: anyone with the link can ask" : "Closed: no new questions"}
            </span>
          )}
        </div>
        <label className="switch switch-lg">
          <input
            type="checkbox"
            checked={commentsOpen ?? false}
            disabled={commentsOpen === null || saving}
            onChange={toggle}
            aria-label="Accept new questions"
          />
          <span className="switch-track" aria-hidden="true" />
        </label>
      </section>
    </>
  );
}