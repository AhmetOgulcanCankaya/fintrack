import { BILEZIK_TO_GRAM24 } from '../db/migrate'
import type { Snapshot } from '../db/repo'
import type { GoldItem, GoldUnit, Institution, Item, MoneyItem, MonthlyFlow, PlanStep, Settings } from '../db/types'

// Tek sayfalık prototipin ("Kişisel finans panosu") verisini yeni modele çevirir.
// Prototip her şeyi düz bir sayı nesnesinde tutuyordu (bankEur, ron, gTam ...).
// Burada o alanları Kurum > Kalem hiyerarşisine ve aylık akışlara dağıtıyoruz.

/** Prototipin `S` nesnesindeki alanlar. */
const NUMERIC_KEYS = [
  'eurTry', 'eurRon', 'eurUsd',
  'bankEur', 'trip', 'ron', 'tryDep',
  'btEur', 'btRon', 'ronFund', 'ronFundM', 'btInv', 'btPL', 'btQueue', 'btMonthly',
  'polMe', 'polWife', 'besTry',
  'rent', 'bills', 'living', 'insUsd', 'besMonthly',
  'gTam', 'gYarim', 'gCeyrek', 'gGram', 'gBil',
  'pTam', 'pYarim', 'pCeyrek', 'pGram', 'pBil',
  'wEur', 'wUsd', 'wTry',
  'income', 'efMonths', 'reported',
] as const
type PrototypeValues = Record<(typeof NUMERIC_KEYS)[number], number>

/** Prototipteki "Dışa aktar" düğmesinin ürettiği biçim. */
export interface PrototypeExport {
  source: 'finpano'
  values: Partial<PrototypeValues>
  /** Grup kimliği → hariç mi (ana, bt, tr, es, au, al, trip). */
  excluded?: Record<string, boolean>
  /** Plan adımı kimliği → tamamlandı mı. */
  steps?: Record<string, boolean>
  stepTexts?: [id: string, title: string, description: string][]
  /** Kur tarihi, YYYY-MM-DD. */
  ratesDate?: string
  /** Altın fiyatlarının tarihi, ISO. */
  goldDate?: string
}

export interface ImportResult {
  snapshot: Snapshot
  /** Kullanıcıya gösterilecek uyarılar (eksik alan vb.), i18n anahtarı + değişken. */
  warnings: { key: string; field?: string }[]
}

export class ImportError extends Error {}

/** Yapıştırılan metni çözer. Düğmenin çıktısını veya ham `finpano-v5` nesnesini kabul eder. */
export function parsePrototypeJson(text: string): PrototypeExport {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new ImportError('invalidJson')
  }
  if (!raw || typeof raw !== 'object') throw new ImportError('invalidJson')
  const o = raw as Record<string, unknown>
  if (o.source === 'finpano' && o.values && typeof o.values === 'object') return o as unknown as PrototypeExport
  // Ham localStorage değeri: doğrudan sayı alanları.
  if (typeof o.eurTry === 'number' || typeof o.bankEur === 'number') {
    return { source: 'finpano', values: o as Partial<PrototypeValues> }
  }
  throw new ImportError('notPrototype')
}

