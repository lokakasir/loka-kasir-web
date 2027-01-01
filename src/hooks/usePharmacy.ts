import { useQuery } from '@tanstack/react-query'
import { getPharmacySettings } from '@/api/pharmacy'
import type { PharmacyIdentity } from '@/components/pharmacy/PrescriptionPrint'
import { isPharmacyBusiness, tracksExpiry } from '@/lib/pharmacyBatches'
import { useAuthStore } from '@/store/authStore'
import { useOutletStore } from '@/store/outletStore'

/** Apakah usaha yang sedang dibuka berjenis Apotek. */
export const useIsPharmacy = () => useAuthStore(s => isPharmacyBusiness(s.user?.business))

/** Apakah usahanya mencatat tanggal kedaluwarsa, dengan atau tanpa nomor batch. */
export const useTracksExpiry = () => useAuthStore(s => tracksExpiry(s.user?.business))

/** Kop apotek untuk etiket dan salinan resep: outlet terpilih + apoteker. */
export function usePharmacyIdentity(): PharmacyIdentity {
  const outlet = useOutletStore(s => s.selected)
  const businessName = useAuthStore(s => s.user?.business?.business_name)
  const { data } = useQuery({ queryKey: ['pharmacy-settings'], queryFn: getPharmacySettings, select: r => r.data.data })
  return { ...data, name: outlet?.name || businessName || '', address: outlet?.address, phone: outlet?.phone }
}
