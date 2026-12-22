import { createStore } from '@/shared/lib/store'
import { showToast } from './toast'

export const FAILED_SAVE = 'Não foi possível salvar. Tente de novo.'

/** Shown by the open panel, which would cover a toast. */
export const failedInSheet = createStore(false)

/** Says that something was not saved, where it can be seen. */
export function showFailedSave() {
  if (document.querySelector('dialog[open]')) failedInSheet.set(true)
  else showToast(FAILED_SAVE)
}
