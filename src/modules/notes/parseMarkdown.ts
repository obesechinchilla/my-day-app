/* Small Markdown reader with what Obsidian notes use most. Anything else stays as it was typed. */

export type Inline =
  | { type: 'text' | 'code'; text: string }
  | { type: 'strong' | 'em' | 'del' | 'mark'; children: Inline[] }
  | { type: 'link'; href: string; children: Inline[] }
  | { type: 'image'; id: string; caption: string }

export interface ListItem {
  depth: number
  /** Number of an ordered item. */
  number: string | null
  /** Null when it is not a task. */
  checked: boolean | null
  text: string
  /** Line in the text, to check the task. */
  line: number
}

export type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph' | 'quote' | 'code'; text: string }
  | { type: 'list'; items: ListItem[] }
  | { type: 'rule' }

const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/
/** With another backtick on the same line, it is code inside the text. */
const FENCE = /^\s*(`{3,}(?=[^`]*$)|~{3,})/
const QUOTE = /^ {0,3}>\s?(.*)$/
const ITEM = /^(\s*)(?:[-*+]|(\d{1,9})[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/
const TASK = /^(\s*(?:[-*+]|\d{1,9}[.)])\s+\[)([ xX])(\]\s)/

const indentOf = (space: string) => space.replace(/\t/g, '    ').length

/** Without the full stop after it. A parenthesis at the end belongs to the address only when it was opened there. */
function trimAddress(address: string): string {
  let extra = address.split(')').length - address.split('(').length
  let end = address.length
  for (; end > 0; end--) {
    const last = address[end - 1]!
    if (last === ')' ? extra-- <= 0 : !'.,;:!?\'"*'.includes(last)) break
  }
  return address.slice(0, end)
}

export function parseBlocks(markdown: string): Block[] {
  const lines = markdown.split(/\r?\n/)
  const blocks: Block[] = []
  /** Indents of the items above the current one, for its depth. */
  let indents: number[] = []
  let isAfterBlank = true

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const last = isAfterBlank ? undefined : blocks.at(-1)
    isAfterBlank = !line.trim()
    if (isAfterBlank) continue

    const fence = FENCE.exec(line)?.[1]
    if (fence) {
      const start = i + 1
      do i++
      while (i < lines.length && !lines[i]!.trim().startsWith(fence))
      blocks.push({ type: 'code', text: lines.slice(start, i).join('\n') })
      isAfterBlank = true
      continue
    }
    const heading = HEADING.exec(line)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1]!.length, text: heading[2]! })
      continue
    }
    if (RULE.test(line)) {
      blocks.push({ type: 'rule' })
      continue
    }
    const quote = QUOTE.exec(line)
    if (quote) {
      if (last?.type === 'quote') last.text += `\n${quote[1]}`
      else blocks.push({ type: 'quote', text: quote[1]! })
      continue
    }
    const item = ITEM.exec(line)
    if (item) {
      // A blank line between items does not end the list.
      const previous = blocks.at(-1)
      const list = previous?.type === 'list' ? previous : undefined
      if (!list) indents = []
      const indent = indentOf(item[1]!)
      indents = [...indents.filter((other) => other < indent), indent]
      const next: ListItem = {
        depth: indents.length - 1,
        number: item[2] ?? null,
        checked: item[3] === undefined ? null : item[3] !== ' ',
        text: item[4]!,
        line: i,
      }
      if (list) list.items.push(next)
      else blocks.push({ type: 'list', items: [next] })
      continue
    }
    if (last?.type === 'paragraph') last.text += `\n${line}`
    else if (last?.type === 'list' && /^\s/.test(line)) last.items.at(-1)!.text += `\n${line.trim()}`
    else blocks.push({ type: 'paragraph', text: line })
  }
  return blocks
}

