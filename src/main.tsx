import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { ErrorBoundary } from './app/ErrorBoundary'
import { keepUpdated } from './app/updates'
import { watchFailedWrites } from './shared/db'
import { showToast, ToastHost } from './shared/ui'
import './index.css'

// Asks the browser not to clear the data when the device runs low on space.
void navigator.storage?.persist?.().catch(() => false)

keepUpdated()
watchFailedWrites(() => showToast('Não foi possível salvar. Tente de novo.'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <ToastHost />
  </StrictMode>,
)
