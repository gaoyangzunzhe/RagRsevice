const baseUrl = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
function buildUrl(path) {
    if (!path.startsWith("/")) {
        return `${baseUrl}/${path}`;
    }
    return `${baseUrl}${path}`;
}
function normalizeHeaders(headers = {}, token) {
    const normalized = new Headers(headers);
    if (!normalized.has("Accept")) {
        normalized.set("Accept", "application/json");
    }
    if (token) {
        normalized.set("Authorization", `Bearer ${token}`);
    }
    return normalized;
}
async function readBody(response) {
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
        return response.json();
    }
    return response.text();
}
export async function apiRequest(path, options = {}, token, timeoutMs = 15000) {
    const headers = normalizeHeaders(options.headers, token);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
    const init = {
        ...options,
        headers,
        signal: controller.signal,
    };
    if (options.body &&
        !(options.body instanceof FormData) &&
        !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
    }
    try {
        const response = await fetch(buildUrl(path), init);
        const body = await readBody(response);
        if (!response.ok) {
            const message = typeof body === "object" && body !== null && "detail" in body
                ? String(body.detail ?? "请求失败")
                : typeof body === "string"
                    ? body
                    : "请求失败";
            throw new Error(message);
        }
        return body;
    }
    catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
            throw new Error("请求超时，请稍后重试");
        }
        throw error;
    }
    finally {
        window.clearTimeout(timeoutId);
    }
}
export async function listChatSessions(userId, token) {
    const suffix = userId ? `?user_id=${encodeURIComponent(userId)}` : "";
    return apiRequest(`/chat/sessions${suffix}`, {}, token);
}
export async function createChatSession(payload = {}, token) {
    return apiRequest("/chat/sessions", {
        method: "POST",
        body: JSON.stringify(payload),
    }, token);
}
export async function getChatSession(sessionId, token) {
    return apiRequest(`/chat/sessions/${sessionId}`, {}, token);
}
export async function submitChatTurn(sessionId, payload, token) {
    return apiRequest(`/chat/sessions/${sessionId}/turns`, {
        method: "POST",
        body: JSON.stringify(payload),
    }, token);
}
export async function submitChatTurnStream(sessionId, payload, token, handlers = {}) {
    const headers = normalizeHeaders({}, token);
    headers.set("Content-Type", "application/json");
    headers.set("Accept", "application/x-ndjson");
    const response = await fetch(buildUrl(`/chat/sessions/${sessionId}/turns/stream`), {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
    });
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
    let finalResult = null;
    const flushLine = (line) => {
        if (!line) {
            return;
        }
        const event = JSON.parse(line);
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
export async function deleteChatSession(sessionId, token) {
    return apiRequest(`/chat/sessions/${sessionId}`, {
        method: "DELETE",
    }, token);
}
export const apiBaseUrl = baseUrl;
//# sourceMappingURL=api.js.map