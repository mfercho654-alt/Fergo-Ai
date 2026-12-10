import "dotenv/config";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { WebSocketServer, WebSocket } from "ws";
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  Modality,
  LiveServerMessage,
  type Content,
  type Part,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY is not configured in environment.");
  }
  return key;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY ?? "",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const v1betaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY ?? "",
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

export type EngineId =
  | "auto"
  | "chat"
  | "reasoning"
  | "search"
  | "maps"
  | "image"
  | "code"
  | "svg"
  | "fast"
  | "creative";

interface AttachmentPayload {
  name: string;
  mimeType: string;
  data: string; // base64 or plain text
  isText?: boolean;
}

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
  attachments?: AttachmentPayload[];
}

const ENGINE_LABELS: Record<Exclude<EngineId, "auto">, string> = {
  chat: "Fergo General",
  image: "Imágenes IA",
  reasoning: "Razonamiento Profundo",
  search: "Búsqueda Web en Vivo",
  maps: "Lugares y Mapas",
  code: "Código y Arquitectura",
  svg: "Estudio Vectorial SVG",
  fast: "Flash Ultrarrápido",
  creative: "Estudio Creativo",
};

function extractRawErrorMessage(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
      ? err
      : "Error inesperado en el servidor";

  // Attempt to unwrap raw JSON strings so JSON never leaks to UI
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") || trimmed.includes('"error":')) {
    try {
      const jsonStart = trimmed.indexOf("{");
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
        error?: { code?: number; status?: string; message?: string };
        message?: string;
      };
      if (parsed?.error) {
        return `${parsed.error.code ?? ""} ${parsed.error.status ?? ""} ${
          parsed.error.message ?? ""
        }`.trim();
      }
      if (parsed?.message) return parsed.message;
    } catch {
      // fall through
    }
  }
  return raw;
}

function isRetryableError(err: unknown): boolean {
  const msg = extractRawErrorMessage(err).toUpperCase();
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("OVERLOADED") ||
    msg.includes("HIGH DEMAND") ||
    msg.includes("TRY AGAIN LATER")
  );
}

async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  delayMs = 1500
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isRetryableError(err)) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function formatApiError(
  err: unknown,
  context?: { engineId?: EngineId }
): {
  status: number;
  message: string;
  errorCode: string;
} {
  const message = extractRawErrorMessage(err);
  const upper = message.toUpperCase();
  const isImageEngine = context?.engineId === "image";

  if (upper.includes("GEMINI_API_KEY")) {
    return {
      status: 500,
      errorCode: "MISSING_KEY",
      message:
        "El servicio no está configurado en este entorno en este momento.",
    };
  }

  // Image engine free-tier unavailability (limit: 0, billing, 404, 403, unsupported)
  if (
    isImageEngine &&
    (upper.includes("LIMIT: 0") ||
      upper.includes("LIMIT:0") ||
      upper.includes("BILLING") ||
      upper.includes("PAID") ||
      upper.includes("NOT_FOUND") ||
      upper.includes("404") ||
      upper.includes("PERMISSION_DENIED") ||
      upper.includes("403") ||
      upper.includes("UNSUPPORTED"))
  ) {
    return {
      status: 403,
      errorCode: "IMAGE_FREE_TIER_UNAVAILABLE",
      message:
        "La generación de imágenes fotorrealistas no está disponible en el nivel gratuito actual. Puedes seguir usando Chat, Razonamiento, Búsqueda Web, Código, Estudio Vectorial SVG, Tareas y Preferencias.",
    };
  }

  if (
    upper.includes("503") ||
    upper.includes("UNAVAILABLE") ||
    upper.includes("OVERLOADED") ||
    upper.includes("HIGH DEMAND")
  ) {
    return {
      status: 503,
      errorCode: "UNAVAILABLE",
      message:
        "El servicio está saturado en este momento. Espera unos segundos y presiona Reintentar.",
    };
  }

  if (
    upper.includes("429") ||
    upper.includes("RESOURCE_EXHAUSTED") ||
    upper.includes("QUOTA")
  ) {
    return {
      status: 429,
      errorCode: "RATE_LIMIT",
      message:
        "El plan gratuito alcanzó su límite temporal de solicitudes. Espera unos segundos y presiona Reintentar.",
    };
  }

  if (
    upper.includes("BILLING") ||
    upper.includes("PAID") ||
    upper.includes("NOT_FOUND") ||
    upper.includes("404")
  ) {
    return {
      status: 403,
      errorCode: "FREE_TIER_UNAVAILABLE",
      message:
        "Este motor no está disponible en el nivel gratuito actual. Puedes cambiar a Automático, Razonamiento, Búsqueda Web, Código, Estudio Vectorial SVG o Flash Ultrarrápido.",
    };
  }

  if (upper.includes("PERMISSION_DENIED") || upper.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      errorCode: "AUTH",
      message:
        "No se pudo completar esta solicitud con los permisos actuales. Intenta con otro motor o presiona Reintentar.",
    };
  }

  return {
    status: 500,
    errorCode: "GENERIC",
    message:
      "Ocurrió un inconveniente temporal al procesar tu solicitud. Intenta de nuevo en unos segundos.",
  };
}

