import { useRef, useState } from 'react'
import { Button, CloseIcon, ImageIcon } from '@/shared/ui'
import type { OpenImage } from './images'

interface ImageFieldProps {
  images: OpenImage[]
  onAdd: (files: File[]) => Promise<void>
  onRemove: (id: string) => void
}

/** Button that opens the photos of the phone, and the images already there. */
export function ImageField({ images, onAdd, onRemove }: ImageFieldProps) {
  const input = useRef<HTMLInputElement>(null)
  const [adding, setAdding] = useState(false)
  async function add(files: File[]) {
    setAdding(true)
    await onAdd(files)
    setAdding(false)
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Escolher imagens"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          // So the same picture can be chosen again.
          e.target.value = ''
          if (files.length) void add(files)
        }}
      />
      <Button variant="secondary" icon={ImageIcon} disabled={adding} onClick={() => input.current?.click()}>
        {adding ? 'Adicionando' : 'Imagem'}
      </Button>
      {images.length > 0 && (
        <ul aria-label="Imagens" className="flex flex-wrap gap-2">
          {images.map(({ id, src }, i) => (
            <li key={id} className="relative">
              <img src={src} alt={`Imagem ${i + 1}`} className="bg-surface size-20 rounded-xl object-cover" />
              <button type="button" aria-label={`Remover imagem ${i + 1}`} className="absolute top-0 right-0 grid size-11 place-items-start justify-items-end p-1" onClick={() => onRemove(id)}>
                <span className="bg-ink text-canvas grid size-6 place-items-center rounded-full">
                  <CloseIcon size={14} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
