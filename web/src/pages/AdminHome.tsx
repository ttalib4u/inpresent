import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { api } from "../lib/api";
import type { ImageItem } from "../types";
import ImageUploadForm from "../admin/ImageUploadForm";
import ImageList from "../admin/ImageList";

export default function AdminHome() {
  const { user, logout } = useAuth();
  const [images, setImages] = useState<ImageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ images: ImageItem[] }>("/api/admin/images")
      .then((d) => setImages(d.images))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="page">
      <header className="admin-bar">
        <strong>InPresent Admin</strong>
        <span>{user?.displayName} ({user?.role})</span>
        <button onClick={logout}>Log out</button>
      </header>

      {user?.role === "admin" && (
        <ImageUploadForm onUploaded={(img) => setImages((list) => [...list, img])} />
      )}

      <section>
        <h2>Images ({images.length})</h2>
        {loading && <p className="center-msg">Loading…</p>}
        {error && <p className="error">{error}</p>}
        {!loading && !error && <ImageList images={images} setImages={setImages} />}
      </section>
    </main>
  );
}