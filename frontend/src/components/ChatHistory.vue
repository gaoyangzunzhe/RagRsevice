<script setup lang="ts">
import type { ChatSessionSummary } from "../lib/api"

defineProps<{
  sessions: ChatSessionSummary[]
  currentSessionId: string
}>()

const emit = defineEmits<{
  selectSession: [id: string]
  deleteSession: [id: string]
  createSession: []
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
</script>

<template>
  <aside class="history">
    <div class="history-header">
      <h2 class="history-title">对话</h2>
      <button class="new-chat-btn" type="button" @click="emit('createSession')" title="新建对话">
        <span class="new-chat-icon">+</span>
      </button>
    </div>

    <div class="history-list" v-if="sessions.length > 0">
      <button
        v-for="session in sessions"
        :key="session.id"
        class="history-item"
        :class="{ active: session.id === currentSessionId }"
        @click="emit('selectSession', session.id)"
      >
        <div class="history-item-main">
          <span class="history-item-title">{{ session.title || "新对话" }}</span>
          <span class="history-item-meta">{{ session.message_count }} 条 · {{ formatTime(session.updated_at) }}</span>
        </div>
        <button
          class="history-item-delete"
          type="button"
          title="删除"
          @click.stop="emit('deleteSession', session.id)"
        >
          ×
        </button>
      </button>
    </div>

    <div v-else class="history-empty">
      <p>暂无对话记录</p>
    </div>
  </aside>
</template>

<style scoped>
.history {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.history-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 0.25rem;
}

.history-title {
  font-family: var(--font-display);
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin: 0;
  letter-spacing: 0.02em;
}

.new-chat-btn {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--accent-dim);
  color: var(--accent);
  font-size: 1.1rem;
  cursor: pointer;
  display: grid;
  place-items: center;
  transition: background 0.2s ease, border-color 0.2s ease;
  line-height: 1;
}

.new-chat-btn:hover {
  background: rgba(212, 167, 106, 0.2);
  border-color: var(--accent);
}

.new-chat-icon {
  display: block;
  margin-top: -1px;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  overflow-y: auto;
  max-height: calc(100vh - 160px);
}

.history-item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.5rem;
  width: 100%;
  padding: 0.7rem 0.75rem;
  border-radius: 12px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  text-align: left;
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
  font-family: var(--font-body);
}

.history-item:hover {
  background: rgba(255, 255, 255, 0.03);
  border-color: var(--line);
  transform: translateX(2px);
}

.history-item.active {
  background: var(--accent-dim);
  border-color: rgba(212, 167, 106, 0.2);
}

.history-item-main {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
  flex: 1;
}

.history-item-title {
  font-size: 0.85rem;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.history-item-meta {
  font-size: 0.7rem;
  color: var(--muted);
}

.history-item-delete {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 0.9rem;
  cursor: pointer;
  display: grid;
  place-items: center;
  opacity: 0;
  transition: opacity 0.2s ease, color 0.2s ease, background 0.2s ease;
  line-height: 1;
  padding: 0;
}

.history-item:hover .history-item-delete {
  opacity: 1;
}

.history-item-delete:hover {
  color: var(--danger);
  background: rgba(232, 106, 122, 0.1);
}

.history-empty {
  padding: 1.5rem 0.75rem;
  text-align: center;
  color: var(--muted);
  font-size: 0.8rem;
}

.history-empty p {
  margin: 0;
}
</style>
