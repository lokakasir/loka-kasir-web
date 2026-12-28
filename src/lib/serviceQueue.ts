/** Usaha yang menjalankan antrean jasa di samping kafenya (cuci mobil + kafe).
 *  Kembaran entity.ServiceQueueVerticals di server dan
 *  lib/app/config/service_queue.dart di aplikasi; ketiganya berubah bersamaan. */
export const SERVICE_QUEUE_VERTICALS = ['CUCI_MOBIL']

export const SERVICE_QUEUE_OPEN_STATUSES = ['received', 'processing', 'completed', 'ready_pickup']

export const PLATE_FIELD_KEY = 'plat_nomor'
export const CAR_TYPE_FIELD_KEY = 'jenis_mobil'

export const hasServiceQueue = (verticalCode?: string | null) =>
  SERVICE_QUEUE_VERTICALS.includes((verticalCode ?? '').toUpperCase())
