import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  AudioLines,
  ChevronDown,
  Copy,
  Check,
  ExternalLink,
  FileAudio,
  Headphones,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Menu,
  Mic,
  Paperclip,
  Plus,
  RotateCcw,
  Scale,
  SquarePen,
  Trash2,
  Volume2,
  X,
  Globe,
  Brain,
  Code2,
  PenTool,
  Zap,
  Sparkles,
} from "lucide-react";
import {
  AppMode,
  AttachmentItem,
  ChatMessage,
  Conversation,
  EngineId,
  FERGO_ENGINES,
  StudioTab,
  TaskItem,
} from "./types/fergo";
import { FergoStar } from "./components/FergoStar";
import { MarkdownRenderer } from "./components/MarkdownRenderer";
import { LiveVoiceModal } from "./components/LiveVoiceModal";
import { TasksWorkspace } from "./components/TasksWorkspace";
import { StudioModal } from "./components/StudioModal";
import { ProfileModal } from "./components/ProfileModal";
import { ArtifactDrawer } from "./components/ArtifactDrawer";
import { SafeImage } from "./components/SafeImage";
import {
  loadConversations,
  loadPrefs,
  loadTasks,
  saveConversations,
  savePrefs,
  saveTasks,
} from "./utils/storage";
import { sanitizeClientError } from "./utils/errors";

const QUICK_SUGGESTIONS: { label: string; prompt: string; engine: EngineId }[] = [
  {
    label: "Noticias e investigación en vivo",
    prompt:
      "Busca las noticias tecnológicas más importantes de esta semana y resúmelas con sus fuentes.",
    engine: "search",
  },
  {
    label: "Razonamiento y arquitectura",
    prompt:
      "Diseña la arquitectura ideal para una app SaaS escalable con bajas latencias y explica cada capa.",
    engine: "reasoning",
  },
  {
    label: "Diseñar diagrama vectorial SVG",
    prompt:
      "Crea un diagrama SVG moderno y limpio de cómo funciona un ecosistema de múltiples inteligencias artificiales.",
    engine: "svg",
  },
  {
    label: "Lugares recomendados cerca",
    prompt: "¿Cuáles son los mejores cafés para trabajar cerca de mi ubicación?",
    engine: "maps",
  },
];

