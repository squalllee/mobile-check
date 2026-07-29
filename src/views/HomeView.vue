<script setup>
import { ref, computed, watch, onMounted } from 'vue'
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
const employeeUnitNo = ref('')
const employeeLookupError = ref('')
const EMPLOYEE_ID_RE = /^(110|111)\d{3}$/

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

// 盤點單位下拉只顯示與該員工所屬單位前 3 碼相同的單位（例如 L12 車輛廠員工只能選 L12 開頭的單位）
const filteredUnits = computed(() => {
  if (!employeeUnitNo.value) return []
  const prefix = employeeUnitNo.value.slice(0, 3)
  return units.value.filter((u) => u.slice(0, 3) === prefix)
})

async function lookupEmployeeUnit(id) {
  employeeUnitNo.value = ''
  employeeLookupError.value = ''
  if (!EMPLOYEE_ID_RE.test(id)) return
  const { data, error: fetchError } = await supabase
    .from('employees')
    .select('unitno')
    .eq('keyno', id)
    .maybeSingle()
  if (fetchError) {
    employeeLookupError.value = `查詢員工單位失敗：${fetchError.message}`
    return
  }
  if (!data) {
    employeeLookupError.value = '查無此員工編號'
    return
  }
  employeeUnitNo.value = data.unitno
}

watch(checkNo, (newCheckNo) => {
  loadUnits(newCheckNo)
})

watch(employeeId, (newId) => {
  lookupEmployeeUnit(newId.trim())
})

watch([filteredUnits, employeeUnitNo], () => {
  if (!filteredUnits.value.includes(unit.value)) {
    unit.value = ''
  }
})

onMounted(async () => {
  if (employeeId.value) {
    lookupEmployeeUnit(employeeId.value.trim())
  }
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

async function startCheck() {
  error.value = ''
  const id = employeeId.value.trim()
  if (!EMPLOYEE_ID_RE.test(id)) {
    error.value = '員工編號格式錯誤：需為 6 碼數字，且前三碼須為 110 或 111'
    return
  }
  if (!employeeUnitNo.value) {
    error.value = employeeLookupError.value || '查無此員工編號'
    return
  }
  if (!checkNo.value || !unit.value) {
    error.value = '請選擇盤點單號與盤點單位'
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
      <p v-if="employeeUnitNo" class="hint">所屬單位：{{ unitLabel(employeeUnitNo) }}</p>
      <p v-else-if="employeeLookupError" class="error">{{ employeeLookupError }}</p>

      <label class="field">
        盤點單號
        <select v-model="checkNo">
          <option value="" disabled>請選擇盤點單號</option>
          <option v-for="h in headers" :key="h.check_no" :value="h.check_no">
            {{ h.name || h.check_no }}
          </option>
        </select>
      </label>

      <label v-if="employeeUnitNo" class="field">
        盤點單位
        <select v-model="unit" :disabled="!checkNo">
          <option value="" disabled>請選擇盤點單位</option>
          <option v-for="u in filteredUnits" :key="u" :value="u">{{ unitLabel(u) }}</option>
        </select>
      </label>

      <p v-if="!headers.length" class="hint">目前沒有可選的盤點單，請先在管理端建立盤點底稿</p>
      <p v-else-if="employeeUnitNo && checkNo && !filteredUnits.length" class="hint">
        這張底稿目前沒有符合您所屬單位的需求單位資料
      </p>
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
