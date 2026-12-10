export type EngineId =
  | "auto"
  | "image"
  | "reasoning"
  | "search"
  | "maps"
  | "code"
  | "svg"
  | "fast"
  | "creative";

export type AppMode = "chat" | "tasks";

export type StudioTab = "podcast" | "decision" | "transcribe";

export interface EngineOption {
  id: EngineId;
  name: string;
  shortName: string;
  description: string;
  capabilityTag: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 or plain text
  isText?: boolean;
  previewUrl?: string;
}

export interface WebSource {
  title: string;
  uri: string;
}

export interface MapsPlace {
  title: string;
  uri: string;
  snippets: string[];
}

export interface GeneratedImageItem {
  id: string;
  dataUrl: string;
  alt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  attachments?: AttachmentItem[];
  generatedImages?: GeneratedImageItem[];
  routedEngine?: string;
  engineLabel?: string;
  sources?: WebSource[];
  mapsPlaces?: MapsPlace[];
  isError?: boolean;
  errorCode?: string;
  audioDataUrl?: string;
}

export interface Conversation {
  id: string;
  title: string;
  engineId: EngineId;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  priority: "alta" | "media" | "baja";
  category: string;
  estimatedMinutes: number;
  subtasks: string[];
  completed: boolean;
  createdAt: number;
  aiDeliverable?: string;
  aiSources?: WebSource[];
}

export const FERGO_ENGINES: EngineOption[] = [
  {
    id: "auto",
    name: "Automático",
    shortName: "Automático",
    description: "Enruta cada consulta al motor ideal de forma inteligente",
    capabilityTag: "Enrutador Inteligente",
  },
  {
    id: "image",
    name: "Imágenes IA",
    shortName: "Imágenes",
    description: "Fotografías, arte conceptual e ilustraciones realistas",
    capabilityTag: "Imagen Realista",
  },
  {
    id: "reasoning",
    name: "Razonamiento Profundo",
    shortName: "Profundo",
    description: "Análisis lógico, matemáticas, estrategia y arquitectura compleja",
    capabilityTag: "Pensamiento XHigh",
  },
  {
    id: "search",
    name: "Búsqueda Web en Vivo",
    shortName: "Web",
    description: "Respuestas actualizadas con fuentes y lectura de enlaces",
    capabilityTag: "Búsqueda + URLs",
  },
  {
    id: "maps",
    name: "Lugares y Mapas",
    shortName: "Mapas",
    description: "Lugares reales, rutas, reseñas y recomendaciones locales",
    capabilityTag: "Google Maps",
  },
  {
    id: "code",
    name: "Código y Artefactos",
    shortName: "Código",
    description: "Ingeniería de software, depuración y vista previa HTML en vivo",
    capabilityTag: "Dev Architect",
  },
  {
    id: "svg",
    name: "Estudio Vectorial SVG",
    shortName: "Vector SVG",
    description: "Diagramas, iconos y gráficos vectoriales en código SVG",
    capabilityTag: "Arte Vectorial",
  },
  {
    id: "creative",
    name: "Estudio Creativo",
    shortName: "Creativo",
    description: "Guiones, narrativa, copywriting e ideación original",
    capabilityTag: "Redacción Pro",
  },
  {
    id: "fast",
    name: "Flash Ultrarrápido",
    shortName: "Rápido",
    description: "Resúmenes inmediatos, traducciones y respuestas instantáneas",
    capabilityTag: "Baja Latencia",
  },
];
