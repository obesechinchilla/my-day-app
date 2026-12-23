import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { getSetting, LAST_BACKUP_KEY } from '@/shared/db'
import { ToastHost } from '@/shared/ui'
import { BackupButton } from './BackupButton'

const last = () => getSetting<string | null>(LAST_BACKUP_KEY, null)
const failure = (name: string) => new DOMException('', name)

/** The app opened from the iPhone's Home Screen. */
function installed(share: (data: ShareData) => Promise<void>) {
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { standalone: true, canShare: () => true, share }))
}
afterEach(() => vi.unstubAllGlobals())

const tap = () => userEvent.click(screen.getByRole('button', { name: 'Guardar cópia' }))
const show = () => render(<><BackupButton /><ToastHost /></>)

it('shares the file on the installed iPhone app and records it', async () => {
  const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {})
  installed(share)
  show()
  await tap()
  expect(await screen.findByText('Cópia guardada')).toBeInTheDocument()
  const [file] = share.mock.calls[0]![0].files!
  expect(file!.name).toMatch(/^meu-dia-\d{4}-\d\d-\d\d\.json$/)
  expect(await last()).toBeTruthy()
})

it('records nothing when it is cancelled or fails', async () => {
  const share = vi.fn().mockRejectedValueOnce(failure('AbortError')).mockRejectedValueOnce(failure('DataError'))
  installed(share)
  show()
  await tap()
  await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
  expect(screen.queryByText(/cópia\./)).not.toBeInTheDocument()
  await tap()
  expect(await screen.findByText(/Não foi possível/)).toBeInTheDocument()
  expect(await last()).toBeNull()
})

it('asks for a new tap when the first took too long, with the same file', async () => {
  const share = vi.fn().mockRejectedValueOnce(failure('NotAllowedError')).mockResolvedValueOnce(undefined)
  installed(share)
  show()
  await tap()
  expect(await screen.findByText(/Toque de novo/)).toBeInTheDocument()
  expect(await last()).toBeNull()
  await tap()
  expect(await screen.findByText('Cópia guardada')).toBeInTheDocument()
  expect(share.mock.calls[1]![0].files[0]).toBe(share.mock.calls[0]![0].files[0])
})

it('downloads elsewhere', async () => {
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  show()
  await tap()
  expect(await screen.findByText('Cópia guardada')).toBeInTheDocument()
  expect(click).toHaveBeenCalledOnce()
  expect(await last()).toBeTruthy()
})

it('makes a new file when the second tap comes much later', async () => {
  const share = vi.fn().mockRejectedValueOnce(failure('NotAllowedError')).mockResolvedValueOnce(undefined)
  installed(share)
  show()
  await tap()
  await screen.findByText(/Toque de novo/)
  const now = Date.now()
  const later = vi.spyOn(Date, 'now').mockReturnValue(now + 60_000)
  await tap()
  await waitFor(() => expect(share).toHaveBeenCalledTimes(2))
  later.mockRestore()
  expect(share.mock.calls[1]![0].files[0]).not.toBe(share.mock.calls[0]![0].files[0])
})
