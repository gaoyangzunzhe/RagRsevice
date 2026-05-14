export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface TokenPair {
  access: string;
  refresh: string;
}

export interface UserProfile {
  id: number | string;
  username: string;
  email: string;
  phone?: string | null;
  bio?: string | null;
  avatar?: string | null;
}

export interface ProfileUpdatePayload {
  phone?: string | null;
  bio?: string | null;
  avatar?: string | null;
}

export interface ServiceOverview {
  service: string;
  django_base_url: string;
  endpoints: string[];
}

export interface ChatSessionSummary {
  id: string;
  user_id?: string | null;
  title?: string | null;
  model_name?: string | null;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface ChatMessageRecord {
  id: string;
  role: string;
  content: string;
  created_at: string;
}

export interface ChatSessionDetail extends ChatSessionSummary {
  messages: ChatMessageRecord[];
}

export interface CreateChatSessionPayload {
  user_id?: string | null;
  title?: string | null;
}

export interface ChatTurnRequest extends RetrievalRequest {
  user_id?: string | null;
}

export interface ChatTurnResponse {
  session: ChatSessionDetail;
  retrieval: RetrievalResult;
}

export interface DeleteChatSessionResponse {
  deleted: boolean;
}

export interface ChatTurnStreamHandlers {
  onDelta?: (chunk: string) => void;
  onFinal?: (result: ChatTurnResponse) => void;
}

export interface RetrievalRequest {
  query: string;
  top_k?: number;
  candidate_k?: number;
}

export interface RetrievedChunk {
  rank: number;
  id: string;
  content: string;
  source_file: string;
  section_path?: string | null;
  chunk_index?: number | null;
  vector_distance?: number | null;
  rerank_score?: number | null;
}

export interface ChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  createdAt?: string
}

export interface RetrievalResult {
  query: string;
  candidate_count: number;
  top_k: number;
  answer: string;
  model_name?: string | null;
  chunks: RetrievedChunk[];
  cache_hit: boolean;
}

const baseUrl = (import.meta.env.VITE_API_BASE_URL || "/api").replace(
  /\/$/,
  "",
);

function buildUrl(path: string): string {
  if (!path.startsWith("/")) {
    return `${baseUrl}/${path}`;
  }
  return `${baseUrl}${path}`;
}

function normalizeHeaders(headers: HeadersInit = {}, token?: string): Headers {
  const normalized = new Headers(headers);
  if (!normalized.has("Accept")) {
    normalized.set("Accept", "application/json");
  }
  if (token) {
    normalized.set("Authorization", `Bearer ${token}`);
  }
  return normalized;
}

async function readBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json();
  }
  return response.text();
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
  timeoutMs = 15000,
): Promise<T> {
  const headers = normalizeHeaders(options.headers, token);
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  const init: RequestInit = {
    ...options,
    headers,
    signal: controller.signal,
  };

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  try {
    const response = await fetch(buildUrl(path), init);
    const body = await readBody(response);

    if (!response.ok) {
      const message =
        typeof body === "object" && body !== null && "detail" in body
          ? String((body as { detail?: unknown }).detail ?? "请求失败")
          : typeof body === "string"
            ? body
            : "请求失败";
      throw new Error(message);
    }

    return body as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("请求超时，请稍后重试");
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function listChatSessions(userId?: string | null, token?: string) {
  const suffix = userId ? `?user_id=${encodeURIComponent(userId)}` : "";
  return apiRequest<ChatSessionSummary[]>(`/chat/sessions${suffix}`, {}, token);
}

export async function createChatSession(
  payload: CreateChatSessionPayload = {},
  token?: string,
) {
  return apiRequest<ChatSessionDetail>(
    "/chat/sessions",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    token,
  );
}

export async function getChatSession(sessionId: string, token?: string) {
  return apiRequest<ChatSessionDetail>(
    `/chat/sessions/${sessionId}`,
    {},
    token,
  );
}

export async function submitChatTurn(
  sessionId: string,
  payload: ChatTurnRequest,
  token?: string,
) {
  return apiRequest<ChatTurnResponse>(
    `/chat/sessions/${sessionId}/turns`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    token,
  );
}

export async function submitChatTurnStream(
  sessionId: string,
  payload: ChatTurnRequest,
  token?: string,
  handlers: ChatTurnStreamHandlers = {},
): Promise<ChatTurnResponse | null> {
  const headers = normalizeHeaders({}, token);
  headers.set("Content-Type", "application/json");
  headers.set("Accept", "application/x-ndjson");

  const response = await fetch(
    buildUrl(`/chat/sessions/${sessionId}/turns/stream`),
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) {
    const errorBody = await response.clone().text();
    const message = errorBody.trim() || "请求失败";
    throw new Error(message);
  }

  if (!response.body) {
    return null;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: ChatTurnResponse | null = null;

  const flushLine = (line: string) => {
    if (!line) {
      return;
    }
    const event = JSON.parse(line) as
      | { type: "delta"; content: string }
      | {
          type: "final";
          session: ChatSessionDetail;
          retrieval: RetrievalResult;
        }
      | { type: "error"; detail?: string };

    if (event.type === "delta" && typeof event.content === "string") {
      handlers.onDelta?.(event.content);
      return;
    }

    if (event.type === "final") {
      finalResult = { session: event.session, retrieval: event.retrieval };
      handlers.onFinal?.(finalResult);
      return;
    }

    if (event.type === "error") {
      throw new Error(event.detail || "请求失败");
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: !done });
      let newlineIndex = buffer.indexOf("\n");
      while (newlineIndex >= 0) {
        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);
        flushLine(line);
        newlineIndex = buffer.indexOf("\n");
      }
    }
    if (done) {
      break;
    }
  }

  const tail = buffer.trim();
  if (tail) {
    flushLine(tail);
  }

  return finalResult;
}

export async function deleteChatSession(sessionId: string, token?: string) {
  return apiRequest<DeleteChatSessionResponse>(
    `/chat/sessions/${sessionId}`,
    {
      method: "DELETE",
    },
    token,
  );
}

export const apiBaseUrl = baseUrl;
