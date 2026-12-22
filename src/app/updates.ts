import { replacedData } from './replacedData'

const CHECK_EVERY_MS = 60 * 60 * 1000
const INSTALL_TIMEOUT_MS = 30_000

/** A newer version took over after this page was loaded. */
let ready = false

/** Something is being typed, a panel is open or an undo is on offer (`data-keep-page`): a reload would lose it. */
const isBusy = () =>
  // The data from before an import only exists in this page.
  replacedData.get().length > 0 || document.querySelector('dialog[open], [data-keep-page]') !== null || document.activeElement?.matches('input, textarea, select') === true

/**
 * An app on the iPhone's Home Screen can stay in memory for days without loading the page again.
 * This looks for a new version whenever it comes back, and changes to it while the app is out of sight.
 */
export function keepUpdated(container = navigator.serviceWorker as ServiceWorkerContainer | undefined, reload = () => window.location.reload()) {
  if (!container) return
  let checkedAt = Date.now()
  ready = false
  // Without a controller this is the first visit: what is open is already the latest.
  let hadController = container.controller !== null
  container.addEventListener('controllerchange', () => {
    ready = hadController
    hadController = true
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (ready && !isBusy()) reload()
    } else if (Date.now() - checkedAt > CHECK_EVERY_MS) {
      checkedAt = Date.now()
      // Offline: tries again next time.
      void container.getRegistration().then((r) => r?.update()).catch(() => {})
    }
  })
}

/** Asked by the user. True when there is a new version, ready for a reload; throws when it can't look. */
export async function findUpdate(container = navigator.serviceWorker as ServiceWorkerContainer | undefined): Promise<boolean> {
  if (ready) return true
  const registration = await container?.getRegistration()
  if (!container || !registration) throw new Error('No service worker')
  await registration.update()
  if (!registration.installing && !registration.waiting) return ready
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The new version took too long')), INSTALL_TIMEOUT_MS)
    container.addEventListener('controllerchange', () => {
      clearTimeout(timer)
      resolve()
    }, { once: true })
  })
  return true
}
