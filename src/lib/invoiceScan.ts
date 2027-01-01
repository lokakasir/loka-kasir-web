import type { InvoiceScanLine } from '@/api/pharmacyOps'
import type { POUnitOption } from '@/lib/purchaseOrderLines'

/** Ditunda: butuh PHARMACY_INVOICE_SCAN=on di server sebelum tombolnya ditampilkan. */
export const INVOICE_SCAN_ENABLED: boolean = false

/** Di bawah ini kemiripan nama terlalu lemah untuk dipasangkan tanpa bertanya. */
const TRUSTED_SCORE = 0.6

/** Barang katalog untuk satu baris faktur, atau undefined bila meragukan. */
export function trustedMatch(line: InvoiceScanLine) {
  const [best, second] = line.matches ?? []
  if (!best || best.score < TRUSTED_SCORE) return undefined
  // Dua barang yang sama miripnya (500 mg dan 650 mg): biarkan pemilik memilih.
  return second && second.score >= best.score ? undefined : best
}

/** Satuan faktur ("BOX") → pilihan satuan barang ("Box (isi 100)"), atau satuan dasar. */
export function scanUnit(units: POUnitOption[], name: string): POUnitOption {
  const wanted = name.trim().toLowerCase()
  const word = (label: string) => label.toLowerCase().split(/[\s(]/)[0]
  return (wanted ? units.find(unit => word(unit.label) === wanted) : undefined) ?? units.find(unit => unit.factor === 1) ?? units[0]
}
