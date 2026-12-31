export interface GeoPoint { lat: number; lng: number }

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)'

/** Bentuk titik yang biasa disalin orang dari Google Maps, dari yang paling tepat. */
const PATTERNS = [
  new RegExp(`!3d${NUM}!4d${NUM}`),
  new RegExp(`[?&](?:q|query|ll|destination)=(?:loc:)?${NUM}(?:,|%2C)\\+?${NUM}`, 'i'),
  new RegExp(`@${NUM},${NUM}`),
  new RegExp(`^\\(?\\s*${NUM}\\s*[,;\\s]\\s*${NUM}\\s*\\)?$`),
]

/**
 * Membaca titik dari koordinat ("-6.2, 106.8") atau tautan panjang Google Maps.
 * Tautan pendek (maps.app.goo.gl) tidak memuat koordinat, jadi hasilnya null.
 */
export function parsePoint(text: string): GeoPoint | null {
  const value = text.trim()
  for (const pattern of PATTERNS) {
    const match = value.match(pattern)
    if (!match) continue
    const lat = Number(match[1]), lng = Number(match[2])
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0)) return { lat, lng }
  }
  return null
}

export const formatPoint = (p: GeoPoint) => `${Number(p.lat.toFixed(6))}, ${Number(p.lng.toFixed(6))}`

export const mapUrl = (p: GeoPoint) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`

export type LocateFailure = 'denied' | 'unavailable'

/** Titik perangkat ini. Menolak dengan alasan yang bisa dijelaskan ke pemakai. */
export function locateDevice(): Promise<GeoPoint> {
  return new Promise((resolve, reject: (reason: LocateFailure) => void) => {
    if (!('geolocation' in navigator)) { reject('unavailable'); return }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(err.code === 1 ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    )
  })
}
