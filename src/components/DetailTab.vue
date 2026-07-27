<script setup>
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()

function isDone(item) {
  return Boolean(item.checker && item.check_date)
}
</script>

<template>
  <div>
    <p class="hint">共 {{ session.details.length }} 筆，已盤點 {{ session.checkedCount }} 筆</p>

    <p v-if="!session.details.length" class="hint">此單位在這張盤點單中沒有符合的明細</p>

    <div class="list">
      <div v-for="item in session.details" :key="item.tool_code" class="card row">
        <div class="row-main">
          <div class="row-title">{{ item.name }}</div>
          <div class="hint">{{ item.tool_code }} · {{ item.spec }}</div>
          <div class="hint">{{ session.unitLabel(item.requesting_unit) }}</div>
        </div>
        <span class="badge" :class="isDone(item) ? 'done' : 'pending'">
          {{ isDone(item) ? '已盤點' : '未盤點' }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.row-title {
  font-weight: 600;
  margin-bottom: 4px;
}
</style>
