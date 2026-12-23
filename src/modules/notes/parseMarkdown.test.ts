import { expect, it } from 'vitest'
import { parseBlocks, parseInline, plainText, toggleTask } from './parseMarkdown'

it('reads a list right after a line of text, with its levels', () => {
  expect(parseBlocks('Notas:\n- um\n    - dois\n- [x] três\n\n2. quatro')).toEqual([
    { type: 'paragraph', text: 'Notas:' },
    {
      type: 'list',
      items: [
        { depth: 0, number: null, checked: null, text: 'um', line: 1 },
        { depth: 1, number: null, checked: null, text: 'dois', line: 2 },
        { depth: 0, number: null, checked: true, text: 'três', line: 3 },
        { depth: 0, number: '2', checked: null, text: 'quatro', line: 5 },
      ],
    },
  ])
})

it('reads headings, quotes, code and rules, and leaves the rest as typed', () => {
  expect(parseBlocks('# Um #\n#tag\nlinha\n\n> a\n> b\n\n---\n```js\n# x\n\ny\n```\nfim')).toEqual([
    { type: 'heading', level: 1, text: 'Um' },
    { type: 'paragraph', text: '#tag\nlinha' },
    { type: 'quote', text: 'a\nb' },
    { type: 'rule' },
    { type: 'code', text: '# x\n\ny' },
    { type: 'paragraph', text: 'fim' },
  ])
  expect(parseBlocks('```\nsem fim')).toEqual([{ type: 'code', text: 'sem fim' }])
})

it('reads emphasis, but not inside words or loose marks', () => {
  expect(parseInline('a **b *c***')).toMatchObject([{ text: 'a ' }, { type: 'strong' }])
  expect(parseInline('nome_do_arquivo 3 * 4 * 5 \\*x\\*')).toEqual([{ type: 'text', text: 'nome_do_arquivo 3 * 4 * 5 *x*' }])
  expect(parseInline('`**x**`')).toEqual([{ type: 'code', text: '**x**' }])
})

it('only makes links of safe addresses', () => {
  expect(parseInline('[x](javascript:alert)')).toEqual([{ type: 'text', text: '[x](javascript:alert)' }])
  expect(parseInline('veja https://a.com/b_c_d.')).toEqual([
    { type: 'text', text: 'veja ' },
    { type: 'link', href: 'https://a.com/b_c_d', children: [{ type: 'text', text: 'https://a.com/b_c_d' }] },
    { type: 'text', text: '.' },
  ])
})

it('keeps a parenthesis that belongs to the address', () => {
  const href = (text: string) => parseInline(text).flatMap((p) => (p.type === 'link' ? p.href : []))
  expect(href('https://a.com/x_(y)')).toEqual(['https://a.com/x_(y)'])
  expect(href('(veja https://a.com/x_(y)).')).toEqual(['https://a.com/x_(y)'])
  expect(href('(https://a.com/x)')).toEqual(['https://a.com/x'])
})

it('shows code of three backticks in one line', () => {
  expect(plainText('```wifi 1234```\ndepois')).toContain('wifi 1234')
  expect(parseBlocks('```js\nx\n```')).toEqual([{ type: 'code', text: 'x' }])
})

it('takes the marks away for lists', () => {
  expect(plainText('## Compras\n- [ ] **leite**\n- [ovos](https://a.com)\n1. [[Pão|pão]]')).toBe('Compras\nleite\novos\n1. pão')
})

it('checks and unchecks a task', () => {
  const text = 'a\n  - [ ] b [ ] c'
  expect(toggleTask(text, 1)).toBe('a\n  - [x] b [ ] c')
  expect(toggleTask(toggleTask(text, 1), 1)).toBe(text)
})
