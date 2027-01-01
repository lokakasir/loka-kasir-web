import { activeLocale } from '@/lib/i18n'

const DATE_VALUE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/

/** Isian tanggal tersimpan sebagai "2027-01-03 17:00"; selain itu apa adanya.
 *  Jamnya jam toko, jadi tidak digeser ke zona waktu peramban. */
export function fieldValueText(raw: string): string {
  const value = raw.trim()
  const m = value.match(DATE_VALUE)
  if (!m) return value
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0))
  if (Number.isNaN(date.getTime())) return value
  const day = new Intl.DateTimeFormat(activeLocale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(date)
  return m[4] ? `${day}, ${new Intl.DateTimeFormat(activeLocale(), { hour: '2-digit', minute: '2-digit' }).format(date)}` : day
}