function getEngineIcon(id: EngineId) {
  switch (id) {
    case "image":
      return ImageIcon;
    case "reasoning":
      return Brain;
    case "search":
      return Globe;
    case "maps":
      return MapPin;
    case "code":
      return Code2;
    case "svg":
      return PenTool;
    case "fast":
      return Zap;
    case "creative":
      return Sparkles;
    default:
      return Sparkles;
  }
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadConversations()
  );
  const [tasks, setTasks] = useState<TaskItem[]>(() => loadTasks());
  const [prefs, setPrefs] = useState<{ userName: string; voiceName: string }>(
    () => loadPrefs()
  );

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [selectedEngine, setSelectedEngine] = useState<EngineId>("auto");
  const [mode, setMode] = useState<AppMode>("chat");

  const [inputText, setInputText] = useState("");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  // Tasks AI states
  const [isPlanningTasks, setIsPlanningTasks] = useState(false);
  const [executingTaskId, setExecutingTaskId] = useState<string | null>(null);
  const [taskError, setTaskError] = useState<{
    message: string;
    onRetry: () => void;
  } | null>(null);

  // UI Overlays
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [engineMenuOpen, setEngineMenuOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<StudioTab>("podcast");
  const [profileOpen, setProfileOpen] = useState(false);
  const [artifact, setArtifact] = useState<{ title: string; html: string } | null>(
    null
  );

  // Audio Dictation & TTS states
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  const activeConversation =
    conversations.find((c) => c.id === activeConvId) ?? null;

  useEffect(() => {
    if (activeConversation && mode === "chat") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeConversation?.messages.length, isStreaming, mode, activeConversation]);

  // Auto-expand bottom composer textarea safely on mobile iOS & desktop
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [inputText, mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEngineMenuOpen(false);
        setPlusMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const showToast = (msg: string) => {
    setToastError(msg);
    setTimeout(() => setToastError(null), 4500);
  };

  const currentEngineObj =
    FERGO_ENGINES.find((e) => e.id === selectedEngine) ?? FERGO_ENGINES[0];

  const handleNewChat = () => {
    setActiveConvId(null);
    setMode("chat");
    setAttachments([]);
    setInputText("");
    setSidebarOpen(false);
  };

  const handleAttachFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: AttachmentItem[] = [];

    for (const file of Array.from(files).slice(0, 4)) {
      const isText =
        file.type.startsWith("text/") ||
        /\.(txt|md|json|ts|tsx|js|jsx|py|css|html|csv|sql)$/i.test(file.name);

      if (isText) {
        const text = await file.text();
        next.push({
          id: crypto.randomUUID(),
          name: file.name,
          mimeType: file.type || "text/plain",
          data: text.slice(0, 60000),
          isText: true,
        });
      } else {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = "";
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        const base64 = btoa(binary);
        next.push({
          id: crypto.randomUUID(),
          name: file.name,
          mimeType: file.type || "application/octet-stream",
          data: base64,
          isText: false,
        });
      }
    }

    setAttachments((prev) => [...prev, ...next]);
    setPlusMenuOpen(false);
  };

  const getBrowserLocation = (): Promise<
    { latitude: number; longitude: number } | undefined
  > => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(undefined);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          }),
        () => resolve(undefined),
        { timeout: 3500 }
      );
    });
  };

  const executeStreamRequest = async (
    convId: string,
    assistantId: string,
    historyForApi: ChatMessage[],
    engineToUse: EngineId
  ) => {
    setIsStreaming(true);
    let streamErrorCode: string | undefined;

    try {
      const location =
        engineToUse === "maps" || engineToUse === "auto"
          ? await getBrowserLocation()
          : undefined;

      const response = await fetch("/api/fergo/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          engineId: engineToUse,
          userName: prefs.userName,
          location,
          messages: historyForApi.map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.attachments?.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              data: a.data,
              isText: a.isText,
            })),
          })),
        }),
      });

      if (!response.ok || !response.body) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(
          sanitizeClientError(errJson.error || "Error al conectar con Fergo.")
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEv of events) {
          const line = rawEv.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          const ev = JSON.parse(jsonStr) as {
            type: "meta" | "image" | "chunk" | "done" | "error";
            text?: string;
            dataUrl?: string;
            alt?: string;
            routedEngine?: string;
            engineLabel?: string;
            sources?: { title: string; uri: string }[];
            mapsPlaces?: { title: string; uri: string; snippets: string[] }[];
            error?: string;
            errorCode?: string;
          };

          if (ev.type === "meta") {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId
                          ? {
                              ...m,
                              routedEngine: ev.routedEngine,
                              engineLabel: ev.engineLabel,
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
          } else if (ev.type === "image" && ev.dataUrl) {
            const imgItem = {
              id: crypto.randomUUID(),
              dataUrl: ev.dataUrl,
              alt: ev.alt || "Imagen generada por Fergo",
            };
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId
                          ? {
                              ...m,
                              generatedImages: [
                                ...(m.generatedImages ?? []),
                                imgItem,
                              ],
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
          } else if (ev.type === "chunk" && ev.text) {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId
                          ? { ...m, content: m.content + ev.text }
                          : m
                      ),
                    }
                  : c
              )
            );
          } else if (ev.type === "done") {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId
                          ? {
                              ...m,
                              routedEngine: ev.routedEngine ?? m.routedEngine,
                              engineLabel: ev.engineLabel ?? m.engineLabel,
                              sources: ev.sources,
                              mapsPlaces: ev.mapsPlaces,
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
          } else if (ev.type === "error") {
            streamErrorCode = ev.errorCode;
            throw new Error(
              sanitizeClientError(ev.error || "Error durante la generación.")
            );
          }
        }
      }
    } catch (err) {
      const errMsg = sanitizeClientError(err);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        content: errMsg,
                        isError: true,
                        errorCode: streamErrorCode,
                      }
                    : m
                ),
              }
            : c
        )
      );
    } finally {
      setIsStreaming(false);
    }
  };

  const sendChatMessage = async (
    overrideText?: string,
    overrideEngine?: EngineId
  ) => {
    const text = (overrideText ?? inputText).trim();
    if ((!text && attachments.length === 0) || isStreaming) return;

    const engineToUse = overrideEngine ?? selectedEngine;
    if (overrideEngine) setSelectedEngine(overrideEngine);
    setMode("chat");

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      createdAt: Date.now(),
      attachments: attachments.length > 0 ? [...attachments] : undefined,
    };

    const assistantId = crypto.randomUUID();
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
    };

    let convId = activeConvId;
    let historyForApi: ChatMessage[] = [];

    if (!convId) {
      convId = crypto.randomUUID();
      const newConv: Conversation = {
        id: convId,
        title: text.slice(0, 46) || "Archivo adjunto",
        engineId: engineToUse,
        updatedAt: Date.now(),
        messages: [userMessage, assistantPlaceholder],
      };
      historyForApi = [userMessage];
      setConversations((prev) => [newConv, ...prev]);
      setActiveConvId(convId);
    } else {
      const existing = conversations.find((c) => c.id === convId);
      historyForApi = [...(existing?.messages ?? []), userMessage];
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: [...c.messages, userMessage, assistantPlaceholder],
              }
            : c
        )
      );
    }

    setInputText("");
    setAttachments([]);

    await executeStreamRequest(convId, assistantId, historyForApi, engineToUse);
  };

  const handleRetryMessage = async (
    assistantMsgId: string,
    overrideEngine?: EngineId
  ) => {
    if (!activeConversation || isStreaming) return;
    const msgIdx = activeConversation.messages.findIndex(
      (m) => m.id === assistantMsgId
    );
    if (msgIdx <= 0) return;

    const historyForApi = activeConversation.messages
      .slice(0, msgIdx)
      .filter((m) => !m.isError);
    if (historyForApi.length === 0) return;

    const engineToUse =
      overrideEngine ?? activeConversation.engineId ?? selectedEngine;
    if (overrideEngine) setSelectedEngine(overrideEngine);

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: "",
                      isError: false,
                      errorCode: undefined,
                      generatedImages: undefined,
                      sources: undefined,
                      mapsPlaces: undefined,
                    }
                  : m
              ),
            }
          : c
      )
    );

    await executeStreamRequest(
      activeConversation.id,
      assistantMsgId,
      historyForApi,
      engineToUse
    );
  };

  const handlePlanTasks = async (goalText?: string) => {
    const goal = (goalText ?? inputText).trim();
    if (!goal || isPlanningTasks) return;

    setInputText("");
    setTaskError(null);
    setIsPlanningTasks(true);

    try {
      const resp = await fetch("/api/fergo/tasks/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "No se pudo planificar.");

      const newTasks: TaskItem[] = (data.tasks ?? []).map(
        (t: Omit<TaskItem, "id" | "completed" | "createdAt">) => ({
          id: crypto.randomUUID(),
          title: t.title,
          description: t.description,
          priority:
            t.priority === "alta" || t.priority === "baja" ? t.priority : "media",
          category: t.category || "General",
          estimatedMinutes: Number(t.estimatedMinutes) || 20,
          subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
          completed: false,
          createdAt: Date.now(),
        })
      );

      setTasks((prev) => [...newTasks, ...prev]);
    } catch (err) {
      setTaskError({
        message: sanitizeClientError(err),
        onRetry: () => handlePlanTasks(goal),
      });
    } finally {
      setIsPlanningTasks(false);
    }
  };

  const handleExecuteTask = async (task: TaskItem) => {
    if (executingTaskId) return;
    setTaskError(null);
    setExecutingTaskId(task.id);
    try {
      const resp = await fetch("/api/fergo/tasks/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: task.title,
          description: task.description,
          subtasks: task.subtasks,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Error ejecutando tarea.");

      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id
            ? {
                ...t,
                aiDeliverable: data.result,
                aiSources: data.sources,
              }
            : t
        )
      );
    } catch (err) {
      setTaskError({
        message: sanitizeClientError(err),
        onRetry: () => handleExecuteTask(task),
      });
    } finally {
      setExecutingTaskId(null);
    }
  };

  const handleToggleMicDictation = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      speechRecRef.current?.stop();
      setIsRecording(false);
      return;
    }

    // Prefer Web Speech API dictation when available for fast zero-latency mobile/desktop dictation
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: { [i: number]: { 0: { transcript: string } } }; length?: number }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: { [i: number]: { 0: { transcript: string } } }; length?: number }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (typeof MediaRecorder !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        recordedChunksRef.current = [];
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) recordedChunksRef.current.push(e.data);
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(recordedChunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          if (blob.size < 400) return;
          setIsTranscribing(true);
          try {
            const buf = await blob.arrayBuffer();
            const bytes = new Uint8Array(buf);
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
                mimeType: blob.type || "audio/webm",
              }),
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || "Error al transcribir.");
            if (data.transcript) {
              setInputText((prev) =>
                prev ? `${prev} ${data.transcript}` : data.transcript
              );
              textareaRef.current?.focus();
            }
          } catch (err) {
            showToast(sanitizeClientError(err));
          } finally {
            setIsTranscribing(false);
          }
        };

        recorder.start();
        setIsRecording(true);
        return;
      } catch {
        // Fall through to Web Speech Recognition if available
      }
    }

    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        rec.lang = "es-ES";
        rec.interimResults = false;
        rec.onresult = (ev) => {
          const text = ev.results?.[0]?.[0]?.transcript;
          if (text) {
            setInputText((prev) => (prev ? `${prev} ${text}` : text));
          }
        };
        rec.onerror = () => setIsRecording(false);
        rec.onend = () => setIsRecording(false);
        speechRecRef.current = rec;
        rec.start();
        setIsRecording(true);
        return;
      } catch {
        // ignore
      }
    }

    showToast("Activa el permiso de micrófono para dictar por voz.");
  };

  const handleSpeakMessage = async (msg: ChatMessage) => {
    if (!msg.content || ttsLoadingId) return;

    if (msg.audioDataUrl) {
      activeAudioRef.current?.pause();
      const audio = new Audio(msg.audioDataUrl);
      activeAudioRef.current = audio;
      audio.play().catch(() => {});
      return;
    }

    setTtsLoadingId(msg.id);
    try {
      const resp = await fetch("/api/fergo/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: msg.content,
          voiceName: prefs.voiceName,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Error generando voz.");

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === msg.id ? { ...m, audioDataUrl: data.audioDataUrl } : m
                ),
              }
            : c
        )
      );

      activeAudioRef.current?.pause();
      const audio = new Audio(data.audioDataUrl);
      activeAudioRef.current = audio;
      audio.play().catch(() => {});
    } catch {
      // Fallback to browser SpeechSynthesis if server TTS fails
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          msg.content.replace(/```[\s\S]*?```/g, "").slice(0, 1200)
        );
        utter.lang = "es-ES";
        window.speechSynthesis.speak(utter);
      } else {
        showToast("No se pudo reproducir el audio.");
      }
    } finally {
      setTtsLoadingId(null);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (mode === "tasks") {
      handlePlanTasks();
    } else {
      sendChatMessage();
    }
  };

  const hasComposerContent =
    inputText.trim().length > 0 || attachments.length > 0;
  const userInitial = (prefs.userName.trim()[0] || "M").toUpperCase();
  const activeTopicSummary = activeConversation
    ? activeConversation.messages
        .slice(-4)
        .map((m) => `${m.role === "user" ? "Usuario" : "Fergo"}: ${m.content.slice(0, 220)}`)
        .join("\n")
    : "";

  return (
    <div className="fergo-canvas h-[100dvh] w-full flex text-[#F2F5FC] overflow-hidden pt-[env(safe-area-inset-top)]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (Desktop static + Mobile drawer) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-[272px] shrink-0 bg-[#050812]/95 lg:bg-[#050812]/70 border-r border-white/[0.07] flex flex-col min-h-0 transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.06] shrink-0">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex items-center gap-2.5 text-left"
          >
            <FergoStar size={30} />
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              Fergo
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white"
            aria-label="Cerrar menú"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 shrink-0">
          <button
            type="button"
            onClick={handleNewChat}
            className="w-full h-11 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-sm font-medium text-white flex items-center gap-2.5 transition-colors"
          >
            <SquarePen className="w-4 h-4 text-blue-400 shrink-0" />
            <span>Nuevo chat</span>
          </button>
        </div>

        {/* Scrollable Middle Area: Integrated AI Engines + Conversations */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 space-y-4">
          <div className="pb-3 border-b border-white/[0.06]">
            <p className="px-2 mb-2 text-xs font-medium text-slate-500">
              Motores integrados
            </p>
            <div className="space-y-0.5">
              {FERGO_ENGINES.map((eng) => {
                const Icon = getEngineIcon(eng.id);
                const active = selectedEngine === eng.id && mode === "chat";
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => {
                      setSelectedEngine(eng.id);
                      setMode("chat");
                      setSidebarOpen(false);
                    }}
                    className={`w-full px-2.5 py-2.5 rounded-xl text-xs flex items-center gap-2.5 transition-colors text-left ${
                      active
                        ? "bg-[#2E5BFF]/20 text-blue-200 font-medium"
                        : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-blue-400" />
                    <span className="leading-snug whitespace-normal break-words">
                      {eng.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <p className="px-2 mb-2 text-xs font-medium text-slate-500">
              Recientes
            </p>
            {conversations.length === 0 ? (
              <p className="px-2 text-xs text-slate-500">
                Tus conversaciones guardadas aparecerán aquí.
              </p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`group flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs transition-colors ${
                    activeConvId === conv.id && mode === "chat"
                      ? "bg-white/[0.09] text-white"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConvId(conv.id);
                      setMode("chat");
                      setSidebarOpen(false);
                    }}
                    className="flex-1 text-left truncate"
                  >
                    {conv.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConversations((prev) =>
                        prev.filter((c) => c.id !== conv.id)
                      );
                      if (activeConvId === conv.id) setActiveConvId(null);
                    }}
                    className="sm:opacity-0 group-hover:opacity-100 p-1 text-slate-500 hover:text-rose-400 transition-opacity"
                    aria-label="Eliminar conversación"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Studio & Live Footer Links */}
        <div className="p-3 border-t border-white/[0.06] space-y-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setStudioTab("podcast");
              setStudioOpen(true);
              setSidebarOpen(false);
            }}
            className="w-full px-3 py-2.5 rounded-xl text-xs text-slate-300 hover:bg-white/[0.06] hover:text-white flex items-center gap-2.5 transition-colors text-left"
          >
            <Headphones className="w-4 h-4 text-blue-400 shrink-0" />
            <span className="leading-snug">Estudio Podcast & Decisiones</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLiveOpen(true);
              setSidebarOpen(false);
            }}
            className="w-full px-3 py-2.5 rounded-xl text-xs text-slate-300 hover:bg-white/[0.06] hover:text-white flex items-center gap-2.5 transition-colors text-left"
          >
            <AudioLines className="w-4 h-4 text-blue-400 shrink-0" />
            <span className="leading-snug">Fergo Live (Voz en Vivo)</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        {/* Click-outside backdrop for dropdowns */}
        {(engineMenuOpen || plusMenuOpen) && (
          <div
            className="fixed inset-0 z-40"
            onClick={() => {
              setEngineMenuOpen(false);
              setPlusMenuOpen(false);
            }}
          />
        )}

        {/* Top Bar */}
        <header className="h-16 px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 shrink-0 relative z-40">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-full bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-slate-200 hover:bg-white/[0.1] transition-colors shrink-0"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              className="flex items-center gap-2 px-1 py-1 rounded-xl hover:bg-white/[0.04] transition-colors shrink-0"
              aria-label="Inicio Fergo"
            >
              <FergoStar size={26} />
            </button>

            {/* Engine Dropdown Selector ("Automático ⌄") */}
            <div className="relative min-w-0">
              <button
                type="button"
                onClick={() => setEngineMenuOpen((v) => !v)}
                className="min-h-[42px] px-2.5 sm:px-3 py-1.5 rounded-full hover:bg-white/[0.06] flex items-center gap-1.5 text-sm font-medium text-slate-200 transition-colors max-w-[165px] sm:max-w-none"
              >
                <span className="truncate">{currentEngineObj.name}</span>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {engineMenuOpen && (
                <div className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto mt-2 sm:w-[340px] max-h-[75vh] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#0A1022]/98 backdrop-blur-xl shadow-2xl p-2 z-50">
                  {FERGO_ENGINES.map((eng) => {
                    const Icon = getEngineIcon(eng.id);
                    const isSelected = selectedEngine === eng.id;
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => {
                          setSelectedEngine(eng.id);
                          setMode("chat");
                          setEngineMenuOpen(false);
                        }}
                        className={`w-full p-2.5 rounded-xl flex items-start gap-3 text-left transition-colors ${
                          isSelected
                            ? "bg-[#2E5BFF]/20 text-white"
                            : "hover:bg-white/[0.06] text-slate-200"
                        }`}
                      >
                        <div className="mt-0.5 w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-blue-400" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                            <span className="text-sm font-medium leading-snug whitespace-normal">
                              {eng.name}
                            </span>
                            <span className="text-[11px] text-slate-400 shrink-0">
                              {eng.capabilityTag}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 leading-snug whitespace-normal">
                            {eng.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="min-w-[42px] min-h-[42px] rounded-full bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-slate-200 hover:bg-white/[0.1] transition-colors"
              aria-label="Nueva conversación"
              title="Nueva conversación"
            >
              <SquarePen className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setStudioTab("podcast");
                setStudioOpen(true);
              }}
              className="h-[42px] px-3.5 sm:px-4 rounded-full bg-[#2448C6] hover:bg-[#2E5BFF] text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Estudio IA
            </button>

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="w-[42px] h-[42px] rounded-full border border-white/15 bg-white/[0.04] p-0.5 flex items-center justify-center shrink-0"
              aria-label="Preferencias de usuario"
              title="Perfil y preferencias"
            >
              <span className="w-full h-full rounded-full bg-[#D91B5C] text-white font-display font-semibold text-sm flex items-center justify-center">
                {userInitial}
              </span>
            </button>
          </div>
        </header>

        {/* Error Toast */}
        {toastError && (
          <div className="mx-auto mt-1 px-4 py-2 rounded-xl bg-rose-950/90 border border-rose-500/40 text-xs text-rose-200 max-w-md text-center z-40">
            {toastError}
          </div>
        )}

        {/* Scrollable Content Viewport — min-h-0 + safe my-auto prevents top clipping on iOS Safari */}
        <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-6">
          {mode === "tasks" ? (
            <TasksWorkspace
              tasks={tasks}
              isPlanning={isPlanningTasks}
              executingTaskId={executingTaskId}
              taskError={taskError}
              onDismissError={() => setTaskError(null)}
              onToggleTask={(id) =>
                setTasks((prev) =>
                  prev.map((t) =>
                    t.id === id ? { ...t, completed: !t.completed } : t
                  )
                )
              }
              onDeleteTask={(id) =>
                setTasks((prev) => prev.filter((t) => t.id !== id))
              }
              onExecuteTask={handleExecuteTask}
              onAddManualTask={(title) =>
                setTasks((prev) => [
                  {
                    id: crypto.randomUUID(),
                    title,
                    description: "",
                    priority: "media",
                    category: "Personal",
                    estimatedMinutes: 20,
                    subtasks: [],
                    completed: false,
                    createdAt: Date.now(),
                  },
                  ...prev,
                ])
              }
              onQuickPlanGoal={(goal) => handlePlanTasks(goal)}
            />
          ) : !activeConversation ? (
            /* Hero / Empty State: my-auto safely centers without clipping top on short screens */
            <div className="min-h-full flex flex-col py-6 sm:py-10">
              <div className="my-auto w-full max-w-2xl mx-auto text-center pt-4 pb-4 flex flex-col items-center">
                <FergoStar size={78} className="mb-5 shrink-0 sm:scale-110" />
                <h1 className="font-display text-2xl sm:text-4xl font-normal tracking-tight text-[#F3F6FD] text-balance leading-[1.22] px-2">
                  Hola, {prefs.userName}, ¿qué tienes en mente?
                </h1>
                <p className="mt-3 text-sm text-slate-400 max-w-md leading-relaxed px-2">
                  Fergo unifica razonamiento profundo, búsqueda web, mapas, código, gráficos vectoriales, voz en tiempo real y tareas.
                </p>

                {/* Quick Suggestions */}
                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                  {QUICK_SUGGESTIONS.map((item) => {
                    const Icon = getEngineIcon(item.engine);
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => sendChatMessage(item.prompt, item.engine)}
                        className="p-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] text-left flex items-center gap-3 transition-colors group"
                      >
                        <div className="w-9 h-9 rounded-xl bg-[#2E5BFF]/15 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-blue-400" />
                        </div>
                        <span className="text-xs sm:text-sm text-slate-200 group-hover:text-white leading-snug">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* Chat Messages Stream */
            <div className="max-w-3xl mx-auto pt-4 pb-6 space-y-6">
              {activeConversation.messages.map((msg) => {
                if (msg.role === "user") {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[88%] sm:max-w-[75%] rounded-3xl rounded-br-lg bg-[#162244]/90 border border-blue-400/15 px-4 py-3 text-sm sm:text-base text-white space-y-2">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {msg.attachments.map((att) =>
                              !att.isText && att.mimeType.startsWith("image/") ? (
                                <SafeImage
                                  key={att.id}
                                  src={
                                    att.data
                                      ? `data:${att.mimeType};base64,${att.data}`
                                      : ""
                                  }
                                  alt={att.name}
                                  downloadName={att.name}
                                  thumbnail
                                />
                              ) : (
                                <span
                                  key={att.id}
                                  className="text-xs text-blue-200 font-mono"
                                >
                                  {att.name}
                                </span>
                              )
                            )}
                          </div>
                        )}
                        {msg.content && (
                          <p className="whitespace-pre-wrap leading-relaxed break-words">
                            {msg.content}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-3 sm:gap-3.5">
                    <div className="mt-1 shrink-0">
                      <FergoStar
                        size={24}
                        animated={
                          isStreaming &&
                          msg.content === "" &&
                          !(msg.generatedImages?.length)
                        }
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2.5">
                      {/* Clean unboxed metadata header */}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-medium text-slate-200">Fergo</span>
                        {msg.engineLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{msg.engineLabel}</span>
                          </>
                        )}
                      </div>

                      {msg.content === "" &&
                      !(msg.generatedImages?.length) &&
                      isStreaming ? (
                        <div className="flex items-center gap-2 text-sm text-slate-400 py-1">
                          <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                          <span>Pensando...</span>
                        </div>
                      ) : msg.isError ? (
                        <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-3 space-y-2.5">
                          <p className="text-sm text-rose-200 leading-relaxed">
                            {sanitizeClientError(msg.content)}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleRetryMessage(msg.id)}
                              disabled={isStreaming}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white transition-colors disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Reintentar</span>
                            </button>
                            {(msg.errorCode === "IMAGE_FREE_TIER_UNAVAILABLE" ||
                              msg.errorCode === "PAID_KEY_REQUIRED" ||
                              msg.routedEngine === "image") && (
                              <button
                                type="button"
                                onClick={() => handleRetryMessage(msg.id, "svg")}
                                disabled={isStreaming}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2E5BFF]/20 hover:bg-[#2E5BFF]/30 text-xs font-medium text-blue-200 transition-colors disabled:opacity-50"
                              >
                                <PenTool className="w-3.5 h-3.5" />
                                <span>Crear como gráfico SVG</span>
                              </button>
                            )}
                            {msg.errorCode === "FREE_TIER_UNAVAILABLE" && (
                              <button
                                type="button"
                                onClick={() => handleRetryMessage(msg.id, "auto")}
                                disabled={isStreaming}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2E5BFF]/20 hover:bg-[#2E5BFF]/30 text-xs font-medium text-blue-200 transition-colors disabled:opacity-50"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Usar modo Automático</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <>
                          {msg.generatedImages && msg.generatedImages.length > 0 && (
                            <div className="flex flex-wrap gap-3">
                              {msg.generatedImages.map((img, idx) => (
                                <SafeImage
                                  key={img.id}
                                  src={img.dataUrl}
                                  alt={img.alt}
                                  downloadName={`fergo-imagen-${idx + 1}.png`}
                                  showActions
                                />
                              ))}
                            </div>
                          )}
                          {msg.content && (
                            <MarkdownRenderer
                              content={msg.content}
                              onPreviewArtifact={(title, html) =>
                                setArtifact({ title, html })
                              }
                            />
                          )}
                        </>
                      )}

                      {/* Grounded Web Sources */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="pt-2 border-t border-white/[0.07] space-y-1.5">
                          <p className="text-xs font-medium text-slate-400">
                            Fuentes consultadas
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                            {msg.sources.map((src) => (
                              <a
                                key={src.uri}
                                href={src.uri}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline"
                              >
                                <span className="truncate max-w-[240px]">
                                  {src.title}
                                </span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Grounded Maps Places */}
                      {msg.mapsPlaces && msg.mapsPlaces.length > 0 && (
                        <div className="pt-2 border-t border-white/[0.07] space-y-2">
                          <p className="text-xs font-medium text-slate-400">
                            Ubicaciones en Google Maps
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {msg.mapsPlaces.map((place) => (
                              <a
                                key={place.uri}
                                href={place.uri}
                                target="_blank"
                                rel="noreferrer"
                                className="p-3 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] transition-colors block"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs font-medium text-blue-300">
                                  <span className="truncate">{place.title}</span>
                                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                                </div>
                                {place.snippets[0] && (
                                  <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                                    {place.snippets[0]}
                                  </p>
                                )}
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Action Row: Speak / Copy */}
                      {msg.content && !msg.isError && (
                        <div className="pt-1 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSpeakMessage(msg)}
                            disabled={ttsLoadingId === msg.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                          >
                            {ttsLoadingId === msg.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                            <span>Escuchar</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(msg.content);
                                setCopiedId(msg.id);
                                setTimeout(() => setCopiedId(null), 1600);
                              } catch {
                                // ignore clipboard denial
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {copiedId === msg.id ? "Copiado" : "Copiar"}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </main>

        {/* Bottom Docked Area: [Chat | Tareas] toggle + Frosted Pill Composer */}
        <div className="px-3 sm:px-6 pb-[max(env(safe-area-inset-bottom),1rem)] pt-1 shrink-0 relative z-30">
          <div className="max-w-3xl mx-auto flex flex-col items-center gap-3">
            {/* Segmented Toggle: Chat | Tareas */}
            <div
              className="inline-flex items-center p-1 rounded-full bg-[#11182E]/90 border border-white/10 backdrop-blur-md"
              role="tablist"
              aria-label="Modo de Fergo"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "chat"}
                onClick={() => setMode("chat")}
                className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  mode === "chat"
                    ? "bg-[#040710] text-white shadow-sm"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Chat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "tasks"}
                onClick={() => setMode("tasks")}
                className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  mode === "tasks"
                    ? "bg-[#040710] text-white shadow-sm"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Tareas
              </button>
            </div>

            {/* Attachment Previews */}
            {attachments.length > 0 && (
              <div className="w-full flex flex-wrap gap-2 px-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.08] border border-white/10 text-xs text-slate-200"
                  >
                    <span className="truncate max-w-[160px]">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) =>
                          prev.filter((item) => item.id !== att.id)
                        )
                      }
                      className="text-slate-400 hover:text-white"
                      aria-label="Quitar adjunto"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Frosted Pill Composer */}
            <form
              onSubmit={handleSubmit}
              className="w-full fergo-composer-glass rounded-[30px] px-2.5 py-2 flex items-end gap-1.5 relative z-40"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,application/pdf,audio/*,.txt,.md,.json,.ts,.tsx,.js,.py,.csv,.html"
                className="hidden"
                onChange={(e) => handleAttachFiles(e.target.files)}
              />

              {/* "+" Tools & Attachments Menu */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setPlusMenuOpen((v) => !v)}
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-200 hover:bg-white/10 transition-colors"
                  aria-label="Adjuntar o abrir herramientas"
                >
                  <Plus className="w-5 h-5" />
                </button>

                {plusMenuOpen && (
                  <div className="absolute bottom-14 left-0 w-64 rounded-2xl border border-white/10 bg-[#0A1125]/98 backdrop-blur-xl shadow-2xl p-2 z-50 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        fileInputRef.current?.click();
                        setPlusMenuOpen(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/[0.07] text-xs text-slate-200 flex items-center gap-2.5 text-left"
                    >
                      <Paperclip className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>Adjuntar imagen, PDF o archivo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStudioTab("podcast");
                        setStudioOpen(true);
                        setPlusMenuOpen(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/[0.07] text-xs text-slate-200 flex items-center gap-2.5 text-left"
                    >
                      <Headphones className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>Generar Podcast Dual</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStudioTab("decision");
                        setStudioOpen(true);
                        setPlusMenuOpen(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/[0.07] text-xs text-slate-200 flex items-center gap-2.5 text-left"
                    >
                      <Scale className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>Evaluador de Decisiones</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStudioTab("transcribe");
                        setStudioOpen(true);
                        setPlusMenuOpen(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/[0.07] text-xs text-slate-200 flex items-center gap-2.5 text-left"
                    >
                      <FileAudio className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>Transcribir archivo de audio</span>
                    </button>
                  </div>
                )}
              </div>

              <textarea
                ref={textareaRef}
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder={
                  mode === "tasks"
                    ? "Describe un objetivo para planificar tareas"
                    : "Preguntarle a Fergo..."
                }
                className="flex-1 min-w-0 min-h-[44px] bg-transparent text-[16px] sm:text-[15px] leading-6 text-white placeholder:text-slate-300/75 py-[10px] px-1.5 focus:outline-none resize-none max-h-36 overflow-y-auto"
              />

              {/* Mic Dictation Button */}
              <button
                type="button"
                onClick={handleToggleMicDictation}
                disabled={isTranscribing}
                className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors shrink-0 ${
                  isRecording
                    ? "bg-rose-500/25 text-rose-300"
                    : "text-slate-200 hover:bg-white/10"
                }`}
                aria-label={isRecording ? "Detener dictado" : "Dictar por micrófono"}
                title={isRecording ? "Detener grabación" : "Dictar por voz"}
              >
                {isTranscribing ? (
                  <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>

              {/* Send or Live Voice Waveform Button */}
              {hasComposerContent ? (
                <button
                  type="submit"
                  disabled={isStreaming || isPlanningTasks}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-[#2E5BFF] hover:bg-blue-500 text-white flex items-center justify-center transition-colors disabled:opacity-50 shrink-0"
                  aria-label="Enviar"
                >
                  {isStreaming || isPlanningTasks ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <ArrowUp className="w-5 h-5" />
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setLiveOpen(true)}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-[#1C2F67]/90 hover:bg-[#2E5BFF] border border-blue-400/20 text-slate-100 flex items-center justify-center transition-colors shrink-0"
                  aria-label="Abrir Fergo Live Voz en Tiempo Real"
                  title="Fergo Live (Voz en tiempo real)"
                >
                  <AudioLines className="w-5 h-5" />
                </button>
              )}
            </form>
          </div>
        </div>
      </div>

      {/* Modals & Drawers */}
      <LiveVoiceModal
        isOpen={liveOpen}
        onClose={() => setLiveOpen(false)}
        userName={prefs.userName}
        defaultVoice={prefs.voiceName}
      />

      <StudioModal
        isOpen={studioOpen}
        initialTab={studioTab}
        activeConversationTopic={activeTopicSummary}
        onClose={() => setStudioOpen(false)}
        onSendTranscriptToChat={(text) => {
          setMode("chat");
          setInputText(text);
        }}
      />

      <ProfileModal
        isOpen={profileOpen}
        userName={prefs.userName}
        voiceName={prefs.voiceName}
        onSave={(userName, voiceName) => setPrefs({ userName, voiceName })}
        onClearHistory={() => {
          setConversations([]);
          setActiveConvId(null);
        }}
        onClose={() => setProfileOpen(false)}
      />

      <ArtifactDrawer artifact={artifact} onClose={() => setArtifact(null)} />
    </div>
  );
}
