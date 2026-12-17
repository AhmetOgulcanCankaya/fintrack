import { describe, expect, it } from 'vitest'
import { decryptText, encryptText, isEncrypted } from './crypto'

describe('parolalı yedek', () => {
  it('doğru parolayla açılır, yanlışla açılmaz', async () => {
    const text = JSON.stringify({ format: 'fintrack', items: [{ name: 'Vadesiz €', amount: 1234.5 }] })
    const e = await encryptText(text, 'gizli parola', 1000)
    expect(isEncrypted(JSON.parse(JSON.stringify(e)))).toBe(true)
    expect(e.data).not.toContain('Vadesiz')
    expect(await decryptText(e, 'gizli parola')).toBe(text)
    await expect(decryptText(e, 'yanlış')).rejects.toThrow('wrongPassword')
  })
  it('büyük dosyada da çalışır', async () => {
    const text = 'x'.repeat(2_000_000)
    expect(await decryptText(await encryptText(text, 'p', 1000), 'p')).toBe(text)
  })
})
