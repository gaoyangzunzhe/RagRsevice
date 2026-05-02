<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from "vue";

import {
  apiBaseUrl,
  apiRequest,
  deleteChatSession,
  createChatSession,
  getChatSession,
  listChatSessions,
  submitChatTurnStream,
  type ChatSessionDetail,
  type ChatSessionSummary,
  type LoginPayload,
  type ProfileUpdatePayload,
  type RegisterPayload,
  type RetrievalResult,
  type ServiceOverview,
  type TokenPair,
  type UserProfile,
} from "./lib/api";

type AuthMode = "login" | "register";
type MessageRole = "user" | "assistant";

type ActiveView = "chat" | "profile";

interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt?: string;
}

const authMode = ref<AuthMode>("login");
const activeView = ref<ActiveView>("chat");
const serviceOverview = ref<ServiceOverview | null>(null);
const authNotice = ref("");
const profileNotice = ref("");
const chatNotice = ref("");
const authBusy = ref(false);
const profileBusy = ref(false);
const retrievalBusy = ref(false);
const accessToken = ref("");
const refreshToken = ref("");
const userProfile = ref<UserProfile | null>(null);
const retrievalResult = ref<RetrievalResult | null>(null);
const chatSessions = ref<ChatSessionSummary[]>([]);
const currentChatSession = ref<ChatSessionDetail | null>(null);
const currentChatSessionId = ref("");
const chatMessages = ref<ChatMessage[]>([]);
const appReady = ref(false);

const loginForm = reactive<LoginPayload>({
  username: "",
  password: "",
});

const registerForm = reactive<RegisterPayload>({
  username: "",
  email: "",
  password: "",
});

