<script setup>
import { ref } from 'vue'
import { QrcodeStream } from 'vue-qrcode-reader'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()

const scanning = ref(true)
const matched = ref(null)
const alreadyDone = ref(false)
const notFoundCode = ref('')
const cameraError = ref('')
const photos = ref([]) // { file, previewUrl }
const confirming = ref(false)
const confirmError = ref('')
const successMessage = ref('')
const previewIndex = ref(null) // 目前放大檢視/旋轉中的照片索引，null 表示未開啟
const rotating = ref(false)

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

function onPhotoChange(event) {
  const files = Array.from(event.target.files || [])
  for (const file of files) {
    photos.value.push({ file, previewUrl: URL.createObjectURL(file) })
  }
  // 清空 input 值，讓使用者可以連續多次觸發拍照/選取
  event.target.value = ''
}

function removePhoto(index) {
  const [removed] = photos.value.splice(index, 1)
  if (removed) URL.revokeObjectURL(removed.previewUrl)
  if (previewIndex.value === index) {
    previewIndex.value = null
  } else if (previewIndex.value !== null && previewIndex.value > index) {
    previewIndex.value -= 1
  }
}

function openPreview(index) {
  previewIndex.value = index
}

function closePreview() {
  previewIndex.value = null
}

// 把圖片重繪到 canvas 上旋轉指定角度，回傳新的 File（實際改變照片內容，不是只有畫面上轉一下）
function rotateImageFile(file, angleDeg) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const swap = angleDeg % 180 !== 0
      const canvas = document.createElement('canvas')
      canvas.width = swap ? img.height : img.width
      canvas.height = swap ? img.width : img.height
      const ctx = canvas.getContext('2d')
      ctx.translate(canvas.width / 2, canvas.height / 2)
      ctx.rotate((angleDeg * Math.PI) / 180)
      ctx.drawImage(img, -img.width / 2, -img.height / 2)
      URL.revokeObjectURL(img.src)
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('旋轉失敗'))
          resolve(new File([blob], file.name, { type: file.type || 'image/jpeg' }))
        },
        file.type || 'image/jpeg',
        0.92,
      )
    }
    img.onerror = () => reject(new Error('圖片讀取失敗'))
    img.src = URL.createObjectURL(file)
  })
}

async function rotatePreview(angleDeg) {
  if (previewIndex.value === null || rotating.value) return
  rotating.value = true
  try {
    const photo = photos.value[previewIndex.value]
    const rotatedFile = await rotateImageFile(photo.file, angleDeg)
    URL.revokeObjectURL(photo.previewUrl)
    photos.value[previewIndex.value] = {
      file: rotatedFile,
      previewUrl: URL.createObjectURL(rotatedFile),
    }
  } catch (err) {
    confirmError.value = `旋轉失敗：${err.message}`
  } finally {
    rotating.value = false
  }
}

function clearPhotos() {
  for (const p of photos.value) URL.revokeObjectURL(p.previewUrl)
  photos.value = []
  previewIndex.value = null
}

async function confirmCheck() {
  if (!matched.value || !photos.value.length) return
  confirming.value = true
  confirmError.value = ''
  try {
    await session.confirmCheck(
      matched.value.tool_code,
      photos.value.map((p) => p.file),
    )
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
  clearPhotos()
  scanning.value = true
}

function cancelMatch() {
  matched.value = null
  clearPhotos()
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
        <dt>廠牌</dt>
        <dd>{{ matched.brand }}</dd>
        <dt>規格</dt>
        <dd>{{ matched.spec }}</dd>
        <dt>需求單位</dt>
        <dd>{{ session.unitLabel(matched.requesting_unit) }}</dd>
        <dt>單位</dt>
        <dd>{{ matched.unit }}</dd>
      </dl>

      <label class="field">
        拍照確認
        <input type="file" accept="image/*" capture="environment" multiple @change="onPhotoChange" />
      </label>
      <p class="photo-hint">照片需涵蓋工具儀器標籤，可拍攝多張</p>

      <div v-if="photos.length" class="photo-thumbs">
        <div v-for="(p, i) in photos" :key="p.previewUrl" class="thumb">
          <img :src="p.previewUrl" alt="拍照預覽" @click="openPreview(i)" />
          <button type="button" class="thumb-remove" aria-label="移除照片" @click="removePhoto(i)">×</button>
        </div>
      </div>

      <p v-if="confirmError" class="error">{{ confirmError }}</p>

      <div class="actions">
        <button type="button" class="secondary" @click="cancelMatch">取消</button>
        <button type="button" :disabled="!photos.length || confirming" @click="confirmCheck">
          {{ confirming ? '上傳中…' : '確認盤點' }}
        </button>
      </div>

      <div v-if="previewIndex !== null" class="photo-preview-overlay" @click.self="closePreview">
        <div class="photo-preview-box">
          <img :src="photos[previewIndex].previewUrl" alt="照片放大檢視" />
          <div class="photo-preview-actions">
            <button type="button" :disabled="rotating" @click="rotatePreview(-90)">⟲ 向左旋轉</button>
            <button type="button" :disabled="rotating" @click="rotatePreview(90)">⟳ 向右旋轉</button>
            <button type="button" class="secondary" @click="closePreview">關閉</button>
          </div>
        </div>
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

.photo-hint {
  font-size: 16px;
  font-weight: 700;
  color: #d33;
  margin: 8px 0 12px;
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

.photo-thumbs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 12px;
}

.thumb {
  position: relative;
  aspect-ratio: 1 / 1;
  border-radius: 8px;
  overflow: hidden;
  background: #eee;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  cursor: pointer;
}

.photo-preview-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}

.photo-preview-box {
  width: 100%;
  max-width: 480px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.photo-preview-box img {
  max-width: 100%;
  max-height: 70vh;
  object-fit: contain;
  border-radius: 8px;
  background: #111;
}

.photo-preview-actions {
  display: flex;
  gap: 10px;
  width: 100%;
}

.photo-preview-actions button {
  flex: 1;
}

.thumb-remove {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 22px;
  height: 22px;
  line-height: 1;
  border: none;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  font-size: 16px;
  cursor: pointer;
}

.actions {
  display: flex;
  gap: 10px;
}

.actions button {
  flex: 1;
}
</style>
