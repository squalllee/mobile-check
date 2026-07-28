import { defineStore } from 'pinia'
import { supabase } from '@/lib/supabase'
import { compressImage } from '@/lib/imageCompress'

const STORAGE_KEY = 'inventory-check-session'

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export const useSessionStore = defineStore('session', {
  state: () => {
    const persisted = loadPersisted()
    return {
      employeeId: persisted?.employeeId || '',
      unit: persisted?.unit || '',
      checkNo: persisted?.checkNo || '',
      checkName: persisted?.checkName || '',
      details: persisted?.details || [],
      unitNameByCode: persisted?.unitNameByCode || {},
    }
  },

  getters: {
    isActive: (state) => Boolean(state.checkNo),
    checkedCount: (state) => state.details.filter((d) => d.checker && d.check_date).length,
    unitLabel: (state) => (code) => state.unitNameByCode[code] || code,
  },

  actions: {
    persist() {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          employeeId: this.employeeId,
          unit: this.unit,
          checkNo: this.checkNo,
          checkName: this.checkName,
          details: this.details,
          unitNameByCode: this.unitNameByCode,
        }),
      )
    },

    async startSession({ employeeId, unit, checkNo, checkName }) {
      const [{ data, error }, { data: unitRows, error: unitError }] = await Promise.all([
        supabase
          .from('inventory_check_detail')
          .select('*')
          .eq('check_no', checkNo)
          .eq('requesting_unit', unit),
        supabase.from('units').select('unitno, unitname'),
      ])

      if (error) throw error

      this.employeeId = employeeId
      this.unit = unit
      this.checkNo = checkNo
      this.checkName = checkName || checkNo
      this.details = data || []
      if (!unitError && unitRows) {
        this.unitNameByCode = Object.fromEntries(unitRows.map((u) => [u.unitno, u.unitname]))
      }
      this.persist()
    },

    findByToolCode(toolCode) {
      return this.details.find((d) => d.tool_code === toolCode)
    },

    async confirmCheck(toolCode, photoFiles) {
      const item = this.findByToolCode(toolCode)
      if (!item) throw new Error('查無相符資料')
      if (!photoFiles || !photoFiles.length) throw new Error('請至少拍攝一張照片')

      const folder = this.checkNo
      const prefix = `${toolCode}_`

      // 同一張底稿同一個工具重複盤點時，先清掉先前上傳的照片（含舊版單張命名），
      // 避免張數變少時，Storage 裡留下對不到 DB 紀錄的孤兒檔案。
      const { data: existingFiles } = await supabase.storage.from('inventory-photos').list(folder)
      const staleFiles = (existingFiles || [])
        .filter((f) => f.name.startsWith(prefix) || f.name === `${toolCode}.jpg`)
        .map((f) => `${folder}/${f.name}`)
      if (staleFiles.length) {
        await supabase.storage.from('inventory-photos').remove(staleFiles)
      }

      // 同一個工具重複盤點時，若每次都上傳到同一個檔名，CDN 可能會忽略 query string
      // 快取到刪除前的舊檔案，導致剛拍的照片還沒生效前先看到上一次的舊照片。
      // 用時間戳記讓每次上傳的實際路徑都不同，從根本避免快取命中舊檔案。
      const uploadStamp = Date.now()
      const photoUrls = []
      for (let i = 0; i < photoFiles.length; i++) {
        const file = await compressImage(photoFiles[i])
        const path = `${folder}/${prefix}${i + 1}_${uploadStamp}.jpg`
        const { error: uploadError } = await supabase.storage
          .from('inventory-photos')
          .upload(path, file, { contentType: file.type || 'image/jpeg' })
        if (uploadError) throw uploadError
        const { data: publicUrlData } = supabase.storage.from('inventory-photos').getPublicUrl(path)
        photoUrls.push(publicUrlData.publicUrl)
      }

      const patch = {
        checker: this.employeeId,
        check_date: new Date().toISOString().slice(0, 10),
        check_qty: 1,
        photo_url: JSON.stringify(photoUrls),
      }

      const { error: updateError } = await supabase
        .from('inventory_check_detail')
        .update(patch)
        .eq('check_no', this.checkNo)
        .eq('tool_code', toolCode)
      if (updateError) throw updateError

      Object.assign(item, patch)
      this.persist()
      return item
    },

    endSession() {
      this.employeeId = ''
      this.unit = ''
      this.checkNo = ''
      this.checkName = ''
      this.details = []
      this.unitNameByCode = {}
      localStorage.removeItem(STORAGE_KEY)
    },
  },
})
