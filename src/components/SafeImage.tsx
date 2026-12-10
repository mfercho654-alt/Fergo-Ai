import React, { useEffect, useState } from "react";
import { ImageOff, Maximize2, Download, X } from "lucide-react";

interface SafeImageProps {
  src: string;
  alt?: string;
  className?: string;
  downloadName?: string;
  thumbnail?: boolean;
  showActions?: boolean;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt = "Imagen",
  className = "",
  downloadName = "fergo-imagen.png",
  thumbnail = false,
  showActions = false,
}) => {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setStatus("loading");
  }, [src]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen]);

  if (!src || status === "error") {
    return (
      <div
        className={`rounded-2xl border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-amber-200 ${className}`}
        role="status"
      >
        <ImageOff className="w-4 h-4 shrink-0 text-amber-400" />
        <div className="min-w-0">
          <p className="font-medium leading-tight">No se pudo cargar la imagen</p>
          {alt && <p className="text-amber-300/75 truncate mt-0.5">{alt}</p>}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={`inline-flex flex-col items-start gap-2 max-w-full ${className}`}>
        <div className="relative group inline-block max-w-full">
          {status === "loading" && (
            <div
              className={`${
                thumbnail ? "w-28 h-28" : "w-56 h-36"
              } rounded-xl bg-white/[0.06] animate-pulse border border-white/10`}
            />
          )}
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onLoad={() => setStatus("loaded")}
            onError={() => setStatus("error")}
            onClick={() => setLightboxOpen(true)}
            className={`rounded-xl border border-white/10 object-cover cursor-zoom-in transition-opacity ${
              status === "loading"
                ? "opacity-0 absolute inset-0 w-full h-full"
                : thumbnail
                ? "opacity-100 w-28 h-28"
                : "opacity-100 max-w-full max-h-96"
            }`}
          />
          {status === "loaded" && (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute top-2 right-2 w-8 h-8 rounded-lg bg-black/65 text-white flex items-center justify-center transition-opacity"
              aria-label="Ampliar imagen"
              title="Ampliar imagen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {showActions && status === "loaded" && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs text-slate-200 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Vista ampliada</span>
            </button>
            <a
              href={src}
              download={downloadName}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E5BFF]/20 hover:bg-[#2E5BFF]/30 text-xs text-blue-300 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar</span>
            </a>
          </div>
        )}
      </div>

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Vista previa: ${alt}`}
        >
          <div
            className="relative max-w-4xl max-h-[90dvh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between gap-4 text-xs text-slate-300">
              <span className="truncate">{alt}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={src}
                  download={downloadName}
                  className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 text-white flex items-center justify-center transition-colors"
                  aria-label="Cerrar vista previa"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={src}
              alt={alt}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[78dvh] rounded-2xl border border-white/15 object-contain bg-[#050812]"
            />
          </div>
        </div>
      )}
    </>
  );
};
