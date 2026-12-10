import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, Download, Eye, Code2, Maximize2, AlertTriangle } from "lucide-react";
import { SafeImage } from "./SafeImage";

interface MarkdownRendererProps {
  content: string;
  onPreviewArtifact?: (title: string, html: string) => void;
}

function buildSafeHtmlPreview(language: string, code: string): string {
  const trimmed = code.trim();

  // If full HTML document, inject an error-overlay script so runtime errors never leave a blank screen
  if (language === "html" || trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
    const errorGuard = `
<script>
(function(){
  function showErr(msg){
    var el=document.getElementById('fergo-err');
    if(!el){
      el=document.createElement('div');
      el.id='fergo-err';
      el.style.cssText='position:fixed;inset:12px;z-index:99999;background:#1e1b2e;color:#fca5a5;border:1px solid #ef4444;border-radius:12px;padding:16px;font-family:monospace;font-size:13px;overflow:auto;white-space:pre-wrap;';
      document.body && document.body.appendChild(el);
    }
    el.textContent='Error en vista previa:\\n'+msg;
  }
  window.addEventListener('error',function(e){ showErr(e.message || String(e.error || 'Error de ejecución')); });
  window.addEventListener('unhandledrejection',function(e){ showErr(e.reason ? String(e.reason) : 'Promesa rechazada'); });
})();
</script>`;
    if (trimmed.includes("<head>")) {
      return trimmed.replace("<head>", `<head>${errorGuard}`);
    }
    if (trimmed.includes("<body")) {
      return `${errorGuard}${trimmed}`;
    }
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${errorGuard}<style>body{margin:0;padding:16px;font-family:system-ui,-apple-system,sans-serif;background:#0b1122;color:#f1f5f9;}</style></head><body>${trimmed}</body></html>`;
  }

  // JSX / TSX / React component preview wrapped in try/catch + fallback message
  const escapedCode = JSON.stringify(trimmed);
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    body { margin: 0; padding: 16px; font-family: system-ui, -apple-system, sans-serif; background: #0b1122; color: #f1f5f9; }
    .err-box { background: rgba(127, 29, 29, 0.35); border: 1px solid rgba(248, 113, 113, 0.5); color: #fecaca; border-radius: 12px; padding: 14px; font-family: monospace; font-size: 13px; white-space: pre-wrap; }
    .note-box { background: rgba(30, 58, 138, 0.28); border: 1px solid rgba(96, 165, 250, 0.35); color: #dbeafe; border-radius: 12px; padding: 14px; font-size: 13px; line-height: 1.5; }
  </style>
  <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
</head>
<body>
  <div id="root"></div>
  <script>
    (function() {
      var rootEl = document.getElementById('root');
      function renderError(msg) {
        rootEl.innerHTML = '<div class="err-box">' + String(msg).replace(/</g, '&lt;') + '</div>';
      }
      window.addEventListener('error', function(e) { renderError(e.message || 'Error de ejecución'); });
      try {
        if (!window.React || !window.ReactDOM || !window.Babel) {
          rootEl.innerHTML = '<div class="note-box">Vista previa React requiere acceso al runtime en línea. Usa la pestaña <strong>Código</strong> o pide a Fergo una versión <strong>HTML autocontenida</strong> para ejecutarla sin conexión.</div>';
          return;
        }
        var raw = ${escapedCode};
        var cleaned = raw
          .replace(/^\\s*import\\s+[\\s\\S]*?from\\s+['"][^'"]+['"];?\\s*$/gm, '')
          .replace(/export\\s+default\\s+function\\s+/g, 'function ')
          .replace(/export\\s+default\\s+class\\s+/g, 'class ')
          .replace(/export\\s+default\\s+([A-Za-z0-9_]+)\\s*;?/g, 'window.__FergoDefault = $1;')
          .replace(/export\\s+(const|let|var|function|class)\\s+/g, '$1 ');

        var fnMatch = raw.match(/export\\s+default\\s+function\\s+([A-Za-z0-9_]+)/) ||
                        raw.match(/function\\s+([A-Z][A-Za-z0-9_]*)/) ||
                        raw.match(/const\\s+([A-Z][A-Za-z0-9_]*)\\s*=/);
        var compName = fnMatch ? fnMatch[1] : null;
        var wrapper = cleaned + '\\n;var __Comp = window.__FergoDefault || (typeof ' + (compName || 'App') + ' !== "undefined" ? ' + (compName || 'App') + ' : null); if (__Comp) { ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(__Comp)); } else { document.getElementById("root").innerHTML = "<div class=\\"note-box\\">Componente compilado sin componente raíz exportado. Revisa la pestaña Código.</div>"; }';
        var transformed = Babel.transform(wrapper, { presets: ['react', 'typescript'], filename: 'preview.tsx' }).code;
        eval(transformed);
      } catch (err) {
        renderError(err && err.message ? err.message : String(err));
      }
    })();
  </script>
</body>
</html>`;
}

function validateSvgMarkup(raw: string): { valid: boolean; sanitized: string; error?: string } {
  try {
    const trimmed = raw.trim();
    if (!trimmed.includes("<svg") || !trimmed.includes("</svg>")) {
      return { valid: false, sanitized: "", error: "SVG en construcción..." };
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, "image/svg+xml");
    const parseErr = doc.querySelector("parsererror");
    if (parseErr) {
      return { valid: false, sanitized: "", error: "SVG no válido sintácticamente." };
    }
    const svgEl = doc.querySelector("svg");
    if (!svgEl) {
      return { valid: false, sanitized: "", error: "No se encontró nodo <svg>." };
    }
    // Strip any script elements from SVG for safety
    svgEl.querySelectorAll("script").forEach((s) => s.remove());
    return { valid: true, sanitized: svgEl.outerHTML };
  } catch (err) {
    return {
      valid: false,
      sanitized: "",
      error: err instanceof Error ? err.message : "Error validando SVG.",
    };
  }
}

const CodeBlock: React.FC<{
  language: string;
  code: string;
  onPreviewArtifact?: (title: string, html: string) => void;
}> = ({ language, code, onPreviewArtifact }) => {
  const [copied, setCopied] = useState(false);

  const normLang = language.toLowerCase();
  const trimmedCode = code.trim();
  const isSvg =
    normLang === "svg" ||
    ((normLang === "xml" || normLang === "") &&
      trimmedCode.includes("<svg") &&
      trimmedCode.endsWith("</svg>"));
  const isPreviewable =
    !isSvg &&
    (normLang === "html" ||
      normLang === "jsx" ||
      normLang === "tsx" ||
      code.includes("<!DOCTYPE html") ||
      code.includes("<html"));

  const [activeTab, setActiveTab] = useState<"preview" | "code">(
    isSvg || isPreviewable ? "preview" : "code"
  );

  const svgCheck = useMemo(
    () => (isSvg ? validateSvgMarkup(code) : null),
    [isSvg, code]
  );

  const previewHtml = useMemo(
    () => (isPreviewable ? buildSafeHtmlPreview(normLang, code) : ""),
    [isPreviewable, normLang, code]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleDownloadSvg = () => {
    try {
      const blob = new Blob([code], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "fergo-vector.svg";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore download failure
    }
  };

  if (isSvg) {
    return (
      <div className="my-3 rounded-2xl border border-white/10 bg-[#0A1020] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-white/10 bg-white/[0.03] text-xs text-slate-300">
          <span className="font-mono">Estudio Vectorial SVG</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                activeTab === "preview"
                  ? "bg-[#2E5BFF] text-white"
                  : "hover:bg-white/10 text-slate-300"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Vista previa</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("code")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                activeTab === "code"
                  ? "bg-[#2E5BFF] text-white"
                  : "hover:bg-white/10 text-slate-300"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Código</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-white/10 text-slate-300 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar .svg</span>
            </button>
            {onPreviewArtifact && svgCheck?.valid && (
              <button
                type="button"
                onClick={() =>
                  onPreviewArtifact(
                    "Vista previa SVG",
                    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#060913;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;}svg{max-width:100%;max-height:100%;height:auto;width:auto;}</style></head><body>${svgCheck.sanitized}</body></html>`
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-white/10 text-slate-300 transition-colors"
                title="Abrir SVG en panel ampliado"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ampliar</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-white/10 text-slate-300 transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? "Copiado" : "Copiar"}</span>
            </button>
          </div>
        </div>

        {activeTab === "code" ? (
          <pre className="p-4 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
            <code>{code}</code>
          </pre>
        ) : svgCheck?.valid ? (
          <div className="p-5 flex items-center justify-center bg-[#060913] overflow-x-auto">
            <div
              className="max-w-full [&>svg]:max-w-full [&>svg]:max-h-[360px] [&>svg]:h-auto [&>svg]:w-auto"
              dangerouslySetInnerHTML={{ __html: svgCheck.sanitized }}
            />
          </div>
        ) : (
          <div className="p-5 flex items-center justify-center gap-2 text-xs text-amber-300 bg-[#060913]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{svgCheck?.error || "Generando gráfico vectorial..."}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="my-3 rounded-2xl border border-white/10 bg-[#080D1B] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-white/10 bg-white/[0.03] text-xs text-slate-400">
        <span className="font-mono">{language || "código"}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {isPreviewable && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab("preview")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                  activeTab === "preview"
                    ? "bg-[#2E5BFF] text-white"
                    : "hover:bg-white/10 text-slate-300"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Vista previa</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("code")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                  activeTab === "code"
                    ? "bg-[#2E5BFF] text-white"
                    : "hover:bg-white/10 text-slate-300"
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Código</span>
              </button>
              {onPreviewArtifact && (
                <button
                  type="button"
                  onClick={() =>
                    onPreviewArtifact("Vista previa en vivo", previewHtml)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-white/10 text-slate-300 transition-colors"
                  title="Abrir en panel ampliado"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Ampliar</span>
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-white/10 text-slate-300 transition-colors"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "Copiado" : "Copiar"}</span>
          </button>
        </div>
      </div>

      {isPreviewable && activeTab === "preview" ? (
        <div className="bg-[#0b1122] w-full h-[340px] sm:h-[400px]">
          <iframe
            title="Vista previa de código Fergo"
            srcDoc={previewHtml}
            sandbox="allow-scripts"
            className="w-full h-full border-0 bg-[#0b1122]"
          />
        </div>
      ) : (
        <pre className="p-4 text-[13px] font-mono text-slate-200 overflow-x-auto leading-relaxed">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  onPreviewArtifact,
}) => {
  return (
    <div className="prose prose-invert prose-sm sm:prose-base max-w-none text-[#E8EEF9] leading-relaxed break-words [&>p]:my-2.5 [&>ul]:my-2.5 [&>ol]:my-2.5 [&>h1]:text-xl [&>h2]:text-lg [&>h3]:text-base [&>h1,&>h2,&>h3]:font-display [&>h1,&>h2,&>h3]:text-white [&>h1,&>h2,&>h3]:mt-4 [&>h1,&>h2,&>h3]:mb-2 [&_a]:text-blue-400 [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:border-white/20 [&_blockquote]:text-slate-300 [&_table]:text-sm [&_th]:text-left [&_th]:border-b [&_th]:border-white/15 [&_td]:border-b [&_td]:border-white/10 [&_th,&_td]:py-2 [&_th,&_td]:px-2.5">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || "");
            const codeText = String(children).replace(/\n$/, "");
            const isBlock = Boolean(match) || codeText.includes("\n");
            if (isBlock) {
              return (
                <CodeBlock
                  language={match?.[1] ?? ""}
                  code={codeText}
                  onPreviewArtifact={onPreviewArtifact}
                />
              );
            }
            return (
              <code
                className="px-1.5 py-0.5 rounded-md bg-white/10 text-blue-200 font-mono text-[0.875em]"
                {...props}
              >
                {children}
              </code>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          img({ src, alt }) {
            return (
              <span className="block my-2">
                <SafeImage src={src || ""} alt={alt || "Imagen"} />
              </span>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
