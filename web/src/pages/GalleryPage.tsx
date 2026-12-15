import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../lib/api";
import type { ImageItem } from "../types";
import Carousel from "../gallery/Carousel";
import Discussion from "../gallery/Discussion";
import Icon from "../components/Icon";
import { useMediaQuery } from "../lib/useMediaQuery";

const PANEL_KEY = "inpresent_panel";

function panelStartsOpen(): boolean {
  try { return localStorage.getItem(PANEL_KEY) !== "closed"; } catch { return true; }
}

export default function GalleryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [images, setImages] = useState<ImageItem[] | null>(null);
  const [error, setError] = useState("");
  const [waking, setWaking] = useState(false);

  // The side panel (title, details, questions) can be hidden so the image fills the screen.
  // Only on wide screens: on phones the panel sits under the image and always shows.
  const [panelOpen, setPanelOpen] = useState(panelStartsOpen);
  const wide = useMediaQuery("(min-width: 961px)");
  const panelHidden = wide && !panelOpen;
  const hideButton = useRef<HTMLButtonElement>(null);
  const showButton = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);

  function setPanel(open: boolean) {
    setPanelOpen(open);
    moveFocus.current = true;
    try { localStorage.setItem(PANEL_KEY, open ? "open" : "closed"); } catch { /* ignore */ }
  }

  // After hiding or showing, put keyboard focus on the button that undoes it
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (panelOpen ? hideButton : showButton).current?.focus();
  }, [panelOpen]);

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
    <div className={`viewer${panelHidden ? " panel-hidden" : ""}`}>
      <Carousel images={images} index={index} onChange={goTo} />

      {panelHidden && (
        <div className="stage-caption" key={current.id}>
          <span>{/*current.title*/}</span>
          <button ref={showButton} type="button" className="panel-show" onClick={() => setPanel(true)}>
            <Icon name="chat" size={18} /> Details &amp; questions
          </button>
        </div>
      )}

      <aside className="rail" inert={panelHidden} aria-hidden={panelHidden || undefined}>
        {wide && (
          <button
            ref={hideButton}
            type="button"
            className="panel-hide"
            onClick={() => setPanel(false)}
            aria-label="Hide details and questions"
            title="Hide details and questions"
          >
            <Icon name="chevronRight" size={20} />
          </button>
        )}

        <article className="caption" key={current.id}>
          <h1>{/*current.title*/}</h1>
          {/*current.description && <p>{current.description}</p>*/}
        </article>

        <Discussion imageId={current.id} initialCount={current.questionCount} />
      </aside>
    </div>
  );
}