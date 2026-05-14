<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from "vue"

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
  type ChatMessage,
} from "./lib/api"

import TopBar from "./components/TopBar.vue"
import ChatHistory from "./components/ChatHistory.vue"
import ChatMain from "./components/ChatMain.vue"
import ProfilePanel from "./components/UserProfile.vue"

type AuthMode = "login" | "register"

const authMode = ref<AuthMode>("login")
const profileOpen = ref(false)
const serviceOverview = ref<ServiceOverview | null>(null)
const authNotice = ref("")
const profileNotice = ref("")
const chatNotice = ref("")
const authBusy = ref(false)
const profileBusy = ref(false)
const retrievalBusy = ref(false)
const accessToken = ref("")
const refreshToken = ref("")
const userProfile = ref<UserProfile | null>(null)
const retrievalResult = ref<RetrievalResult | null>(null)
const chatSessions = ref<ChatSessionSummary[]>([])
const currentChatSession = ref<ChatSessionDetail | null>(null)
const currentChatSessionId = ref("")
const chatMessages = ref<ChatMessage[]>([])
const appReady = ref(false)

const loginForm = reactive<LoginPayload>({
  username: "",
  password: "",
})

const registerForm = reactive<RegisterPayload>({
  username: "",
  email: "",
  password: "",
})

const profileForm = reactive<ProfileUpdatePayload>({
  phone: "",
  bio: "",
  avatar: "",
})

const retrievalForm = reactive({
  query: "",
  top_k: 4,
  candidate_k: 12,
})

const isAuthenticated = computed(() => Boolean(accessToken.value))
const currentUsername = computed(() => userProfile.value?.username || "请重新登录")

