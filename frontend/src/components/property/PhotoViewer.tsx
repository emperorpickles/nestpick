import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { fullSizePhotoUrl } from "@/lib/utils";

interface PhotoViewerProps {
  photos: string[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

/** Full-screen photo viewer. Arrow keys / buttons / swipe cycle photos; Esc or backdrop click closes. */
export default function PhotoViewer({ photos, index, onIndexChange, onClose }: PhotoViewerProps) {
  const count = photos.length;
  const touchStartX = useRef<number | null>(null);
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Full-size URLs that failed to load; those fall back to the saved URL.
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const srcFor = useCallback(
    (url: string) => {
      const big = fullSizePhotoUrl(url);
      return failed.has(big) ? url : big;
    },
    [failed],
  );

  const prev = useCallback(() => onIndexChange((index - 1 + count) % count), [index, count, onIndexChange]);
  const next = useCallback(() => onIndexChange((index + 1) % count), [index, count, onIndexChange]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next, onClose]);

  // Lock page scroll while open
  useEffect(() => {
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, []);

  // Keep the active thumbnail visible
  useEffect(() => {
    thumbRefs.current[index]?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [index]);

  // Preload neighbours so cycling feels instant
  useEffect(() => {
    if (count < 2) return;
    [photos[(index + 1) % count], photos[(index - 1 + count) % count]].forEach((url) => {
      const img = new Image();
      img.src = srcFor(url);
    });
  }, [index, count, photos, srcFor]);

  function onTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }

  function onTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 50) return;
    if (dx > 0) prev();
    else next();
  }

  return (
    <div
      className="fixed inset-0 z-[2000] bg-black/95 flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      onClick={onClose}
    >
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-3 text-white/80 text-sm">
        <span>
          {index + 1} / {count}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="p-2 rounded-full hover:bg-white/10 hover:text-white"
          aria-label="Close"
        >
          <X size={24} />
        </button>
      </div>

      {/* Main image */}
      <div
        className="relative flex-1 min-h-0 flex items-center justify-center px-4 sm:px-16"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <img
          key={srcFor(photos[index])}
          src={srcFor(photos[index])}
          onError={() => {
            const big = fullSizePhotoUrl(photos[index]);
            if (big !== photos[index] && !failed.has(big)) setFailed((f) => new Set(f).add(big));
          }}
          alt={`Photo ${index + 1} of ${count}`}
          className="max-h-full max-w-full object-contain"
          onClick={(e) => e.stopPropagation()}
          draggable={false}
        />

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                prev();
              }}
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 text-white hover:bg-black/70"
              aria-label="Previous photo"
            >
              <ChevronLeft size={32} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                next();
              }}
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 text-white hover:bg-black/70"
              aria-label="Next photo"
            >
              <ChevronRight size={32} />
            </button>
          </>
        )}
      </div>

      {/* Thumbnail strip */}
      {count > 1 && (
        <div className="flex gap-2 overflow-x-auto px-4 py-3 justify-start sm:justify-center" onClick={(e) => e.stopPropagation()}>
          {photos.map((url, i) => (
            <button
              key={i}
              type="button"
              ref={(el) => {
                thumbRefs.current[i] = el;
              }}
              onClick={() => onIndexChange(i)}
              className={`shrink-0 rounded overflow-hidden border-2 ${
                i === index ? "border-white" : "border-transparent opacity-50 hover:opacity-90"
              }`}
              aria-label={`Show photo ${i + 1}`}
            >
              <img src={url} alt="" className="h-14 w-20 object-cover" loading="lazy" draggable={false} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
