// Antrean Cuci (cuci mobil + kafe): hanya nota cuci yang tampil, platnya
// menonjol, dan mobil yang belum dibayar ditanyakan dulu sebelum diserahkan.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getTransactions, updateOrderStatus } from '@/api/transactions'
import { confirmDialog } from '@/lib/confirm'
import { useAuthStore } from '@/store/authStore'
import JobQueuePage from './JobQueuePage'

vi.mock('lottie-react', () => ({ default: () => null }))
vi.mock('@/components/layout/Header', () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }))
vi.mock('@/lib/confirm', () => ({ confirmDialog: vi.fn() }))
vi.mock('@/api/transactions', () => ({ getTransactions: vi.fn(), updateOrderStatus: vi.fn(() => Promise.resolve({})) }))

const car = (over: object) => ({
  transaction_id: 't1', bill_number: '261227-0001', fulfillment_status: 'completed', payment_status: 'unpaid',
  final_price: 50000, created_at: '2026-12-27T03:00:00Z', customer: { name: 'budi' },
  field_values: [
    { field_key: 'plat_nomor', label: 'Plat Nomor', value: 'B 1902 KZT' },
    { field_key: 'jenis_mobil', label: 'Jenis Mobil', value: 'Pajero putih' },
    { field_key: 'barang_di_mobil', label: 'Barang di Mobil', value: 'karpet' },
  ],
  ...over,
})

let host: HTMLDivElement
let root: Root

const open = async (code: string, archetype: string, rows: object[]) => {
  useAuthStore.setState({ user: { id: 'u1', business: { business_vertical: { code, order_archetype: archetype } } } as never })
  vi.mocked(getTransactions).mockResolvedValue({ data: { data: { results: rows } } } as never)
  await act(async () => {
    root.render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><JobQueuePage /></MemoryRouter></QueryClientProvider>)
  })
  await act(async () => { await new Promise(r => setTimeout(r, 0)) })
}
const press = async (label: string) => act(async () => {
  [...host.querySelectorAll('section button')].find(b => b.textContent === label)!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
})

beforeEach(() => {
  vi.clearAllMocks()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })

it('cuci mobil: hanya meminta status antrean cuci dan menampilkan platnya', async () => {
  await open('CUCI_MOBIL', 'PREPARED_ORDER', [car({})])
  expect(getTransactions).toHaveBeenCalledWith(expect.objectContaining({ fulfillment_status: 'received,processing,completed,ready_pickup' }))
  for (const text of ['B 1902 KZT', 'Pajero putih', 'Barang di Mobil: karpet', 'Finishing']) expect(host.textContent).toContain(text)
})

it('finishing dilanjutkan ke siap diambil, belum diserahkan', async () => {
  await open('CUCI_MOBIL', 'PREPARED_ORDER', [car({})])
  expect(host.textContent).not.toContain('Selesai, serahkan mobil')
  await press('Tandai siap diambil')
  expect(confirmDialog).not.toHaveBeenCalled()
  expect(updateOrderStatus).toHaveBeenCalledWith('t1', 'ready_pickup', 'u1')
})

it('mobil yang belum dibayar ditanyakan dulu', async () => {
  await open('CUCI_MOBIL', 'PREPARED_ORDER', [car({ fulfillment_status: 'ready_pickup' })])
  vi.mocked(confirmDialog).mockResolvedValueOnce(false)
  await press('Selesai, serahkan mobil')
  expect(confirmDialog).toHaveBeenCalledOnce()
  expect(updateOrderStatus).not.toHaveBeenCalled()

  vi.mocked(confirmDialog).mockResolvedValueOnce(true)
  await press('Selesai, serahkan mobil')
  expect(updateOrderStatus).toHaveBeenCalledWith('t1', 'picked_up', 'u1')
})

it('mobil yang sudah dibayar langsung diserahkan', async () => {
  await open('CUCI_MOBIL', 'PREPARED_ORDER', [car({ fulfillment_status: 'ready_pickup', payment_status: 'paid' })])
  await press('Selesai, serahkan mobil')
  expect(confirmDialog).not.toHaveBeenCalled()
  expect(updateOrderStatus).toHaveBeenCalledWith('t1', 'picked_up', 'u1')
})

it('laundry tidak berubah: status biasa, tanpa pertanyaan bayar', async () => {
  await open('LAUNDRY', 'DELAYED_SERVICE', [car({ field_values: [] })])
  expect(getTransactions).toHaveBeenCalledWith(expect.objectContaining({ fulfillment_status: 'open' }))
  expect(host.textContent).not.toContain('Finishing')
})

it('laundry menampilkan tahap cucian, janji selesai, dan Siap diambil', async () => {
  const due = { field_key: 'estimasi_selesai', label: 'Estimasi Selesai', value: '2027-01-03 17:00' }
  await open('LAUNDRY', 'DELAYED_SERVICE', [
    car({ id: 't1', fulfillment_status: 'processing', work_step: 'iron', field_values: [due] as never }),
    car({ id: 't2', fulfillment_status: 'completed', field_values: [] }),
  ])
  expect(host.textContent).toContain('Setrika')
  expect(host.textContent).toContain('Siap diambil')
  expect(host.textContent).toContain('3 Jan 2027, 17.00')
  expect(host.textContent).not.toContain('2027-01-03')
})
