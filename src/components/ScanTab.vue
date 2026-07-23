<script setup>
import { ref } from 'vue'
import { QrcodeStream } from 'vue-qrcode-reader'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()

const manualCode = ref('')
const scanning = ref(true)
const matched = ref(null)
const alreadyDone = ref(false)
const notFoundCode = ref('')
const cameraError = ref('')
const photoFile = ref(null)
const photoPreview = ref('')
const confirming = ref(false)
const confirmError = ref('')
const successMessage = ref('')

function lookup(toolCode) {
  successMessage.value = ''
  confirmError.value = ''
  notFoundCode.value = ''
  const item = session.findByToolCode(toolCode)
  if (!item) {
    notFoundCode.value = toolCode
    matched.value = null
    return
  }
  matched.value = item
  alreadyDone.value = Boolean(item.checker && item.check_date)
  scanning.value = false
}

function onDetect(detectedCodes) {
  if (!detectedCodes.length || matched.value) return
  lookup(detectedCodes[0].rawValue)
}

function onCameraError(err) {
  cameraError.value = `相機無法使用：${err.name || err.message || err}`
}

function submitManualCode() {
  const code = manualCode.value.trim()
  if (!code) return
  lookup(code)
}

function onPhotoChange(event) {
  const file = event.target.files[0]
  if (!file) return
  photoFile.value = file
  photoPreview.value = URL.createObjectURL(file)
}

async function confirmCheck() {
  if (!matched.value || !photoFile.value) return
  confirming.value = true
  confirmError.value = ''
  try {
    await session.confirmCheck(matched.value.tool_code, photoFile.value)
    successMessage.value = `已確認盤點：${matched.value.name}（${matched.value.tool_code}）`
    resetScan()
  } catch (err) {
    confirmError.value = `確認盤點失敗：${err.message}`
  } finally {
    confirming.value = false
  }
}

function resetScan() {
  matched.value = null
  alreadyDone.value = false
  manualCode.value = ''
  photoFile.value = null
  photoPreview.value = ''
  scanning.value = true
}

function cancelMatch() {
  matched.value = null
  photoFile.value = null
  photoPreview.value = ''
  scanning.value = true
}
</script>

<template>
  <div>
    <p v-if="successMessage" class="success">{{ successMessage }}</p>

    <div v-if="!matched" class="card scan-card">
      <div v-if="scanning" class="camera-wrap">
        <qrcode-stream :formats="['qr_code']" @detect="onDetect" @error="onCameraError" />
      </div>
      <p v-if="cameraError" class="error">{{ cameraError }}</p>
      <p v-if="notFoundCode" class="error">查無相符資料：{{ notFoundCode }}</p>

      <div class="manual-input">
        <p class="hint">相機無法使用時，可手動輸入工具編號</p>
        <input v-model="manualCode" type="text" placeholder="工具編號" @keyup.enter="submitManualCode" />
        <button type="button" class="secondary" @click="submitManualCode">查詢</button>
      </div>
    </div>

    <div v-else class="card">
      <p v-if="alreadyDone" class="hint warn">
        此工具已於 {{ matched.check_date }} 由 {{ matched.checker }} 完成盤點，再次確認會覆蓋原紀錄。
      </p>

      <dl class="detail-info">
        <dt>品名</dt>
        <dd>{{ matched.name }}</dd>
        <dt>工具編號</dt>
        <dd>{{ matched.tool_code }}</dd>
        <dt>規格</dt>
        <dd>{{ matched.spec }}</dd>
        <dt>需求單位</dt>
        <dd>{{ matched.requesting_unit }}</dd>
        <dt>單位</dt>
        <dd>{{ matched.unit }}</dd>
      </dl>

      <label class="field">
        拍照確認
        <input type="file" accept="image/*" capture="environment" @change="onPhotoChange" />
      </label>
      <p class="hint">照片需涵蓋工具儀器標籤</p>

      <img v-if="photoPreview" :src="photoPreview" class="preview" alt="拍照預覽" />

      <p v-if="confirmError" class="error">{{ confirmError }}</p>

      <div class="actions">
        <button type="button" class="secondary" @click="cancelMatch">取消</button>
        <button type="button" :disabled="!photoFile || confirming" @click="confirmCheck">
          {{ confirming ? '上傳中…' : '確認盤點' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.scan-card {
  padding: 16px;
}

.camera-wrap {
  width: 100%;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: 8px;
  background: #000;
}

.manual-input {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.manual-input input {
  padding: 12px;
  border: 1px solid #ccc;
  border-radius: 8px;
}

.success {
  background: #e6f6ea;
  color: #1e8a4c;
  padding: 10px 14px;
  border-radius: 8px;
  margin-bottom: 12px;
  font-size: 14px;
}

.hint.warn {
  color: #b8860b;
}

.detail-info {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  margin: 0 0 16px;
  font-size: 14px;
}

.detail-info dt {
  color: #888;
}

.detail-info dd {
  margin: 0;
  font-weight: 600;
}

.preview {
  width: 100%;
  max-height: 240px;
  object-fit: cover;
  border-radius: 8px;
  margin-bottom: 12px;
}

.actions {
  display: flex;
  gap: 10px;
}

.actions button {
  flex: 1;
}
</style>
