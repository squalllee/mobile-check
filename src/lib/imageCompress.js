// 手機拍照後的照片壓縮：把檔案壓到 maxBytes 以下再回傳，供上傳前呼叫。
// 作法：先降 JPEG 品質，品質降到下限後改縮小尺寸，直到符合大小或嘗試次數用盡。
export async function compressImage(file, maxBytes = 500 * 1024) {
  if (!file.type?.startsWith('image/') || file.size <= maxBytes) return file

  const imageBitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')

  let quality = 0.85
  let scale = 1
  let blob = null

  for (let attempt = 0; attempt < 10; attempt++) {
    canvas.width = Math.max(1, Math.round(imageBitmap.width * scale))
    canvas.height = Math.max(1, Math.round(imageBitmap.height * scale))
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(imageBitmap, 0, 0, canvas.width, canvas.height)

    blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob || blob.size <= maxBytes) break

    if (quality > 0.4) {
      quality -= 0.15
    } else {
      scale *= 0.75
    }
  }

  imageBitmap.close?.()
  if (!blob) return file
  return new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' })
}
