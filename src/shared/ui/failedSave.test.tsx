import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { showFailedSave } from './failedSave'
import { Sheet } from './Sheet'
import { ToastHost } from './toast'

it('says that a save failed inside the open panel, until the next try', () => {
  render(
    <>
      <Sheet title="Água" onClose={() => {}}>
        <form aria-label="Água" onSubmit={(e) => e.preventDefault()} />
      </Sheet>
      <ToastHost />
    </>,
  )
  act(() => showFailedSave())
  expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível salvar')
  fireEvent.submit(screen.getByRole('form', { name: 'Água' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('uses a toast when there is no panel', () => {
  render(<ToastHost />)
  act(() => showFailedSave())
  expect(screen.getByText(/Não foi possível salvar/)).toBeInTheDocument()
})
