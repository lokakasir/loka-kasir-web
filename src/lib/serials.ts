import type { TransactionUnit } from '@/api/serials'
import { t } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'

/** Stok per IMEI dan garansi hanya ada di konter HP. */
export const isPhoneShop = (verticalCode?: string | null) => verticalCode?.toUpperCase() === 'KONTER_HP'

export const useIsPhoneShop = () => useAuthStore(s => isPhoneShop(s.user?.business?.business_vertical?.code))

/** Sama dengan `entity.CareKey` di server: huruf besar dan angka saja. */
export const cleanSerial = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '')

const split = (text: string) => text.split(/[\n\r\t,;]+/).map(cleanSerial).filter(Boolean)

export const countSerials = (text: string) => split(text).length

function luhn(digits: string) {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i])
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9 }
    sum += d
  }
  return sum % 10 === 0
}

/** 15 angka yang angka pemeriksanya tidak cocok: hampir pasti salah ketik. */
export const mistypedSerials = (text: string) => split(text).filter(s => /^\d{15}$/.test(s) && !luhn(s))

/** Isi kotak IMEI → daftar bersih, atau kalimat masalahnya. */
export function parseSerials(text: string, max?: number): { serials: string[] } | { error: string } {
  const serials: string[] = []
  for (const serial of split(text)) {
    if (serial.length < 4 || serial.length > 40) return { error: t('snBadLength', { serial }) }
    if (serials.includes(serial)) return { error: t('snDuplicate', { serial }) }
    serials.push(serial)
  }
  if (max !== undefined && serials.length > max) return { error: t('snFull', { max }) }
  return { serials }
}

export const unitName = (u: { product_name: string; variant_name: string | null }) => [u.product_name, u.variant_name].filter(Boolean).join(' ')

export function warrantyText(until: string | null, active: boolean) {
  if (!until) return t('snNoWarranty')
  return t(active ? 'snWarrantyUntil' : 'snWarrantyEnded', { date: formatDate(until) })
}

/**
 * IMEI dan garansi per baris nota. Barang yang sama bisa ada di dua baris,
 * jadi IMEI yang sudah dipakai satu baris tidak diulang di baris berikutnya.
 */
export function unitsPerLine(items: { reference_id: string | null; quantity: number; unit_conversion?: number }[], units: TransactionUnit[]) {
  const left = units.filter(u => !u.returned_at)
  return items.map(item => {
    const mine = left.filter(u => (u.variant_id ?? u.product_id) === item.reference_id)
    const serials = mine.filter(u => u.serial).slice(0, item.quantity * Math.max(item.unit_conversion ?? 1, 1))
    for (const u of serials) left.splice(left.indexOf(u), 1)
    return { serials: serials.map(u => u.serial!), until: (serials[0] ?? mine[0])?.warranty_until ?? null }
  })
}

/** Pilihan umum, ditambah nilai yang sudah tersimpan bila tidak lazim. */
export const warrantyChoices = (current: number) => [...new Set([0, 7, 30, 90, 180, 365, current])].sort((a, b) => a - b)

export function warrantyLength(days: number) {
  if (days === 0) return t('snWarrantyNone')
  if (days % 365 === 0) return t('snYears', { count: days / 365 })
  if (days % 30 === 0) return t('snMonths', { count: days / 30 })
  return t('snDays', { count: days })
}