export function convertPrototype(p: PrototypeExport, now = new Date()): ImportResult {
  const warnings: ImportResult['warnings'] = []
  const v = {} as PrototypeValues
  for (const k of NUMERIC_KEYS) {
    const n = p.values[k]
    if (typeof n === 'number' && Number.isFinite(n)) v[k] = n
    else {
      v[k] = 0
      warnings.push({ key: 'missingField', field: k })
    }
  }
  if (!(v.eurTry > 0 && v.eurRon > 0 && v.eurUsd > 0)) throw new ImportError('missingRates')

  const ex: Record<string, boolean> = { trip: true, ...p.excluded }
  const today = now.toISOString().slice(0, 10)

  // --- Kurumlar. Prototipteki her grup bir kurum olur; grup Dahil/Hariç'i korunur.
  const inst = (id: string, name: string, country: string, order: number): Institution => ({
    id: `inst-${id}`, name, country, order, included: !ex[id],
  })
  const institutions: Institution[] = [
    inst('ana', 'Ana banka (Romanya)', 'RO', 0),
    inst('bt', 'BT Bank', 'RO', 1),
    inst('tr', 'Türkiye bankası', 'TR', 2),
    inst('es', 'Eşimin hesabı', 'RO', 3),
    inst('au', 'Fiziki altın', 'TR', 4),
    inst('al', 'Allianz', 'TR', 5),
    inst('trip', 'Cüzdan', 'RO', 6),
  ]

  // --- Kalemler
  let order = 0
  const money = (
    id: string, group: string, name: string, kind: MoneyItem['kind'], currency: MoneyItem['currency'],
    amount: number, role: MoneyItem['role'], extra: Partial<MoneyItem> = {},
  ): MoneyItem => ({
    id: `item-${id}`, institutionId: `inst-${group}`, name, kind, currency, amount, role,
    included: true, owner: 'me', order: order++, ...extra,
  })
  const gold = (id: string, name: string, goldUnit: GoldUnit, quantity: number): GoldItem => ({
    id: `item-${id}`, institutionId: 'inst-au', name, kind: 'gold', goldUnit, quantity, role: 'gold',
    included: true, owner: 'me', order: order++,
  })

  // Prototipte BT'deki toplam yatırım (ronFund, lei) iki fonu birlikte içeriyordu;
  // RON fonlarının payı, toplamdan BT Technology'nin lei karşılığı çıkarılarak bulunuyordu.
  const btTechEur = v.btInv + v.btPL
  const ronFundsLei = Math.max(v.ronFund - btTechEur * v.eurRon, 0)

  const items: Item[] = [
    // Ana banka: euro ve lei hesabı acil fonun kaynağı. Fazla kısmı hesaplamada ayrılacak.
    money('bankEur', 'ana', 'Euro hesabı', 'cash', 'EUR', v.bankEur, 'emergency'),
    money('ron', 'ana', 'Lei hesabı', 'cash', 'RON', v.ron, 'emergency'),
    money('btTech', 'bt', 'BT Technology fonu', 'fund', 'EUR', round2(btTechEur), 'invested', { costBasis: v.btInv }),
    money('ronFunds', 'bt', 'RON yatırım fonları', 'fund', 'RON', round2(ronFundsLei), 'invested'),
    money('btEur', 'bt', 'Hesap bakiyesi (€)', 'cash', 'EUR', v.btEur, 'investable'),
    money('btRon', 'bt', 'Hesap bakiyesi (lei)', 'cash', 'RON', v.btRon, 'investable'),
    money('tryDep', 'tr', 'Günlük vadeli mevduat', 'cash', 'TRY', v.tryDep, 'reserveCash'),
    money('wEur', 'es', 'Euro', 'cash', 'EUR', v.wEur, 'reserveCash', { owner: 'spouse' }),
    money('wUsd', 'es', 'Dolar', 'cash', 'USD', v.wUsd, 'reserveCash', { owner: 'spouse' }),
    money('wTry', 'es', 'Türk lirası', 'cash', 'TRY', v.wTry, 'reserveCash', { owner: 'spouse' }),
    gold('gTam', 'Tam altın', 'tam', v.gTam),
    gold('gYarim', 'Yarım altın', 'yarim', v.gYarim),
    gold('gCeyrek', 'Çeyrek altın', 'ceyrek', v.gCeyrek),
    gold('gGram', 'Gram altın (24 ayar)', 'gram24', v.gGram),
    // Bilezik birimi kaldırıldı: 22 ayar gram → 24 ayar gram (× 0,916).
    gold('gBil', 'Bilezik (22 ayar)', 'gram24', round3(v.gBil * BILEZIK_TO_GRAM24)),
    money('polMe', 'al', 'Dolar bazlı hayat sigortası', 'policy', 'USD', v.polMe, 'longTerm'),
    money('polWife', 'al', 'Dolar bazlı hayat sigortası', 'policy', 'USD', v.polWife, 'longTerm', { owner: 'spouse' }),
    money('bes', 'al', 'BES (iki hesap)', 'pension', 'TRY', v.besTry, 'longTerm'),
    money('trip', 'trip', 'Gezi bütçesi', 'cash', 'EUR', v.trip, 'excluded', { included: false }),
  ]

  // --- Aylık akışlar
  let fo = 0
  const flow = (id: string, name: string, kind: MonthlyFlow['kind'], amount: number,
    currency: MonthlyFlow['currency'], essential = false, itemId?: string): MonthlyFlow => ({
    id: `flow-${id}`, name, kind, amount, currency, essential, order: fo++, ...(itemId ? { itemId } : {}),
  })
  const flows: MonthlyFlow[] = [
    ...(v.income > 0 ? [flow('income', 'Net maaş', 'income', v.income, 'EUR')] : []),
    flow('rent', 'Kira', 'fixed', v.rent, 'EUR', true),
    flow('bills', 'Faturalar', 'fixed', v.bills, 'EUR', true),
    flow('living', 'Yaşam masrafları', 'spending', v.living, 'EUR', true),
    flow('ins', 'Hayat sigortası primi (iki poliçe)', 'premium', v.insUsd, 'USD', false, 'item-polMe'),
    flow('bes', 'BES katkısı', 'premium', v.besMonthly, 'TRY', false, 'item-bes'),
    flow('btTech', 'BT Technology aktarımı', 'investment', v.btMonthly, 'EUR', false, 'item-btTech'),
    flow('ronFunds', 'RON fonlarına ekleme', 'investment', v.ronFundM, 'RON', false, 'item-ronFunds'),
  ]
  if (v.income <= 0) warnings.push({ key: 'noIncome' })

  // --- Ayarlar
  const planSteps: PlanStep[] = (p.stepTexts ?? []).map(([id, title, description]) => ({
    id, title, description, done: !!p.steps?.[id],
  }))
  const settings: Settings = {
    displayCurrency: 'EUR',
    rates: { TRY: v.eurTry, RON: v.eurRon, USD: v.eurUsd, date: p.ratesDate ?? today, source: 'import' },
    goldPrices: {
      tam: v.pTam, yarim: v.pYarim, ceyrek: v.pCeyrek, gram24: v.pGram,
      date: p.goldDate ?? now.toISOString(),
    },
    emergencyMonths: v.efMonths || 6,
    pendingTransferEur: v.btQueue,
    ...(v.reported > 0 ? { reportedTotalTry: v.reported } : {}),
    planSteps,
  }

  return {
    snapshot: {
      format: 'fintrack', version: 1, exportedAt: now.toISOString(),
      institutions, items, flows, closes: [], settings,
    },
    warnings,
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100
const round3 = (n: number) => Math.round(n * 1000) / 1000
