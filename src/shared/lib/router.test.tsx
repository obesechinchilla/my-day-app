import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { BackLink, matchRoute, navigate, usePath } from './router'

function Page() {
  return (
    <>
      <p>{usePath()}</p>
      <BackLink to="/lista">Voltar</BackLink>
    </>
  )
}
const at = (path: string) => waitFor(() => expect(screen.getByText(path)).toBeInTheDocument())
const back = () => userEvent.click(screen.getByRole('link', { name: 'Voltar' }))

it('goes back when the previous screen is the one above, so the phone does not return here', async () => {
  render(<Page />)
  navigate('/lista')
  await at('/lista')
  const entries = window.history.length
  navigate('/lista/nova')
  await at('/lista/nova')
  await back()
  await at('/lista')
  // One entry ahead, reachable only with "forward".
  expect(window.history.length).toBe(entries + 1)
  window.history.back()
  await at('/')
})

it('opens the screen above when it was not the previous one, also after a replaced screen', async () => {
  render(<Page />)
  navigate('/hoje')
  await at('/hoje')
  navigate('/lista/1')
  await at('/lista/1')
  navigate('/lista/2', { replace: true })
  await at('/lista/2')
  await back()
  await at('/lista')
  window.history.back()
  await at('/lista/2')
  window.history.back()
  await at('/hoje')
})

it('does not leave the app from the first screen, nor the same screen twice after saving', async () => {
  render(<Page />)
  navigate('/hoje')
  await at('/hoje')
  navigate('/lista')
  await at('/lista')
  navigate('/lista/1')
  await at('/lista/1')
  navigate('/lista/1/editar')
  await at('/lista/1/editar')
  // Saved: back to the item, then to the list, then out of it.
  navigate('/lista/1', { replace: true })
  await at('/lista/1')
  await back()
  await at('/lista')
  window.history.back()
  await at('/hoje')
})

it('goes back once for two quick taps', async () => {
  const goesBack = vi.spyOn(window.history, 'back')
  render(<Page />)
  navigate('/hoje')
  await at('/hoje')
  navigate('/lista')
  await at('/lista')
  navigate('/lista/1')
  await at('/lista/1')
  navigate('/lista', { replace: true })
  navigate('/lista', { replace: true })
  expect(goesBack).toHaveBeenCalledOnce()
  await at('/lista')
  navigate('/hoje', { replace: true })
  expect(goesBack).toHaveBeenCalledTimes(2)
  await at('/hoje')
})

it('does not break on an address that is not valid', () => {
  expect(matchRoute('/notas/%E0%A4%A', '/notas')).toEqual(['%E0%A4%A'])
  expect(matchRoute('/notas/a%20b', '/notas')).toEqual(['a b'])
})
