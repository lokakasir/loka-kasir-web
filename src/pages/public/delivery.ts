import type { CourierOption } from '@/api/public'
import type { GeoPoint } from '@/lib/geoPoint'

export type ServiceType = 'pickup' | 'dine_in' | 'delivery'

export const DELIVERY_ADDRESS_ID = 'delivery-address'
export const DELIVERY_POINT_ID = 'delivery-point'

/** Di bawah ini pasti bukan alamat yang bisa didatangi; sama dengan server. */
export const MIN_ADDRESS = 8

export const addressComplete = (v: string) => v.trim().replace(/\s+/g, ' ').length >= MIN_ADDRESS

export interface DeliveryErrors {
  address?: string
  point?: string
}

/** Ongkir di keranjang: angkanya, sedang dihitung, atau alasan belum ada. */
export interface DeliveryFeeState {
  fee: number | null
  distanceKm: number | null
  loading: boolean
  /** Titiknya ada, tetapi ongkirnya tidak bisa diberikan. */
  failed: boolean
}

export const courierKey = (o: Pick<CourierOption, 'courier' | 'service'>) => `${o.courier}/${o.service}`

export interface SavedDelivery {
  address: string
  point: GeoPoint | null
}

const KEY = 'loka.public.delivery'

/** Alamat terakhir, tersimpan di HP pembeli sendiri. */
export function loadDelivery(): SavedDelivery {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SavedDelivery>
    const p = saved.point
    return {
      address: typeof saved.address === 'string' ? saved.address : '',
      point: p && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? { lat: p.lat, lng: p.lng } : null,
    }
  } catch {
    return { address: '', point: null }
  }
}

export function saveDelivery(value: SavedDelivery) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // Diabaikan: pembeli hanya perlu mengisi ulang lain kali.
  }
}
