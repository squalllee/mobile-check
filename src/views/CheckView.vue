<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'
import ScanTab from '@/components/ScanTab.vue'
import DetailTab from '@/components/DetailTab.vue'

const router = useRouter()
const session = useSessionStore()
const activeTab = ref('scan')

function endSession() {
  if (!confirm('確定要結束這次盤點嗎？')) return
  session.endSession()
  router.push({ name: 'home' })
}
</script>

<template>
  <div class="check-page">
    <header class="topbar">
      <div class="topbar-info">
        <strong>{{ session.checkNo }}</strong>
        <span class="hint">{{ session.employeeId }} · {{ session.unit }}</span>
      </div>
      <button type="button" class="secondary" @click="endSession">結束盤點</button>
    </header>

    <main class="tab-content">
      <ScanTab v-if="activeTab === 'scan'" />
      <DetailTab v-else />
    </main>

    <nav class="tab-bar">
      <button
        type="button"
        :class="{ active: activeTab === 'scan' }"
        @click="activeTab = 'scan'"
      >
        盤點作業
      </button>
      <button
        type="button"
        :class="{ active: activeTab === 'detail' }"
        @click="activeTab = 'detail'"
      >
        盤點明細（{{ session.checkedCount }}/{{ session.details.length }}）
      </button>
    </nav>
  </div>
</template>

<style scoped>
.check-page {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: #fff;
  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.06);
}

.topbar-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 14px;
}

.topbar button.secondary {
  padding: 8px 12px;
  font-size: 13px;
}

.tab-content {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  padding-bottom: 80px;
}

.tab-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  background: #fff;
  box-shadow: 0 -1px 6px rgba(0, 0, 0, 0.08);
}

.tab-bar button {
  flex: 1;
  border-radius: 0;
  background: transparent;
  color: #666;
  padding: 14px 8px;
  font-size: 14px;
}

.tab-bar button.active {
  color: #2f6fed;
  font-weight: 700;
  border-top: 3px solid #2f6fed;
}
</style>
