import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { api } from "../lib/api";
import { getImageSize, putFile, formatMB } from "../lib/upload";
import type { ImageItem } from "../types";
import Icon from "../components/Icon";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/gif";
const MAX_BYTES = 50 * 1024 * 1024;

export default function ImageUploadForm({ onUploaded }: { onUploaded: (img: ImageItem) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = progress !== null;

  function pickFile(f: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    if (f && !ACCEPT.split(",").includes(f.type)) {
      setError("That file type isn't supported. Use JPG, PNG, WebP, AVIF or GIF.");
      return;
    }
    if (f && f.size > MAX_BYTES) {
      setError(`That image is ${formatMB(f.size)}. The limit is 50 MB.`);
      return;
    }
    setPreview(f ? URL.createObjectURL(f) : null);
    setFile(f);
    setError("");
    if (!f && fileInput.current) fileInput.current.value = "";
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOver(false);
    pickFile(e.dataTransfer.files?.[0] ?? null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setError("");
    setProgress(0);
    try {
      const { width, height } = await getImageSize(file);
      const { key, uploadUrl } = await api<{ key: string; uploadUrl: string }>(
        "/api/admin/images/upload-url",
        { method: "POST", body: JSON.stringify({ contentType: file.type, sizeBytes: file.size }) }
      );
      await putFile(uploadUrl, file, setProgress);
      const { image } = await api<{ image: ImageItem }>("/api/admin/images", {
        method: "POST",
        body: JSON.stringify({ key, title, description, width, height }),
      });
      onUploaded(image);
      pickFile(null);
      setTitle("");
      setDescription("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setProgress(null);
    }
  }

  if (!file || !preview) {
    return (
      <>
        <label
          className={`dropzone${dragOver ? " over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
          <span className="dropzone-icon"><Icon name="upload" size={22} /></span>
          <strong>Drop an image here, or choose a file</strong>
          <span>JPG, PNG, WebP, AVIF or GIF up to 50 MB. Uploaded at full quality.</span>
        </label>
        {error && <p className="notice">{error}</p>}
      </>
    );
  }

  return (
    <form className="uploader" onSubmit={onSubmit}>
      <div className="uploader-preview">
        <img src={preview} alt="" />
        <span className="uploader-file">{file.name}, {formatMB(file.size)}</span>
        {busy && (
          <div className="uploader-bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>

      <div className="uploader-fields">
        <label className="field">
          <span className="field-label">Title</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required disabled={busy} autoFocus />
        </label>
        <label className="field">
          <span className="field-label">Details</span>
          <textarea className="input" value={description} onChange={(e) => setDescription(e.target.value)} rows={5} maxLength={5000} disabled={busy} placeholder="What should people know about this image?" />
        </label>
        {error && <p className="notice">{error}</p>}
        <div className="uploader-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? `Uploading ${progress}%` : "Upload image"}
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => pickFile(null)} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}