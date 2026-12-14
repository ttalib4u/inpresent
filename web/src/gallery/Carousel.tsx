import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import type { ImageItem } from "../types";
import { useImagePreloader } from "../lib/useImagePreloader";
import Icon from "../components/Icon";

type Props = {
  images: ImageItem[];
  index: number;
  onChange: (index: number) => void;
};

const SWIPE_PX = 60;

export default function Carousel({ images, index, onChange }: Props) {
  const urls = useMemo(() => images.map((i) => i.url), [images]);
  const loaded = useImagePreloader(urls, index);

  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startX = useRef<number | null>(null);
  const stageWidth = useRef(1);

  const total = images.length;
  const hasPrev = index > 0;
  const hasNext = index < total - 1;

  // Keyboard: ← → (ignored while typing in a form)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight" && hasNext) onChange(index + 1);
      if (e.key === "ArrowLeft" && hasPrev) onChange(index - 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, hasNext, hasPrev, onChange]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, a")) return;
    startX.current = e.clientX;
    stageWidth.current = e.currentTarget.clientWidth || 1;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (startX.current === null) return;
    let dx = e.clientX - startX.current;
    if ((dx > 0 && !hasPrev) || (dx < 0 && !hasNext)) dx /= 3;
    setDragX(dx);
  }

  function endDrag() {
    if (startX.current === null) return;
    const dx = dragX;
    startX.current = null;
    setDragging(false);
    setDragX(0);
    const threshold = Math.min(SWIPE_PX, stageWidth.current * 0.2);
    if (dx < -threshold && hasNext) onChange(index + 1);
    else if (dx > threshold && hasPrev) onChange(index - 1);
  }

  return (
    <div
      className={`stage${dragging ? " dragging" : ""}`}
      role="region"
      aria-roledescription="carousel"
      aria-label="Images"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {/* Ambient light: a blurred copy of the current image tints the whole stage */}
      <div className="backdrop" aria-hidden="true">
        {images.map((img, i) =>
          Math.abs(i - index) <= 1 && loaded.has(img.url) ? (
            <img key={img.id} src={img.url} alt="" className={i === index ? "on" : ""} draggable={false} />
          ) : null
        )}
      </div>

      <div className="stage-top">
        <Link to="/" className="wordmark">CHAI Kaduna</Link>
        <span className="counter" aria-live="polite">
          <strong>{index + 1}</strong> of {total}
        </span>
      </div>

      <div className="segments">
        {images.map((img, i) => (
          <button
            key={img.id}
            className={`segment${i === index ? " current" : i < index ? " done" : ""}`}
            onClick={() => onChange(i)}
            aria-label={`Go to image ${i + 1}: ${img.title}`}
            aria-current={i === index ? "true" : undefined}
          >
            <span />
          </button>
        ))}
      </div>

      <div
        className="track"
        style={{
          transform: `translateX(calc(${-index * 100}% + ${dragX}px))`,
          transition: dragging ? "none" : undefined,
        }}
      >
        {images.map((img, i) => (
          <div className="slide" key={img.id} aria-hidden={i !== index}>
            <div className="slide-frame">
              {!loaded.has(img.url) && <div className="spinner" aria-label="Loading" />}
              {Math.abs(i - index) <= 1 && (
                <img
                  src={img.url}
                  alt={img.title}
                  width={img.width ?? undefined}
                  height={img.height ?? undefined}
                  draggable={false}
                  decoding="async"
                  fetchPriority={i === index ? "high" : "auto"}
                />
              )}
            </div>
          </div>
        ))}
      </div>

      <button className="nav prev" onClick={() => onChange(index - 1)} disabled={!hasPrev} aria-label="Previous image">
        <Icon name="chevronLeft" size={24} />
      </button>
      <button className="nav next" onClick={() => onChange(index + 1)} disabled={!hasNext} aria-label="Next image">
        <Icon name="chevronRight" size={24} />
      </button>
    </div>
  );
}