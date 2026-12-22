import { useState } from 'react'
import { Button, showToast } from '@/shared/ui'
import { findUpdate } from './updates'

declare const __BUILT_AT__: string

const builtAt = new Date(__BUILT_AT__).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function UpdateSection() {
  const [looking, setLooking] = useState(false)

  async function look() {
    setLooking(true)
    try {
      if (await findUpdate()) return window.location.reload()
      showToast('Você já tem a versão mais recente')
    } catch {
      showToast('Não foi possível procurar agora. Veja se há internet.')
    }
    setLooking(false)
  }

  return (
    <section aria-labelledby="version-title" className="bg-surface rounded-card p-4">
      <h2 id="version-title" className="text-lg font-bold">
        Versão do app
      </h2>
      <p className="text-muted mt-1">De {builtAt}. O app se atualiza sozinho quando há internet.</p>
      <Button variant="secondary" className="mt-3" disabled={looking} onClick={look}>
        {looking ? 'Procurando…' : 'Procurar atualização'}
      </Button>
    </section>
  )
}
