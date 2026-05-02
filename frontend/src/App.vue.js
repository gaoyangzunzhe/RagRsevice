import { computed, onMounted, onUnmounted, reactive, ref } from "vue";
import { apiBaseUrl, apiRequest, deleteChatSession, createChatSession, getChatSession, listChatSessions, submitChatTurnStream, } from "./lib/api";
const authMode = ref("login");
const activeView = ref("chat");
const serviceOverview = ref(null);
const authNotice = ref("");
const profileNotice = ref("");
const chatNotice = ref("");
const authBusy = ref(false);
const profileBusy = ref(false);
const retrievalBusy = ref(false);
const accessToken = ref("");
const refreshToken = ref("");
const userProfile = ref(null);
const retrievalResult = ref(null);
const chatSessions = ref([]);
const currentChatSession = ref(null);
const currentChatSessionId = ref("");
const chatMessages = ref([]);
const appReady = ref(false);
const loginForm = reactive({
    username: "",
    password: "",
});
const registerForm = reactive({
    username: "",
    email: "",
    password: "",
});
const profileForm = reactive({
    phone: "",
    bio: "",
    avatar: "",
});
const retrievalForm = reactive({
    query: "",
    top_k: 4,
    candidate_k: 12,
});
const isAuthenticated = computed(() => Boolean(accessToken.value));
const currentUsername = computed(() => userProfile.value?.username || "请重新登录");
const profileStatusText = computed(() => {
    if (!isAuthenticated.value) {
        return "未登录";
    }
    return userProfile.value ? "资料已同步" : "请重新登录";
});
const profileUsernameText = computed(() => userProfile.value?.username || "请重新登录");
const profileEmailText = computed(() => userProfile.value?.email || "请重新登录");
const profilePhoneText = computed(() => userProfile.value?.phone || "请重新登录");
const profileAvatarText = computed(() => userProfile.value?.avatar || "请重新登录");
const profileAvatarSrc = computed(() => userProfile.value?.avatar?.trim()
    ? userProfile.value.avatar
    : `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" fill="none">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#6DE1FF"/>
            <stop offset="100%" stop-color="#9EE38F"/>
          </linearGradient>
        </defs>
        <rect width="96" height="96" rx="28" fill="#091424"/>
        <circle cx="48" cy="37" r="16" fill="url(#g)" opacity="0.95"/>
        <path d="M24 76c5.5-12 16-18 24-18s18.5 6 24 18" stroke="url(#g)" stroke-width="10" stroke-linecap="round"/>
      </svg>
    `)}`);
const endpointSummary = computed(() => serviceOverview.value?.endpoints ?? []);
const sessionOwnerId = computed(() => userProfile.value?.id != null ? String(userProfile.value.id) : null);
function normalizePath(path) {
    if (path === "/") {
        return "/login";
    }
    if (path === "/login" || path === "/home") {
        return path;
    }
    return "/home";
}
function replacePath(path) {
    if (window.location.pathname !== path) {
        window.history.replaceState({}, "", path);
    }
}
function syncRouteForAuth() {
    const normalizedPath = normalizePath(window.location.pathname);
    if (isAuthenticated.value) {
        replacePath("/home");
        return;
    }
    replacePath(normalizedPath === "/home" ? "/login" : normalizedPath);
}
function handlePopState() {
    syncRouteForAuth();
}
function saveAuth(tokens) {
    accessToken.value = tokens.access;
    refreshToken.value = tokens.refresh;
    localStorage.setItem("ragrservice.tokens", JSON.stringify(tokens));
}
function clearAuth() {
    accessToken.value = "";
    refreshToken.value = "";
    userProfile.value = null;
    localStorage.removeItem("ragrservice.tokens");
    replacePath("/login");
}
function saveChatSessionId(sessionId) {
    currentChatSessionId.value = sessionId;
    localStorage.setItem("ragrservice.chatSessionId", sessionId);
}
function applySessionDetail(session) {
    currentChatSession.value = session;
    chatMessages.value = session.messages.map((message) => ({
        id: message.id,
        role: message.role === "assistant" ? "assistant" : "user",
        content: message.content,
        createdAt: message.created_at,
    }));
}
async function loadServiceOverview() {
    serviceOverview.value = await apiRequest("/users/");
}
async function loadProfile(forceRefresh = true) {
    if (!accessToken.value) {
        return;
    }
    try {
        const profile = await apiRequest("/users/me", {}, accessToken.value);
        if (!profile.username) {
            profileNotice.value = "资料未同步，请重新登录。";
            clearAuth();
            return;
        }
        userProfile.value = profile;
        profileForm.phone = profile.phone ?? "";
        profileForm.bio = profile.bio ?? "";
        profileForm.avatar = profile.avatar ?? "";
    }
    catch (error) {
        if (forceRefresh && refreshToken.value) {
            await refreshSession();
            return loadProfile(false);
        }
        profileNotice.value = "资料未同步，请重新登录。";
        clearAuth();
    }
}
async function refreshSession() {
    if (!refreshToken.value) {
        throw new Error("缺少 refresh token");
    }
    const refreshed = await apiRequest("/users/refresh", {
        method: "POST",
        body: JSON.stringify({ refresh: refreshToken.value }),
    });
    saveAuth(refreshed);
}
async function loadChatSessions() {
    if (!isAuthenticated.value) {
        chatSessions.value = [];
        return;
    }
    chatSessions.value = await listChatSessions(sessionOwnerId.value, accessToken.value);
}
async function loadChatSession(sessionId) {
    if (!isAuthenticated.value) {
        return;
    }
    const session = await getChatSession(sessionId, accessToken.value);
    applySessionDetail(session);
    saveChatSessionId(session.id);
}
async function createAndOpenChatSession() {
    if (!isAuthenticated.value) {
        return;
    }
    const session = await createChatSession({ user_id: sessionOwnerId.value }, accessToken.value);
    applySessionDetail(session);
    saveChatSessionId(session.id);
    await loadChatSessions();
}
async function ensureChatSession() {
    if (!isAuthenticated.value) {
        return;
    }
    if (currentChatSessionId.value) {
        try {
            await loadChatSession(currentChatSessionId.value);
            return;
        }
        catch {
            localStorage.removeItem("ragrservice.chatSessionId");
            currentChatSessionId.value = "";
        }
    }
    await createAndOpenChatSession();
}
async function submitAuth() {
    authBusy.value = true;
    authNotice.value = "";
    try {
        if (authMode.value === "register") {
            await apiRequest("/users/register", {
                method: "POST",
                body: JSON.stringify(registerForm),
            }, undefined, 8000);
            authNotice.value = "注册成功，可以切换到登录。";
            authMode.value = "login";
            loginForm.username = registerForm.username;
            loginForm.password = registerForm.password;
            return;
        }
        const tokens = await apiRequest("/users/login", {
            method: "POST",
            body: JSON.stringify(loginForm),
        }, undefined, 8000);
        saveAuth(tokens);
        authNotice.value = "登录成功。";
        activeView.value = "chat";
        replacePath("/home");
        void (async () => {
            try {
                await loadProfile();
                if (!accessToken.value || !userProfile.value?.username) {
                    return;
                }
                await loadChatSessions();
                const storedSessionId = localStorage.getItem("ragrservice.chatSessionId");
                if (storedSessionId) {
                    try {
                        await loadChatSession(storedSessionId);
                        if (sessionOwnerId.value &&
                            currentChatSession.value?.user_id !== sessionOwnerId.value) {
                            await createAndOpenChatSession();
                        }
                    }
                    catch {
                        localStorage.removeItem("ragrservice.chatSessionId");
                        await ensureChatSession();
                    }
                }
                else {
                    await ensureChatSession();
                }
            }
            catch {
                if (!accessToken.value) {
                    clearAuth();
                }
            }
        })();
    }
    catch (error) {
        authNotice.value = error instanceof Error ? error.message : "认证请求失败";
    }
    finally {
        authBusy.value = false;
    }
}
async function submitProfile() {
    if (!accessToken.value) {
        profileNotice.value = "请先登录。";
        return;
    }
    profileBusy.value = true;
    profileNotice.value = "";
    try {
        const payload = {
            phone: profileForm.phone || null,
            bio: profileForm.bio || null,
            avatar: profileForm.avatar || null,
        };
        userProfile.value = await apiRequest("/users/me", {
            method: "PATCH",
            body: JSON.stringify(payload),
        }, accessToken.value);
        profileNotice.value = "资料已更新。";
    }
    catch (error) {
        profileNotice.value = error instanceof Error ? error.message : "更新失败";
    }
    finally {
        profileBusy.value = false;
    }
}
async function submitRetrieval() {
    if (!isAuthenticated.value) {
        chatNotice.value = "请先登录后再进行对话。";
        activeView.value = "chat";
        return;
    }
    if (!retrievalForm.query.trim()) {
        chatNotice.value = "请输入一个问题。";
        return;
    }
    retrievalBusy.value = true;
    chatNotice.value = "";
    if (!currentChatSessionId.value) {
        await ensureChatSession();
    }
    const userMessageId = typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `user-${Date.now()}`;
    const assistantMessageId = typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `assistant-${Date.now()}`;
    const queryText = retrievalForm.query.trim();
    chatMessages.value = [
        ...chatMessages.value,
        {
            id: userMessageId,
            role: "user",
            content: queryText,
            createdAt: new Date().toISOString(),
        },
        {
            id: assistantMessageId,
            role: "assistant",
            content: "",
            createdAt: new Date().toISOString(),
        },
    ];
    scrollToBottom();
    try {
        const finalResult = await submitChatTurnStream(currentChatSessionId.value, {
            query: queryText,
            top_k: retrievalForm.top_k,
            candidate_k: retrievalForm.candidate_k,
            user_id: sessionOwnerId.value,
        }, accessToken.value, {
            onDelta: (chunk) => {
                const assistantIndex = chatMessages.value.findIndex((message) => message.id === assistantMessageId);
                if (assistantIndex >= 0) {
                    const currentMessage = chatMessages.value[assistantIndex];
                    chatMessages.value[assistantIndex] = {
                        ...currentMessage,
                        content: `${currentMessage.content}${chunk}`,
                    };
                    scrollToBottom();
                }
            },
        });
        if (!finalResult) {
            throw new Error("流式回复未返回最终结果");
        }
        retrievalResult.value = finalResult.retrieval;
        applySessionDetail(finalResult.session);
        await loadChatSessions();
        chatNotice.value = finalResult.retrieval.cache_hit
            ? "本次回复命中了缓存。"
            : "本次回复已生成。";
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "检索失败";
        chatNotice.value = message;
    }
    finally {
        retrievalBusy.value = false;
    }
}
function setMode(mode) {
    authMode.value = mode;
    authNotice.value = "";
}
function signOut() {
    clearAuth();
    profileNotice.value = "已退出登录。";
    activeView.value = "chat";
    chatSessions.value = [];
    currentChatSession.value = null;
    currentChatSessionId.value = "";
    chatMessages.value = [];
    retrievalResult.value = null;
    chatNotice.value = "";
    replacePath("/login");
}
function fillSampleQuery(query) {
    retrievalForm.query = query;
}
async function selectChatSession(sessionId) {
    if (sessionId === currentChatSessionId.value) {
        return;
    }
    await loadChatSession(sessionId);
}
async function removeChatSession(sessionId) {
    if (!isAuthenticated.value) {
        return;
    }
    const ok = window.confirm("确定要删除这个对话吗？删除后无法恢复。");
    if (!ok) {
        return;
    }
    await deleteChatSession(sessionId, accessToken.value);
    const wasCurrentSession = sessionId === currentChatSessionId.value;
    chatSessions.value = chatSessions.value.filter((session) => session.id !== sessionId);
    if (wasCurrentSession) {
        localStorage.removeItem("ragrservice.chatSessionId");
        currentChatSession.value = null;
        currentChatSessionId.value = "";
        chatMessages.value = [];
        retrievalResult.value = null;
        const nextSession = chatSessions.value[0];
        if (nextSession) {
            await loadChatSession(nextSession.id);
        }
        else {
            await createAndOpenChatSession();
        }
    }
}
function openUserCenter() {
    activeView.value = "profile";
}
function openChatView() {
    activeView.value = "chat";
}
function scrollToBottom() {
    requestAnimationFrame(() => {
        const container = document.querySelector(".chat-history");
        if (container) {
            container.scrollTop = container.scrollHeight;
        }
    });
}
function formatTimestamp(value) {
    if (!value) {
        return "";
    }
    return new Date(value).toLocaleString("zh-CN", {
        hour12: false,
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    });
}
onMounted(async () => {
    window.addEventListener("popstate", handlePopState);
    const storedTokens = localStorage.getItem("ragrservice.tokens");
    if (storedTokens) {
        try {
            const parsed = JSON.parse(storedTokens);
            if (parsed.access && parsed.refresh) {
                saveAuth(parsed);
            }
        }
        catch {
            localStorage.removeItem("ragrservice.tokens");
        }
    }
    syncRouteForAuth();
    appReady.value = true;
    try {
        void loadServiceOverview().catch(() => {
            serviceOverview.value = {
                service: "unavailable",
                django_base_url: "unknown",
                endpoints: [],
            };
        });
        if (accessToken.value) {
            await loadProfile(false);
            if (!accessToken.value || !userProfile.value?.username) {
                appReady.value = true;
                return;
            }
            await loadChatSessions();
            const storedSessionId = localStorage.getItem("ragrservice.chatSessionId");
            if (storedSessionId) {
                try {
                    await loadChatSession(storedSessionId);
                    if (sessionOwnerId.value &&
                        currentChatSession.value?.user_id !== sessionOwnerId.value) {
                        await createAndOpenChatSession();
                    }
                }
                catch {
                    localStorage.removeItem("ragrservice.chatSessionId");
                    await ensureChatSession();
                }
            }
            else {
                await ensureChatSession();
            }
        }
    }
    catch {
        if (!accessToken.value) {
            clearAuth();
        }
    }
    scrollToBottom();
});
onUnmounted(() => {
    window.removeEventListener("popstate", handlePopState);
});
debugger; /* PartiallyEnd: #3632/scriptSetup.vue */
const __VLS_ctx = {};
let __VLS_components;
let __VLS_directives;
if (!__VLS_ctx.appReady) {
    __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
        ...{ class: "boot-shell" },
    });
    __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
        ...{ class: "card-panel boot-card" },
    });
    __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
        ...{ class: "eyebrow" },
    });
    __VLS_asFunctionalElement(__VLS_intrinsicElements.h1, __VLS_intrinsicElements.h1)({});
    __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
        ...{ class: "muted" },
    });
}
else {
    __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
        ...{ class: "app-shell" },
    });
    __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
        ...{ class: "app-background app-background-one" },
    });
    __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
        ...{ class: "app-background app-background-two" },
    });
    __VLS_asFunctionalElement(__VLS_intrinsicElements.header, __VLS_intrinsicElements.header)({
        ...{ class: "topbar" },
    });
    __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({});
    __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
        ...{ class: "eyebrow" },
    });
    __VLS_asFunctionalElement(__VLS_intrinsicElements.h1, __VLS_intrinsicElements.h1)({});
    __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
        ...{ class: "topbar-meta" },
    });
    __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({
        ...{ class: "pill" },
    });
    (__VLS_ctx.apiBaseUrl);
    if (__VLS_ctx.isAuthenticated) {
        __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
            ...{ onClick: (__VLS_ctx.openUserCenter) },
            ...{ class: "profile-entry" },
            type: "button",
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.img)({
            ...{ class: "profile-avatar" },
            src: (__VLS_ctx.profileAvatarSrc),
            alt: "用户头像",
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
            ...{ class: "profile-entry-text" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({
            ...{ class: "muted small" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.strong, __VLS_intrinsicElements.strong)({});
        (__VLS_ctx.currentUsername);
    }
    if (!__VLS_ctx.isAuthenticated) {
        __VLS_asFunctionalElement(__VLS_intrinsicElements.main, __VLS_intrinsicElements.main)({
            ...{ class: "auth-gate" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.section, __VLS_intrinsicElements.section)({
            ...{ class: "auth-card card-panel" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
            ...{ class: "stack" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({});
        __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
            ...{ class: "section-label" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.h2, __VLS_intrinsicElements.h2)({});
        __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
            ...{ class: "muted" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
            ...{ class: "segmented-control" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
            ...{ onClick: (...[$event]) => {
                    if (!!(!__VLS_ctx.appReady))
                        return;
                    if (!(!__VLS_ctx.isAuthenticated))
                        return;
                    __VLS_ctx.setMode('login');
                } },
            ...{ class: ({ active: __VLS_ctx.authMode === 'login' }) },
            type: "button",
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
            ...{ onClick: (...[$event]) => {
                    if (!!(!__VLS_ctx.appReady))
                        return;
                    if (!(!__VLS_ctx.isAuthenticated))
                        return;
                    __VLS_ctx.setMode('register');
                } },
            ...{ class: ({ active: __VLS_ctx.authMode === 'register' }) },
            type: "button",
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.form, __VLS_intrinsicElements.form)({
            ...{ onSubmit: (__VLS_ctx.submitAuth) },
            ...{ class: "form-grid" },
        });
        if (__VLS_ctx.authMode === 'register') {
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.input)({
                autocomplete: "username",
                placeholder: "alice",
            });
            (__VLS_ctx.registerForm.username);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.input)({
                autocomplete: "email",
                placeholder: "alice@example.com",
            });
            (__VLS_ctx.registerForm.email);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.input)({
                type: "password",
                autocomplete: "new-password",
                placeholder: "至少 8 位",
            });
            (__VLS_ctx.registerForm.password);
        }
        else {
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.input)({
                autocomplete: "username",
                placeholder: "alice",
            });
            (__VLS_ctx.loginForm.username);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.input)({
                type: "password",
                autocomplete: "current-password",
                placeholder: "请输入密码",
            });
            (__VLS_ctx.loginForm.password);
        }
        __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
            ...{ class: "primary-button" },
            disabled: (__VLS_ctx.authBusy),
            type: "submit",
        });
        (__VLS_ctx.authBusy ? "处理中..." : __VLS_ctx.authMode === "login" ? "登录" : "注册");
        __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
            ...{ class: "notice" },
            ...{ class: ({ error: /失败|错误|无效|无法/.test(__VLS_ctx.authNotice) }) },
        });
        (__VLS_ctx.authNotice);
    }
    else {
        __VLS_asFunctionalElement(__VLS_intrinsicElements.main, __VLS_intrinsicElements.main)({
            ...{ class: "workspace" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.aside, __VLS_intrinsicElements.aside)({
            ...{ class: "sidebar card-panel" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.section, __VLS_intrinsicElements.section)({
            ...{ class: "stack session-card" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
            ...{ class: "session-card-header" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({});
        __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
            ...{ class: "section-label" },
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.h2, __VLS_intrinsicElements.h2)({});
        __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
            ...{ onClick: (__VLS_ctx.createAndOpenChatSession) },
            ...{ class: "ghost-button" },
            type: "button",
        });
        __VLS_asFunctionalElement(__VLS_intrinsicElements.ul, __VLS_intrinsicElements.ul)({
            ...{ class: "session-list" },
        });
        for (const [session] of __VLS_getVForSourceType((__VLS_ctx.chatSessions))) {
            __VLS_asFunctionalElement(__VLS_intrinsicElements.li, __VLS_intrinsicElements.li)({
                ...{ onClick: (...[$event]) => {
                        if (!!(!__VLS_ctx.appReady))
                            return;
                        if (!!(!__VLS_ctx.isAuthenticated))
                            return;
                        __VLS_ctx.selectChatSession(session.id);
                    } },
                key: (session.id),
                ...{ class: "session-item" },
                ...{ class: ({ active: session.id === __VLS_ctx.currentChatSessionId }) },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.strong, __VLS_intrinsicElements.strong)({});
            (session.title || "未命名对话");
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({});
            (session.message_count);
            (__VLS_ctx.formatTimestamp(session.updated_at));
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "session-meta" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({
                ...{ class: "pill tiny" },
            });
            (session.model_name || "未标记模型");
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({
                ...{ class: "pill tiny" },
            });
            (session.id.slice(0, 8));
            __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
                ...{ onClick: (...[$event]) => {
                        if (!!(!__VLS_ctx.appReady))
                            return;
                        if (!!(!__VLS_ctx.isAuthenticated))
                            return;
                        __VLS_ctx.removeChatSession(session.id);
                    } },
                ...{ class: "session-delete-button" },
                type: "button",
                title: "删除对话",
            });
        }
        __VLS_asFunctionalElement(__VLS_intrinsicElements.section, __VLS_intrinsicElements.section)({
            ...{ class: "main-stage" },
        });
        if (__VLS_ctx.activeView === 'chat') {
            __VLS_asFunctionalElement(__VLS_intrinsicElements.article, __VLS_intrinsicElements.article)({
                ...{ class: "card-panel chat-panel" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "panel-header chat-header" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
                ...{ class: "section-label" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.h2, __VLS_intrinsicElements.h2)({});
            (__VLS_ctx.currentChatSession?.title || "当前会话");
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "panel-badges" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({
                ...{ class: "pill" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({
                ...{ class: "pill" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({
                ...{ class: "pill" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "chat-window" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "chat-history" },
            });
            if (__VLS_ctx.chatMessages.length === 0) {
                __VLS_asFunctionalElement(__VLS_intrinsicElements.article, __VLS_intrinsicElements.article)({
                    ...{ class: "empty-chat" },
                });
                __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({});
            }
            for (const [message] of __VLS_getVForSourceType((__VLS_ctx.chatMessages))) {
                __VLS_asFunctionalElement(__VLS_intrinsicElements.article, __VLS_intrinsicElements.article)({
                    key: (message.id),
                    ...{ class: "message" },
                    ...{ class: (message.role) },
                });
                __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                    ...{ class: "message-meta" },
                });
                __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
                (message.role === "user" ? "你" : "助手");
                if (message.createdAt) {
                    __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({
                        ...{ class: "muted small" },
                    });
                    (__VLS_ctx.formatTimestamp(message.createdAt));
                }
                __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({});
                (message.content);
            }
            __VLS_asFunctionalElement(__VLS_intrinsicElements.form, __VLS_intrinsicElements.form)({
                ...{ onSubmit: (__VLS_ctx.submitRetrieval) },
                ...{ class: "chat-composer" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.textarea, __VLS_intrinsicElements.textarea)({
                value: (__VLS_ctx.retrievalForm.query),
                rows: "3",
                placeholder: "输入你的问题，直接发送给 AI",
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "chat-composer-actions" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "chat-params" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.input)({
                min: "1",
                max: "10",
                type: "number",
            });
            (__VLS_ctx.retrievalForm.top_k);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.input)({
                min: "1",
                max: "50",
                type: "number",
            });
            (__VLS_ctx.retrievalForm.candidate_k);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "chat-actions-row" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
                ...{ onClick: (...[$event]) => {
                        if (!!(!__VLS_ctx.appReady))
                            return;
                        if (!!(!__VLS_ctx.isAuthenticated))
                            return;
                        if (!(__VLS_ctx.activeView === 'chat'))
                            return;
                        __VLS_ctx.fillSampleQuery('如何让 FastAPI 通过 Django 管理用户，再通过 RAG 返回上下文？');
                    } },
                ...{ class: "ghost-button" },
                type: "button",
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
                ...{ class: "primary-button" },
                disabled: (__VLS_ctx.retrievalBusy),
                type: "submit",
            });
            (__VLS_ctx.retrievalBusy ? "发送中..." : "发送");
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
                ...{ class: "notice chat-notice" },
            });
            (__VLS_ctx.chatNotice || "消息会被保存到 chat_sessions / chat_messages。");
        }
        else {
            __VLS_asFunctionalElement(__VLS_intrinsicElements.article, __VLS_intrinsicElements.article)({
                ...{ class: "card-panel profile-center-panel" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "panel-header" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
                ...{ class: "section-label" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.h2, __VLS_intrinsicElements.h2)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
                ...{ onClick: (__VLS_ctx.openChatView) },
                ...{ class: "ghost-button" },
                type: "button",
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "profile-center-layout" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "summary-box" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.strong, __VLS_intrinsicElements.strong)({});
            (__VLS_ctx.profileStatusText);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.strong, __VLS_intrinsicElements.strong)({});
            (__VLS_ctx.profileUsernameText);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.strong, __VLS_intrinsicElements.strong)({});
            (__VLS_ctx.profileEmailText);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.form, __VLS_intrinsicElements.form)({
                ...{ onSubmit: (__VLS_ctx.submitProfile) },
                ...{ class: "form-grid compact" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.input)({
                placeholder: "可选",
            });
            (__VLS_ctx.profileForm.phone);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.input)({
                placeholder: "头像链接",
            });
            (__VLS_ctx.profileForm.avatar);
            __VLS_asFunctionalElement(__VLS_intrinsicElements.label, __VLS_intrinsicElements.label)({
                ...{ class: "full-span" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.textarea, __VLS_intrinsicElements.textarea)({
                value: (__VLS_ctx.profileForm.bio),
                rows: "4",
                placeholder: "写一点个人简介",
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.button, __VLS_intrinsicElements.button)({
                ...{ class: "secondary-button" },
                disabled: (__VLS_ctx.profileBusy),
                type: "submit",
            });
            (__VLS_ctx.profileBusy ? "保存中..." : "保存资料");
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
                ...{ class: "notice" },
                ...{ class: ({ error: /失败|错误|无效|无法/.test(__VLS_ctx.profileNotice) }) },
            });
            (__VLS_ctx.profileNotice);
        }
        if (__VLS_ctx.retrievalResult) {
            __VLS_asFunctionalElement(__VLS_intrinsicElements.article, __VLS_intrinsicElements.article)({
                ...{ class: "card-panel results-panel compact-results" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "panel-header" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({
                ...{ class: "section-label" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.h2, __VLS_intrinsicElements.h2)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.span, __VLS_intrinsicElements.span)({
                ...{ class: "pill" },
            });
            (__VLS_ctx.retrievalResult?.cache_hit ? "Redis 命中" : "实时结果");
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "results-grid" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
                ...{ class: "summary-box" },
            });
            __VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({});
            __VLS_asFunctionalElement(__VLS_intrinsicElements.strong, __VLS_intrinsicElements.strong)({});
            (__VLS_ctx.retrievalResult.answer);
        }
    }
}
/** @type {__VLS_StyleScopedClasses['boot-shell']} */ ;
/** @type {__VLS_StyleScopedClasses['card-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['boot-card']} */ ;
/** @type {__VLS_StyleScopedClasses['eyebrow']} */ ;
/** @type {__VLS_StyleScopedClasses['muted']} */ ;
/** @type {__VLS_StyleScopedClasses['app-shell']} */ ;
/** @type {__VLS_StyleScopedClasses['app-background']} */ ;
/** @type {__VLS_StyleScopedClasses['app-background-one']} */ ;
/** @type {__VLS_StyleScopedClasses['app-background']} */ ;
/** @type {__VLS_StyleScopedClasses['app-background-two']} */ ;
/** @type {__VLS_StyleScopedClasses['topbar']} */ ;
/** @type {__VLS_StyleScopedClasses['eyebrow']} */ ;
/** @type {__VLS_StyleScopedClasses['topbar-meta']} */ ;
/** @type {__VLS_StyleScopedClasses['pill']} */ ;
/** @type {__VLS_StyleScopedClasses['profile-entry']} */ ;
/** @type {__VLS_StyleScopedClasses['profile-avatar']} */ ;
/** @type {__VLS_StyleScopedClasses['profile-entry-text']} */ ;
/** @type {__VLS_StyleScopedClasses['muted']} */ ;
/** @type {__VLS_StyleScopedClasses['small']} */ ;
/** @type {__VLS_StyleScopedClasses['auth-gate']} */ ;
/** @type {__VLS_StyleScopedClasses['auth-card']} */ ;
/** @type {__VLS_StyleScopedClasses['card-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['stack']} */ ;
/** @type {__VLS_StyleScopedClasses['section-label']} */ ;
/** @type {__VLS_StyleScopedClasses['muted']} */ ;
/** @type {__VLS_StyleScopedClasses['segmented-control']} */ ;
/** @type {__VLS_StyleScopedClasses['form-grid']} */ ;
/** @type {__VLS_StyleScopedClasses['primary-button']} */ ;
/** @type {__VLS_StyleScopedClasses['notice']} */ ;
/** @type {__VLS_StyleScopedClasses['workspace']} */ ;
/** @type {__VLS_StyleScopedClasses['sidebar']} */ ;
/** @type {__VLS_StyleScopedClasses['card-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['stack']} */ ;
/** @type {__VLS_StyleScopedClasses['session-card']} */ ;
/** @type {__VLS_StyleScopedClasses['session-card-header']} */ ;
/** @type {__VLS_StyleScopedClasses['section-label']} */ ;
/** @type {__VLS_StyleScopedClasses['ghost-button']} */ ;
/** @type {__VLS_StyleScopedClasses['session-list']} */ ;
/** @type {__VLS_StyleScopedClasses['session-item']} */ ;
/** @type {__VLS_StyleScopedClasses['session-meta']} */ ;
/** @type {__VLS_StyleScopedClasses['pill']} */ ;
/** @type {__VLS_StyleScopedClasses['tiny']} */ ;
/** @type {__VLS_StyleScopedClasses['pill']} */ ;
/** @type {__VLS_StyleScopedClasses['tiny']} */ ;
/** @type {__VLS_StyleScopedClasses['session-delete-button']} */ ;
/** @type {__VLS_StyleScopedClasses['main-stage']} */ ;
/** @type {__VLS_StyleScopedClasses['card-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['chat-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['panel-header']} */ ;
/** @type {__VLS_StyleScopedClasses['chat-header']} */ ;
/** @type {__VLS_StyleScopedClasses['section-label']} */ ;
/** @type {__VLS_StyleScopedClasses['panel-badges']} */ ;
/** @type {__VLS_StyleScopedClasses['pill']} */ ;
/** @type {__VLS_StyleScopedClasses['pill']} */ ;
/** @type {__VLS_StyleScopedClasses['pill']} */ ;
/** @type {__VLS_StyleScopedClasses['chat-window']} */ ;
/** @type {__VLS_StyleScopedClasses['chat-history']} */ ;
/** @type {__VLS_StyleScopedClasses['empty-chat']} */ ;
/** @type {__VLS_StyleScopedClasses['message']} */ ;
/** @type {__VLS_StyleScopedClasses['message-meta']} */ ;
/** @type {__VLS_StyleScopedClasses['muted']} */ ;
/** @type {__VLS_StyleScopedClasses['small']} */ ;
/** @type {__VLS_StyleScopedClasses['chat-composer']} */ ;
/** @type {__VLS_StyleScopedClasses['chat-composer-actions']} */ ;
/** @type {__VLS_StyleScopedClasses['chat-params']} */ ;
/** @type {__VLS_StyleScopedClasses['chat-actions-row']} */ ;
/** @type {__VLS_StyleScopedClasses['ghost-button']} */ ;
/** @type {__VLS_StyleScopedClasses['primary-button']} */ ;
/** @type {__VLS_StyleScopedClasses['notice']} */ ;
/** @type {__VLS_StyleScopedClasses['chat-notice']} */ ;
/** @type {__VLS_StyleScopedClasses['card-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['profile-center-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['panel-header']} */ ;
/** @type {__VLS_StyleScopedClasses['section-label']} */ ;
/** @type {__VLS_StyleScopedClasses['ghost-button']} */ ;
/** @type {__VLS_StyleScopedClasses['profile-center-layout']} */ ;
/** @type {__VLS_StyleScopedClasses['summary-box']} */ ;
/** @type {__VLS_StyleScopedClasses['form-grid']} */ ;
/** @type {__VLS_StyleScopedClasses['compact']} */ ;
/** @type {__VLS_StyleScopedClasses['full-span']} */ ;
/** @type {__VLS_StyleScopedClasses['secondary-button']} */ ;
/** @type {__VLS_StyleScopedClasses['notice']} */ ;
/** @type {__VLS_StyleScopedClasses['card-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['results-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['compact-results']} */ ;
/** @type {__VLS_StyleScopedClasses['panel-header']} */ ;
/** @type {__VLS_StyleScopedClasses['section-label']} */ ;
/** @type {__VLS_StyleScopedClasses['pill']} */ ;
/** @type {__VLS_StyleScopedClasses['results-grid']} */ ;
/** @type {__VLS_StyleScopedClasses['summary-box']} */ ;
var __VLS_dollars;
const __VLS_self = (await import('vue')).defineComponent({
    setup() {
        return {
            apiBaseUrl: apiBaseUrl,
            authMode: authMode,
            activeView: activeView,
            authNotice: authNotice,
            profileNotice: profileNotice,
            chatNotice: chatNotice,
            authBusy: authBusy,
            profileBusy: profileBusy,
            retrievalBusy: retrievalBusy,
            retrievalResult: retrievalResult,
            chatSessions: chatSessions,
            currentChatSession: currentChatSession,
            currentChatSessionId: currentChatSessionId,
            chatMessages: chatMessages,
            appReady: appReady,
            loginForm: loginForm,
            registerForm: registerForm,
            profileForm: profileForm,
            retrievalForm: retrievalForm,
            isAuthenticated: isAuthenticated,
            currentUsername: currentUsername,
            profileStatusText: profileStatusText,
            profileUsernameText: profileUsernameText,
            profileEmailText: profileEmailText,
            profileAvatarSrc: profileAvatarSrc,
            createAndOpenChatSession: createAndOpenChatSession,
            submitAuth: submitAuth,
            submitProfile: submitProfile,
            submitRetrieval: submitRetrieval,
            setMode: setMode,
            fillSampleQuery: fillSampleQuery,
            selectChatSession: selectChatSession,
            removeChatSession: removeChatSession,
            openUserCenter: openUserCenter,
            openChatView: openChatView,
            formatTimestamp: formatTimestamp,
        };
    },
});
export default (await import('vue')).defineComponent({
    setup() {
        return {};
    },
});
; /* PartiallyEnd: #4569/main.vue */
//# sourceMappingURL=App.vue.js.map