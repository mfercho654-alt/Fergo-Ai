import React, { useEffect, useState } from "react";

interface FergoStarProps {
  size?: number;
  className?: string;
  animated?: boolean;
}

export const FERGO_LOGO_SRC =
  "/assets/aistudio/9b86a2194f52754ac536466cd19b6a8f_185f0493.jpeg";

let cachedTransparentLogo: string | null = null;
let pendingPromise: Promise<string | null> | null = null;

function buildTransparentLogo(): Promise<string | null> {
  if (cachedTransparentLogo) return Promise.resolve(cachedTransparentLogo);
  if (pendingPromise) return pendingPromise;

  pendingPromise = new Promise((resolve) => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(null);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        // Knock out near-black JPEG background pixels with smooth anti-aliased edge feathering
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const maxCh = r > g ? (r > b ? r : b) : g > b ? g : b;

          if (maxCh <= 12) {
            data[i + 3] = 0;
          } else if (maxCh < 32) {
            const t = (maxCh - 12) / 20;
            data[i + 3] = Math.round(t * t * 255);
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const pngUrl = canvas.toDataURL("image/png");
        cachedTransparentLogo = pngUrl;
        resolve(pngUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = FERGO_LOGO_SRC;
  });

  return pendingPromise;
}

export const FergoStar: React.FC<FergoStarProps> = ({
  size = 42,
  className = "",
  animated = false,
}) => {
  const [transparentSrc, setTransparentSrc] = useState<string | null>(
    cachedTransparentLogo
  );
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!cachedTransparentLogo) {
      buildTransparentLogo().then((res) => {
        if (mounted && res) setTransparentSrc(res);
      });
    }
    return () => {
      mounted = false;
    };
  }, []);

  if (imgError) {
    return (
      <span
        className={`inline-flex items-center justify-center font-display font-bold text-cyan-300 select-none ${
          animated ? "animate-pulse" : ""
        } ${className}`}
        style={{ height: size, minWidth: size }}
      >
        FG
      </span>
    );
  }

  return (
    <img
      src={transparentSrc ?? FERGO_LOGO_SRC}
      alt="Fergo"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      draggable={false}
      style={{ height: size, width: "auto" }}
      className={`object-contain select-none shrink-0 ${
        transparentSrc ? "" : "mix-blend-screen brightness-[1.03] contrast-[1.08]"
      } ${animated ? "animate-pulse" : ""} ${className}`}
    />
  );
};
