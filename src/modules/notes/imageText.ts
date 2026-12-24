/* The place of an image in the text of a note: `![caption](imagem:id)`. */

const IMAGE = /!\[([^\]\n]*)\]\(imagem:([\w-]+)\)/g

export const imageRef = (id: string) => `![](imagem:${id})`

export const imageIds = (body: string): string[] => [...body.matchAll(IMAGE)].map((m) => m[2]!)

/** Below the line where `at` is, so no sentence is cut. `end` is right after the image, for the next one. */
export function insertImage(body: string, id: string, at: number): { body: string; end: number } {
  const lineEnd = body.indexOf('\n', at)
  const cut = lineEnd < 0 ? body.length : lineEnd
  const before = [body.slice(0, cut), imageRef(id)].filter((part) => part.trim()).join('\n\n')
  return { body: before + body.slice(cut), end: before.length }
}

/** Takes the image, or all of them, out of the text, with the empty lines it leaves. */
export const withoutImage = (body: string, id?: string): string =>
  body
    .replace(IMAGE, (ref, _, found: string) => (id === undefined || found === id ? '\0' : ref))
    .replace(/\n*\0(?:[ \t]*\n*\0)*(\n*)/g, (_, after: string) => (after.length > 1 ? '\n\n' : after))
    .replace(/^\n+/, '')

/** For other apps, which don't have the images. */
export const imagesAsWords = (body: string) => body.replace(IMAGE, (_, caption: string) => `(${caption.trim() || 'imagem'})`)
