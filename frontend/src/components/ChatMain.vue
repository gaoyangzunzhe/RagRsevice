<script setup lang="ts">
import type { ChatMessage } from "../lib/api"

const props = defineProps<{
  messages: ChatMessage[]
  query: string
  topK: number
  candidateK: number
  retrievalBusy: boolean
  chatNotice: string
  currentTitle: string
}>()

const emit = defineEmits<{
  "update:query": [value: string]
  "update:topK": [value: number]
  "update:candidateK": [value: number]
  submitQuery: []
  fillSample: [query: string]
}>()

function formatTime(value?: string) {
  if (!value) return ""
  return new Date(value).toLocaleString("zh-CN", {
    hour12: false,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(".message-list")
    if (el) el.scrollTop = el.scrollHeight
  })
}
</script>

<template>
  <section class="chat">
    <div class="chat-panel">
      <div class="message-list" ref="messageListEl">
        <div v-if="messages.length === 0" class="message-empty">
          <div class="empty-icon">✦</div>
          <p class="empty-heading">开始对话</p>
          <p class="empty-hint">输入一个问题，AI 将结合检索内容为你解答</p>
          <button class="sample-btn" type="button" @click="emit('fillSample', '这个系统是怎么工作的？')">
            试试示例问题
          </button>
        </div>

        <div
          v-for="msg in messages"
          :key="msg.id"
          class="message-row"
          :class="msg.role"
        >
          <div class="message-role-label">{{ msg.role === "user" ? "你" : "AI" }}</div>
          <div class="message-bubble">
            <p class="message-content">{{ msg.content || "..." }}</p>
            <span v-if="msg.createdAt" class="message-time">{{ formatTime(msg.createdAt) }}</span>
          </div>
        </div>
      </div>

      <form class="chat-composer" @submit.prevent="emit('submitQuery')">
        <div class="composer-field">
          <textarea
            class="composer-input"
            :value="query"
            @input="emit('update:query', ($event.target as HTMLTextAreaElement).value)"
            rows="1"
            placeholder="输入你的问题..."
            @keydown.enter.exact.prevent="emit('submitQuery')"
          ></textarea>
          <button
            class="send-btn"
            type="submit"
            :disabled="retrievalBusy || !query.trim()"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
          </button>
        </div>

        <div class="composer-footer">
          <div class="composer-params">
            <label class="param-label">
              <span>top_k</span>
              <input
                class="param-input"
                type="number"
                :value="topK"
                @input="emit('update:topK', Number(($event.target as HTMLInputElement).value))"
                min="1"
                max="10"
              />
            </label>
            <label class="param-label">
              <span>candidate_k</span>
              <input
                class="param-input"
                type="number"
                :value="candidateK"
                @input="emit('update:candidateK', Number(($event.target as HTMLInputElement).value))"
                min="1"
                max="50"
              />
            </label>
          </div>
          <span class="composer-notice" :class="{ busy: retrievalBusy }">
            {{ retrievalBusy ? "生成中..." : chatNotice || "就绪" }}
          </span>
        </div>
      </form>
    </div>
  </section>
</template>

<style scoped>
.chat {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
}

.chat-panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  height: 100%;
  min-height: 0;
}

.message-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.25rem;
  min-height: 0;
  max-height: calc(100vh - 270px);
  scroll-behavior: smooth;
}

.message-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 3rem 1rem;
  text-align: center;
}

.empty-icon {
  font-size: 2rem;
  color: var(--accent);
  opacity: 0.5;
}

.empty-heading {
  font-family: var(--font-display);
  font-size: 1.2rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin: 0;
}

.empty-hint {
  font-size: 0.85rem;
  color: var(--muted);
  margin: 0;
  max-width: 28ch;
}

.sample-btn {
  margin-top: 0.5rem;
  padding: 0.5rem 1rem;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--accent-dim);
  color: var(--accent);
  font-size: 0.8rem;
  font-family: var(--font-body);
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.sample-btn:hover {
  background: rgba(212, 167, 106, 0.2);
  border-color: rgba(212, 167, 106, 0.3);
}

.message-row {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  max-width: 82%;
  animation: message-in 0.25s ease-out;
}

@keyframes message-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.message-row.user {
  align-self: flex-end;
}

.message-row.assistant {
  align-self: flex-start;
}

.message-role-label {
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: var(--muted);
  padding-left: 0.15rem;
}

.message-row.assistant .message-role-label {
  color: var(--accent-cyan);
}

.message-bubble {
  padding: 0.8rem 1rem;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: var(--panel);
  transition: border-color 0.2s ease;
}

.message-row.user .message-bubble {
  background: var(--accent-dim);
  border-color: rgba(212, 167, 106, 0.18);
}

.message-row.assistant .message-bubble {
  border-color: rgba(106, 212, 212, 0.12);
  background: rgba(14, 18, 30, 0.75);
}

.message-content {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.6;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}

.message-time {
  display: block;
  font-size: 0.65rem;
  color: var(--muted);
  margin-top: 0.4rem;
  opacity: 0.6;
}

.chat-composer {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: var(--panel);
}

.composer-field {
  display: flex;
  gap: 0.5rem;
  align-items: flex-end;
}

.composer-input {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--text);
  font-family: var(--font-body);
  font-size: 0.9rem;
  padding: 0.35rem 0.25rem;
  resize: none;
  outline: none;
  min-height: 1.5em;
  max-height: 120px;
  line-height: 1.5;
}

.composer-input::placeholder {
  color: var(--muted);
  opacity: 0.6;
}

.send-btn {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: none;
  background: var(--accent);
  color: #0b0d14;
  cursor: pointer;
  display: grid;
  place-items: center;
  transition: opacity 0.2s ease, transform 0.15s ease;
}

.send-btn:hover:not(:disabled) {
  transform: scale(1.05);
}

.send-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.composer-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.composer-params {
  display: flex;
  gap: 0.75rem;
}

.param-label {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.param-label span {
  font-size: 0.7rem;
  color: var(--muted);
  letter-spacing: 0.03em;
}

.param-input {
  width: 48px;
  padding: 0.2rem 0.35rem;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.2);
  color: var(--text);
  font-size: 0.78rem;
  font-family: var(--font-body);
  text-align: center;
  outline: none;
}

.param-input:focus {
  border-color: var(--accent);
}

.composer-notice {
  font-size: 0.7rem;
  color: var(--muted);
}

.composer-notice.busy {
  color: var(--accent);
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
</style>
