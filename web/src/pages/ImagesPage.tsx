import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { ImageItem } from "../types";
import ImageUploadForm from "../admin/ImageUploadForm";
import ImageList from "../admin/ImageList";

export default function ImagesPage() {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ images: ImageItem[] }>("/api/admin/images")
      .then((d) => setImages(d.images))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const published = images.filter((i) => i.isPublished).length;

  return (
    <>
      <header className="page-head">
        <h1>Images</h1>
        <p>Published images appear on the site in this order.</p>
      </header>

      <ImageUploadForm onUploaded={(img) => setImages((list) => [...list, img])} />

      <div className="list-head">
        <h2>All images</h2>
        {!loading && <span className="meta">{published} of {images.length} published</span>}
      </div>

      {loading && <div className="empty-state">Loading images…</div>}
      {error && <p className="notice">{error}</p>}
      {!loading && !error && <ImageList images={images} setImages={setImages} />}
    </>
  );
}