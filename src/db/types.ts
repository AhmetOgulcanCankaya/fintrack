// FinTrack veri modeli.
// Spec'teki dört temel kayıt: Kurum, Kalem, Aylık akış, Aylık kapanış.
// Hiçbir toplam burada saklanmaz; toplamlar her zaman bu kayıtlardan hesaplanır.

/** Dört temel birim. Kullanıcı bunlara ek birim ekleyebilir (Rates.custom). */
export const CURRENCIES = ['EUR', 'TRY', 'RON', 'USD'] as const
export type CoreCurrency = (typeof CURRENCIES)[number]
/** ISO 4217 tarzı 3 harfli kod: temel birimlerden biri veya Rates.custom'daki bir kod. */
export type Currency = string

/** Kalemin türü. Altın para birimi taşımaz, adet/gram ile tutulur. */
export type ItemKind = 'cash' | 'fund' | 'policy' | 'pension' | 'metal'

/** Kalemin rolü: bu para ne işe ayrılmış. */
export const ROLES = [
  'emergency', // güvenlik fonu
  'invested', // yatırımda
  'investable', // yatırıma ayrılabilir
  'longTerm', // uzun vadeli birikim
  'gold', // değerli maden (altın, gümüş)
  'reserveCash', // yedek nakit
  'excluded', // toplama dahil değil
] as const
export type Role = (typeof ROLES)[number]

/** Değerli madenler: altın ve gümüş, gram olarak tutulur, fiyatı USD/troy ons girilir. */
export const METALS = ['gold', 'silver'] as const
export type Metal = (typeof METALS)[number]

export type Owner = 'me' | 'spouse'

/** Kurum: banka, sigorta şirketi, "Cüzdan" gibi kalemlerin bağlı olduğu yer. */
export interface Institution {
  id: string
  name: string
  /** ISO 3166-1 alpha-2, ör. "RO", "TR". */
  country: string
  /** Grup seviyesinde Dahil/Hariç. false ise altındaki tüm kalemler toplamdan çıkar. */
  included: boolean
  /** Ekranda sıralama için. */
  order: number
}

interface ItemBase {
  id: string
  institutionId: string
  name: string
  role: Role
  included: boolean
  owner: Owner
  note?: string
  order: number
}

/** Para birimli kalem: nakit, fon, poliçe, BES. */
export interface MoneyItem extends ItemBase {
  kind: Exclude<ItemKind, 'metal'>
  currency: Currency
  /** Güncel değer, kalemin kendi para biriminde. */
  amount: number
  /** Yatırılan tutar (fonlarda kâr/zarar göstermek için, isteğe bağlı). */
  costBasis?: number
}

/** Maden kalemi: altın veya gümüş, gram cinsinden miktar (altında 24 ayar saf gram). */
export interface MetalItem extends ItemBase {
  kind: 'metal'
  metal: Metal
  /** Gram. */
  quantity: number
}

export type Item = MoneyItem | MetalItem

export type FlowKind = 'income' | 'fixed' | 'premium' | 'investment' | 'spending'

/** Aylık akış: her ay tekrar eden gelir veya gider. */
export interface MonthlyFlow {
  id: string
  name: string
  amount: number
  currency: Currency
  kind: FlowKind
  /** Zorunlu gider mi (acil fon hedefi hesabına girer). */
  essential: boolean
  /** Yatırım talimatı veya prim hangi kaleme gidiyor (isteğe bağlı). */
  itemId?: string
  order: number
}

/** 1 EUR karşılığı. Değer hesabı: tutar ÷ kur. */
export interface Rates {
  TRY: number
  RON: number
  USD: number
  /** Kullanıcının eklediği birimler: kod → 1 EUR karşılığı. ecb: true ise açılışta ECB'den güncellenir. */
  custom?: Record<string, { rate: number; ecb: boolean }>
  /** Kurun tarihi, YYYY-MM-DD. */
  date: string
  source: 'ecb' | 'manual' | 'import'
}

/** Maden fiyatları, USD/troy ons (31,1035 g). Şimdilik elle girilir; ileride bir sağlayıcıdan gelebilir. */
export type MetalPrices = Record<Metal, number> & {
  /** ISO tarih-saat. */
  date: string
}

/** Aylık kapanış: o günün anlık görüntüsü; aynı ay yeniden kapatılırsa üzerine yazılır. Trend grafikleri buradan çizilir. */
export interface MonthlyClose {
  /** "2026-12" biçiminde; aynı zamanda anahtar. */
  month: string
  /** itemId → o ayki tutar (para birimli kalemde tutar, altında adet/gram). */
  balances: Record<string, number>
  rates: Rates
  metalPrices: MetalPrices
  /** Ay sonu kalan, EUR. */
  remainingEur: number
  /** O günkü kurlarla toplam varlık, EUR. Eski kapanışlarda yoktur; balances + rates'ten de hesaplanabilir. */
  totalEur?: number
  closedAt: string
}

export interface PlanStep {
  id: string
  title: string
  description?: string
  done: boolean
  /** Hedefin alt adımları (tek seviye), ör. üniversite fonu için hesap aç, aylık tutar belirle. */
  subSteps?: { id: string; title: string; done: boolean }[]
}

/** Tek kayıtlık uygulama ayarları. */
export interface Settings {
  displayCurrency: Currency
  rates: Rates
  metalPrices: MetalPrices
  /** Acil fon hedefi: kaç aylık zorunlu gider. */
  emergencyMonths: number
  /** Acil fondan ayrı tutulan, fona aktarılmayı bekleyen tutar (EUR). */
  pendingTransferEur: number
  /** Kullanıcının kendi toplam varlık tahmini (TL), "eksik kalem var mı" kontrolü için. */
  reportedTotalTry?: number
  planSteps: PlanStep[]
  /** Son yedeğin indirildiği an (ISO). Yedek hatırlatması buna bakar. */
  lastBackupAt?: string
  /** Kullanıcının başladığı an (ISO). Hiç yedek yoksa hatırlatma buradan sayar. */
  createdAt?: string
  /** Örnek verilerle başlandıysa örneğin dili ('tr' | 'en'). Örnek veri bandı ve "değişti mi" kontrolü buna bakar. */
  sample?: string
}
