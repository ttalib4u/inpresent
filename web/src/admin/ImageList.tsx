import { useEffect, useRef, useState, type ChangeEvent, type Dispatch, type DragEvent, type FormEvent, type KeyboardEvent, type MouseEvent, type SetStateAction } from "react";
import { api } from "../lib/api";
import { formatMB } from "../lib/upload";
import type { ImageItem } from "../types";
import Icon from "../components/Icon";

type Props = {
  images: ImageItem[];
  setImages: Dispatch<SetStateAction<ImageItem[]>>;
};

/* ---------- Ordering helpers (all keep the selected images in their current order) ---------- */

function sameOrder(a: ImageItem[], b: ImageItem[]) {
  return a.length === b.length && a.every((img, i) => img.id === b[i].id);
}

function split(list: ImageItem[], ids: Set<number>) {
  return {
    block: list.filter((i) => ids.has(i.id)),
    rest: list.filter((i) => !ids.has(i.id)),
  };
}

/** Put the chosen images together, starting at a 1-based position. */
function moveToPosition(list: ImageItem[], ids: Set<number>, position: number) {
  const { block, rest } = split(list, ids);
  const at = Math.max(0, Math.min(position - 1, rest.length));
  return [...rest.slice(0, at), ...block, ...rest.slice(at)];
}

/** Move each chosen image one step; images that are already together move as a group. */
function stepUp(list: ImageItem[], ids: Set<number>) {
  const next = list.slice();
  for (let i = 1; i < next.length; i++) {
    if (ids.has(next[i].id) && !ids.has(next[i - 1].id)) [next[i - 1], next[i]] = [next[i], next[i - 1]];
  }
  return next;
}

function stepDown(list: ImageItem[], ids: Set<number>) {
  const next = list.slice();
  for (let i = next.length - 2; i >= 0; i--) {
    if (ids.has(next[i].id) && !ids.has(next[i + 1].id)) [next[i], next[i + 1]] = [next[i + 1], next[i]];
  }
  return next;
}

/** While dragging: place the dragged group just before or after the row under the pointer. */
function dropOn(list: ImageItem[], ids: Set<number>, overId: number) {
  if (ids.has(overId)) return list;
  const overIndex = list.findIndex((i) => i.id === overId);
  const firstIndex = list.findIndex((i) => ids.has(i.id));
  const { block, rest } = split(list, ids);
  const restIndex = rest.findIndex((i) => i.id === overId);
  const at = overIndex > firstIndex ? restIndex + 1 : restIndex; // moving down → after it, up → before it
  return [...rest.slice(0, at), ...block, ...rest.slice(at)];
}

/* ---------- Edit form ---------- */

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

/* ---------- List ---------- */