const profileForm = reactive<ProfileUpdatePayload>({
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
const currentUsername = computed(
  () => userProfile.value?.username || "请重新登录",
);
const profileStatusText = computed(() => {
  if (!isAuthenticated.value) {
    return "未登录";
  }
  return userProfile.value ? "资料已同步" : "请重新登录";
});
const profileUsernameText = computed(
  () => userProfile.value?.username || "请重新登录",
);
const profileEmailText = computed(
  () => userProfile.value?.email || "请重新登录",
);
const profilePhoneText = computed(
  () => userProfile.value?.phone || "请重新登录",
);
const profileAvatarText = computed(
  () => userProfile.value?.avatar || "请重新登录",
);
const profileAvatarSrc = computed(() =>
  userProfile.value?.avatar?.trim()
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
    `)}`,
);
const endpointSummary = computed(() => serviceOverview.value?.endpoints ?? []);
const sessionOwnerId = computed(() =>
  userProfile.value?.id != null ? String(userProfile.value.id) : null,
);

function normalizePath(path: string) {
  if (path === "/") {
    return "/login";
  }
  if (path === "/login" || path === "/home") {
    return path;
  }
  return "/home";
}

function replacePath(path: string) {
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

function saveAuth(tokens: TokenPair) {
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

function saveChatSessionId(sessionId: string) {
  currentChatSessionId.value = sessionId;
  localStorage.setItem("ragrservice.chatSessionId", sessionId);
}

function applySessionDetail(session: ChatSessionDetail) {
  currentChatSession.value = session;
  chatMessages.value = session.messages.map((message) => ({
    id: message.id,
    role: message.role === "assistant" ? "assistant" : "user",
    content: message.content,
    createdAt: message.created_at,
  }));
}

async function loadServiceOverview() {
  serviceOverview.value = await apiRequest<ServiceOverview>("/users/");
}

async function loadProfile(forceRefresh = true) {
  if (!accessToken.value) {
    return;
  }

  try {
    const profile = await apiRequest<UserProfile>(
      "/users/me",
      {},
      accessToken.value,
    );
    if (!profile.username) {
      profileNotice.value = "资料未同步，请重新登录。";
      clearAuth();
      return;
    }
    userProfile.value = profile;
    profileForm.phone = profile.phone ?? "";
    profileForm.bio = profile.bio ?? "";
    profileForm.avatar = profile.avatar ?? "";
  } catch (error) {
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
  const refreshed = await apiRequest<TokenPair>("/users/refresh", {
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
  chatSessions.value = await listChatSessions(
    sessionOwnerId.value,
    accessToken.value,
  );
}

async function loadChatSession(sessionId: string) {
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
  const session = await createChatSession(
    { user_id: sessionOwnerId.value },
    accessToken.value,
  );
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
    } catch {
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
      await apiRequest(
        "/users/register",
        {
          method: "POST",
          body: JSON.stringify(registerForm),
        },
        undefined,
        8000,
      );
      authNotice.value = "注册成功，可以切换到登录。";
      authMode.value = "login";
      loginForm.username = registerForm.username;
      loginForm.password = registerForm.password;
      return;
    }

    const tokens = await apiRequest<TokenPair>(
      "/users/login",
      {
        method: "POST",
        body: JSON.stringify(loginForm),
      },
      undefined,
      8000,
    );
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
        const storedSessionId = localStorage.getItem(
          "ragrservice.chatSessionId",
        );
        if (storedSessionId) {
          try {
            await loadChatSession(storedSessionId);
            if (
              sessionOwnerId.value &&
              currentChatSession.value?.user_id !== sessionOwnerId.value
            ) {
              await createAndOpenChatSession();
            }
          } catch {
            localStorage.removeItem("ragrservice.chatSessionId");
            await ensureChatSession();
          }
        } else {
          await ensureChatSession();
        }
      } catch {
        if (!accessToken.value) {
          clearAuth();
        }
      }
    })();
  } catch (error) {
    authNotice.value = error instanceof Error ? error.message : "认证请求失败";
  } finally {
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
    const payload: ProfileUpdatePayload = {
      phone: profileForm.phone || null,
      bio: profileForm.bio || null,
      avatar: profileForm.avatar || null,
    };
    userProfile.value = await apiRequest<UserProfile>(
      "/users/me",
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
      accessToken.value,
    );
    profileNotice.value = "资料已更新。";
  } catch (error) {
    profileNotice.value = error instanceof Error ? error.message : "更新失败";
  } finally {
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

  const userMessageId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `user-${Date.now()}`;
  const assistantMessageId =
    typeof crypto !== "undefined" && crypto.randomUUID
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
    const finalResult = await submitChatTurnStream(
      currentChatSessionId.value,
      {
        query: queryText,
        top_k: retrievalForm.top_k,
        candidate_k: retrievalForm.candidate_k,
        user_id: sessionOwnerId.value,
      },
      accessToken.value,
      {
        onDelta: (chunk) => {
          const assistantIndex = chatMessages.value.findIndex(
            (message) => message.id === assistantMessageId,
          );
          if (assistantIndex >= 0) {
            const currentMessage = chatMessages.value[assistantIndex];
            chatMessages.value[assistantIndex] = {
              ...currentMessage,
              content: `${currentMessage.content}${chunk}`,
            };
            scrollToBottom();
          }
        },
      },
    );
    if (!finalResult) {
      throw new Error("流式回复未返回最终结果");
    }
    retrievalResult.value = finalResult.retrieval;
    applySessionDetail(finalResult.session);
    await loadChatSessions();
    chatNotice.value = finalResult.retrieval.cache_hit
      ? "本次回复命中了缓存。"
      : "本次回复已生成。";
  } catch (error) {
    const message = error instanceof Error ? error.message : "检索失败";
    chatNotice.value = message;
  } finally {
    retrievalBusy.value = false;
  }
}

function setMode(mode: AuthMode) {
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

function fillSampleQuery(query: string) {
  retrievalForm.query = query;
}

async function selectChatSession(sessionId: string) {
  if (sessionId === currentChatSessionId.value) {
    return;
  }
  await loadChatSession(sessionId);
}

async function removeChatSession(sessionId: string) {
  if (!isAuthenticated.value) {
    return;
  }

  const ok = window.confirm("确定要删除这个对话吗？删除后无法恢复。");
  if (!ok) {
    return;
  }

  await deleteChatSession(sessionId, accessToken.value);
  const wasCurrentSession = sessionId === currentChatSessionId.value;
  chatSessions.value = chatSessions.value.filter(
    (session) => session.id !== sessionId,
  );

  if (wasCurrentSession) {
    localStorage.removeItem("ragrservice.chatSessionId");
    currentChatSession.value = null;
    currentChatSessionId.value = "";
    chatMessages.value = [];
    retrievalResult.value = null;

    const nextSession = chatSessions.value[0];
    if (nextSession) {
      await loadChatSession(nextSession.id);
    } else {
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
    const container = document.querySelector<HTMLElement>(".chat-history");
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  });
}

function formatTimestamp(value?: string) {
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
      const parsed = JSON.parse(storedTokens) as TokenPair;
      if (parsed.access && parsed.refresh) {
        saveAuth(parsed);
      }
    } catch {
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
          if (
            sessionOwnerId.value &&
            currentChatSession.value?.user_id !== sessionOwnerId.value
          ) {
            await createAndOpenChatSession();
          }
        } catch {
          localStorage.removeItem("ragrservice.chatSessionId");
          await ensureChatSession();
        }
      } else {
        await ensureChatSession();
      }
    }
  } catch {
    if (!accessToken.value) {
      clearAuth();
    }
  }

  scrollToBottom();
});

