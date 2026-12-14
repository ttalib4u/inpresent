import { useEffect, useRef, useState, type Dispatch, type DragEvent, type FormEvent, type KeyboardEvent, type SetStateAction } from "react";
import { api } from "../lib/api";
import { formatMB } from "../lib/upload";
import type { ImageItem } from "../types";
import Icon from "../components/Icon";

type Props = {
  images: ImageItem[];
  setImages: Dispatch<SetStateAction<ImageItem[]>>;
};

function move<T>(list: T[], from: number, to: number): T[] {
  const copy = list.slice();
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

function sameOrder(a: ImageItem[], b: ImageItem[]) {
  return a.length === b.length && a.every((img, i) => img.id === b[i].id);
}

function EditForm({ image, onSaved, onCancel }: { image: ImageItem; onSaved: (img: ImageItem) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(image.title);
  const [description, setDescription] = useState(image.description);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { image: updated } = await api<{ image: ImageItem }>(`/api/admin/images/${image.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title, description }),
      });
      onSaved(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="row-extra row-edit" onSubmit={onSubmit}>
      <label className="field">
        <span className="field-label">Title</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required autoFocus />
      </label>
      <label className="field">
        <span className="field-label">Details</span>
        <textarea className="input" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} maxLength={5000} />
      </label>
      {error && <p className="notice">{error}</p>}
      <div className="panel-actions">
        <button type="button" className="btn btn-quiet" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </div>
    </form>
  );
}

export default function ImageList({ images, setImages }: Props) {
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);
  const orderAtDragStart = useRef<ImageItem[]>([]);
  const handles = useRef(new Map<number, HTMLButtonElement>());

  // Keep keyboard focus on the handle of the image that was just moved
  useEffect(() => {
    if (focusId !== null) handles.current.get(focusId)?.focus();
  }, [focusId, images]);

  async function saveOrder(next: ImageItem[], previous: ImageItem[]) {
    setError("");
    setStatus("Saving order…");
    try {
      const d = await api<{ images: ImageItem[] }>("/api/admin/images/order", {
        method: "PUT",
        body: JSON.stringify({ ids: next.map((i) => i.id) }),
      });
      setImages(d.images);
      setStatus("Order saved");
      setTimeout(() => setStatus(""), 2000);
    } catch (err) {
      setImages(previous);
      setStatus("");
      setError(`Couldn't save the new order: ${(err as Error).message}`);
    }
  }

  // ---- Mouse drag and drop ----
  function onDragStart(e: DragEvent<HTMLLIElement>, id: number) {
    orderAtDragStart.current = images;
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(id)); // required by Firefox
  }

  function onDragOver(e: DragEvent<HTMLLIElement>, overId: number) {
    if (dragId === null) return;
    e.preventDefault();
    if (overId === dragId) return;
    setImages((list) => {
      const from = list.findIndex((i) => i.id === dragId);
      const to = list.findIndex((i) => i.id === overId);
      return from < 0 || to < 0 ? list : move(list, from, to);
    });
  }

  function onDragEnd() {
    setDragId(null);
    const before = orderAtDragStart.current;
    if (!sameOrder(before, images)) saveOrder(images, before);
  }

  // ---- Keyboard: focus the handle, then ↑ / ↓ ----
  function onHandleKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const to = e.key === "ArrowUp" ? index - 1 : e.key === "ArrowDown" ? index + 1 : -1;
    if (to < 0 || to >= images.length) return;
    e.preventDefault();
    const next = move(images, index, to);
    setFocusId(images[index].id);
    setImages(next);
    saveOrder(next, images);
  }

  async function togglePublish(img: ImageItem) {
    setError("");
    try {
      const { image } = await api<{ image: ImageItem }>(`/api/admin/images/${img.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublished: !img.isPublished }),
      });
      setImages((list) => list.map((i) => (i.id === image.id ? image : i)));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove(img: ImageItem) {
    if (!confirm(`Delete "${img.title}"? Its questions and answers will be deleted too.`)) return;
    setError("");
    try {
      await api(`/api/admin/images/${img.id}`, { method: "DELETE" });
      setImages((list) => list.filter((i) => i.id !== img.id));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (images.length === 0) {
    return <div className="empty-state">No images yet. Upload the first one above.</div>;
  }

  return (
    <>
      {error && <p className="notice">{error}</p>}
      <p className="meta reorder-hint" aria-live="polite">
        {status || "Drag the handle to change the order, or focus it and use the ↑ ↓ keys."}
      </p>
      <ol className="image-rows">
        {images.map((img, i) => (
          <li
            key={img.id}
            className={`image-row${img.isPublished ? "" : " is-hidden"}${dragId === img.id ? " is-dragging" : ""}`}
            draggable={editingId === null}
            onDragStart={(e) => onDragStart(e, img.id)}
            onDragOver={(e) => onDragOver(e, img.id)}
            onDrop={(e) => e.preventDefault()}
            onDragEnd={onDragEnd}
          >
            <button
              type="button"
              className="drag-handle"
              ref={(el) => {
                if (el) handles.current.set(img.id, el);
                else handles.current.delete(img.id);
              }}
              onKeyDown={(e) => onHandleKey(e, i)}
              aria-label={`Move ${img.title}, position ${i + 1} of ${images.length}. Use the up and down arrow keys.`}
            >
              <Icon name="grip" size={18} />
            </button>
            <span className="row-pos">{i + 1}</span>
            <img className="row-thumb" src={img.url} alt="" loading="lazy" draggable={false} />
            <div className="row-main">
              <strong>{img.title}</strong>
              <span className="meta">
                {img.width && img.height ? `${img.width} × ${img.height} px, ` : ""}
                {formatMB(img.sizeBytes)}
              </span>
            </div>
            <span className="row-qs">
              <b>{img.questionCount}</b> question{img.questionCount === 1 ? "" : "s"}
            </span>
            <label className="switch">
              <input type="checkbox" checked={img.isPublished} onChange={() => togglePublish(img)} />
              <span className="switch-track" aria-hidden="true" />
              <span className="switch-text">{img.isPublished ? "Published" : "Hidden"}</span>
            </label>
            <button
              className="icon-btn icon-btn-edit"
              onClick={() => setEditingId(editingId === img.id ? null : img.id)}
              aria-label={`Edit ${img.title}`}
              aria-expanded={editingId === img.id}
              title="Edit title and details"
            >
              <Icon name="pencil" size={18} />
            </button>
            <button className="icon-btn" onClick={() => remove(img)} aria-label={`Delete ${img.title}`} title="Delete">
              <Icon name="trash" size={18} />
            </button>

            {editingId === img.id && (
              <EditForm
                image={img}
                onCancel={() => setEditingId(null)}
                onSaved={(updated) => {
                  setImages((list) => list.map((x) => (x.id === updated.id ? updated : x)));
                  setEditingId(null);
                }}
              />
            )}
          </li>
        ))}
      </ol>
    </>
  );
}