async function routePromptAutomatically(
  prompt: string,
  hasAttachments: boolean
): Promise<Exclude<EngineId, "auto">> {
  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();

  if (!trimmed && hasAttachments) {
    return "reasoning";
  }

  // Explicit SVG / vector / diagram intent goes strictly to Estudio Vectorial SVG
  if (
    /\b(svg|vector|vectorial|diagrama|flujo|organigrama|esquema|icono|wireframe)\b/i.test(
      lower
    )
  ) {
    return "svg";
  }

  // Realistic image / photo / illustration intent without SVG/vector keywords goes to Image generation
  if (
    /\b(genera|crea|haz|dibuja|pinta|diseña|produce|muestra)\b[\s\S]{0,35}\b(imagen|foto|fotografía|fotografia|ilustración|ilustracion|retrato|paisaje|cuadro|arte|escena|render)\b/i.test(
      lower
    ) ||
    /^(imagen|foto|fotografía|ilustración|retrato|paisaje)\s+(de|sobre|con)\b/i.test(
      lower
    )
  ) {
    return "image";
  }

  try {
    const decision = await v1betaAi.decisions.create({
      model: "gemini-decision-1",
      input: trimmed,
      questions: {
        engine: {
          type: "choice",
          instructions:
            "Select the best specialized AI capability to handle this user prompt.",
          criteria: {
            chat: "General conversation, greetings, everyday questions, personal advice, or explanations.",
            code: "Programming, software architecture, debugging, SQL, HTML/CSS/React/Python/TypeScript scripts, algorithms, or technical engineering.",
            creative: "Creative writing, storytelling, marketing copy, scripts, poetry, brainstorming ideas, or tone rewriting.",
            fast: "Very brief translation, quick definition, short summary, or simple one-line factual check.",
            image: "Creating or generating a realistic image, photograph, portrait, landscape, scene, or artwork (NOT SVG code or technical diagrams).",
            maps: "Finding nearby places, restaurants, hotels, addresses, directions, local attractions, or geographic locations.",
            reasoning: "Complex math, logic puzzles, multi-step strategic planning, deep scientific/financial analysis, or comparative synthesis.",
            search: "Current news, recent events, real-time sports/weather/stock info, verifying live facts, or reading/summarizing a specific URL.",
            svg: "Explicitly creating an SVG graphic, vector code, flowchart, architecture diagram, or technical icon.",
          },
        },
      },
    });
    const answer = decision.answers?.engine;
    if (answer?.type === "choice" && answer.confidence >= 0.42) {
      const picked = answer.choice as Exclude<EngineId, "auto">;
      if (picked in ENGINE_LABELS) {
        return picked;
      }
    }
  } catch (err) {
    console.warn("Auto-router fallback to chat:", extractRawErrorMessage(err));
  }
  return "chat";
}

