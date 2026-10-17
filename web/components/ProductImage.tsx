"use client";

import { useEffect, useRef, useState } from "react";
import PixelIcon from "./PixelIcon";

/**
 * Loads Coupang's resized thumbnail (originals are often 0.5–2.5 MB, which left cards blank on phones).
 * Falls back to the original image, and finally to a pixel placeholder.
 */
export default function ProductImage({
  thumb,
  original,
  alt,
  eager,
}: {
  thumb: string;
  original: string;
  alt: string;
  eager: boolean;
}) {
  const [src, setSrc] = useState(thumb);
  const [state, setState] = useState<"loading" | "loaded" | "failed">("loading");
  const ref = useRef<HTMLImageElement>(null);

  // The server-rendered <img> may finish (or fail) before React attaches onLoad/onError.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete) {
      if (img.naturalWidth > 0) setState("loaded");
      else setSrc((s) => (s !== original ? original : s));
    }
  }, [original]);

  return (
    <>
      {state !== "loaded" && (
        <div className="absolute inset-0 flex items-center justify-center" aria-hidden>
          <PixelIcon name="sparkle" size={40} className={state === "loading" ? "px-blink opacity-30" : "opacity-20"} />
        </div>
      )}
      {state !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          src={src}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          className={`relative h-full w-full object-contain ${state === "loaded" ? "opacity-100" : "opacity-0"}`}
          onLoad={() => setState("loaded")}
          onError={() => {
            if (src !== original) setSrc(original);
            else setState("failed");
          }}
        />
      )}
    </>
  );
}