const INLINE = new RegExp(
  [
    /\\([\\`*_~=#[\]()>+.!-])/, // 1: escaped
    /(`+)(.+?)\2/, // 2, 3: code
    /\*\*(\S(?:.*?\S)?)\*\*(?!\*)/, // 4: strong
    /__(\S(?:.*?\S)?)__/, // 5: strong
    /~~(.+?)~~/, // 6
    /==(\S(?:.*?\S)?)==/, // 7
    /\*(\S(?:.*?\S)?)\*/, // 8: em
    /_(\S(?:.*?\S)?)_/, // 9: em
    /\[\[([^\]]+)\]\]/, // 10: link to another Obsidian note
    /\[([^\]]+)\]\(([^()\s]+(?:\([^()\s]*\)[^()\s]*)*)\)/, // 11, 12
    /(https?:\/\/[^\s<>]+)/, // 13
    /!\[([^\]\n]*)\]\(imagem:([\w-]+)\)/, // 14, 15: image kept in the app
  ]
    .map((r) => r.source)
    .join('|'),
  'g',
)
const SAFE_LINK = /^(https?:|mailto:|tel:|obsidian:)/i
const isWord = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}_]/u.test(char)

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = []
  const addText = (value: string) => {
    const last = parts.at(-1)
    if (!value) return
    if (last?.type === 'text') last.text += value
    else parts.push({ type: 'text', text: value })
  }
  const pattern = new RegExp(INLINE)
  let from = 0
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
    const end = m.index + m[0].length
    const underlined = m[5] ?? m[9]
    // "nome_do_arquivo" is not emphasis.
    if (underlined !== undefined && (isWord(text[m.index - 1]) || isWord(text[end]))) {
      addText(text.slice(from, m.index + 1))
      from = pattern.lastIndex = m.index + 1
      continue
    }
    addText(text.slice(from, m.index))
    from = end
    const strong = m[4] ?? m[5]
    const em = m[8] ?? m[9]
    if (m[1] !== undefined) addText(m[1])
    else if (m[15] !== undefined) parts.push({ type: 'image', id: m[15], caption: m[14]!.trim() })
    else if (m[3] !== undefined) parts.push({ type: 'code', text: m[3] })
    else if (strong !== undefined) parts.push({ type: 'strong', children: parseInline(strong) })
    else if (m[6] !== undefined) parts.push({ type: 'del', children: parseInline(m[6]) })
    else if (m[7] !== undefined) parts.push({ type: 'mark', children: parseInline(m[7]) })
    else if (em !== undefined) parts.push({ type: 'em', children: parseInline(em) })
    else if (m[10] !== undefined) addText(m[10].split('|').at(-1)!)
    else if (m[12] !== undefined) {
      if (SAFE_LINK.test(m[12])) parts.push({ type: 'link', href: m[12], children: parseInline(m[11]!) })
      else addText(m[0])
    } else {
      const href = trimAddress(m[0])
      parts.push({ type: 'link', href, children: [{ type: 'text', text: href }] })
      from = pattern.lastIndex = m.index + href.length
    }
  }
  addText(text.slice(from))
  return parts
}

const inlineText = (parts: Inline[]): string => parts.map((p) => (p.type === 'image' ? p.caption || 'Imagem' : 'text' in p ? p.text : inlineText(p.children))).join('')

/** Without the marks, one line for each line, for lists and searches. */
export function plainText(markdown: string): string {
  return parseBlocks(markdown)
    .flatMap((block) => {
      if (block.type === 'rule') return []
      if (block.type === 'code') return block.text
      if (block.type === 'list') return block.items.map((i) => (i.number ? `${i.number}. ` : '') + inlineText(parseInline(i.text)))
      return inlineText(parseInline(block.text))
    })
    .join('\n')
}

/** Checks or unchecks the task of that line. */
export function toggleTask(markdown: string, line: number): string {
  const lines = markdown.split('\n')
  lines[line] = lines[line]!.replace(TASK, (_, before: string, mark: string, after: string) => before + (mark === ' ' ? 'x' : ' ') + after)
  return lines.join('\n')
}
