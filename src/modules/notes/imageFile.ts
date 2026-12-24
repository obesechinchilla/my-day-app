/** Enough to read a page in a photo, and about 300 KB each. */
const MAX_SIDE = 1600
const QUALITY = 0.8

/** The picture made smaller, as text. Fails when the browser cannot open it. */
export async function readImage(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    const context = canvas.getContext('2d')
    if (!context || !canvas.width || !canvas.height) throw new Error('Image without a size')
    // JPEG has no transparency: without this it would become black.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', QUALITY)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Without waiting for anything: the share sheet only opens right after the tap. */
export function toFile(src: string, name: string): File {
  const [head = '', data = ''] = src.split(',')
  return new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type: /^data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg' })
}
