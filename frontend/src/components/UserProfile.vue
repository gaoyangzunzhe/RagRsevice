<script setup lang="ts">
import type { UserProfile, ProfileUpdatePayload } from "../lib/api"

const props = defineProps<{
  visible: boolean
  userProfile: UserProfile | null
  profileForm: ProfileUpdatePayload
  profileBusy: boolean
  profileNotice: string
}>()

const emit = defineEmits<{
  close: []
  save: []
  "update:phone": [value: string]
  "update:bio": [value: string]
  "update:avatar": [value: string]
}>()

function handleOverlayClick(e: MouseEvent) {
  if ((e.target as HTMLElement).classList.contains("overlay")) {
    emit("close")
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="overlay" @click="handleOverlayClick">
      <div class="profile-panel">
        <div class="profile-panel-header">
          <h2 class="profile-panel-title">用户中心</h2>
          <button class="close-btn" type="button" @click="emit('close')">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div class="profile-avatar-section">
          <div class="profile-avatar-wrap">
            <img
              v-if="userProfile?.avatar"
              :src="userProfile.avatar"
              class="profile-avatar-img"
              alt="头像"
            />
            <div v-else class="profile-avatar-placeholder">
              {{ userProfile?.username?.charAt(0)?.toUpperCase() || "?" }}
            </div>
          </div>
          <div class="profile-name">{{ userProfile?.username || "用户" }}</div>
          <div class="profile-email">{{ userProfile?.email || "" }}</div>
        </div>

        <form class="profile-form" @submit.prevent="emit('save')">
          <label class="profile-field">
            <span class="field-label">手机号</span>
            <input
              class="field-input"
              :value="profileForm.phone ?? ''"
              @input="emit('update:phone', ($event.target as HTMLInputElement).value)"
              placeholder="未设置"
            />
          </label>
          <label class="profile-field">
            <span class="field-label">头像链接</span>
            <input
              class="field-input"
              :value="profileForm.avatar ?? ''"
              @input="emit('update:avatar', ($event.target as HTMLInputElement).value)"
              placeholder="输入图片 URL"
            />
          </label>
          <label class="profile-field">
            <span class="field-label">个人简介</span>
            <textarea
              class="field-textarea"
              :value="profileForm.bio ?? ''"
              @input="emit('update:bio', ($event.target as HTMLTextAreaElement).value)"
              rows="3"
              placeholder="写一点关于自己的介绍"
            ></textarea>
          </label>

          <div class="profile-actions">
            <button class="save-btn" type="submit" :disabled="profileBusy">
              {{ profileBusy ? "保存中..." : "保存资料" }}
            </button>
            <button class="cancel-btn" type="button" @click="emit('close')">取消</button>
          </div>

          <p v-if="profileNotice" class="profile-notice">{{ profileNotice }}</p>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(4px);
  display: flex;
  justify-content: flex-end;
  animation: overlay-in 0.2s ease-out;
}

@keyframes overlay-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.profile-panel {
  width: min(400px, 100vw);
  height: 100%;
  background: var(--bg-surface);
  border-left: 1px solid var(--line);
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  overflow-y: auto;
  animation: panel-in 0.25s ease-out;
  box-shadow: -20px 0 60px rgba(0, 0, 0, 0.3);
}

@keyframes panel-in {
  from { transform: translateX(100%); }
  to { transform: translateX(0); }
}

.profile-panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.profile-panel-title {
  font-family: var(--font-display);
  font-size: 1.2rem;
  font-weight: 600;
  color: var(--text);
  margin: 0;
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  display: grid;
  place-items: center;
  transition: color 0.2s ease, background 0.2s ease;
}

.close-btn:hover {
  color: var(--text);
  background: rgba(255, 255, 255, 0.05);
}

.profile-avatar-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem 0;
}

.profile-avatar-wrap {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid var(--accent);
  box-shadow: 0 0 30px rgba(212, 167, 106, 0.15);
}

.profile-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.profile-avatar-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  font-family: var(--font-display);
  font-size: 1.8rem;
  font-weight: 700;
  color: var(--accent);
  background: var(--accent-dim);
}

.profile-name {
  font-family: var(--font-display);
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--text);
}

.profile-email {
  font-size: 0.8rem;
  color: var(--muted);
}

.profile-form {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.profile-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.field-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-secondary);
  letter-spacing: 0.03em;
}

.field-input,
.field-textarea {
  width: 100%;
  padding: 0.65rem 0.75rem;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.2);
  color: var(--text);
  font-family: var(--font-body);
  font-size: 0.85rem;
  outline: none;
  transition: border-color 0.2s ease;
  resize: vertical;
}

.field-input:focus,
.field-textarea:focus {
  border-color: var(--accent);
}

.profile-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.save-btn {
  flex: 1;
  padding: 0.65rem;
  border-radius: 10px;
  border: none;
  background: var(--accent);
  color: #0b0d14;
  font-family: var(--font-body);
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.2s ease;
}

.save-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.cancel-btn {
  padding: 0.65rem 1rem;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--muted);
  font-family: var(--font-body);
  font-size: 0.85rem;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease;
}

.cancel-btn:hover {
  color: var(--text);
  border-color: var(--line-active);
}

.profile-notice {
  font-size: 0.75rem;
  color: var(--muted);
  margin: 0;
  text-align: center;
}
</style>
