import React from "react";
import { X, Maximize2, Minimize2 } from "lucide-react";

interface ArtifactDrawerProps {
  artifact: { title: string; html: string } | null;
  onClose: () => void;
}

export const ArtifactDrawer: React.FC<ArtifactDrawerProps> = ({ artifact, onClose }) => {
  const [wide, setWide] = React.useState(false);

  if (!artifact) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={artifact.title}
    >
      <div
        className={`h-full bg-[#070B16] border-l border-white/10 flex flex-col shadow-2xl transition-all duration-200 ${
          wide ? "w-full max-w-5xl" : "w-full max-w-xl"
        }`}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <h3 className="font-display text-sm font-semibold text-white truncate">
            {artifact.title}
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWide((w) => !w)}
              className="hidden sm:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              aria-label={wide ? "Reducir panel" : "Ampliar panel"}
            >
              {wide ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Cerrar vista previa"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 bg-white">
          <iframe
            title={artifact.title}
            srcDoc={artifact.html}
            sandbox="allow-scripts"
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </div>
  );
};
