// Pages derlemesinden önce çalışır: gold-api.com'dan altın ve gümüş fiyatını (USD/ons) çekip
// public/prices.json'a yazar. Çekilemezse yayındaki son dosyayı korur; o da yoksa dosyasız devam eder
// (uygulama kayıtlı fiyatı kullanır). Derlemeyi hiçbir durumda düşürmez.
// Kullanım: node scripts/fetch-prices.ts <çıktı> [yayındaki prices.json adresi]
import { writeFileSync } from 'node:fs'
import { parsePublished } from '../src/domain/prices.ts'

const [out = 'public/prices.json', liveUrl] = process.argv.slice(2)
const API = process.env.GOLD_API ?? 'https://api.gold-api.com' // denemede bozuk adres verilebilsin
const get = async (url: string) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return res.json()
}

async function fresh() {
  const [xau, xag] = await Promise.all([get(`${API}/price/XAU`), get(`${API}/price/XAG`)])
  // İkisinin eskisi: dosyadaki tarih hiçbir fiyattan yeni görünmesin.
  const date = [xau.updatedAt, xag.updatedAt].sort()[0]
  return parsePublished({ gold: xau.price, silver: xag.price, date, source: 'gold-api.com' })
}

let prices
try {
  prices = await fresh()
} catch (e) {
  console.warn(`gold-api.com okunamadı: ${(e as Error).message}`)
  if (liveUrl) prices = await get(liveUrl).then(parsePublished).catch((e2: Error) => console.warn(`Yayındaki dosya da okunamadı: ${e2.message}`))
}
if (prices) {
  writeFileSync(out, JSON.stringify(prices) + '\n')
  console.log(`prices.json: altın ${prices.gold}, gümüş ${prices.silver} USD/ons (${prices.date})`)
} else {
  console.warn('prices.json yazılmadı; uygulama kayıtlı fiyatları kullanacak.')
}
