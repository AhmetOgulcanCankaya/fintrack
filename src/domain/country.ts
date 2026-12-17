/** Ülke kodu: iki harf (ISO 3166-1 alpha-2 biçimi), büyük harfle. Geçersizse boş döner. */
export function normalizeCountry(v: unknown): string {
  const c = String(v ?? '').trim().toUpperCase()
  return /^[A-Z]{2}$/.test(c) ? c : ''
}
