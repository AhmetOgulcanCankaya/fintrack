import type { Snapshot } from '../db/repo'
import { closeTotalEur } from './close'
import { itemValueEur, toEur } from './value'

const HEADER = ['record', 'institution', 'name', 'type', 'role', 'owner', 'included', 'amount', 'currency', 'value_eur']

/** RFC 4180: alan virgül, tırnak veya satır sonu içeriyorsa tırnaklanır. "=" gibi başlayanlar Excel formülü sayılmasın diye ' ile başlar. */
function cell(v: string | number | boolean): string {
  let s = typeof v === 'string' ? v : String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * Tüm veri tek CSV'de: her satırın ilk sütunu kayıt türü (item, flow, close). Sayılar noktalı ondalık, ayırıcı virgül,
 * yani dilden bağımsız standart biçim. Yalnızca "dahil" bilgisi sütunda durur; hariç kalemler de yazılır.
 */
export function toCsv(d: Snapshot): string {
  const s = d.settings!
  const inst = new Map(d.institutions.map((i) => [i.id, i]))
  const rows: (string | number | boolean)[][] = [HEADER]
  for (const it of d.items) {
    const i = inst.get(it.institutionId)
    rows.push([
      'item', i?.name ?? '', it.name, it.kind === 'gold' ? `gold:${it.goldUnit}` : it.kind, it.role, it.owner,
      it.included && !!i?.included, it.kind === 'gold' ? it.quantity : it.amount, it.kind === 'gold' ? 'unit' : it.currency,
      itemValueEur(it, s.rates, s.goldPrices).toFixed(2),
    ])
  }
  for (const f of d.flows) {
    const linked = d.items.find((i) => i.id === f.itemId)
    rows.push(['flow', linked ? (inst.get(linked.institutionId)?.name ?? '') : '', f.name, f.kind, f.essential ? 'essential' : '', '', '', f.amount, f.currency, toEur(f.amount, f.currency, s.rates).toFixed(2)])
  }
  for (const c of d.closes) rows.push(['close', '', c.month, '', '', '', '', '', 'EUR', closeTotalEur(c, d).toFixed(2)])
  // CRLF ve BOM: Excel Türkçe karakterleri (ş, ğ, İ) doğru açsın.
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export function downloadCsv(d: Snapshot) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([toCsv(d)], { type: 'text/csv;charset=utf-8' }))
  a.download = `fintrack-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}
