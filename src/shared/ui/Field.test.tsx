import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { TextField } from './Field'

function Fields() {
  const [number, setNumber] = useState('4')
  const [text, setText] = useState('Pão')
  return (
    <>
      <TextField label="Porções" inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} />
      <TextField label="Busca" type="search" value={text} onChange={(e) => setText(e.target.value)} />
    </>
  )
}

it('replaces a number, adds to a text, and leaves a search on Enter', async () => {
  const user = userEvent.setup()
  render(<Fields />)
  await user.click(screen.getByLabelText('Porções'))
  await user.keyboard('5')
  expect(screen.getByLabelText('Porções')).toHaveValue('5')
  await user.click(screen.getByLabelText('Busca'))
  await user.keyboard(' doce{Enter}')
  expect(screen.getByLabelText('Busca')).toHaveValue('Pão doce')
  expect(document.body).toHaveFocus()
})
