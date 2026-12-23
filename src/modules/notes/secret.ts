import type { NoteSecret } from '@/shared/db'

/** Key made from a password. It cannot be read back as text, and only lives in memory. */
export interface LockKey {
  salt: string
  iterations: number
  key: CryptoKey
}

/** Slow on purpose, so passwords cannot be tried quickly on a stolen backup. */
const ITERATIONS = 600_000

function toBase64(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

async function deriveKey(password: string, salt: string, iterations: number): Promise<LockKey> {
  // The same accented letter can be typed as one or two characters.
  const typed = new TextEncoder().encode(password.normalize('NFC'))
  const base = await crypto.subtle.importKey('raw', typed, 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  return { salt, iterations, key }
}

export const createKey = (password: string) => deriveKey(password, toBase64(crypto.getRandomValues(new Uint8Array(16))), ITERATIONS)

/** The key that opens `secret`, or null when the password is wrong. */
export async function openKey(password: string, secret: NoteSecret): Promise<LockKey | null> {
  const key = await deriveKey(password, secret.salt, secret.iterations)
  return decrypt(key, secret).then(
    () => key,
    () => null,
  )
}

export async function encrypt({ salt, iterations, key }: LockKey, text: string): Promise<NoteSecret> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))
  return { salt, iterations, iv: toBase64(iv), data: toBase64(new Uint8Array(data)) }
}

export async function decrypt({ key }: LockKey, secret: NoteSecret): Promise<string> {
  const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(secret.iv) }, key, fromBase64(secret.data))
  return new TextDecoder().decode(text)
}
