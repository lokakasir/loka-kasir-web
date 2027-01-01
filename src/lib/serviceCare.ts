import type { CareKind, CareReminder } from '@/api/serviceCare'
import { t } from '@/lib/i18n'

/** Sama dengan `CareKind.forVertical` di aplikasi kasir. */
const KIND_BY_VERTICAL: Record<string, CareKind> = { BENGKEL: 'PLATE', CUCI_MOBIL: 'PLATE', KONTER_HP: 'IMEI' }

export const CARE_VERTICALS = Object.keys(KIND_BY_VERTICAL)

export const careKindOf = (verticalCode?: string): CareKind => KIND_BY_VERTICAL[verticalCode?.toUpperCase() ?? ''] ?? 'PLATE'

/** Negatif bila tanggalnya sudah lewat. */
export function daysLeft(dueOn: string, now = new Date()) {
  const [y, m, d] = dueOn.slice(0, 10).split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000)
}

export const isDue = (r: CareReminder, now = new Date()) => r.status === 'OPEN' && daysLeft(r.due_on, now) <= 0

export function dueText(dueOn: string, now = new Date()) {
  const days = daysLeft(dueOn, now)
  return days === 0 ? t('careDueToday') : days > 0 ? t('careDueIn', { count: days }) : t('careDueAgo', { count: -days })
}

export const assetText = (r: Pick<CareReminder, 'asset_name' | 'asset_label'>) => [r.asset_name, r.asset_label].filter(Boolean).join(' ')

/** Judulnya masuk di tengah kalimat: "mengingatkan ganti oli untuk …". */
export function reminderMessage(r: CareReminder, store: string) {
  const title = r.title.charAt(0).toLowerCase() + r.title.slice(1)
  const values = { title, asset: assetText(r), store }
  return r.contact_name ? t('careMessage', { ...values, name: r.contact_name }) : t('careMessageNoName', values)
}

/** Tanggal yang sama sekian bulan lagi; 31 Januari + 1 bulan = 28 Februari. */
export function inMonths(months: number, now = new Date()) {
  const last = new Date(now.getFullYear(), now.getMonth() + months + 1, 0).getDate()
  const date = new Date(now.getFullYear(), now.getMonth() + months, Math.min(now.getDate(), last))
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
