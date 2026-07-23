<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'
import { supabase } from '@/lib/supabase'

const router = useRouter()
const session = useSessionStore()

const employeeId = ref(session.employeeId)
const unit = ref(session.unit)
const checkNo = ref(session.checkNo)
const headers = ref([])
const loading = ref(false)
const error = ref('')

onMounted(async () => {
  const { data, error: fetchError } = await supabase
    .from('inventory_check_header')
    .select('check_no, name, created_at')
    .order('created_at', { ascending: false })
  if (fetchError) {
    error.value = `讀取盤點單清單失敗：${fetchError.message}`
    return
  }
  headers.value = data || []
  if (!checkNo.value && headers.value.length) {
    checkNo.value = headers.value[0].check_no
  }
})

async function startCheck() {
  error.value = ''
  if (!employeeId.value.trim() || !unit.value.trim() || !checkNo.value) {
    error.value = '請填寫員工編號、盤點單位，並選擇盤點單號'
    return
  }
  loading.value = true
  try {
    await session.startSession({
      employeeId: employeeId.value.trim(),
      unit: unit.value.trim(),
      checkNo: checkNo.value,
    })
    router.push({ name: 'check' })
  } catch (err) {
    error.value = `查詢明細失敗：${err.message}`
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="home">
    <div class="card">
      <h1>工具盤點</h1>
      <p class="hint">請輸入員工編號與盤點單位，並選擇要盤點的底稿</p>

      <label class="field">
        員工編號
        <input v-model="employeeId" type="text" placeholder="例如：A001" />
      </label>

      <label class="field">
        盤點單位
        <input v-model="unit" type="text" placeholder="例如：電子廠" />
      </label>

      <label class="field">
        盤點單號
        <select v-model="checkNo">
          <option value="" disabled>請選擇盤點單號</option>
          <option v-for="h in headers" :key="h.check_no" :value="h.check_no">
            {{ h.name || h.check_no }}
          </option>
        </select>
      </label>

      <p v-if="!headers.length" class="hint">目前沒有可選的盤點單，請先在管理端建立盤點底稿</p>
      <p v-if="error" class="error">{{ error }}</p>

      <button type="button" :disabled="loading" @click="startCheck">
        {{ loading ? '查詢中…' : '開始盤點' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.home {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.card {
  width: 100%;
  max-width: 400px;
}

h1 {
  margin: 0 0 4px;
  font-size: 22px;
}

button {
  width: 100%;
  margin-top: 8px;
}
</style>
