<script setup>
import { ref, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'
import { supabase } from '@/lib/supabase'

const router = useRouter()
const session = useSessionStore()

const employeeId = ref(session.employeeId)
const unit = ref(session.unit)
const checkNo = ref(session.checkNo)
const headers = ref([])
const units = ref([])
const unitNameByCode = ref({})
const loading = ref(false)
const error = ref('')

async function loadUnits(newCheckNo) {
  units.value = []
  if (!newCheckNo) return
  const { data, error: fetchError } = await supabase
    .from('inventory_check_detail')
    .select('requesting_unit')
    .eq('check_no', newCheckNo)
  if (fetchError) {
    error.value = `讀取單位清單失敗：${fetchError.message}`
    return
  }
  const distinct = [...new Set((data || []).map((d) => d.requesting_unit).filter(Boolean))]
  distinct.sort((a, b) => a.localeCompare(b, 'zh-Hant'))
  units.value = distinct
  if (!units.value.includes(unit.value)) {
    unit.value = ''
  }
}

function unitLabel(code) {
  return unitNameByCode.value[code] || code
}

watch(checkNo, (newCheckNo) => {
  loadUnits(newCheckNo)
})

onMounted(async () => {
  const [{ data, error: fetchError }, { data: unitRows, error: unitError }] = await Promise.all([
    supabase
      .from('inventory_check_header')
      .select('check_no, name, created_at')
      .order('created_at', { ascending: false }),
    supabase.from('units').select('unitno, unitname'),
  ])
  if (fetchError) {
    error.value = `讀取盤點單清單失敗：${fetchError.message}`
    return
  }
  if (!unitError && unitRows) {
    unitNameByCode.value = Object.fromEntries(unitRows.map((u) => [u.unitno, u.unitname]))
  }
  headers.value = data || []
  if (!checkNo.value && headers.value.length) {
    checkNo.value = headers.value[0].check_no
  } else if (checkNo.value) {
    await loadUnits(checkNo.value)
  }
})

const EMPLOYEE_ID_RE = /^(110|111)\d{3}$/

async function startCheck() {
  error.value = ''
  const id = employeeId.value.trim()
  if (!id || !unit.value || !checkNo.value) {
    error.value = '請填寫員工編號、盤點單號，並選擇盤點單位'
    return
  }
  if (!EMPLOYEE_ID_RE.test(id)) {
    error.value = '員工編號格式錯誤：需為 6 碼數字，且前三碼須為 110 或 111'
    return
  }
  loading.value = true
  try {
    const selectedHeader = headers.value.find((h) => h.check_no === checkNo.value)
    await session.startSession({
      employeeId: employeeId.value.trim(),
      unit: unit.value,
      checkNo: checkNo.value,
      checkName: selectedHeader?.name,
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
      <p class="hint">請輸入員工編號，並選擇要盤點的底稿與單位</p>

      <label class="field">
        員工編號
        <input
          v-model="employeeId"
          type="text"
          inputmode="numeric"
          maxlength="6"
          placeholder="111888"
        />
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

      <label class="field">
        盤點單位
        <select v-model="unit" :disabled="!checkNo">
          <option value="" disabled>請選擇盤點單位</option>
          <option v-for="u in units" :key="u" :value="u">{{ unitLabel(u) }}</option>
        </select>
      </label>

      <p v-if="!headers.length" class="hint">目前沒有可選的盤點單，請先在管理端建立盤點底稿</p>
      <p v-else-if="checkNo && !units.length" class="hint">這張底稿目前沒有任何需求單位資料</p>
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
