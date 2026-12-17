import type { Snapshot } from '../db/repo'
import type { MetalItem, Institution, Item, MoneyItem, MonthlyClose, MonthlyFlow, Rates, Settings } from '../db/types'
import { defaultSettings, FALLBACK_RATES } from './defaults'

// "Örnek verilerle dene": her bölümde en az 2 satır olan uydurma bir hane.
// Kullanıcı neye benzediğini görür, sonra üstteki banttan "Örnek verileri sil" ile kendi verisine geçer.

export function sampleSnapshot(lang: string, rates: Rates = FALLBACK_RATES, now = new Date()): Snapshot {
  const L = (tr: string, en: string) => (lang === 'tr' ? tr : en)

  const institutions: Institution[] = [
    { id: 'inst-bank', name: 'BT Bank', country: 'RO', included: true, order: 0 },
    { id: 'inst-ins', name: 'Allianz', country: 'RO', included: true, order: 1 },
    { id: 'inst-tr', name: L('Türkiye bankası', 'Turkish bank'), country: 'TR', included: true, order: 2 },
    { id: 'inst-home', name: L('Ev', 'Home'), country: 'TR', included: true, order: 3 },
  ]
  let o = 0
  const money = (id: string, institutionId: string, name: string, kind: MoneyItem['kind'], currency: string,
    amount: number, role: Item['role'], owner: Item['owner'] = 'me', costBasis?: number): MoneyItem =>
    ({ id: `item-${id}`, institutionId, name, kind, currency, amount, role, owner, ...(costBasis && { costBasis }), included: role !== 'excluded', order: o++ })
  const metal = (id: string, name: string, m: MetalItem['metal'], quantity: number): MetalItem =>
    ({ id: `item-${id}`, institutionId: 'inst-home', name, kind: 'metal', metal: m, quantity, role: 'gold', owner: 'me', included: true, order: o++ })

  const items: Item[] = [
    money('eur', 'inst-bank', L('Euro hesabı', 'Euro account'), 'cash', 'EUR', 9000, 'emergency'),
    money('ron', 'inst-bank', L('Lei hesabı', 'Lei account'), 'cash', 'RON', 15000, 'emergency'),
    money('etf', 'inst-bank', L('Hisse fonu', 'Equity fund'), 'fund', 'EUR', 6500, 'invested', 'me', 5800),
    money('ronf', 'inst-bank', L('RON tahvil fonu', 'RON bond fund'), 'fund', 'RON', 12000, 'invested'),
    money('pol1', 'inst-ins', L('Hayat sigortası (ben)', 'Life policy (me)'), 'policy', 'USD', 2600, 'longTerm'),
    money('pol2', 'inst-ins', L('Hayat sigortası (eşim)', 'Life policy (spouse)'), 'policy', 'USD', 900, 'longTerm', 'spouse'),
    money('bes1', 'inst-tr', L('BES (ben)', 'Pension (me)'), 'pension', 'TRY', 85000, 'longTerm'),
    money('bes2', 'inst-tr', L('BES (eşim)', 'Pension (spouse)'), 'pension', 'TRY', 40000, 'longTerm', 'spouse'),
    money('try', 'inst-tr', L('TL vadesiz', 'TRY account'), 'cash', 'TRY', 30000, 'reserveCash'),
    money('trip', 'inst-tr', L('Tatil bütçesi', 'Holiday budget'), 'cash', 'TRY', 25000, 'excluded'),
    metal('gold', L('Altın', 'Gold'), 'gold', 20),
    metal('silver', L('Gümüş', 'Silver'), 'silver', 500),
  ]

  let fo = 0
  const flow = (id: string, name: string, kind: MonthlyFlow['kind'], amount: number, currency: string, essential = false): MonthlyFlow =>
    ({ id: `flow-${id}`, name, kind, amount, currency, essential, order: fo++ })
  const flows: MonthlyFlow[] = [
    flow('salary', L('Net maaş', 'Net salary'), 'income', 4200, 'EUR'),
    flow('side', L('Ek gelir', 'Side income'), 'income', 1500, 'RON'),
    flow('rent', L('Kira', 'Rent'), 'fixed', 600, 'EUR', true),
    flow('bills', L('Faturalar', 'Bills'), 'fixed', 750, 'RON', true),
    flow('ins', L('Hayat sigortası primi', 'Life insurance premium'), 'premium', 220, 'USD'),
    flow('bes', L('BES katkısı', 'Pension contribution'), 'premium', 2000, 'TRY'),
    flow('etf', L('Hisse fonu talimatı', 'Equity fund order'), 'investment', 400, 'EUR'),
    flow('ronf', L('RON fonu talimatı', 'RON fund order'), 'investment', 800, 'RON'),
    flow('living', L('Market ve yaşam', 'Groceries and living'), 'spending', 900, 'EUR', true),
    flow('fun', L('Eğlence', 'Fun'), 'spending', 1000, 'RON'),
  ]

  // Tarihsiz: örnek fiyat yer tutucudur, açılışta yayımlanan güncel fiyat hemen yerine geçsin.
  const metalPrices = { gold: 2650, silver: 31, date: '' }
  const settings: Settings = {
    ...defaultSettings(rates),
    metalPrices,
    sample: lang === 'tr' ? 'tr' : 'en',
    pendingTransferEur: 1500,
    planSteps: [
      { id: 'step-ef', title: L('Acil fonu 6 aya tamamla', 'Fill the emergency fund to 6 months'), done: true },
      { id: 'step-etf', title: L('Fazla euroyu kademeli yatır', 'Invest surplus euros gradually'), done: false },
    ],
  }

  // Geçmiş iki ay: bakiyeler bugünkünün biraz altında, trend grafikleri için.
  const closes: MonthlyClose[] = [2, 1].map((back) => {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const balances = Object.fromEntries(items.map((i) => [i.id, i.kind === 'metal' ? i.quantity : Math.round(i.amount * (1 - back * 0.03))]))
    return { month, balances, rates, metalPrices, remainingEur: 900 + back * 50, closedAt: d.toISOString() }
  })

  return { format: 'fintrack', version: 1, exportedAt: now.toISOString(), institutions, items, flows, closes, settings }
}

/**
 * Örnek veri kullanıcı tarafından değiştirildi mi? Silmeden önce onay sorulup sorulmayacağına karar verir.
 * Kurlar, maden fiyatları, görüntüleme birimi ve yedek tarihi sayılmaz (kendiliğinden değişir ya da veri değil).
 * shortcut: kapanışlar yalnızca sayıyla karşılaştırılır (tarihleri bugüne göre üretilir); aynı ayı yeniden kapatmak "değişmedi" sayılır.
 */
export function sampleModified(s: Snapshot): boolean {
  if (!s.settings?.sample) return true
  const ref = sampleSnapshot(s.settings.sample, s.settings.rates)
  const core = (x: Snapshot) => JSON.stringify([
    x.institutions, x.items, x.flows, x.closes.length,
    x.settings?.planSteps, x.settings?.pendingTransferEur, x.settings?.emergencyMonths, x.settings?.reportedTotalTry,
  ])
  return core(s) !== core(ref)
}
