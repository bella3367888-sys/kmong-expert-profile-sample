"use client";
import type { Photo } from "@/lib/types";

export default function PhotoStrip({ articleId, photos }: { articleId: string; photos: Photo[] }) {
  if (!photos.length) return null;
  return (
    <div className="card">
      <h2>사진 ({photos.length})</h2>
      <div className="photos">
        {photos.map((p) => {
          const src = `/api/articles/${articleId}/photos/${p.id}`;
          return (
            <div className="photo" key={p.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={p.caption ?? p.fileName} />
              <div className="small muted" style={{ overflowWrap: "anywhere" }}>{p.fileName}</div>
              <a className="small" href={`${src}?download=1`} download={p.fileName}>사진 저장</a>
            </div>
          );
        })}
      </div>
    </div>
  );
}