function buildContents(messages: IncomingMessage[]): Content[] {
  return messages
    .filter(
      (msg) =>
        Boolean(msg.content?.trim()) ||
        Boolean(msg.attachments && msg.attachments.length > 0)
    )
    .map((msg) => {
      const parts: Part[] = [];
      if (msg.attachments && msg.attachments.length > 0) {
        for (const att of msg.attachments) {
          if (att.isText) {
            parts.push({
              text: `\n[Archivo adjunto: ${att.name}]\n${att.data}\n`,
            });
          } else if (att.data) {
            parts.push({
              inlineData: {
                mimeType: att.mimeType,
                data: att.data,
              },
            });
          }
        }
      }
      if (msg.content.trim()) {
        parts.push({ text: msg.content });
      } else if (parts.length === 0) {
        parts.push({ text: "Analiza el archivo adjunto." });
      }
      return {
        role: msg.role === "assistant" ? "model" : "user",
        parts,
      };
    });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      app: "Fergo",
      hasKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Unified Fergo Streaming Chat Endpoint
  app.post("/api/fergo/chat", async (req, res) => {
    try {
      getApiKey();
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    const {
      messages = [],
      engineId = "auto",
      location,
      userName = "Mr.",
    } = req.body as {
      messages: IncomingMessage[];
      engineId?: EngineId;
      location?: { latitude: number; longitude: number };
      userName?: string;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: "Se requiere al menos un mensaje." });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    let resolvedEngine: Exclude<EngineId, "auto"> =
      engineId === "auto"
        ? "chat"
        : (engineId as Exclude<EngineId, "auto">);

    try {
      const lastMsg = messages[messages.length - 1];
      const hasAttachments = Boolean(lastMsg?.attachments?.length);
      resolvedEngine =
        engineId === "auto"
          ? await routePromptAutomatically(lastMsg?.content ?? "", hasAttachments)
          : (engineId as Exclude<EngineId, "auto">);

      sendEvent({
        type: "meta",
        routedEngine: resolvedEngine,
        engineLabel: ENGINE_LABELS[resolvedEngine] ?? "Fergo General",
      });

      const basePersona = `Eres Fergo, una plataforma unificada de inteligencia artificial diseñada para ser clara, precisa, proactiva y natural. El usuario se llama ${userName}. Responde siempre en el mismo idioma del usuario (por defecto español) con formato Markdown limpio y bien estructurado.`;

      let model = "gemini-4-hydrogen";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const config: Record<string, any> = {
        systemInstruction: basePersona,
      };

      switch (resolvedEngine) {
        case "reasoning":
          model = "gemini-4-hydrogen";
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.XHIGH };
          config.systemInstruction = `${basePersona} Estás operando en modo Razonamiento Profundo: analiza paso a paso, verifica supuestos, detecta casos límite y ofrece conclusiones rigurosas y accionables.`;
          break;

        case "search":
          model = "gemini-4-hydrogen";
          config.tools = [{ googleSearch: {} }, { urlContext: {} }];
          config.systemInstruction = `${basePersona} Estás operando en modo Búsqueda Web en Vivo: utiliza información actualizada de la web y resume datos concretos con fechas y fuentes verificables.`;
          break;

        case "maps":
          model = "gemini-4-hydrogen";
          config.tools = [{ googleMaps: {} }];
          if (location?.latitude && location?.longitude) {
            config.toolConfig = {
              retrievalConfig: {
                latLng: {
                  latitude: location.latitude,
                  longitude: location.longitude,
                },
              },
            };
          }
          config.systemInstruction = `${basePersona} Estás operando en modo Lugares y Mapas: recomienda sitios reales, direcciones, horarios aproximados o zonas clave y destaca por qué vale la pena visitarlos. Si el usuario no compartió coordenadas exactas, pregunta brevemente su ciudad o sugiere las opciones más emblemáticas.`;
          break;

        case "code":
          model = "gemini-4-hydrogen";
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.XHIGH };
          config.systemInstruction = `${basePersona} Estás operando en modo Código y Arquitectura (Dev Architect): escribe código limpio, tipado, seguro y listo para producción. Si el usuario pide una interfaz visual, componente, calculadora, juego o página web interactiva, incluye preferentemente un bloque \`\`\`html autocontenido y completo (con <!DOCTYPE html>, CSS y JS dentro del mismo archivo) para que la pestaña "Vista previa" lo ejecute en vivo al instante.`;
          break;

        case "svg":
          model = "gemini-4-hydrogen";
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
          config.systemInstruction = `${basePersona} Estás operando en modo Estudio Vectorial SVG: entrega SIEMPRE un único bloque \`\`\`svg ... \`\`\` completo, cerrado correctamente con </svg>, válido para XML y autocontenido (sin referencias externas), con xmlns="http://www.w3.org/2000/svg" y viewBox="0 0 800 500" (o proporción adecuada), tipografía legible, alto contraste y formas vectoriales limpias para renderizarlo de inmediato en la vista previa.`;
          break;

        case "fast":
          model = "gemini-3.5-flash-lite";
          config.systemInstruction = `${basePersona} Estás operando en modo Flash Ultrarrápido: responde de forma inmediata, directa, clara y concisa.`;
          break;

        case "creative":
          model = "gemini-4-hydrogen";
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
          config.systemInstruction = `${basePersona} Estás operando en modo Estudio Creativo: aporta originalidad, ritmo narrativo, guiones memorables o copywriting persuasivo sin clichés.`;
          break;

        case "chat":
        default:
          model = "gemini-4-hydrogen";
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
          break;
      }

      const contents = buildContents(messages);

      // Dedicated Realistic Image Generation Mode
      if (resolvedEngine === "image") {
        const imgResp = await withRetry(
          () =>
            ai.models.generateContent({
              model: "gemini-3.1-flash-lite-image",
              contents,
              config: {
                imageConfig: {
                  aspectRatio: "1:1",
                },
              },
            }),
          2,
          1500
        );

        let imageCount = 0;
        let textOut = "";
        for (const part of imgResp.candidates?.[0]?.content?.parts ?? []) {
          if (part.thought) continue;
          if (part.inlineData?.data) {
            const mime = part.inlineData.mimeType ?? "image/png";
            const dataUrl = `data:${mime};base64,${part.inlineData.data}`;
            sendEvent({
              type: "image",
              dataUrl,
              alt: lastMsg?.content?.slice(0, 80) || "Imagen generada por Fergo",
            });
            imageCount++;
          } else if (part.text) {
            textOut += part.text;
          }
        }

        if (imageCount === 0 && !textOut) {
          throw new Error("No se generó ninguna imagen para esta solicitud.");
        }
        if (textOut) {
          sendEvent({ type: "chunk", text: textOut });
        }

        sendEvent({
          type: "done",
          routedEngine: resolvedEngine,
          engineLabel: ENGINE_LABELS[resolvedEngine],
          sources: [],
          mapsPlaces: [],
        });
        res.end();
        return;
      }

      // Text / Multimodal Streaming with automatic 503/429 retry + fallback model
      const webSourcesMap = new Map<string, { title: string; uri: string }>();
      const mapsPlacesMap = new Map<
        string,
        { title: string; uri: string; snippets: string[] }
      >();

      let emittedAnyText = false;

      const runStreamWithModel = async (
        targetModel: string,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        targetConfig: Record<string, any>
      ) => {
        const stream = await ai.models.generateContentStream({
          model: targetModel,
          contents,
          config: targetConfig,
        });
        for await (const chunk of stream) {
          if (chunk.text) {
            emittedAnyText = true;
            sendEvent({ type: "chunk", text: chunk.text });
          }
          const chunks =
            chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
          if (Array.isArray(chunks)) {
            for (const g of chunks) {
              if (g.web?.uri) {
                webSourcesMap.set(g.web.uri, {
                  title: g.web.title || g.web.uri,
                  uri: g.web.uri,
                });
              }
              if (g.maps?.uri) {
                const snippets =
                  g.maps.placeAnswerSources?.reviewSnippets
                    ?.map((s) => {
                      const item = s as {
                        title?: string;
                        content?: string;
                        uri?: string;
                      };
                      return item.content || item.title || item.uri || "";
                    })
                    .filter((x): x is string => Boolean(x)) ?? [];
                mapsPlacesMap.set(g.maps.uri, {
                  title: g.maps.title || "Ubicación en Google Maps",
                  uri: g.maps.uri,
                  snippets,
                });
              }
            }
          }
        }
      };

      let streamSucceeded = false;
      let lastStreamErr: unknown;

      for (let attempt = 0; attempt <= 2; attempt++) {
        try {
          await runStreamWithModel(model, config);
          streamSucceeded = true;
          break;
        } catch (err) {
          lastStreamErr = err;
          if (!emittedAnyText && attempt < 2 && isRetryableError(err)) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          break;
        }
      }

      // Automatic fallback to gemini-3.5-flash-lite if primary model stayed 503/429 before emitting text
      if (
        !streamSucceeded &&
        !emittedAnyText &&
        isRetryableError(lastStreamErr) &&
        model !== "gemini-3.5-flash-lite"
      ) {
        const fallbackConfig = { ...config };
        delete fallbackConfig.thinkingConfig;
        await withRetry(() => runStreamWithModel("gemini-3.5-flash-lite", fallbackConfig), 1, 1500);
        streamSucceeded = true;
      }

      if (!streamSucceeded) {
        throw lastStreamErr;
      }

      sendEvent({
        type: "done",
        routedEngine: resolvedEngine,
        engineLabel: ENGINE_LABELS[resolvedEngine] ?? "Fergo General",
        sources: Array.from(webSourcesMap.values()),
        mapsPlaces: Array.from(mapsPlacesMap.values()),
      });
      res.end();
    } catch (err) {
      const formatted = formatApiError(err, { engineId: resolvedEngine });
      sendEvent({
        type: "error",
        error: formatted.message,
        errorCode: formatted.errorCode,
      });
      res.end();
    }
  });

  // Smart Task Planner ("Tareas" mode)
  app.post("/api/fergo/tasks/plan", async (req, res) => {
    try {
      getApiKey();
      const { goal } = req.body as { goal?: string };
      if (!goal || !goal.trim()) {
        res.status(400).json({ error: "Describe el objetivo o proyecto a planificar." });
        return;
      }

      const planConfig = {
        systemInstruction:
          "Eres el planificador de tareas de Fergo. Genera entre 3 y 6 tareas concretas, ordenadas lógicamente, con subtareas prácticas y tiempos realistas.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            planTitle: { type: Type.STRING },
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  priority: {
                    type: Type.STRING,
                    description: "One of: alta, media, baja",
                  },
                  category: { type: Type.STRING },
                  estimatedMinutes: { type: Type.INTEGER },
                  subtasks: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ["title", "description", "priority", "category", "estimatedMinutes", "subtasks"],
              },
            },
          },
          required: ["planTitle", "tasks"],
        },
      };

      const planPrompt = `Convierte este objetivo en un plan de tareas claro, concreto y ejecutable en español:\n"${goal.trim()}"`;

      let response;
      try {
        response = await withRetry(() =>
          ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: planPrompt,
            config: planConfig,
          })
        );
      } catch (primaryErr) {
        if (!isRetryableError(primaryErr)) throw primaryErr;
        response = await withRetry(
          () =>
            ai.models.generateContent({
              model: "gemini-3.5-flash-lite",
              contents: planPrompt,
              config: planConfig,
            }),
          1,
          1500
        );
      }

      const parsed = JSON.parse(response.text ?? "{}");
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Execute a task using Fergo AI + Web Search
  app.post("/api/fergo/tasks/execute", async (req, res) => {
    try {
      getApiKey();
      const { title, description, subtasks = [] } = req.body as {
        title?: string;
        description?: string;
        subtasks?: string[];
      };
      if (!title) {
        res.status(400).json({ error: "Se requiere el título de la tarea." });
        return;
      }

      const execPrompt = `Ejecuta y desarrolla el entregable completo para esta tarea:\nTítulo: ${title}\nDescripción: ${description ?? ""}\nSubtareas: ${subtasks.join("; ")}`;
      const execSystem =
        "Eres el agente ejecutor de tareas de Fergo. Entrega un resultado práctico, listo para usar (borrador, investigación, checklist accionable o código según corresponda) en español.";

      let response;
      try {
        response = await withRetry(() =>
          ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: execPrompt,
            config: {
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
              systemInstruction: execSystem,
            },
          })
        );
      } catch (primaryErr) {
        if (!isRetryableError(primaryErr)) throw primaryErr;
        response = await withRetry(
          () =>
            ai.models.generateContent({
              model: "gemini-3.5-flash-lite",
              contents: execPrompt,
              config: {
                tools: [{ googleSearch: {} }],
                systemInstruction: execSystem,
              },
            }),
          1,
          1500
        );
      }

      const sources: { title: string; uri: string }[] = [];
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      for (const c of chunks) {
        if (c.web?.uri) {
          sources.push({ title: c.web.title || c.web.uri, uri: c.web.uri });
        }
      }

      res.json({
        result: response.text ?? "",
        sources,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Audio Transcription (`gemini-3.5-transcribe`)
  app.post("/api/fergo/transcribe", async (req, res) => {
    try {
      getApiKey();
      const { data, mimeType = "audio/webm" } = req.body as {
        data?: string;
        mimeType?: string;
      };
      if (!data) {
        res.status(400).json({ error: "No se recibió audio para transcribir." });
        return;
      }

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-3.5-transcribe",
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data,
                },
              },
              {
                text: "Transcribe exactamente este audio en su idioma original. Devuelve únicamente el texto transcrito, sin comentarios adicionales.",
              },
            ],
          },
        })
      );

      res.json({ transcript: (response.text ?? "").trim() });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Single-speaker TTS (`gemini-3.8-flash-lite-tts`)
  app.post("/api/fergo/tts", async (req, res) => {
    try {
      getApiKey();
      const {
        text,
        voiceName = "Kore",
        style = "Natural, cálido y claro en español",
      } = req.body as {
        text?: string;
        voiceName?: string;
        style?: string;
      };
      if (!text || !text.trim()) {
        res.status(400).json({ error: "Se requiere texto para sintetizar voz." });
        return;
      }

      const cleanText = text.replace(/```[\s\S]*?```/g, " [bloque de código] ").slice(0, 3500);

      const response = await withRetry(() =>
        v1betaAi.models.generateContent({
          model: "gemini-3.8-flash-lite-tts",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: cleanText,
                  speechMetadata: { style },
                },
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        })
      );

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(500).json({ error: "No se pudo generar el audio." });
        return;
      }

      res.json({ audioDataUrl: `data:audio/wav;base64,${base64Audio}` });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Dual-speaker Podcast Studio (`gemini-4-hydrogen` script + `gemini-3.8-flash-tts`)
  app.post("/api/fergo/podcast", async (req, res) => {
    try {
      getApiKey();
      const { topic, voiceA = "Puck", voiceB = "Kore" } = req.body as {
        topic?: string;
        voiceA?: string;
        voiceB?: string;
      };
      if (!topic || !topic.trim()) {
        res.status(400).json({ error: "Escribe un tema para generar el episodio de podcast." });
        return;
      }

      // Step 1: Generate tight natural screenplay (with flash-lite fallback on quota/saturation)
      const podcastPrompt = `Crea un breve diálogo de podcast muy natural e interesante (4 a 6 turnos en total, aprox. 120 palabras) entre dos presentadores llamados Mateo y Valeria sobre este tema:\n"${topic.trim()}"\nIncluye expresiones naturales breves como <breath> o |claro| de forma sutil.`;
      const podcastConfig = {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            turns: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  speaker: { type: Type.STRING, description: "Mateo or Valeria" },
                  line: { type: Type.STRING },
                },
                required: ["speaker", "line"],
              },
            },
          },
          required: ["title", "turns"],
        },
      };

      let scriptResponse;
      try {
        scriptResponse = await withRetry(() =>
          ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: podcastPrompt,
            config: podcastConfig,
          })
        );
      } catch (primaryErr) {
        if (!isRetryableError(primaryErr)) throw primaryErr;
        scriptResponse = await withRetry(
          () =>
            ai.models.generateContent({
              model: "gemini-3.5-flash-lite",
              contents: podcastPrompt,
              config: podcastConfig,
            }),
          1,
          1500
        );
      }

      const script = JSON.parse(scriptResponse.text ?? "{}") as {
        title?: string;
        turns?: { speaker: string; line: string }[];
      };
      const turns = script.turns ?? [];
      if (turns.length === 0) {
        res.status(500).json({ error: "No se pudo redactar el guion del podcast." });
        return;
      }

      const parts = turns.slice(0, 8).map((t) => {
        const speakerName = t.speaker === "Valeria" ? "Valeria" : "Mateo";
        return {
          text: `${speakerName}: ${t.line}`,
          speechMetadata: {
            speaker: speakerName,
            style:
              speakerName === "Mateo"
                ? "Entusiasta, dinámico, locutor de tecnología"
                : "Analítica, expresiva y cercana",
          },
        };
      });

      let audioDataUrl: string | null = null;
      let audioError: string | null = null;

      try {
        const audioResp = await withRetry(() =>
          v1betaAi.models.generateContent({
            model: "gemini-3.8-flash-tts",
            contents: [{ role: "user", parts }],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                multiSpeakerVoiceConfig: {
                  speakerVoiceConfigs: [
                    {
                      speaker: "Mateo",
                      voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceA } },
                    },
                    {
                      speaker: "Valeria",
                      voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceB } },
                    },
                  ],
                },
              },
            },
          })
        );

        const base64Audio =
          audioResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
          audioDataUrl = `data:audio/wav;base64,${base64Audio}`;
        } else {
          audioError = "Audio no disponible; puedes leer o reproducir el guion con la voz del navegador.";
        }
      } catch (ttsErr) {
        audioError = formatApiError(ttsErr).message;
      }

      res.json({
        title: script.title ?? topic,
        turns,
        audioDataUrl,
        audioError,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Calibrated Decision Evaluator (`gemini-decision-1`)
  app.post("/api/fergo/decision", async (req, res) => {
    try {
      getApiKey();
      const { context, question, options } = req.body as {
        context?: string;
        question?: string;
        options?: { id: string; label: string }[];
      };

      if (!context?.trim() || !question?.trim()) {
        res.status(400).json({ error: "Proporciona el contexto y la pregunta a evaluar." });
        return;
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const questions: Record<string, any> = {
        viability: {
          type: "score",
          instructions: `Evalúa en general qué tan sólido o favorable es el escenario descrito respecto a: ${question.trim()}`,
          criteria: [
            "Muy desfavorable o inviable",
            "Riesgo alto con debilidades claras",
            "Equilibrado, requiere ajustes",
            "Favorable y viable",
            "Altamente sólido y recomendable",
          ],
        },
        recommended_yes_no: {
          type: "noul",
          instructions: question.trim(),
        },
      };

      if (Array.isArray(options) && options.length >= 2) {
        const criteriaMap: Record<string, string> = {};
        options.forEach((opt, idx) => {
          const safeKey = `opt_${idx + 1}`;
          criteriaMap[safeKey] = opt.label;
        });
        questions.best_option = {
          type: "choice",
          instructions: `¿Cuál de las siguientes opciones responde mejor a: ${question.trim()}?`,
          criteria: criteriaMap,
        };
      }

      const result = await withRetry(() =>
        v1betaAi.decisions.create({
          model: "gemini-decision-1",
          input: context.trim(),
          questions,
        })
      );

      res.json({ answers: result.answers ?? {} });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Attach Vite middleware in dev or static dist in production
  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);

  // WebSocket Bridge for Gemini Live (`gemini-4-live` & `gemini-4-live-translate`)
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
    if (url.pathname === "/live") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
  });

  wss.on("connection", async (clientWs: WebSocket, req) => {
    const url = new URL(req.url ?? "/live", `http://${req.headers.host}`);
    const mode = url.searchParams.get("mode") || "assistant";
    const targetLang = url.searchParams.get("targetLang") || "en";
    const voiceName = url.searchParams.get("voice") || "Zephyr";

    try {
      getApiKey();
    } catch {
      clientWs.send(JSON.stringify({ error: "Falta GEMINI_API_KEY en el servidor." }));
      clientWs.close();
      return;
    }

    let session: Awaited<ReturnType<typeof v1betaAi.live.connect>> | null = null;

    try {
      if (mode === "translate") {
        session = await v1betaAi.live.connect({
          model: "gemini-4-live-translate",
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode: targetLang,
              echoTargetLanguage: false,
            },
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (clientWs.readyState !== WebSocket.OPEN) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ inputTranscript: content.inputTranscription.text })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ outputTranscript: content.outputTranscription.text })
                );
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ interrupted: true }));
              }
            },
            onerror: (e) => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ error: formatApiError(e).message }));
              }
            },
          },
        });
      } else {
        session = await v1betaAi.live.connect({
          model: "gemini-4-live",
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            systemInstruction:
              "Eres Fergo Live, el asistente de voz en tiempo real de Fergo. Habla de forma natural, ágil y cercana en español (o en el idioma que use el usuario). Mantén tus respuestas claras y conversacionales.",
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (clientWs.readyState !== WebSocket.OPEN) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ inputTranscript: content.inputTranscription.text })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ outputTranscript: content.outputTranscription.text })
                );
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ interrupted: true }));
              }
            },
            onerror: (e) => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ error: formatApiError(e).message }));
              }
            },
          },
        });
      }

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true }));
      }
    } catch (err) {
      const formatted = formatApiError(err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: formatted.message }));
        clientWs.close();
      }
      return;
    }

    clientWs.on("message", (raw) => {
      if (!session) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          audio?: string;
          text?: string;
        };
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (parsed.text) {
          session.sendRealtimeInput({ text: parsed.text });
        }
      } catch (e) {
        console.warn("Invalid WS message:", e);
      }
    });

    clientWs.on("close", () => {
      try {
        session?.close();
      } catch {
        // ignore close error
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Fergo server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Fergo server:", err);
  process.exit(1);
});
