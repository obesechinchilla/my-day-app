import { createContext, Fragment, use, useMemo } from 'react'
import type { OpenImage } from './images'
import { parseBlocks, parseInline, type Block, type Inline, type ListItem } from './parseMarkdown'

/** Undefined while they load. */
const Images = createContext<OpenImage[] | undefined>(undefined)

/** Shows Markdown as React elements, never as HTML, so nothing written in a note can run. */
export function Markdown({ text, images, onToggleTask }: { text: string; images?: OpenImage[]; onToggleTask: (line: number) => void }) {
  const blocks = useMemo(() => parseBlocks(text), [text])
  return (
    <Images value={images}>
      <div className="grid gap-3 leading-relaxed break-words">
        {blocks.map((block, i) => (
          <BlockView key={i} block={block} onToggleTask={onToggleTask} />
        ))}
      </div>
    </Images>
  )
}

const HEADING_SIZE = ['text-2xl', 'text-xl', 'text-lg']

function BlockView({ block, onToggleTask }: { block: Block; onToggleTask: (line: number) => void }) {
  switch (block.type) {
    case 'heading': {
      // Below the name of the screen and the title of the note.
      const Tag = `h${Math.min(6, block.level + 2)}` as 'h3'
      return (
        <Tag className={`mt-1 leading-tight font-bold ${HEADING_SIZE[block.level - 1] ?? 'text-base'}`}>
          <Text text={block.text} />
        </Tag>
      )
    }
    case 'rule':
      return <hr className="border-line" />
    case 'code':
      return <pre className="bg-surface overflow-x-auto rounded-xl p-3 text-sm">{block.text}</pre>
    case 'quote':
      return (
        <blockquote className="border-notes-strong text-muted border-l-4 pl-3 whitespace-pre-line">
          <Text text={block.text} />
        </blockquote>
      )
    case 'paragraph':
      return (
        <p className="whitespace-pre-line">
          <Text text={block.text} />
        </p>
      )
    case 'list':
      return (
        <ul className="grid gap-1">
          {block.items.map((item) => (
            <Item key={item.line} item={item} onToggle={() => onToggleTask(item.line)} />
          ))}
        </ul>
      )
  }
}

function Item({ item, onToggle }: { item: ListItem; onToggle: () => void }) {
  const style = { marginLeft: `${Math.min(item.depth, 4) * 1.25}rem` }
  if (item.checked !== null) {
    return (
      <li style={style}>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
          <input type="checkbox" checked={item.checked} onChange={onToggle} className="accent-notes-strong mt-1 size-5 shrink-0" />
          <span className={`min-w-0 whitespace-pre-line ${item.checked ? 'text-muted line-through' : ''}`}>
            <Text text={item.text} />
          </span>
        </label>
      </li>
    )
  }
  return (
    <li style={style} className="flex gap-2">
      <span className="text-muted min-w-4 shrink-0 tabular-nums">{item.number ? `${item.number}.` : '•'}</span>
      <span className="min-w-0 whitespace-pre-line">
        <Text text={item.text} />
      </span>
    </li>
  )
}

const Text = ({ text }: { text: string }) => <Parts parts={parseInline(text)} />

function Parts({ parts }: { parts: Inline[] }) {
  return parts.map((part, i) => <Fragment key={i}>{renderPart(part)}</Fragment>)
}

function Picture({ id, caption }: { id: string; caption: string }) {
  const images = use(Images)
  const image = images?.find((i) => i.id === id)
  if (!images) return null
  if (!image) return <span className="text-muted text-sm">(imagem não encontrada)</span>
  return <img src={image.src} alt={caption || 'Imagem da nota'} className="bg-surface my-1 block max-h-[80dvh] max-w-full rounded-xl" />
}

function renderPart(part: Inline) {
  switch (part.type) {
    case 'text':
      return part.text
    case 'code':
      return <code className="bg-surface rounded px-1 text-[0.9em]">{part.text}</code>
    case 'link':
      return (
        <a href={part.href} target="_blank" rel="noreferrer" className="text-planner-ink font-medium underline underline-offset-4">
          <Parts parts={part.children} />
        </a>
      )
    case 'image':
      return <Picture id={part.id} caption={part.caption} />
    case 'mark':
      return (
        <mark className="bg-notes text-notes-ink rounded px-0.5">
          <Parts parts={part.children} />
        </mark>
      )
    default: {
      const Tag = part.type
      return (
        <Tag>
          <Parts parts={part.children} />
        </Tag>
      )
    }
  }
}
