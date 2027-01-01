import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createStoreOrder, getPublicOrderStatus, getStoreMenu, quoteDelivery } from '@/api/public'
import { setActiveLocale, t } from '@/lib/i18n'
import { formatCurrency } from '@/lib/utils'
import PublicMenuPage from './PublicMenuPage'

vi.mock('@/api/public')
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }))

let host: HTMLDivElement, root: Root, client: QueryClient
const menu = {
  business_name: 'Arena', outlet_name: 'Utama', table_number: '', business_logo: null, mode: 'pickup',
  self_payment_enabled: true, pickup_payment: 'manual', pay_at_counter: true, prepay_dine_in: false,
  categories: [{ id: null, name: 'Minuman', products: [{ id: 'product-1', name: 'Kopi', sell_price: 5000, is_available: true, is_active: true, has_variant: false, attributes: [] }] }],
}
const wait = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
const buttons = () => Array.from(host.querySelectorAll('button'))
const button = (text: string) => buttons().find((b) => b.textContent?.trim() === text) ?? buttons().find((b) => b.textContent?.includes(text))
// Angka total beranimasi menuju nilainya.
const shows = (text: string) => act(async () => { await vi.waitFor(() => expect(host.textContent).toContain(text), { timeout: 3000 }) })

async function click(text: string) {
  const el = button(text)
  expect(el, text).toBeTruthy()
  await act(async () => { el!.click() })
  await wait(20)
}

async function fill(selector: string, value: string) {
  const el = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)
  expect(el, selector).toBeTruthy()
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
    el!.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function openCart(delivery: object | null) {
  vi.mocked(getStoreMenu).mockResolvedValue({ data: { data: { ...menu, delivery } } } as never)
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/o/store-token']}>
        <QueryClientProvider client={client}>
          <Routes><Route path="/o/:token" element={<PublicMenuPage mode="pickup" />} /></Routes>
        </QueryClientProvider>
      </MemoryRouter>,
    )
  })
  await wait(); await wait()
  await click('Kopi')
  await click(t('menuViewOrder'))
}

async function fillContact() {
  await fill('input[autocomplete="name"]', 'Rama')
  await fill('input[autocomplete="tel"]', '081234567890')
}

const geolocation = (impl: (ok: PositionCallback, fail: PositionErrorCallback) => void) =>
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: impl } })

beforeEach(() => {
  localStorage.clear()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  setActiveLocale('id')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.mocked(createStoreOrder).mockResolvedValue({ data: { data: { transaction_id: 'order-1', requires_prepayment: true } } } as never)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  client.clear()
  vi.clearAllMocks()
})

it('toko tanpa pesan antar tidak menampilkan pilihannya', async () => {
  await openCart(null)
  expect(button(t('dlvService'))).toBeUndefined()
  expect(host.querySelector('[data-testid="delivery-fields"]')).toBeNull()
})

it('tarif tetap: alamat wajib, titik lokasi opsional, ongkir masuk total', async () => {
  await openCart({ fee_mode: 'flat', fee: 10000 })
  await click(t('dlvService'))
  await shows(formatCurrency(15000))
  await fillContact()
  await click(t('menuSendOrder'))
  expect(host.textContent).toContain(t('errDeliveryAddress'))
  expect(document.activeElement?.id).toBe('delivery-address')
  expect(createStoreOrder).not.toHaveBeenCalled()

  await fill('#delivery-address', 'Jl. Mawar No. 12')
  await click(t('menuSendOrder'))
  expect(createStoreOrder).toHaveBeenCalledWith('store-token', expect.objectContaining({
    service_type: 'delivery', pay_at_counter: false, delivery: { address: 'Jl. Mawar No. 12', fee: 10000 },
  }))
  expect(quoteDelivery).not.toHaveBeenCalled()
})

