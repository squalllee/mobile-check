import { defineStore } from 'pinia'
import { supabase } from '@/lib/supabase'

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
      details: persisted?.details || [],
    }
  },

  getters: {
    isActive: (state) => Boolean(state.checkNo),
    checkedCount: (state) => state.details.filter((d) => d.checker && d.check_date).length,
  },

  actions: {
    persist() {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          employeeId: this.employeeId,
          unit: this.unit,
          checkNo: this.checkNo,
          details: this.details,
        }),
      )
    },

    async startSession({ employeeId, unit, checkNo }) {
      const { data, error } = await supabase
        .from('inventory_check_detail')
        .select('*')
        .eq('check_no', checkNo)
        .ilike('requesting_unit', `%${unit}%`)

      if (error) throw error

      this.employeeId = employeeId
      this.unit = unit
      this.checkNo = checkNo
      this.details = data || []
      this.persist()
    },

    findByToolCode(toolCode) {
      return this.details.find((d) => d.tool_code === toolCode)
    },

    async confirmCheck(toolCode, photoFile) {
      const item = this.findByToolCode(toolCode)
      if (!item) throw new Error('查無相符資料')

      const path = `${this.checkNo}/${toolCode}-${Date.now()}.jpg`
      const { error: uploadError } = await supabase.storage
        .from('inventory-photos')
        .upload(path, photoFile, { contentType: photoFile.type || 'image/jpeg' })
      if (uploadError) throw uploadError

      const { data: publicUrlData } = supabase.storage.from('inventory-photos').getPublicUrl(path)
      const photoUrl = publicUrlData.publicUrl

      const patch = {
        checker: this.employeeId,
        check_date: new Date().toISOString().slice(0, 10),
        check_qty: 1,
        photo_url: photoUrl,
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
      this.details = []
      localStorage.removeItem(STORAGE_KEY)
    },
  },
})
