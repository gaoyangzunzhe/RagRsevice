<script setup lang="ts">
defineProps<{
  username: string
  avatarSrc: string
  isAuthenticated: boolean
}>()

const emit = defineEmits<{
  openProfile: []
  signOut: []
}>()
</script>

<template>
  <header class="topbar">
    <div class="topbar-brand">
      <span class="brand-mark">✦</span>
      <div class="brand-text">
        <span class="brand-eyebrow">RagRsevice</span>
        <h1 class="brand-title">Studio</h1>
      </div>
    </div>

    <div class="topbar-end">
      <div v-if="isAuthenticated" class="topbar-user">
        <button class="avatar-button" type="button" @click="emit('openProfile')" title="用户中心">
          <img class="avatar-img" :src="avatarSrc" alt="用户头像" />
        </button>
        <button class="signout-link" type="button" @click="emit('signOut')">退出</button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--line);
  margin-bottom: 1rem;
}

.topbar-brand {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.brand-mark {
  font-size: 1.4rem;
  color: var(--accent);
  line-height: 1;
}

.brand-text {
  display: flex;
  flex-direction: column;
  gap: 0.05rem;
}

.brand-eyebrow {
  font-size: 0.65rem;
  font-weight: 500;
  letter-spacing: 0.28em;
  text-transform: uppercase;
  color: var(--muted);
  line-height: 1;
}

.brand-title {
  font-family: var(--font-display);
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--text);
  margin: 0;
  line-height: 1.1;
  letter-spacing: -0.02em;
}

.topbar-end {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.topbar-user {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.avatar-button {
  display: block;
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  border-radius: 50%;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  line-height: 0;
}

.avatar-button:hover {
  transform: scale(1.06);
  box-shadow: 0 0 0 3px var(--accent-dim), 0 0 30px rgba(212, 167, 106, 0.15);
}

.avatar-img {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--line-active);
}

.signout-link {
  background: none;
  border: none;
  color: var(--muted);
  font-size: 0.78rem;
  font-family: var(--font-body);
  cursor: pointer;
  padding: 0.25rem 0.5rem;
  border-radius: 6px;
  transition: color 0.2s ease, background 0.2s ease;
}

.signout-link:hover {
  color: var(--danger);
  background: rgba(232, 106, 122, 0.08);
}
</style>
