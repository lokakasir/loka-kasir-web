import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { setActiveLocale, t } from '@/lib/i18n'
import OnlineDeliverySettings from './OnlineDeliverySettings'

vi.mock('./CourierAccountPanel', () => ({ default: () => null }))
beforeEach(() => setActiveLocale('id'))

const show = (mode: 'flat' | 'distance' | 'courier', fee: number, contactReady: boolean) => renderToStaticMarkup(
  <OnlineDeliverySettings
    value={{ online_delivery_fee_mode: mode, online_delivery_fee: fee, online_delivery_base_km: 2, online_delivery_per_km: 2500, online_delivery_max_km: 10 }}
    onChange={() => {}} qrisReady contactReady={contactReady} pointText="-6.1, 106.8" onPointText={() => {}}
  />,
)

it('mode kurir tanpa tarif cadangan menyebut pesanannya ditolak, bukan ongkir Rp 0', () => {
  expect(show('courier', 0, true)).toContain(t('crrFallbackOff'))
  expect(show('courier', 8000, true)).not.toContain(t('crrFallbackOff'))
  expect(show('distance', 0, true)).not.toContain(t('crrFallbackOff'))
})

it('kontak outlet yang kosong diperingatkan hanya pada mode kurir', () => {
  expect(show('courier', 0, false)).toContain(t('crrNeedsContact'))
  expect(show('courier', 0, true)).not.toContain(t('crrNeedsContact'))
  expect(show('flat', 0, false)).not.toContain(t('crrNeedsContact'))
})