onUnmounted(() => {
  window.removeEventListener("popstate", handlePopState);
});
</script>

<template>
  <div v-if="!appReady" class="boot-shell">
    <div class="card-panel boot-card">
      <p class="eyebrow">RagRsevice Studio</p>
      <h1>正在恢复登录状态...</h1>
      <p class="muted">正在检查本地登录信息并同步路由。</p>
    </div>
  </div>

  <div v-else class="app-shell">
    <div class="app-background app-background-one"></div>
    <div class="app-background app-background-two"></div>

    <header class="topbar">
      <div>
        <p class="eyebrow">RagRsevice Studio</p>
        <h1>RAG SERVICE</h1>
      </div>
      <div class="topbar-meta">
        <span class="pill">API: {{ apiBaseUrl }}</span>
        <button
          v-if="isAuthenticated"
          class="profile-entry"
          type="button"
          @click="openUserCenter"
        >
          <img class="profile-avatar" :src="profileAvatarSrc" alt="用户头像" />
          <div class="profile-entry-text">
            <span class="muted small">点击头像完善信息</span>
            <strong>{{ currentUsername }}</strong>
          </div>
        </button>
      </div>
    </header>

    <main v-if="!isAuthenticated" class="auth-gate">
      <section class="auth-card card-panel">
        <div class="stack">
          <div>
            <p class="section-label">先登录</p>
            <h2>登录后才能和 AI 对话</h2>
            <p class="muted">未登录时只会显示这里，系统会拦住对话入口。</p>
          </div>

          <div class="segmented-control">
            <button
              :class="{ active: authMode === 'login' }"
              type="button"
              @click="setMode('login')"
            >
              登录
            </button>
            <button
              :class="{ active: authMode === 'register' }"
              type="button"
              @click="setMode('register')"
            >
              注册
            </button>
          </div>

          <form class="form-grid" @submit.prevent="submitAuth">
            <template v-if="authMode === 'register'">
              <label>
                <span>用户名</span>
                <input
                  v-model="registerForm.username"
                  autocomplete="username"
                  placeholder="alice"
                />
              </label>
              <label>
                <span>邮箱</span>
                <input
                  v-model="registerForm.email"
                  autocomplete="email"
                  placeholder="alice@example.com"
                />
              </label>
              <label>
                <span>密码</span>
                <input
                  v-model="registerForm.password"
                  type="password"
                  autocomplete="new-password"
                  placeholder="至少 8 位"
                />
              </label>
            </template>

            <template v-else>
              <label>
                <span>用户名</span>
                <input
                  v-model="loginForm.username"
                  autocomplete="username"
                  placeholder="alice"
                />
              </label>
              <label>
                <span>密码</span>
                <input
                  v-model="loginForm.password"
                  type="password"
                  autocomplete="current-password"
                  placeholder="请输入密码"
                />
              </label>
            </template>

            <button class="primary-button" :disabled="authBusy" type="submit">
              {{
                authBusy ? "处理中..." : authMode === "login" ? "登录" : "注册"
              }}
            </button>
            <p
              class="notice"
              :class="{ error: /失败|错误|无效|无法/.test(authNotice) }"
            >
              {{ authNotice }}
            </p>
          </form>
        </div>
      </section>
    </main>

    <main v-else class="workspace">
      <aside class="sidebar card-panel">
        <section class="stack session-card">
          <div class="session-card-header">
            <div>
              <p class="section-label">历史对话</p>
              <h2>切换聊天记录</h2>
            </div>
            <button
              class="ghost-button"
              type="button"
              @click="createAndOpenChatSession"
            >
              新建会话
            </button>
          </div>

          <ul class="session-list">
            <li
              v-for="session in chatSessions"
              :key="session.id"
              class="session-item"
              :class="{ active: session.id === currentChatSessionId }"
              @click="selectChatSession(session.id)"
            >
              <div>
                <strong>{{ session.title || "未命名对话" }}</strong>
                <p>
                  {{ session.message_count }} 条消息 ·
                  {{ formatTimestamp(session.updated_at) }}
                </p>
              </div>
              <div class="session-meta">
                <span class="pill tiny">{{
                  session.model_name || "未标记模型"
                }}</span>
                <span class="pill tiny">{{ session.id.slice(0, 8) }}</span>
                <button
                  class="session-delete-button"
                  type="button"
                  title="删除对话"
                  @click.stop="removeChatSession(session.id)"
                >
                  删除
                </button>
              </div>
            </li>
          </ul>
        </section>
      </aside>

      <section class="main-stage">
        <article v-if="activeView === 'chat'" class="card-panel chat-panel">
          <div class="panel-header chat-header">
            <div>
              <p class="section-label">RAG 对话台</p>
              <h2>{{ currentChatSession?.title || "当前会话" }}</h2>
            </div>
            <div class="panel-badges">
              <span class="pill">Redis 缓存</span>
              <span class="pill">会话持久化</span>
              <span class="pill">模型回答</span>
            </div>
          </div>

          <div class="chat-window">
            <div class="chat-history">
              <article v-if="chatMessages.length === 0" class="empty-chat">
                <p>还没有对话，先输入一个问题开始聊天。</p>
              </article>

              <article
                v-for="message in chatMessages"
                :key="message.id"
                class="message"
                :class="message.role"
              >
                <div class="message-meta">
                  <span>{{ message.role === "user" ? "你" : "助手" }}</span>
                  <span v-if="message.createdAt" class="muted small">{{
                    formatTimestamp(message.createdAt)
                  }}</span>
                </div>
                <p>{{ message.content }}</p>
              </article>
            </div>

            <form class="chat-composer" @submit.prevent="submitRetrieval">
              <textarea
                v-model="retrievalForm.query"
                rows="3"
                placeholder="输入你的问题，直接发送给 AI"
              ></textarea>

              <div class="chat-composer-actions">
                <div class="chat-params">
                  <label>
                    <span>top_k</span>
                    <input
                      v-model.number="retrievalForm.top_k"
                      min="1"
                      max="10"
                      type="number"
                    />
                  </label>
                  <label>
                    <span>candidate_k</span>
                    <input
                      v-model.number="retrievalForm.candidate_k"
                      min="1"
                      max="50"
                      type="number"
                    />
                  </label>
                </div>

                <div class="chat-actions-row">
                  <button
                    class="ghost-button"
                    type="button"
                    @click="
                      fillSampleQuery(
                        '如何让 FastAPI 通过 Django 管理用户，再通过 RAG 返回上下文？',
                      )
                    "
                  >
                    示例
                  </button>
                  <button
                    class="primary-button"
                    :disabled="retrievalBusy"
                    type="submit"
                  >
                    {{ retrievalBusy ? "发送中..." : "发送" }}
                  </button>
                </div>
              </div>

              <p class="notice chat-notice">
                {{
                  chatNotice || "消息会被保存到 chat_sessions / chat_messages。"
                }}
              </p>
            </form>
          </div>
        </article>

        <article v-else class="card-panel profile-center-panel">
          <div class="panel-header">
            <div>
              <p class="section-label">用户中心</p>
              <h2>完善你的资料</h2>
            </div>
            <button class="ghost-button" type="button" @click="openChatView">
              返回对话
            </button>
          </div>

          <div class="profile-center-layout">
            <div class="summary-box">
              <p><strong>登录状态：</strong>{{ profileStatusText }}</p>
              <p><strong>用户名：</strong>{{ profileUsernameText }}</p>
              <p><strong>邮箱：</strong>{{ profileEmailText }}</p>
            </div>

            <form class="form-grid compact" @submit.prevent="submitProfile">
              <label>
                <span>手机号</span>
                <input v-model="profileForm.phone" placeholder="可选" />
              </label>
              <label>
                <span>头像</span>
                <input v-model="profileForm.avatar" placeholder="头像链接" />
              </label>
              <label class="full-span">
                <span>简介</span>
                <textarea
                  v-model="profileForm.bio"
                  rows="4"
                  placeholder="写一点个人简介"
                ></textarea>
              </label>

              <button
                class="secondary-button"
                :disabled="profileBusy"
                type="submit"
              >
                {{ profileBusy ? "保存中..." : "保存资料" }}
              </button>
              <p
                class="notice"
                :class="{ error: /失败|错误|无效|无法/.test(profileNotice) }"
              >
                {{ profileNotice }}
              </p>
            </form>
          </div>
        </article>

        <article
          v-if="retrievalResult"
          class="card-panel results-panel compact-results"
        >
          <div class="panel-header">
            <div>
              <p class="section-label">本次回答</p>
              <h2>检索结果摘要</h2>
            </div>
            <span class="pill">{{
              retrievalResult?.cache_hit ? "Redis 命中" : "实时结果"
            }}</span>
          </div>

          <div class="results-grid">
            <div class="summary-box">
              <p><strong>回答：</strong>{{ retrievalResult.answer }}</p>
            </div>
          </div>
        </article>
      </section>
    </main>
  </div>
</template>