it('menurut jarak: ongkir dihitung dari lokasi HP dan ikut dikirim', async () => {
  geolocation((ok) => ok({ coords: { latitude: -6.19, longitude: 106.82 } } as GeolocationPosition))
  vi.mocked(quoteDelivery).mockResolvedValue({ data: { data: { fee: 10500, distance_km: 2.9 } } } as never)
  await openCart({ fee_mode: 'distance', fee: 8000, max_km: 7 })
  await click(t('dlvService'))
  await fillContact()
  await fill('#delivery-address', 'Jl. Mawar No. 12')
  await click(t('menuSendOrder'))
  expect(host.textContent).toContain(t('errDeliveryPoint'))
  expect(createStoreOrder).not.toHaveBeenCalled()

  await click(t('dlvUseMyLocation'))
  await wait()
  expect(host.textContent).toContain(t('dlvPointSet'))
  await shows(formatCurrency(15500))
  await click(t('menuSendOrder'))
  expect(createStoreOrder).toHaveBeenCalledWith('store-token', expect.objectContaining({
    delivery: { address: 'Jl. Mawar No. 12', lat: -6.19, lng: 106.82, fee: 10500 },
  }))
})

it('izin lokasi ditolak: pembeli bisa menempel koordinat', async () => {
  geolocation((_, fail) => fail({ code: 1 } as GeolocationPositionError))
  vi.mocked(quoteDelivery).mockResolvedValue({ data: { data: { fee: 8000, distance_km: 1 } } } as never)
  await openCart({ fee_mode: 'distance', fee: 8000 })
  await click(t('dlvService'))
  await click(t('dlvUseMyLocation'))
  expect(host.textContent).toContain(t('dlvLocateDenied'))
  const manual = 'input[placeholder="-6.175392, 106.827153"]'
  await fill(manual, 'https://maps.app.goo.gl/AbC')
  await click(t('dlvManualApply'))
  expect(host.textContent).toContain(t('dlvManualUnreadable'))
  await fill(manual, '-6.18, 106.83')
  await click(t('dlvManualApply'))
  await wait()
  expect(quoteDelivery).toHaveBeenCalledWith('store-token', { lat: -6.18, lng: 106.83 })
  expect(host.textContent).toContain(t('dlvPointSet'))
})

it('di luar jangkauan: alasannya tampil dan pesanan tidak terkirim', async () => {
  geolocation((ok) => ok({ coords: { latitude: -6.6, longitude: 106.8 } } as GeolocationPosition))
  vi.mocked(quoteDelivery).mockRejectedValue({
    isAxiosError: true, response: { status: 422, data: { message: 'x', error: { code: 'DELIVERY_TOO_FAR' }, data: { max: 7 } } },
  })
  await openCart({ fee_mode: 'distance', fee: 8000, max_km: 7 })
  await click(t('dlvService'))
  await fillContact()
  await fill('#delivery-address', 'Jl. Mawar No. 12')
  await click(t('dlvUseMyLocation'))
  await wait()
  expect(host.textContent).toContain(t('errDeliveryTooFar', { max: 7 }))
  await click(t('menuSendOrder'))
  expect(createStoreOrder).not.toHaveBeenCalled()
})

it('status pesanan antar menyebut alamat, bukan meja atau ambil sendiri', async () => {
  vi.mocked(getPublicOrderStatus).mockResolvedValue({ data: { data: {
    transaction_id: 'order-1', bill_number: 'INV-1', order_type: { code: 'DLV' }, requires_prepayment: true, payment_status: 'paid',
    fulfillment_status: 'preparing', final_price: 15000, delivery: { address: 'Jl. Mawar No. 12', fee: 10000 },
  } } } as never)
  vi.mocked(getStoreMenu).mockResolvedValue({ data: { data: { ...menu, has_kitchen: true } } } as never)
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/o/store-token?order=order-1']}>
        <QueryClientProvider client={client}>
          <Routes><Route path="/o/:token" element={<PublicMenuPage mode="pickup" />} /></Routes>
        </QueryClientProvider>
      </MemoryRouter>,
    )
  })
  await wait(); await wait()
  expect(host.textContent).toContain('Jl. Mawar No. 12')
  expect(host.textContent).toContain(t('dlvPreparing'))
  expect(host.textContent).not.toContain(t('menuPreparingToTable'))
  expect(host.textContent).not.toContain(t('menuPickupReadyHint'))
})

const courierOptions = [
  { courier: 'gojek', service: 'instant', name: 'Gojek Instant', price: 14500, duration: '1 - 3' },
  { courier: 'grab', service: 'instant', name: 'Grab Instant', price: 16000, duration: '1 - 3' },
]

