import type { MessageKey } from '@/lib/messages'
import type { CourierTracking } from '@/types'

const texts: Record<string, MessageKey> = {
  confirmed: 'crrFinding', scheduled: 'crrFinding', allocated: 'crrAllocated', picking_up: 'crrPickingUp',
  picked: 'crrPicked', in_transit: 'crrOnTheWay', dropping_off: 'crrOnTheWay', on_hold: 'crrOnHold',
  delivered: 'crrDelivered', cancelled: 'crrLost', rejected: 'crrLost', courier_not_found: 'crrLost',
  return_in_transit: 'crrReturned', returned: 'crrReturned', disposed: 'crrProblem',
}

export const courierStatusKey = (status: string): MessageKey => texts[status] ?? 'crrFinding'

const needsAttention = new Set(['on_hold', 'cancelled', 'rejected', 'courier_not_found', 'return_in_transit', 'returned', 'disposed'])
export const courierNeedsAttention = (status: string) => needsAttention.has(status)

const finished = new Set(['delivered', 'returned', 'disposed'])

const withCourier = new Set(['picked', 'in_transit', 'dropping_off', 'delivered'])

/** Kurir sudah membawa pesanannya keluar toko. */
export const courierHasOrder = (c?: CourierTracking | null) => !!c && withCourier.has(c.status)

/** Pesanan antar masih perlu diikuti: kurirnya belum dipanggil atau masih jalan. */
export const courierPending = (delivery?: { courier_name?: string | null; courier?: CourierTracking | null } | null) =>
  delivery?.courier ? !finished.has(delivery.courier.status) : !!delivery?.courier_name

/** Tautan pelacakan datang dari luar; hanya https yang dibuka. */
export const trackingUrl = (c?: CourierTracking | null) => (c?.tracking_url?.startsWith('https://') ? c.tracking_url : undefined)
