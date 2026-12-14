import { useCallback, useEffect, useRef, useState } from "react";

const CONCURRENCY = 3;

/**
 * Loads every image in the background, nearest to the current one first.
 * Returns the set of URLs that have finished loading (now in the browser cache).
 */
export function useImagePreloader(urls: string[], current: number): ReadonlySet<string> {
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(() => new Set());
  const started = useRef(new Set<string>());
  const active = useRef(0);
  const urlsRef = useRef(urls);
  const currentRef = useRef(current);

  const pump = useCallback(() => {
    const list = urlsRef.current;
    const cur = currentRef.current;

    while (active.current < CONCURRENCY) {
      // Find the nearest image not yet started: current, next, previous, next+1, previous-1, ...
      let next: string | null = null;
      for (let d = 0; d < list.length && !next; d++) {
        for (const i of [cur + d, cur - d]) {
          const url = list[i];
          if (url && !started.current.has(url)) {
            next = url;
            break;
          }
        }
      }
      if (!next) return;

      const url = next;
      started.current.add(url);
      active.current++;

      const img = new Image();
      img.decoding = "async";
      const done = () => {
        active.current--;
        setLoaded((prev) => {
          const s = new Set(prev);
          s.add(url);
          return s;
        });
        pump();
      };
      img.onload = done;
      img.onerror = done;
      img.src = url;
    }
  }, []);

  useEffect(() => {
    urlsRef.current = urls;
    currentRef.current = current;
    pump();
  }, [urls, current, pump]);

  return loaded;
}