const profileAvatarSrc = computed(() =>
  userProfile.value?.avatar?.trim()
    ? userProfile.value.avatar
    : `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" fill="none">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#d4a76a"/>
            <stop offset="100%" stop-color="#eac088"/>
          </linearGradient>
        </defs>
        <rect width="96" height="96" rx="28" fill="#0b0d14"/>
        <circle cx="48" cy="37" r="16" fill="url(#g)" opacity="0.9"/>
        <path d="M24 76c5.5-12 16-18 24-18s18.5 6 24 18" stroke="url(#g)" stroke-width="10" stroke-linecap="round"/>
      </svg>
    `)}`,
)
const sessionOwnerId = computed(() =>
  userProfile.value?.id != null ? String(userProfile.value.id) : null,
)
const currentSessionTitle = computed(() => currentChatSession.value?.title || "当前会话")

function normalizePath(path: string) {
  if (path === "/") return "/login"
  if (path === "/login" || path === "/home") return path
  return "/home"
}

function replacePath(path: string) {
  if (window.location.pathname !== path) {
    window.history.replaceState({}, "", path)
  }
}

function syncRouteForAuth() {
  const normalizedPath = normalizePath(window.location.pathname)
  if (isAuthenticated.value) {
    replacePath("/home")
    return
  }
  replacePath(normalizedPath === "/home" ? "/login" : normalizedPath)
}

function handlePopState() {
  syncRouteForAuth()
}

function saveAuth(tokens: TokenPair) {
  accessToken.value = tokens.access
  refreshToken.value = tokens.refresh
  localStorage.setItem("ragrservice.tokens", JSON.stringify(tokens))
}

function clearAuth() {
  accessToken.value = ""
  refreshToken.value = ""
  userProfile.value = null
  localStorage.removeItem("ragrservice.tokens")
  replacePath("/login")
}

function saveChatSessionId(sessionId: string) {
  currentChatSessionId.value = sessionId
  localStorage.setItem("ragrservice.chatSessionId", sessionId)
}

function applySessionDetail(session: ChatSessionDetail) {
  currentChatSession.value = session
  chatMessages.value = session.messages.map((message) => ({
    id: message.id,
    role: message.role === "assistant" ? "assistant" : "user",
    content: message.content,
    createdAt: message.created_at,
  }))
}

async function loadServiceOverview() {
  serviceOverview.value = await apiRequest<ServiceOverview>("/users/")
}

async function loadProfile(forceRefresh = true) {
  if (!accessToken.value) return

  try {
    const profile = await apiRequest<UserProfile>(
      "/users/me",
      {},
      accessToken.value,
    )
    if (!profile.username) {
      profileNotice.value = "资料未同步，请重新登录。"
      clearAuth()
      return
    }
    userProfile.value = profile
    profileForm.phone = profile.phone ?? ""
    profileForm.bio = profile.bio ?? ""
    profileForm.avatar = profile.avatar ?? ""
  } catch (error) {
    if (forceRefresh && refreshToken.value) {
      await refreshSession()
      return loadProfile(false)
    }
    profileNotice.value = "资料未同步，请重新登录。"
    clearAuth()
  }
}

async function refreshSession() {
  if (!refreshToken.value) throw new Error("缺少 refresh token")
  const refreshed = await apiRequest<TokenPair>("/users/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh: refreshToken.value }),
  })
  saveAuth(refreshed)
}

async function loadChatSessions() {
  if (!isAuthenticated.value) {
    chatSessions.value = []
    return
  }
  chatSessions.value = await listChatSessions(sessionOwnerId.value, accessToken.value)
}

async function loadChatSession(sessionId: string) {
  if (!isAuthenticated.value) return
  const session = await getChatSession(sessionId, accessToken.value)
  applySessionDetail(session)
  saveChatSessionId(session.id)
}

async function createAndOpenChatSession() {
  if (!isAuthenticated.value) return
  const session = await createChatSession(
    { user_id: sessionOwnerId.value },
    accessToken.value,
  )
  applySessionDetail(session)
  saveChatSessionId(session.id)
  await loadChatSessions()
}

async function ensureChatSession() {
  if (!isAuthenticated.value) return
  if (currentChatSessionId.value) {
    try {
      await loadChatSession(currentChatSessionId.value)
      return
    } catch {
      localStorage.removeItem("ragrservice.chatSessionId")
      currentChatSessionId.value = ""
    }
  }
  await createAndOpenChatSession()
}

async function submitAuth() {
  authBusy.value = true
  authNotice.value = ""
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
      )
      authNotice.value = "注册成功，可以切换到登录。"
      authMode.value = "login"
      loginForm.username = registerForm.username
      loginForm.password = registerForm.password
      return
    }

    const tokens = await apiRequest<TokenPair>(
      "/users/login",
      {
        method: "POST",
        body: JSON.stringify(loginForm),
      },
      undefined,
      8000,
    )
    saveAuth(tokens)
    authNotice.value = "登录成功。"
    replacePath("/home")

    void (async () => {
      try {
        await loadProfile()
        if (!accessToken.value || !userProfile.value?.username) return
        await loadChatSessions()
        const storedSessionId = localStorage.getItem("ragrservice.chatSessionId")
        if (storedSessionId) {
          try {
            await loadChatSession(storedSessionId)
            if (
              sessionOwnerId.value &&
              currentChatSession.value?.user_id !== sessionOwnerId.value
            ) {
              await createAndOpenChatSession()
            }
          } catch {
            localStorage.removeItem("ragrservice.chatSessionId")
            await ensureChatSession()
          }
        } else {
          await ensureChatSession()
        }
      } catch {
        if (!accessToken.value) clearAuth()
      }
    })()
  } catch (error) {
    authNotice.value = error instanceof Error ? error.message : "认证请求失败"
  } finally {
    authBusy.value = false
  }
}

async function submitProfile() {
  if (!accessToken.value) {
    profileNotice.value = "请先登录。"
    return
  }

  profileBusy.value = true
  profileNotice.value = ""
  try {
    const payload: ProfileUpdatePayload = {
      phone: profileForm.phone || null,
      bio: profileForm.bio || null,
      avatar: profileForm.avatar || null,
    }
    userProfile.value = await apiRequest<UserProfile>(
      "/users/me",
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
      accessToken.value,
    )
    profileNotice.value = "资料已更新。"
  } catch (error) {
    profileNotice.value = error instanceof Error ? error.message : "更新失败"
  } finally {
    profileBusy.value = false
  }
}

async function submitRetrieval() {
  if (!isAuthenticated.value) {
    chatNotice.value = "请先登录后再进行对话。"
    return
  }

  if (!retrievalForm.query.trim()) {
    chatNotice.value = "请输入一个问题。"
    return
  }

  retrievalBusy.value = true
  chatNotice.value = ""

  if (!currentChatSessionId.value) {
    await ensureChatSession()
  }

  const userMessageId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `user-${Date.now()}`
  const assistantMessageId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `assistant-${Date.now()}`
  const queryText = retrievalForm.query.trim()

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
  ]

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
          const idx = chatMessages.value.findIndex(
            (m) => m.id === assistantMessageId,
          )
          if (idx >= 0) {
            chatMessages.value[idx] = {
              ...chatMessages.value[idx],
              content: `${chatMessages.value[idx].content}${chunk}`,
            }
          }
        },
      },
    )
    if (!finalResult) throw new Error("流式回复未返回最终结果")
    retrievalResult.value = finalResult.retrieval
    applySessionDetail(finalResult.session)
    await loadChatSessions()
    chatNotice.value = finalResult.retrieval.cache_hit
      ? "本次回复命中了缓存。"
      : "本次回复已生成。"
  } catch (error) {
    chatNotice.value = error instanceof Error ? error.message : "检索失败"
  } finally {
    retrievalBusy.value = false
  }
}

function setMode(mode: AuthMode) {
  authMode.value = mode
  authNotice.value = ""
}

function signOut() {
  clearAuth()
  profileNotice.value = "已退出登录。"
  profileOpen.value = false
  chatSessions.value = []
  currentChatSession.value = null
  currentChatSessionId.value = ""
  chatMessages.value = []
  retrievalResult.value = null
  chatNotice.value = ""
  replacePath("/login")
}

function fillSampleQuery(query: string) {
  retrievalForm.query = query
}

async function selectChatSession(sessionId: string) {
  if (sessionId === currentChatSessionId.value) return
  await loadChatSession(sessionId)
}

async function removeChatSession(sessionId: string) {
  if (!isAuthenticated.value) return

  const ok = window.confirm("确定要删除这个对话吗？删除后无法恢复。")
  if (!ok) return

  await deleteChatSession(sessionId, accessToken.value)
  const wasCurrentSession = sessionId === currentChatSessionId.value
  chatSessions.value = chatSessions.value.filter(
    (s) => s.id !== sessionId,
  )

  if (wasCurrentSession) {
    localStorage.removeItem("ragrservice.chatSessionId")
    currentChatSession.value = null
    currentChatSessionId.value = ""
    chatMessages.value = []
    retrievalResult.value = null

    const nextSession = chatSessions.value[0]
    if (nextSession) {
      await loadChatSession(nextSession.id)
    } else {
      await createAndOpenChatSession()
    }
  }
}

function openProfile() {
  profileOpen.value = true
}

function closeProfile() {
  profileOpen.value = false
}

onMounted(async () => {
  window.addEventListener("popstate", handlePopState)

  const storedTokens = localStorage.getItem("ragrservice.tokens")
  if (storedTokens) {
    try {
      const parsed = JSON.parse(storedTokens) as TokenPair
      if (parsed.access && parsed.refresh) {
        saveAuth(parsed)
      }
    } catch {
      localStorage.removeItem("ragrservice.tokens")
    }
  }

  syncRouteForAuth()
  appReady.value = true

  try {
    void loadServiceOverview().catch(() => {
      serviceOverview.value = {
        service: "unavailable",
        django_base_url: "unknown",
        endpoints: [],
      }
    })

    if (accessToken.value) {
      await loadProfile(false)
      if (!accessToken.value || !userProfile.value?.username) {
        appReady.value = true
        return
      }
      await loadChatSessions()
      const storedSessionId = localStorage.getItem("ragrservice.chatSessionId")
      if (storedSessionId) {
        try {
          await loadChatSession(storedSessionId)
          if (
            sessionOwnerId.value &&
            currentChatSession.value?.user_id !== sessionOwnerId.value
          ) {
            await createAndOpenChatSession()
          }
        } catch {
          localStorage.removeItem("ragrservice.chatSessionId")
          await ensureChatSession()
        }
      } else {
        await ensureChatSession()
      }
    }
  } catch {
    if (!accessToken.value) clearAuth()
  }
})

onUnmounted(() => {
  window.removeEventListener("popstate", handlePopState)
})
</script>

<template>
  <!-- Boot loading state -->
  <div v-if="!appReady" class="boot-shell">
    <div class="boot-card">
      <div class="boot-card-inner">
        <span class="boot-mark">✦</span>
        <p class="boot-eyebrow">RagRsevice</p>
        <h1 class="boot-title">Studio</h1>
        <p class="boot-hint">正在恢复登录状态...</p>
      </div>
    </div>
  </div>

  <!-- Main app -->
  <div v-else class="app-shell">
    <!-- Auth gate -->
    <main v-if="!isAuthenticated" class="auth-gate">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-brand-mark">✦</span>
          <span class="auth-brand-text">RagRsevice Studio</span>
        </div>

        <h2 class="auth-heading">登录后才能和 AI 对话</h2>
        <p class="auth-desc">通过检索增强生成，获得更准确的回答</p>

        <div class="auth-tabs">
          <button
            :class="{ active: authMode === 'login' }"
            type="button"
            @click="setMode('login')"
          >登录</button>
          <button
            :class="{ active: authMode === 'register' }"
            type="button"
            @click="setMode('register')"
          >注册</button>
        </div>

        <form class="auth-form" @submit.prevent="submitAuth">
          <template v-if="authMode === 'register'">
            <label class="auth-field">
              <span class="auth-field-label">用户名</span>
              <input
                class="auth-input"
                v-model="registerForm.username"
                autocomplete="username"
                placeholder="alice"
              />
            </label>
            <label class="auth-field">
              <span class="auth-field-label">邮箱</span>
              <input
                class="auth-input"
                v-model="registerForm.email"
                autocomplete="email"
                placeholder="alice@example.com"
              />
            </label>
            <label class="auth-field">
              <span class="auth-field-label">密码</span>
              <input
                class="auth-input"
                v-model="registerForm.password"
                type="password"
                autocomplete="new-password"
                placeholder="至少 8 位"
              />
            </label>
          </template>

          <template v-else>
            <label class="auth-field">
              <span class="auth-field-label">用户名</span>
              <input
                class="auth-input"
                v-model="loginForm.username"
                autocomplete="username"
                placeholder="alice"
              />
            </label>
            <label class="auth-field">
              <span class="auth-field-label">密码</span>
              <input
                class="auth-input"
                v-model="loginForm.password"
                type="password"
                autocomplete="current-password"
                placeholder="请输入密码"
              />
            </label>
          </template>

          <button class="auth-submit" :disabled="authBusy" type="submit">
            {{ authBusy ? "处理中..." : authMode === "login" ? "登录" : "注册" }}
          </button>
          <p v-if="authNotice" class="auth-notice">{{ authNotice }}</p>
        </form>
      </div>
    </main>

    <!-- Authenticated workspace -->
    <div v-else class="workspace">
      <TopBar
        :username="currentUsername"
        :avatar-src="profileAvatarSrc"
        :is-authenticated="isAuthenticated"
        @open-profile="openProfile"
        @sign-out="signOut"
      />

      <div class="workspace-body">
        <div class="workspace-sidebar">
          <ChatHistory
            :sessions="chatSessions"
            :current-session-id="currentChatSessionId"
            @select-session="selectChatSession"
            @delete-session="removeChatSession"
            @create-session="createAndOpenChatSession"
          />
        </div>

        <div class="workspace-main">
          <ChatMain
            :messages="chatMessages"
            :query="retrievalForm.query"
            :top-k="retrievalForm.top_k"
            :candidate-k="retrievalForm.candidate_k"
            :retrieval-busy="retrievalBusy"
            :chat-notice="chatNotice"
            :current-title="currentSessionTitle"
            @update:query="retrievalForm.query = $event"
            @update:top-k="retrievalForm.top_k = $event"
            @update:candidate-k="retrievalForm.candidate_k = $event"
            @submit-query="submitRetrieval"
            @fill-sample="fillSampleQuery"
          />
        </div>
      </div>
    </div>

    <!-- Profile overlay -->
    <ProfilePanel
      :visible="profileOpen"
      :user-profile="userProfile"
      :profile-form="profileForm"
      :profile-busy="profileBusy"
      :profile-notice="profileNotice"
      @close="closeProfile"
      @save="submitProfile"
      @update:phone="profileForm.phone = $event"
      @update:bio="profileForm.bio = $event"
      @update:avatar="profileForm.avatar = $event"
    />
  </div>
</template>

<style scoped>
.boot-shell {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 1.6rem;
}

.boot-card {
  text-align: center;
}

.boot-card-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.4rem;
}

.boot-mark {
  font-size: 2rem;
  color: var(--accent);
  margin-bottom: 0.25rem;
}

.boot-eyebrow {
  font-size: 0.7rem;
  letter-spacing: 0.28em;
  text-transform: uppercase;
  color: var(--muted);
  margin: 0;
}

.boot-title {
  font-family: var(--font-display);
  font-size: 1.8rem;
  font-weight: 700;
  color: var(--text);
  margin: 0;
}

.boot-hint {
  font-size: 0.85rem;
  color: var(--muted);
  margin: 0;
  margin-top: 0.5rem;
}

/* Auth */
.auth-gate {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 1.6rem;
}

.auth-card {
  width: min(420px, 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.auth-brand {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.auth-brand-mark {
  font-size: 1.2rem;
  color: var(--accent);
}

.auth-brand-text {
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  color: var(--text-secondary);
}

.auth-heading {
  font-family: var(--font-display);
  font-size: 1.4rem;
  font-weight: 600;
  color: var(--text);
  margin: 0;
  text-align: center;
}

.auth-desc {
  font-size: 0.85rem;
  color: var(--muted);
  margin: 0;
  text-align: center;
}

.auth-tabs {
  display: flex;
  gap: 0.35rem;
  padding: 0.25rem;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid var(--line);
  margin-top: 1rem;
}

.auth-tabs button {
  padding: 0.45rem 1.2rem;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-body);
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.auth-tabs button.active {
  background: var(--accent-dim);
  color: var(--accent);
}

.auth-form {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

.auth-field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.auth-field-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-secondary);
  letter-spacing: 0.03em;
}

.auth-input {
  width: 100%;
  padding: 0.7rem 0.85rem;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.25);
  color: var(--text);
  font-family: var(--font-body);
  font-size: 0.9rem;
  outline: none;
  transition: border-color 0.2s ease;
}

.auth-input:focus {
  border-color: var(--accent);
}

.auth-submit {
  width: 100%;
  padding: 0.7rem;
  border-radius: 10px;
  border: none;
  background: var(--accent);
  color: #0b0d14;
  font-family: var(--font-body);
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  margin-top: 0.25rem;
  transition: opacity 0.2s ease;
}

.auth-submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.auth-notice {
  font-size: 0.78rem;
  color: var(--muted);
  text-align: center;
  margin: 0;
}

/* Workspace layout */
.workspace {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  padding: 0 1rem;
}

.workspace-body {
  display: flex;
  gap: 1rem;
  flex: 1;
  min-height: 0;
}

.workspace-sidebar {
  width: 240px;
  flex-shrink: 0;
  padding: 0.75rem;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: var(--panel);
  max-height: calc(100vh - 100px);
  overflow-y: auto;
}

.workspace-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 0.75rem;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: var(--panel);
}

@media (max-width: 768px) {
  .workspace-body {
    flex-direction: column;
  }

  .workspace-sidebar {
    width: 100%;
    max-height: 200px;
  }
}
</style>
