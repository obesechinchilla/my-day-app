import { showToast } from '@/shared/ui'
import { readImage } from './imageFile'

/** Adds each image in order. One that fails is told and does not stop the others. */
export async function addFiles(files: File[], add: (src: string) => Promise<void>) {
  for (const file of files) {
    const src = await readImage(file).catch(() => null)
    if (!src) {
      showToast('Não deu para abrir esta imagem.')
      continue
    }
    try {
      await add(src)
    } catch {
      showToast('Não deu para guardar a imagem. O aparelho pode estar sem espaço.')
    }
  }
}

export const imagesIn = (data: DataTransfer) => [...data.files].filter((file) => file.type.startsWith('image/'))
