import { Conversation, TaskItem } from "../types/fergo";

const STORAGE_CONVS = "fergo_conversations_v1";
const STORAGE_TASKS = "fergo_tasks_v1";
const STORAGE_PREFS = "fergo_prefs_v1";

export interface UserPrefs {
  userName: string;
  voiceName: string;
}

const DEFAULT_PREFS: UserPrefs = {
  userName: "Mr.",
  voiceName: "Zephyr",
};

export function safeLoad<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined" || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeSave<T>(key: string, value: T): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadConversations(): Conversation[] {
  const list = safeLoad<Conversation[]>(STORAGE_CONVS, []);
  return Array.isArray(list) ? list : [];
}

export function saveConversations(conversations: Conversation[]): void {
  const saved = safeSave(STORAGE_CONVS, conversations);
  if (!saved) {
    // Strip large binary attachments, generatedImages & audioDataUrl on Safari storage quota pressure
    const compact = conversations.slice(0, 20).map((conv) => ({
      ...conv,
      messages: conv.messages.map((m) => ({
        ...m,
        audioDataUrl: undefined,
        generatedImages: undefined,
        attachments: m.attachments?.map((a) => ({
          ...a,
          data: a.isText ? a.data.slice(0, 4000) : "",
        })),
      })),
    }));
    safeSave(STORAGE_CONVS, compact);
  }
}

export function loadTasks(): TaskItem[] {
  const list = safeLoad<TaskItem[]>(STORAGE_TASKS, []);
  return Array.isArray(list) ? list : [];
}

export function saveTasks(tasks: TaskItem[]): void {
  safeSave(STORAGE_TASKS, tasks);
}

export function loadPrefs(): UserPrefs {
  const p = safeLoad<Partial<UserPrefs>>(STORAGE_PREFS, DEFAULT_PREFS);
  return {
    userName: typeof p?.userName === "string" && p.userName.trim() ? p.userName : "Mr.",
    voiceName: typeof p?.voiceName === "string" && p.voiceName.trim() ? p.voiceName : "Zephyr",
  };
}

export function savePrefs(prefs: UserPrefs): void {
  safeSave(STORAGE_PREFS, prefs);
}
