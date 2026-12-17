import type { Currency, FlowKind, MonthlyFlow } from '../db/types'
import { flagInvalid, parseAmount } from './format'

export const FLOW_KINDS: FlowKind[] = ['income', 'fixed', 'premium', 'investment', 'spending']

/** Akış formunu okur; geçersizse alanı işaretleyip null döner. */
export function readFlow(form: HTMLFormElement, locale: string, msg: string): Omit<MonthlyFlow, 'id' | 'order'> | null {
  const f = new FormData(form)
  const name = String(f.get('name')).trim()
  const amount = parseAmount(f.get('amount'), locale)
  if (!name) return null
  if (!(amount > 0)) { flagInvalid(form, 'amount', msg); return null }
  const itemId = String(f.get('itemId'))
  return {
    name, amount, currency: f.get('currency') as Currency, kind: f.get('kind') as FlowKind,
    essential: f.get('essential') === 'on', ...(itemId && { itemId }),
  }
}
