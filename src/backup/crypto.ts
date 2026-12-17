// Parolalı yedek: dosya tarayıcıda, kullanıcının parolasıyla şifrelenir (Web Crypto, AES-GCM).
// Anahtar paroladan PBKDF2-SHA256 ile türetilir. Parola hiçbir yere gönderilmez ve saklanmaz.

export const ENCRYPTED_FORMAT = 'fintrack-encrypted'
const ITERATIONS = 600_000 // OWASP 2023 önerisi (PBKDF2-HMAC-SHA256)

export interface EncryptedBackup {
  format: typeof ENCRYPTED_FORMAT
  version: 1
  kdf: 'PBKDF2-SHA256'
  iterations: number
  salt: string
  iv: string
  data: string
}

const b64 = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)) // büyük dosyada yığın taşmasın
  return btoa(s)
}
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function key(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export const isEncrypted = (raw: unknown): raw is EncryptedBackup =>
  (raw as { format?: unknown } | null)?.format === ENCRYPTED_FORMAT

export async function encryptText(text: string, password: string, iterations = ITERATIONS): Promise<EncryptedBackup> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt, iterations), new TextEncoder().encode(text))
  return { format: ENCRYPTED_FORMAT, version: 1, kdf: 'PBKDF2-SHA256', iterations, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) }
}

/** Yanlış parolada veya bozuk dosyada Error('wrongPassword') atar. */
export async function decryptText(e: EncryptedBackup, password: string): Promise<string> {
  try {
    const k = await key(password, unb64(e.salt), e.iterations)
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, k, unb64(e.data)))
  } catch {
    throw new Error('wrongPassword')
  }
}
