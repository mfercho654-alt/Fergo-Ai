import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  PhoneOff,
  Languages,
  Radio,
  Volume2,
  X,
  Send,
  Square,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { FergoStar } from "./FergoStar";
import { sanitizeClientError } from "../utils/errors";

interface LiveVoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  userName?: string;
  defaultVoice?: string;
}

type LiveMode = "assistant" | "translate";
type LivePhase =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "unsupported"
  | "error";

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

const TARGET_LANGUAGES = [
  { code: "en", bcp47: "en-US", label: "Inglés" },
  { code: "es", bcp47: "es-ES", label: "Español" },
  { code: "fr", bcp47: "fr-FR", label: "Francés" },
  { code: "pt", bcp47: "pt-BR", label: "Portugués" },
  { code: "de", bcp47: "de-DE", label: "Alemán" },
  { code: "it", bcp47: "it-IT", label: "Italiano" },
];

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function cleanMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#*_`>~]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export const LiveVoiceModal: React.FC<LiveVoiceModalProps> = ({
  isOpen,
  onClose,
  userName = "Mr.",
  defaultVoice = "Zephyr",
}) => {
  const [mode, setMode] = useState<LiveMode>("assistant");
  const [targetLang, setTargetLang] = useState("en");
  const [phase, setPhase] = useState<LivePhase>("idle");
  const [statusNote, setStatusNote] = useState<string>("");
  const [isMuted, setIsMuted] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [manualInput, setManualInput] = useState("");
  const [transcripts, setTranscripts] = useState<
    { id: string; role: "user" | "fergo"; text: string }[]
  >([]);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const activeRef = useRef(false);
  const phaseRef = useRef<LivePhase>("idle");
  const isMutedRef = useRef(false);
  const modeRef = useRef<LiveMode>("assistant");
  const targetLangRef = useRef("en");
  const historyRef = useRef<{ role: "user" | "assistant"; content: string }[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    targetLangRef.current = targetLang;
  }, [targetLang]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcripts, interimText]);

  const stopAllSpeech = () => {
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
  };

  const stopRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  };

  const startListening = () => {
    if (!activeRef.current || isMutedRef.current) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setPhase("unsupported");
      setStatusNote(
        "Tu navegador actual no soporta reconocimiento de voz continuo. Puedes escribir abajo y Fergo responderá con voz."
      );
      return;
    }

    stopRecognition();

    try {
      const rec = new Ctor();
      rec.lang = "es-ES";
      rec.continuous = false;
      rec.interimResults = true;

      rec.onstart = () => {
        if (!activeRef.current) return;
        setPhase("listening");
        setStatusNote("");
      };

      rec.onresult = (event) => {
        if (!activeRef.current) return;
        let interim = "";
        let finalStr = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript ?? "";
          if (event.results[i].isFinal) {
            finalStr += piece;
          } else {
            interim += piece;
          }
        }
        setInterimText(interim);

        if (finalStr.trim()) {
          setInterimText("");
          stopRecognition();
          void handleSpokenTurn(finalStr.trim());
        }
      };

      rec.onerror = (event) => {
        if (!activeRef.current) return;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setPhase("unsupported");
          setStatusNote(
            "Permiso de micrófono no concedido. Actívalo en tu navegador o escribe tu mensaje abajo."
          );
        } else if (event.error === "no-speech" || event.error === "aborted") {
          if (phaseRef.current === "listening" && !isMutedRef.current) {
            setTimeout(() => startListening(), 250);
          }
        } else {
          setPhase("error");
          setStatusNote("No se pudo escuchar el audio. Puedes intentar de nuevo o escribir abajo.");
        }
      };

      rec.onend = () => {
        if (
          activeRef.current &&
          phaseRef.current === "listening" &&
          !isMutedRef.current
        ) {
          setTimeout(() => startListening(), 220);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setPhase("unsupported");
      setStatusNote(
        "No fue posible iniciar el micrófono en este navegador. Usa el cuadro inferior para hablar con Fergo."
      );
    }
  };

  const speakResponse = async (text: string, langCode: string) => {
    if (!activeRef.current) return;
    const clean = cleanMarkdownForSpeech(text);
    if (!clean) {
      if (!isMutedRef.current) startListening();
      return;
    }

    setPhase("speaking");

    const hasSpeechSynth =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof SpeechSynthesisUtterance !== "undefined";

    if (hasSpeechSynth) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean.slice(0, 1200));
        utter.lang = langCode;
        utter.rate = 1.02;

        const voices = window.speechSynthesis.getVoices();
        const matchingVoice = voices.find((v) =>
          v.lang.toLowerCase().startsWith(langCode.slice(0, 2).toLowerCase())
        );
        if (matchingVoice) utter.voice = matchingVoice;

        let settled = false;
        const finishTurn = () => {
          if (settled) return;
          settled = true;
          if (activeRef.current && !isMutedRef.current) {
            startListening();
          } else if (activeRef.current) {
            setPhase("idle");
          }
        };

        utter.onend = finishTurn;
        utter.onerror = finishTurn;
        window.speechSynthesis.speak(utter);

        // Safety timer for Safari iOS speechSynthesis quirks where onend occasionally stalls
        setTimeout(() => {
          if (!settled && !window.speechSynthesis.speaking) {
            finishTurn();
          }
        }, Math.max(4000, clean.length * 75));
        return;
      } catch {
        // Fallback to server TTS below
      }
    }

    // Fallback to Fergo server WAV TTS
    try {
      const resp = await fetch("/api/fergo/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, voiceName: defaultVoice }),
      });
      const data = await resp.json();
      if (resp.ok && data.audioDataUrl && activeRef.current) {
        const audio = new Audio(data.audioDataUrl);
        audioElRef.current = audio;
        audio.onended = () => {
          if (activeRef.current && !isMutedRef.current) startListening();
        };
        await audio.play();
        return;
      }
    } catch {
      // ignore fallback failure
    }

    if (activeRef.current && !isMutedRef.current) {
      startListening();
    } else {
      setPhase("idle");
    }
  };

  const handleSpokenTurn = async (userText: string) => {
    if (!userText || !activeRef.current) return;

    setTranscripts((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", text: userText },
    ]);
    setPhase("thinking");

    const currentMode = modeRef.current;
    const langObj =
      TARGET_LANGUAGES.find((l) => l.code === targetLangRef.current) ??
      TARGET_LANGUAGES[0];

    const promptToSend =
      currentMode === "translate"
        ? `Traduce de forma natural y directa al ${langObj.label} (devuelve únicamente la traducción, sin explicaciones): "${userText}"`
        : userText;

    const nextHistory = [
      ...historyRef.current.slice(-8),
      { role: "user" as const, content: promptToSend },
    ];

    try {
      const response = await fetch("/api/fergo/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          engineId: currentMode === "translate" ? "fast" : "auto",
          userName,
          messages: nextHistory,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error("No se pudo conectar con Fergo.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let replyText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEv of events) {
          const line = rawEv.trim();
          if (!line.startsWith("data:")) continue;
          const ev = JSON.parse(line.slice(5).trim()) as {
            type: string;
            text?: string;
            error?: string;
          };
          if (ev.type === "chunk" && ev.text) {
            replyText += ev.text;
          } else if (ev.type === "error") {
            throw new Error(ev.error || "Error de respuesta");
          }
        }
      }

      const finalReply = replyText.trim() || "Entendido.";
      historyRef.current = [
        ...nextHistory,
        { role: "assistant", content: finalReply },
      ];

      if (!activeRef.current) return;
      setTranscripts((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "fergo", text: finalReply },
      ]);

      await speakResponse(
        finalReply,
        currentMode === "translate" ? langObj.bcp47 : "es-ES"
      );
    } catch (err) {
      if (!activeRef.current) return;
      setPhase("error");
      setStatusNote(sanitizeClientError(err));
    }
  };

  useEffect(() => {
    if (isOpen) {
      activeRef.current = true;
      historyRef.current = [];
      setTranscripts([]);
      setInterimText("");
      setIsMuted(false);
      isMutedRef.current = false;
      startListening();
    } else {
      activeRef.current = false;
      stopRecognition();
      stopAllSpeech();
      setPhase("idle");
    }
    return () => {
      activeRef.current = false;
      stopRecognition();
      stopAllSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;
    if (nextMuted) {
      stopRecognition();
      if (phase === "listening") setPhase("idle");
    } else {
      stopAllSpeech();
      startListening();
    }
  };

  const handleInterrupt = () => {
    stopAllSpeech();
    if (!isMuted) {
      startListening();
    } else {
      setPhase("idle");
    }
  };

  const handleManualSend = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = manualInput.trim();
    if (!txt || phase === "thinking") return;
    setManualInput("");
    stopAllSpeech();
    stopRecognition();
    void handleSpokenTurn(txt);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xl p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Fergo Live Voz en Tiempo Real"
    >
      <div className="relative w-full max-w-lg rounded-3xl border border-white/10 bg-gradient-to-b from-[#0A1022] to-[#050814] p-5 sm:p-6 shadow-2xl flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Radio className="w-4 h-4 text-blue-400" />
            <h2 className="font-display text-base font-semibold text-white">
              Fergo Live
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-slate-300 transition-colors"
            aria-label="Cerrar Fergo Live"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center p-1 rounded-full bg-white/5 border border-white/10">
            <button
              type="button"
              onClick={() => {
                setMode("assistant");
                modeRef.current = "assistant";
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                mode === "assistant"
                  ? "bg-[#2E5BFF] text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Conversación Live
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("translate");
                modeRef.current = "translate";
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                mode === "translate"
                  ? "bg-[#2E5BFF] text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>Traductor</span>
            </button>
          </div>

          {mode === "translate" && (
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              aria-label="Idioma destino"
            >
              {TARGET_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-[#0B1124]">
                  Traducir a: {l.label}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Visual Phase Orb */}
        <div className="my-5 flex flex-col items-center justify-center shrink-0">
          <div
            className={`relative flex items-center justify-center w-28 h-28 sm:w-32 sm:h-32 rounded-full transition-transform duration-300 ${
              phase === "listening" ? "scale-105" : phase === "speaking" ? "scale-110" : "scale-100"
            }`}
            style={{
              background:
                phase === "listening"
                  ? "radial-gradient(circle, rgba(46,91,255,0.34) 0%, rgba(16,28,70,0.14) 62%, transparent 78%)"
                  : phase === "speaking"
                  ? "radial-gradient(circle, rgba(16,185,129,0.28) 0%, rgba(16,28,70,0.14) 62%, transparent 78%)"
                  : "radial-gradient(circle, rgba(100,116,139,0.22) 0%, transparent 75%)",
              boxShadow:
                phase === "listening"
                  ? "0 0 48px rgba(46, 91, 255, 0.35)"
                  : phase === "speaking"
                  ? "0 0 48px rgba(16, 185, 129, 0.28)"
                  : "none",
            }}
          >
            <FergoStar
              size={46}
              animated={phase === "thinking" || phase === "speaking"}
            />
          </div>

          <p className="mt-3 text-sm font-medium text-white text-center">
            {phase === "listening" &&
              (mode === "translate"
                ? "Escuchando para traducir..."
                : "Escuchando... habla ahora")}
            {phase === "thinking" && "Pensando respuesta..."}
            {phase === "speaking" && "Fergo está hablando..."}
            {phase === "idle" && (isMuted ? "Micrófono en pausa" : "En espera")}
            {phase === "unsupported" && "Modo texto + voz activo"}
            {phase === "error" && "Sin conexión de voz"}
          </p>

          {interimText && (
            <p className="mt-1 text-xs text-blue-300 italic text-center max-w-xs truncate">
              “{interimText}”
            </p>
          )}

          {statusNote && (
            <div className="mt-2.5 flex flex-col gap-2 rounded-xl border border-amber-500/30 bg-amber-950/30 px-3 py-2 text-xs text-amber-200 max-w-sm">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{statusNote}</span>
              </div>
              {phase === "error" && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusNote("");
                    startListening();
                  }}
                  className="self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reintentar</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Conversation Transcripts */}
        <div className="flex-1 min-h-[100px] overflow-y-auto rounded-2xl border border-white/10 bg-black/30 p-3.5 space-y-2.5 text-sm">
          {transcripts.length === 0 ? (
            <div className="flex items-center justify-center h-full min-h-[70px] text-slate-500 text-xs gap-2 text-center">
              <Volume2 className="w-4 h-4 shrink-0" />
              <span>Habla o escribe abajo para conversar con Fergo en voz alta</span>
            </div>
          ) : (
            transcripts.map((t) => (
              <div
                key={t.id}
                className={t.role === "user" ? "text-slate-300" : "text-blue-200"}
              >
                <span className="text-xs font-medium text-slate-500 mr-2">
                  {t.role === "user" ? "Tú:" : "Fergo:"}
                </span>
                <span>{t.text}</span>
              </div>
            ))
          )}
          <div ref={transcriptEndRef} />
        </div>

        {/* Fallback / Quick Text Bar inside Live Modal */}
        <form onSubmit={handleManualSend} className="mt-3 flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="O escribe aquí para que Fergo responda hablando..."
            className="flex-1 h-11 px-3.5 rounded-xl bg-white/[0.06] border border-white/10 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={!manualInput.trim() || phase === "thinking"}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#2E5BFF] hover:bg-blue-500 text-white flex items-center justify-center disabled:opacity-40 transition-colors"
            aria-label="Enviar mensaje de voz"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {/* Bottom Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 shrink-0">
          {phase === "speaking" ? (
            <button
              type="button"
              onClick={handleInterrupt}
              className="min-h-[44px] px-4 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40 flex items-center gap-2 text-xs sm:text-sm font-medium transition-colors"
            >
              <Square className="w-4 h-4" />
              <span>Interrumpir</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleToggleMute}
              className={`min-h-[44px] px-4 rounded-full flex items-center gap-2 text-xs sm:text-sm font-medium transition-colors ${
                isMuted
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{isMuted ? "Activar micro" : "Silenciar"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-2 text-xs sm:text-sm font-medium transition-colors"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Finalizar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
