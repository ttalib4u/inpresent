import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../lib/api";
import type { ImageItem } from "../types";
import Carousel from "../gallery/Carousel";
import Discussion from "../gallery/Discussion";

export default function GalleryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [images, setImages] = useState<ImageItem[] | null>(null);
  const [error, setError] = useState("");
  const [waking, setWaking] = useState(false);

  // The free server sleeps when nobody has used it for a while and takes up to a minute to wake.
  // Keep retrying quietly for about two minutes before showing an error.
  useEffect(() => {
    let cancelled = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;

    async function load() {
      try {
        const d = await api<{ images: ImageItem[] }>("/api/images");
        if (cancelled) return;
        setImages(d.images);
        setWaking(false);
      } catch (err) {
        if (cancelled) return;
        attempt += 1;
        if (attempt < 24) {
          setWaking(true);
          timer = setTimeout(load, 5000);
        } else {
          setWaking(false);
          setError((err as Error).message);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const index = useMemo(() => {
    if (!images || images.length === 0) return 0;
    const i = images.findIndex((img) => String(img.id) === id);
    return i >= 0 ? i : 0;
  }, [images, id]);

  const current = images?.[index];

  const goTo = useCallback(
    (i: number) => {
      const img = images?.[i];
      if (img) navigate(`/image/${img.id}`, { replace: true });
    },
    [images, navigate]
  );

  useEffect(() => {
    document.title = current ? `${current.title} – InPresent` : "InPresent";
  }, [current]);

  if (!images || !current) {
    return (
      <div className="viewer-empty">
        <span className="wordmark">CHAI Kaduna</span>
        <p>
          {error
            ? `Couldn't load the gallery: ${error}`
            : images
              ? "No images have been published yet."
              : waking
                ? "Starting up. The first visit after a quiet spell can take up to a minute."
                : "Loading the gallery…"}
        </p>
      </div>
    );
  }

  return (
    <div className="viewer">
      <Carousel images={images} index={index} onChange={goTo} />

      <aside className="rail">
        <article className="caption" key={current.id}>
          <h1>{/*current.title*/}</h1>
          {/*current.description && <p>{current.description}</p>*/}
        </article>

        <Discussion imageId={current.id} initialCount={current.questionCount} />
      </aside>
    </div>
  );
}