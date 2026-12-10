import React, { useEffect, useRef, useState } from "react";
import {
  Headphones,
  Scale,
  FileAudio,
  X,
  Loader2,
  Download,
  Upload,
  Send,
  Plus,
  Trash2,
  Volume2,
  Sparkles,
  RotateCcw,
} from "lucide-react";
import { StudioTab } from "../types/fergo";
import { sanitizeClientError } from "../utils/errors";

interface StudioModalProps {
  isOpen: boolean;
  initialTab?: StudioTab;
  activeConversationTopic?: string;
  onClose: () => void;
  onSendTranscriptToChat: (text: string) => void;
}

export const StudioModal: React.FC<StudioModalProps> = ({
  isOpen,
  initialTab = "podcast",
  activeConversationTopic = "",
  onClose,
  onSendTranscriptToChat,
}) => {
  const [tab, setTab] = useState<StudioTab>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Podcast State
  const [podcastTopic, setPodcastTopic] = useState("");
  const [podcastLoading, setPodcastLoading] = useState(false);
  const [podcastError, setPodcastError] = useState<string | null>(null);
  const [podcastResult, setPodcastResult] = useState<{
    title: string;
    turns: { speaker: string; line: string }[];
    audioDataUrl: string | null;
    audioError?: string | null;
  } | null>(null);

  // Decision Evaluator State
  const [decContext, setDecContext] = useState("");
  const [decQuestion, setDecQuestion] = useState("");
  const [decOptions, setDecOptions] = useState<string[]>(["Opción A", "Opción B"]);
  const [decLoading, setDecLoading] = useState(false);
  const [decError, setDecError] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [decResult, setDecResult] = useState<Record<string, any> | null>(null);

  // Audio Transcription State
  const [transLoading, setTransLoading] = useState(false);
  const [transError, setTransError] = useState<string | null>(null);
  const [transText, setTransText] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const runGeneratePodcast = async () => {
    if (!podcastTopic.trim() || podcastLoading) return;
    setPodcastLoading(true);
    setPodcastError(null);
    try {
      const resp = await fetch("/api/fergo/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: podcastTopic.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "No se pudo generar el podcast.");
      setPodcastResult(data);
    } catch (err) {
      setPodcastError(sanitizeClientError(err));
    } finally {
      setPodcastLoading(false);
    }
  };

  const handleGeneratePodcast = async (e: React.FormEvent) => {
    e.preventDefault();
    await runGeneratePodcast();
  };

  const handleReadPodcastScript = () => {
    if (!podcastResult?.turns?.length) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const full = podcastResult.turns
      .map((t) => `${t.speaker}: ${t.line.replace(/\|/g, "").replace(/<[^>]+>/g, "")}`)
      .join(". ");
    const utter = new SpeechSynthesisUtterance(full);
    utter.lang = "es-ES";
    window.speechSynthesis.speak(utter);
  };

  const runDecisionEvaluation = async () => {
    if (!decContext.trim() || !decQuestion.trim() || decLoading) return;
    setDecLoading(true);
    setDecError(null);
    try {
      const cleanOpts = decOptions
        .map((label, idx) => ({ id: `opt_${idx + 1}`, label: label.trim() }))
        .filter((o) => o.label.length > 0);

      const resp = await fetch("/api/fergo/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: decContext.trim(),
          question: decQuestion.trim(),
          options: cleanOpts,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Error evaluando la decisión.");
      setDecResult({ answers: data.answers, options: cleanOpts });
    } catch (err) {
      setDecError(sanitizeClientError(err));
    } finally {
      setDecLoading(false);
    }
  };

  const handleRunDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    await runDecisionEvaluation();
  };

  const handleAudioUpload = async (file: File) => {
    setTransLoading(true);
    setTransError(null);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const base64 = btoa(binary);

      const resp = await fetch("/api/fergo/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: base64,
          mimeType: file.type || "audio/mpeg",
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "No se pudo transcribir el audio.");
      setTransText(data.transcript ?? "");
    } catch (err) {
      setTransError(sanitizeClientError(err));
    } finally {
      setTransLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Estudio Multimedia Fergo"
    >
      <div className="w-full max-w-2xl rounded-3xl border border-white/10 bg-[#080E1E] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/10 shrink-0">
          <h2 className="font-display text-base sm:text-lg font-semibold text-white">
            Estudio Integrado Fergo
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Cerrar Estudio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 sm:px-6 pt-3.5 flex items-center gap-2 border-b border-white/10 pb-3 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setTab("podcast")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === "podcast"
                ? "bg-[#2E5BFF] text-white"
                : "bg-white/5 text-slate-300 hover:text-white"
            }`}
          >
            <Headphones className="w-4 h-4" />
            <span>Estudio Podcast Dual</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("decision")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === "decision"
                ? "bg-[#2E5BFF] text-white"
                : "bg-white/5 text-slate-300 hover:text-white"
            }`}
          >
            <Scale className="w-4 h-4" />
            <span>Evaluador Calibrado</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("transcribe")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === "transcribe"
                ? "bg-[#2E5BFF] text-white"
                : "bg-white/5 text-slate-300 hover:text-white"
            }`}
          >
            <FileAudio className="w-4 h-4" />
            <span>Transcribir Audio</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 min-h-0">
          {tab === "podcast" && (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                Convierte cualquier tema o conversación en un diálogo de podcast a dos voces (Mateo y Valeria) listo para escuchar o descargar.
              </p>

              {activeConversationTopic && (
                <button
                  type="button"
                  onClick={() => setPodcastTopic(activeConversationTopic)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs text-blue-300 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Resumir conversación actual como podcast</span>
                </button>
              )}

              <form onSubmit={handleGeneratePodcast} className="space-y-3">
                <textarea
                  rows={3}
                  value={podcastTopic}
                  onChange={(e) => setPodcastTopic(e.target.value)}
                  placeholder="Ej: Cómo la inteligencia artificial está transformando el trabajo creativo..."
                  className="w-full p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={podcastLoading || !podcastTopic.trim()}
                  className="h-11 px-5 rounded-xl bg-[#2E5BFF] hover:bg-blue-500 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 transition-colors"
                >
                  {podcastLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Produciendo podcast...</span>
                    </>
                  ) : (
                    <>
                      <Headphones className="w-4 h-4" />
                      <span>Generar Podcast</span>
                    </>
                  )}
                </button>
              </form>

              {podcastError && (
                <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs sm:text-sm text-rose-200">{podcastError}</p>
                  <button
                    type="button"
                    onClick={runGeneratePodcast}
                    disabled={podcastLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs font-medium text-white transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reintentar</span>
                  </button>
                </div>
              )}

              {podcastResult && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-white">
                      {podcastResult.title}
                    </h3>
                    <div className="flex items-center gap-3">
                      {podcastResult.audioDataUrl ? (
                        <a
                          href={podcastResult.audioDataUrl}
                          download="fergo-podcast.wav"
                          className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Descargar WAV</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={handleReadPodcastScript}
                          className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:underline"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Escuchar guion</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {podcastResult.audioDataUrl ? (
                    <audio controls src={podcastResult.audioDataUrl} className="w-full" />
                  ) : (
                    podcastResult.audioError && (
                      <p className="text-xs text-amber-300">{podcastResult.audioError}</p>
                    )
                  )}
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1 text-xs">
                    {podcastResult.turns.map((turn, i) => (
                      <p key={i} className="text-slate-300 leading-relaxed">
                        <strong className="text-white">{turn.speaker}:</strong>{" "}
                        {turn.line.replace(/\|/g, "").replace(/<[^>]+>/g, "")}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "decision" && (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                Evalúa decisiones, propuestas o alternativas con probabilidades calibradas y puntuación objetiva sobre un contexto real.
              </p>
              <form onSubmit={handleRunDecision} className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    Contexto o datos del caso
                  </label>
                  <textarea
                    rows={3}
                    value={decContext}
                    onChange={(e) => setDecContext(e.target.value)}
                    placeholder="Ej: Tengo una app con 500 usuarios activos y quiero decidir el siguiente paso de monetización..."
                    className="w-full p-3 rounded-xl bg-white/[0.04] border border-white/10 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    Pregunta clave a evaluar
                  </label>
                  <input
                    type="text"
                    value={decQuestion}
                    onChange={(e) => setDecQuestion(e.target.value)}
                    placeholder="Ej: ¿Es viable lanzar un plan anual con descuento ahora?"
                    className="w-full h-11 px-3.5 rounded-xl bg-white/[0.04] border border-white/10 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-slate-400">
                      Opciones a comparar (mín. 2)
                    </label>
                    <button
                      type="button"
                      onClick={() => setDecOptions((prev) => [...prev, ""])}
                      className="text-xs text-blue-400 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Añadir opción</span>
                    </button>
                  </div>
                  {decOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const copy = [...decOptions];
                          copy[idx] = e.target.value;
                          setDecOptions(copy);
                        }}
                        placeholder={`Opción ${idx + 1}`}
                        className="flex-1 h-10 px-3 rounded-xl bg-white/[0.04] border border-white/10 text-[16px] sm:text-sm text-white focus:outline-none focus:border-blue-500"
                      />
                      {decOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDecOptions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-2 text-slate-400 hover:text-rose-400"
                          aria-label="Quitar opción"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={decLoading || !decContext.trim() || !decQuestion.trim()}
                  className="h-11 px-5 rounded-xl bg-[#2E5BFF] hover:bg-blue-500 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 transition-colors"
                >
                  {decLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Calculando...</span>
                    </>
                  ) : (
                    <>
                      <Scale className="w-4 h-4" />
                      <span>Evaluar Decisión</span>
                    </>
                  )}
                </button>
              </form>

              {decError && (
                <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs sm:text-sm text-rose-200">{decError}</p>
                  <button
                    type="button"
                    onClick={runDecisionEvaluation}
                    disabled={decLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs font-medium text-white transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reintentar</span>
                  </button>
                </div>
              )}

              {decResult?.answers && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-4">
                  {decResult.answers.recommended_yes_no && (
                    <div>
                      <p className="text-xs text-slate-400">Probabilidad favorable (Sí / No)</p>
                      <div className="mt-1 flex items-center justify-between text-sm text-white tabular-nums">
                        <span>
                          {decResult.answers.recommended_yes_no.noul >= 0.5
                            ? "Recomendado (Sí)"
                            : "No recomendado (No)"}
                        </span>
                        <span className="font-mono">
                          {Math.round(decResult.answers.recommended_yes_no.noul * 100)}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#2E5BFF]"
                          style={{
                            width: `${Math.round(
                              decResult.answers.recommended_yes_no.noul * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {decResult.answers.viability && (
                    <div>
                      <p className="text-xs text-slate-400">Índice de solidez (0 – 4)</p>
                      <p className="mt-1 text-base font-semibold text-white font-mono tabular-nums">
                        {Number(decResult.answers.viability.score).toFixed(2)} / 4.00
                      </p>
                    </div>
                  )}

                  {decResult.answers.best_option?.probabilities && (
                    <div className="space-y-2">
                      <p className="text-xs text-slate-400">Ranking de opciones</p>
                      {decResult.options.map((opt: { id: string; label: string }) => {
                        const prob =
                          decResult.answers.best_option.probabilities[opt.id] ?? 0;
                        const pct = Math.round(prob * 100);
                        return (
                          <div key={opt.id} className="space-y-1">
                            <div className="flex items-center justify-between text-xs text-slate-200">
                              <span>{opt.label}</span>
                              <span className="font-mono tabular-nums">{pct}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full bg-emerald-400"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "transcribe" && (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                Sube una nota de voz, entrevista o archivo de audio (.mp3, .wav, .webm, .m4a) para transcribirlo con precisión.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleAudioUpload(f);
                }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={transLoading}
                className="w-full py-8 rounded-2xl border border-dashed border-white/20 bg-white/[0.02] hover:bg-white/[0.05] flex flex-col items-center justify-center gap-2 text-sm text-slate-300 transition-colors"
              >
                {transLoading ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                    <span>Transcribiendo audio...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-6 h-6 text-blue-400" />
                    <span>Seleccionar archivo de audio</span>
                  </>
                )}
              </button>

              {transError && <p className="text-sm text-rose-400">{transError}</p>}

              {transText && (
                <div className="space-y-3">
                  <textarea
                    rows={5}
                    value={transText}
                    onChange={(e) => setTransText(e.target.value)}
                    className="w-full p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 text-[16px] sm:text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSendTranscriptToChat(transText);
                      onClose();
                    }}
                    className="h-10 px-4 rounded-xl bg-[#2E5BFF] hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Enviar transcripción al chat</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