it('tarif kurir: termurah terpilih, pembeli bisa menggantinya, dan pilihannya ikut dikirim', async () => {
  geolocation((ok) => ok({ coords: { latitude: -6.19, longitude: 106.82 } } as GeolocationPosition))
  vi.mocked(quoteDelivery).mockResolvedValue({ data: { data: { fee: 14500, distance_km: 2.9, options: courierOptions } } } as never)
  await openCart({ fee_mode: 'courier', fee: 0 })
  await click(t('dlvService'))
  expect(host.textContent).toContain(t('crrFeeNote'))
  await fillContact()
  await fill('#delivery-address', 'Jl. Mawar No. 12')
  await click(t('dlvUseMyLocation'))
  await wait()
  await shows(formatCurrency(19500))
  await click('Grab Instant')
  await shows(formatCurrency(21000))
  expect(button('Grab Instant')?.getAttribute('aria-checked')).toBe('true')
  await click(t('menuSendOrder'))
  expect(createStoreOrder).toHaveBeenCalledWith('store-token', expect.objectContaining({
    delivery: { address: 'Jl. Mawar No. 12', lat: -6.19, lng: 106.82, fee: 16000, courier: 'grab', service: 'instant' },
  }))
})

it('tarif cadangan: tidak ada pilihan kurir dan tidak ada kurir yang dikirim', async () => {
  geolocation((ok) => ok({ coords: { latitude: -6.19, longitude: 106.82 } } as GeolocationPosition))
  vi.mocked(quoteDelivery).mockResolvedValue({ data: { data: { fee: 10500, distance_km: 2.9 } } } as never)
  await openCart({ fee_mode: 'courier', fee: 0 })
  await click(t('dlvService'))
  await fillContact()
  await fill('#delivery-address', 'Jl. Mawar No. 12')
  await click(t('dlvUseMyLocation'))
  await wait()
  await shows(formatCurrency(15500))
  expect(host.querySelector('[data-testid="courier-options"]')).toBeNull()
  await click(t('menuSendOrder'))
  expect(createStoreOrder).toHaveBeenCalledWith('store-token', expect.objectContaining({
    delivery: { address: 'Jl. Mawar No. 12', lat: -6.19, lng: 106.82, fee: 10500 },
  }))
})

async function openStatus(courier: object | undefined) {
  vi.mocked(getPublicOrderStatus).mockResolvedValue({ data: { data: {
    transaction_id: 'order-1', bill_number: 'INV-1', order_type: { code: 'DLV' }, requires_prepayment: true, payment_status: 'paid',
    fulfillment_status: 'preparing', final_price: 19500, delivery: { address: 'Jl. Mawar No. 12', fee: 14500, courier_name: 'Grab Instant', courier },
  } } } as never)
  vi.mocked(getStoreMenu).mockResolvedValue({ data: { data: { ...menu, has_kitchen: true } } } as never)
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/o/store-token?order=order-1']}>
        <QueryClientProvider client={client}>
          <Routes><Route path="/o/:token" element={<PublicMenuPage mode="pickup" />} /></Routes>
        </QueryClientProvider>
      </MemoryRouter>,
    )
  })
  await wait(); await wait()
}
const tracking = () => host.querySelector('[data-testid="courier-tracking"]')

it('pembeli mengikuti kurir: status, nama pengemudi, dan tautan lacak', async () => {
  await openStatus({ name: 'Gojek Instant', status: 'dropping_off', driver_name: 'Budi', driver_plate: 'B 1 A', tracking_url: 'https://lacak.example/1' })
  expect(tracking()?.textContent).toContain(t('crrOnTheWay'))
  expect(tracking()?.textContent).toContain('Budi · B 1 A')
  expect(tracking()?.querySelector('a')?.getAttribute('href')).toBe('https://lacak.example/1')
  // Dapur belum menandai siap, tetapi pesanannya jelas sudah berangkat.
  expect(host.textContent).toContain(t('dlvSent'))
  expect(host.textContent).not.toContain(t('dlvPreparing'))
  expect(host.textContent).not.toContain('Grab Instant')
})

it('kurir batal: pengemudi lama hilang dan tautan yang bukan https tidak dibuka', async () => {
  await openStatus({ name: 'Gojek Instant', status: 'courier_not_found', driver_name: 'Budi', tracking_url: 'javascript:alert(1)' })
  expect(tracking()?.textContent).toContain(t('crrLost'))
  expect(tracking()?.textContent).not.toContain('Budi')
  expect(tracking()?.querySelector('a')).toBeNull()
})
