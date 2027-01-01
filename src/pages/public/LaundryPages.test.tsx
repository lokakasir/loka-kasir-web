import { act } from 'react'
import type { ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import LaundryPickupPage from './LaundryPickupPage'
import LaundryStatusPage from './LaundryStatusPage'
import { getLaundryPickup, getOrderStatus, requestLaundryPickup, type LaundryPickupInfo, type PublicOrderStatus } from '@/api/laundry'
import { fieldValueText } from '@/lib/fieldValue'
import { setActiveLocale } from '@/lib/i18n'

vi.mock('@/api/laundry', () => ({ getOrderStatus: vi.fn(), getLaundryPickup: vi.fn(), requestLaundryPickup: vi.fn() }))

const order: PublicOrderStatus = {
  business_name: 'laundry bersih', outlet_name: 'pusat', outlet_phone: '0812111222', customer_name: 'bu sari', bill_number: '270101-0001',
  locale: 'id', currency: 'IDR', status: 'processing', work_step: 'iron', steps: ['wash', 'iron', 'pack'], due: '2027-01-03 17:00',
  received_at: '2027-01-01T01:00:00Z', total: 35000, unpaid: 35000, items: [{ name: 'cuci setrika', quantity: 3.5, unit: 'kg' }], photos: [],
}
const shop: LaundryPickupInfo = { business_name: 'laundry bersih', outlet_name: 'pusat', outlet_phone: '0812111222', locale: 'id', currency: 'IDR', enabled: true, fee: 10000 }

let host: HTMLDivElement, root: Root
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 50)) })

async function open(page: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/x/tok']}><Routes><Route path="/x/:token" element={page} /></Routes></MemoryRouter>
      </QueryClientProvider>,
    )
  })
  await settle()
}
const openStatus = async (patch: Partial<PublicOrderStatus> = {}) => {
  vi.mocked(getOrderStatus).mockResolvedValue({ data: { data: { ...order, ...patch } } } as Awaited<ReturnType<typeof getOrderStatus>>)
  await open(<LaundryStatusPage />)
}
const openPickup = async (patch: Partial<LaundryPickupInfo> = {}) => {
  vi.mocked(getLaundryPickup).mockResolvedValue({ data: { data: { ...shop, ...patch } } } as Awaited<ReturnType<typeof getLaundryPickup>>)
  await open(<LaundryPickupPage />)
}
const fill = (selector: string, value: string) => act(async () => {
  const el = host.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const submit = async () => {
  await act(async () => { host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
  await settle()
}
const current = () => host.querySelector('[aria-current="step"]')?.textContent

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setActiveLocale('id')
  localStorage.clear()
  window.scrollTo = vi.fn() as typeof window.scrollTo
  vi.clearAllMocks()
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })

it('status menunjukkan tahap yang berjalan, janji selesai, dan sisa bayar', async () => {
  await openStatus()
  expect(current()).toBe('Setrika')
  expect(host.textContent).toContain('3 Jan 2027, 17.00')
  expect(host.textContent).toContain('Belum dibayar')
  expect(host.textContent).toContain('3,5 kg')
  expect(host.querySelector('a[href^="https://wa.me/62812111222"]')).not.toBeNull()
})

it('toko tanpa tahap cukup menampilkan Dikerjakan', async () => {
  await openStatus({ steps: [], work_step: null, unpaid: 0 })
  expect(current()).toBe('Dikerjakan')
  expect(host.querySelector('ol')?.textContent).not.toContain('Setrika')
  expect(host.textContent).toContain('Sudah lunas')
})

it('cucian yang diantar tidak menyuruh pelanggan datang', async () => {
  await openStatus({ status: 'completed', work_step: null, trip: { kind: 'delivery', status: 'on_the_way', scheduled_at: '2027-01-03T09:00:00Z' } })
  expect(host.querySelector('h2')?.textContent).toBe('Cucian sedang diantar')
  expect(host.textContent).not.toContain('Siap diambil')
})

it('pesanan batal tidak menampilkan tahap atau tagihan', async () => {
  await openStatus({ status: 'canceled' })
  expect(host.querySelector('ol')).toBeNull()
  expect(host.textContent).not.toContain('Belum dibayar')
})

it('tautan status yang salah memberi petunjuk', async () => {
  vi.mocked(getOrderStatus).mockRejectedValue(new Error('404'))
  await open(<LaundryStatusPage />)
  await act(async () => { await new Promise((r) => setTimeout(r, 1200)) })
  expect(host.textContent).toContain('tidak ditemukan')
})

it('minta jemput menolak isian kosong, lalu mengirim waktu dan alamatnya', async () => {
  vi.mocked(requestLaundryPickup).mockResolvedValue({ data: { data: null } } as Awaited<ReturnType<typeof requestLaundryPickup>>)
  await openPickup()
  expect(host.textContent).toContain('Ongkir jemput Rp')
  await submit()
  expect(requestLaundryPickup).not.toHaveBeenCalled()
  expect(host.textContent).toContain('Isi nama Anda.')
  expect(document.activeElement?.id).toBe('pickup-name')

  await fill('#pickup-name', 'Sari')
  await fill('#pickup-phone', '0812 3456 7890')
  await fill('textarea', 'Jl. Melati No. 5, pagar hijau')
  await fill('input[type=date]', '2099-01-05')
  await fill('input[type=time]', '10:00')
  await submit()
  expect(requestLaundryPickup).toHaveBeenCalledWith('tok', expect.objectContaining({
    name: 'Sari', phone: '0812 3456 7890', address: 'Jl. Melati No. 5, pagar hijau', scheduled_at: new Date('2099-01-05T10:00').toISOString(),
  }))
  expect(host.textContent).toContain('Permintaan jemput terkirim')
})

it('waktu yang sudah lewat ditolak sebelum dikirim', async () => {
  await openPickup()
  await fill('input[type=date]', '2020-01-05')
  await submit()
  expect(host.textContent).toContain('Pilih waktu yang belum lewat.')
})

it('toko yang mematikan jemput tidak menampilkan formulir', async () => {
  await openPickup({ enabled: false })
  expect(host.querySelector('form')).toBeNull()
  expect(host.textContent).toContain('belum melayani jemput')
})

it('tanggal isian nota dibaca sebagai tanggal, isian lain apa adanya', () => {
  expect(fieldValueText('2027-01-03')).toBe('Min, 3 Jan 2027')
  expect(fieldValueText('2027-01-03 17:00')).toBe('Min, 3 Jan 2027, 17.00')
  expect(fieldValueText(' 3.5 ')).toBe('3.5')
  expect(fieldValueText('Lavender')).toBe('Lavender')
})