export default function ImageList({ images, setImages }: Props) {
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [position, setPosition] = useState("");
  const [dragIds, setDragIds] = useState<Set<number> | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);
  const orderAtDragStart = useRef<ImageItem[]>([]);
  const lastClicked = useRef<number | null>(null);
  const handles = useRef(new Map<number, HTMLButtonElement>());

  // Forget selections for images that were deleted
  const visibleSelected = new Set([...selected].filter((id) => images.some((i) => i.id === id)));
  const count = visibleSelected.size;
  const allSelected = images.length > 0 && count === images.length;

  // Keep keyboard focus on the handle of the image that was just moved
  useEffect(() => {
    if (focusId !== null) handles.current.get(focusId)?.focus();
  }, [focusId, images]);

  async function saveOrder(next: ImageItem[], previous: ImageItem[]) {
    if (sameOrder(next, previous)) return;
    setImages(next);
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

  /* ---- Selecting ---- */

  function toggle(id: number, e: MouseEvent<HTMLInputElement> | ChangeEvent<HTMLInputElement>) {
    const shift = "shiftKey" in e.nativeEvent && (e.nativeEvent as globalThis.MouseEvent).shiftKey;
    const anchor = lastClicked.current; // read it now: the update below runs later
    setSelected((prev) => {
      const next = new Set([...prev].filter((x) => images.some((i) => i.id === x)));
      if (shift && anchor !== null) {
        // Shift-click selects everything between the last click and this one
        const a = images.findIndex((i) => i.id === anchor);
        const b = images.findIndex((i) => i.id === id);
        const [from, to] = a < b ? [a, b] : [b, a];
        for (let k = from; k <= to; k++) next.add(images[k].id);
      } else if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    lastClicked.current = id;
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(images.map((i) => i.id)));
  }

  /* ---- Moving the selection with the toolbar ---- */

  function moveSelection(kind: "top" | "up" | "down" | "bottom" | "position") {
    if (count === 0) return;
    let next = images;
    if (kind === "top") next = moveToPosition(images, visibleSelected, 1);
    if (kind === "bottom") next = moveToPosition(images, visibleSelected, images.length);
    if (kind === "up") next = stepUp(images, visibleSelected);
    if (kind === "down") next = stepDown(images, visibleSelected);
    if (kind === "position") {
      const p = Number(position);
      if (!Number.isInteger(p) || p < 1 || p > images.length) {
        setError(`Enter a position between 1 and ${images.length}.`);
        return;
      }
      next = moveToPosition(images, visibleSelected, p);
      setPosition("");
    }
    saveOrder(next, images);
  }

  /* ---- Mouse drag and drop (drags the whole selection if you grab a selected row) ---- */

  function onDragStart(e: DragEvent<HTMLLIElement>, id: number) {
    const group = visibleSelected.has(id) ? visibleSelected : new Set([id]);
    orderAtDragStart.current = images;
    setDragIds(group);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(id)); // required by Firefox
  }

  function onDragOver(e: DragEvent<HTMLLIElement>, overId: number) {
    if (!dragIds) return;
    e.preventDefault();
    if (dragIds.has(overId)) return;
    setImages((list) => dropOn(list, dragIds, overId));
  }

  function onDragEnd() {
    setDragIds(null);
    const before = orderAtDragStart.current;
    if (!sameOrder(before, images)) saveOrder(images, before);
  }

  /* ---- Keyboard on a handle: ↑ ↓ moves that image, or the whole selection if it's selected ---- */

  function onHandleKey(e: KeyboardEvent<HTMLButtonElement>, id: number) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const group = visibleSelected.has(id) ? visibleSelected : new Set([id]);
    const next = e.key === "ArrowUp" ? stepUp(images, group) : stepDown(images, group);
    setFocusId(id);
    saveOrder(next, images);
  }

  /* ---- Row actions ---- */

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

      <div className={`select-bar${count ? " active" : ""}`}>
        <label className="check" title={allSelected ? "Clear selection" : "Select all"}>
          <input
            type="checkbox"
            checked={allSelected}
            ref={(el) => {
              if (el) el.indeterminate = count > 0 && !allSelected;
            }}
            onChange={toggleAll}
            aria-label="Select all images"
          />
        </label>

        {count === 0 ? (
          <span className="meta" aria-live="polite">
            {status || "Tick images to move several at once. Shift-click to select a range."}
          </span>
        ) : (
          <>
            <strong className="select-count" aria-live="polite">{count} selected</strong>
            <div className="select-actions">
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => moveSelection("top")}>Move to top</button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => moveSelection("up")} aria-label="Move selected up one place">↑ Up</button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => moveSelection("down")} aria-label="Move selected down one place">↓ Down</button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => moveSelection("bottom")}>Move to bottom</button>
              <form
                className="move-to"
                onSubmit={(e) => {
                  e.preventDefault();
                  moveSelection("position");
                }}
              >
                <label htmlFor="move-position" className="meta">Move to position</label>
                <input
                  id="move-position"
                  className="input input-sm"
                  inputMode="numeric"
                  value={position}
                  onChange={(e) => setPosition(e.target.value.replace(/\D/g, ""))}
                  placeholder={`1–${images.length}`}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={!position}>Move</button>
              </form>
            </div>
            <button type="button" className="text-btn select-clear" onClick={() => setSelected(new Set())}>Clear</button>
            {status && <span className="meta">{status}</span>}
          </>
        )}
      </div>

      <ol className="image-rows">
        {images.map((img, i) => {
          const isSelected = visibleSelected.has(img.id);
          return (
            <li
              key={img.id}
              className={[
                "image-row",
                img.isPublished ? "" : "is-hidden",
                isSelected ? "is-selected" : "",
                dragIds?.has(img.id) ? "is-dragging" : "",
              ].filter(Boolean).join(" ")}
              draggable={editingId === null}
              onDragStart={(e) => onDragStart(e, img.id)}
              onDragOver={(e) => onDragOver(e, img.id)}
              onDrop={(e) => e.preventDefault()}
              onDragEnd={onDragEnd}
            >
              <label className="check">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onClick={(e) => toggle(img.id, e)}
                  onChange={() => { /* handled in onClick so Shift is known */ }}
                  aria-label={`Select ${img.title}`}
                />
              </label>
              <button
                type="button"
                className="drag-handle"
                ref={(el) => {
                  if (el) handles.current.set(img.id, el);
                  else handles.current.delete(img.id);
                }}
                onKeyDown={(e) => onHandleKey(e, img.id)}
                aria-label={`Move ${img.title}, position ${i + 1} of ${images.length}. Use the up and down arrow keys.${isSelected && count > 1 ? ` Moves all ${count} selected images.` : ""}`}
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
          );
        })}
      </ol>
    </>
  );
}