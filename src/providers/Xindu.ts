import { urlJoin } from "utils/util";
import OpenAI from "./OpenAI";
import type { IChatProviderConfig, IServiceProvider } from "./types";

interface XinduModelEntry {
  id?: unknown;
  supported_endpoint_types?: unknown;
}

const NON_CHAT_PATTERN =
  /(?:^|[-_./])(?:dall-e|sora|seedance|whisper|image|embed|embedding|rerank|audio|video|transcri(?:be|ption)?|realtime|tts|moderation)(?:$|[-_./])/i;

const CODEX_PATTERN = /(?:^|[-_./])codex(?:$|[-_./])/i;

const CHAT_ENDPOINT_TYPES = new Set(["openai", "openai-chat-completions", "chat", "chat/completions"]);

export function isXinduNonChatModel(id: unknown): boolean {
  if (typeof id !== "string" || !id.trim() || /\s/.test(id.trim())) return true;
  const name = id.trim().slice(id.trim().lastIndexOf("/") + 1);
  return !name || NON_CHAT_PATTERN.test(name);
}

// Xindu's catalog is scoped to one key group. Respect explicit endpoint
// metadata when present; for minimal OpenAI records, filter to standard
// Chat Completions text families and exclude media/embedding endpoints.
// https://xindu.xyz/docs (Groups and models, Chat Completions)
export function isXinduChatModel(entryOrId: unknown): entryOrId is string | XinduModelEntry {
  const id =
    typeof entryOrId === "string"
      ? entryOrId
      : typeof entryOrId === "object" && entryOrId !== null
        ? (entryOrId as XinduModelEntry).id
        : undefined;
  if (typeof id !== "string" || !id || /\s/.test(id)) return false;
  const name = id.slice(id.lastIndexOf("/") + 1);
  if (!name || NON_CHAT_PATTERN.test(name)) return false;

  if (typeof entryOrId === "object" && entryOrId !== null) {
    const types = (entryOrId as XinduModelEntry).supported_endpoint_types;
    if (Array.isArray(types)) {
      return types.some((t) => typeof t === "string" && CHAT_ENDPOINT_TYPES.has(t.trim().toLowerCase()));
    }
  }

  if (CODEX_PATTERN.test(name)) return false;

  return /^(?:gpt-\d|chatgpt-|o\d+(?:-|$)|claude(?:-|$)|gemini(?:-|$)|grok(?:-|$)|(?:meta-)?llama|mistral|mixtral|codestral|deepseek|glm|kimi|qwen|minimax|doubao|hunyuan|ernie|moonshot|yi(?:-|$)|command(?:-|$)|sonar(?:-|$))/i.test(
    name,
  );
}

export async function listXinduChatModels(
  provider: Pick<IChatProviderConfig, "apiKey" | "apiBase">,
  signal?: AbortSignal,
): Promise<string[]> {
  const key = provider.apiKey?.trim();
  if (!key || !provider.apiBase?.trim()) return [];
  const url = urlJoin(Xindu.options.modelsEndpoint, provider.apiBase.trim());
  if (!url) return [];
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${key}` },
    signal,
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(`Xindu model discovery failed (HTTP ${response.status})`);
  }
  const catalog = await response.json();
  if (!Array.isArray(catalog?.data)) {
    throw new Error("Invalid Xindu model catalog");
  }
  const ids = new Set<string>();
  for (const model of catalog.data) {
    if (isXinduChatModel(model)) {
      const id = typeof model === "string" ? model : model.id;
      if (typeof id === "string") ids.add(id);
    }
  }
  return [...ids];
}

const Xindu = {
  name: "Xindu",
  apiBase: "https://xindu.xyz/v1",
  currency: "USD",
  options: {
    apiBaseCustomizable: true,
    apiKeyCustomizable: true,
    modelsEndpoint: "/models",
    keyScopedModels: true,
    fetchModels: listXinduChatModels,
  },
  chat: {
    ...OpenAI.chat,
    models: [],
  },
} satisfies IServiceProvider;

export default Xindu;
