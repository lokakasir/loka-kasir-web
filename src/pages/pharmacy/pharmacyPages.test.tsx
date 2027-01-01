// Halaman khusus apotek, dengan respons berbentuk sama seperti controller Go —
// dan bukti bahwa usaha jenis lain tidak melihat satu pun isiannya.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => [] as { method: string; url: string; body?: unknown }[])
const flags = vi.hoisted(() => ({ scan: false }))

vi.mock('@/lib/invoiceScan', async original => ({
  ...await original<typeof import('@/lib/invoiceScan')>(), get INVOICE_SCAN_ENABLED() { return flags.scan },
}))

vi.mock('lottie-react', () => ({ default: () => null }))
vi.mock('@/lib/axios', () => {
  const po = {
    id: 'po1', po_number: 'PO-77', status: 'ordered', order_date: '2026-12-01', total_amount: 500000, supplier: { id: 's1', name: 'PBF Sehat' },
    received_amount: 0, paid_amount: 0, payable_balance: 0, payment_status: 'none', created_at: '2026-12-01T03:00:00Z',
    items: [{ id: 'item1', item_type: 'product', product_id: 'prod1', variant_id: null, name: 'Amoxicillin', raw_material_name: 'Amoxicillin', unit_alias: 'kapsul', unit_name: 'Box', unit_conversion: 100,
      quantity_ordered: 200, quantity_received: 0, unit_cost: 500, subtotal: 100000 }],
  }
  const received = { ...po, id: 'po2', po_number: 'PO-78', status: 'received' }
  const lines = [{ kind: 'COMPOUND', name: 'Puyer batuk', form: 'puyer', quantity: 10, unit: 'bungkus', signa: '3 x sehari 1 bungkus', instruction: 'sesudah makan', external_use: false, beyond_use_date: '2027-01-15',
    components: [{ product_id: 'prod1', variant_id: null, name: 'GG', quantity: 5, dose: '50 mg' }] }]
  const byUrl = (url: string): unknown => {
    if (url === '/purchase-order') return { status: true, data: [{ ...po, items: [] }, { ...received, items: [] }], pagination: { page: 1, limit: 20, total: 2 } }
    if (url === '/purchase-order/po1') return { status: true, data: po }
    if (url.endsWith('/payments')) return { status: true, data: { purchase_order_id: 'po1', received_amount: 0, paid_amount: 0, balance: 0, payment_status: 'none', days_overdue: 0, payments: [] } }
    if (url === '/pharmacy/settings') return { status: true, data: { pharmacist_name: 'Apt. Rina', pharmacist_license: 'SIPA-1', pharmacy_license: 'SIA-9', expiry_warning_days: 90, block_expired_sale: true, default_tuslah: 2000, default_embalase: 1000 } }
    if (url === '/pharmacy/expiring') return { status: true, data: { warning_days: 90, expired: [], soon: [], expired_value: 0, soon_value: 0 } }
    if (url === '/pharmacy/unbatched') return { status: true, data: [{ product_id: 'prod1', product_variant_id: null, outlet_id: 'o1', outlet_name: 'Pusat', product_name: 'Cetirizine', drug_class: 'KERAS', stock: 30, batched: 10, unbatched: 20 }] }
    if (url === '/pharmacy/order-letters') return { status: true, data: [{ id: 'l1', number: 'SP-N/001/I/2027', letter_type: 'NARKOTIKA', letter_date: '2027-01-01', supplier_name: 'PBF Kimia', supplier_address: 'Jl. A', po_number: 'PO-77', pharmacist_name: 'Apt. Rina', pharmacist_license: 'SIPA-1', pharmacy_license: 'SIA-9', pharmacy_name: 'Apotek Uji', pharmacy_address: 'Jl. B', pharmacy_phone: '', note: '', voided_at: null, void_reason: null, copies: 3, missing: ['SUPPLIER_PHONE', 'PHARMACY_CITY'],
      lines: [{ product_id: 'p', variant_id: null, name: 'Codein', active_substance: 'Codein', strength_form: 'Tablet 10 mg', quantity: 20, quantity_text: 'dua puluh', unit: 'tablet' }] }] }
    if (url === '/pharmacy/purchase-returns') return { status: true, data: [{ id: 'r1', number: 'RT-1', outlet_id: 'o1', supplier_id: 's1', supplier_name: 'PBF Sehat', purchase_order_id: null, po_number: null, reason: 'EXPIRED', note: '', amount: 50000, credited_amount: 20000, remaining_credit: 30000, credit_closed_at: null, credit_close_note: null, returned_at: '2026-12-20T03:00:00Z', voided_at: null, void_reason: null, lines: null }] }
    if (url === '/pharmacy/purchase-orders/po2/returnable') return { status: true, data: [{ purchase_order_item_id: 'item9', product_id: 'prod1', variant_id: null, name: 'Amoxicillin', received: 200, returned: 50, unit_cost: 500 }] }
    if (url === '/pharmacy/batch') return { status: true, data: [{ id: 'b1', product_id: 'prod1', batch_code: 'LOT1', expiry_date: '2027-02-01T00:00:00Z', quantity: 80, initial_quantity: 100 }] }
    if (url === '/pharmacy/prescriptions') return { status: true, data: [{ id: 'x1', transaction_id: 't1', bill_number: 'INV-9', number: 'R-12', prescribed_on: '2027-01-01', doctor_name: 'dr. Sari', doctor_license: '', patient_name: 'Pak Dodi', patient_age: '40 th', patient_address: '', patient_phone: '', note: '', tuslah: 2000, embalase: 1000, lines, created_at: '2027-01-01T03:00:00Z' }] }
    if (url === '/pharmacy/lost-sales') return { status: true, data: { requests: 2, estimated_value: 90000, top: [{ product_id: null, name: 'Insulin', requests: 2, quantity: 3, estimated_value: 90000 }], entries: [{ id: 'z', product_id: null, name: 'Insulin', quantity: 3, estimated_value: 90000, reason: 'OUT_OF_STOCK', note: '', created_by_name: 'Kasir', created_at: '2026-12-30T03:00:00Z' }] } }
    if (url === '/pharmacy/report/sipnap') return { status: true, data: { month: '2027-01', rows: [{ product_id: 'p', name: 'Codein', drug_class: 'NARKOTIKA', special_class: '', active_substance: 'Codein', strength_form: 'Tablet 10 mg', unit: 'tablet', opening: 11, received_pbf: 22, received_other: 0, dispensed: 3, returned_pbf: 0, other_out: 0, closing: 30 }] } }
    if (url === '/pharmacy/report/pareto') return { status: true, data: { total_revenue: 100, counts: { A: 1, B: 0, C: 0 }, rows: [{ product_id: 'p', name: 'Paracetamol', quantity: 9, revenue: 100, profit: 30, share: 100, cumulative: 100, class: 'A', stock: 4 }] } }
    if (url === '/pharmacy/invoice-scan') return { status: true, data: { supplier_id: null, supplier_name: 'PBF Sehat', invoice_number: 'F-1', invoice_date: '2026-12-02', due_date: '', total: 90000, warnings: null,
      lines: [
        { name: 'AMOXICILLIN 500', quantity: 1, unit: 'BOX', unit_cost: 0, amount: 45000, batch_code: 'AA1', expiry_date: '2028-05-31', matches: [{ product_id: 'prod1', variant_id: null, name: 'Amoxicillin', variant_name: '', score: 0.8 }] },
        { name: 'KASA STERIL', quantity: 5, unit: 'PCS', unit_cost: 9000, amount: 45000, batch_code: '', expiry_date: '', matches: null },
      ] } }
    return { status: true, data: [] }
  }
  const record = (method: string) => (url: string, body?: unknown) => {
    calls.push({ method, url, body })
    return Promise.resolve({ data: method === 'post' && url === '/pharmacy/purchase-returns' ? { status: true, data: { number: 'RT-2' } } : byUrl(url) })
  }
  return { default: { get: record('get'), post: record('post'), put: record('put'), patch: record('patch'), delete: record('delete'), interceptors: { request: { use() {} }, response: { use() {} } } } }
})

import { useAuthStore } from '@/store/authStore'
import { useOutletStore } from '@/store/outletStore'
import PurchaseOrdersPage from '@/pages/inventory/PurchaseOrdersPage'
import ExpiryPage from '@/pages/inventory/ExpiryPage'
import PharmacyReportPage from '@/pages/reports/PharmacyReportPage'
import PharmacySettingsPage from '@/pages/settings/PharmacySettingsPage'
import { NAV_ITEMS } from '@/components/layout/navItems'
import { t } from '@/lib/i18n'
import LostSalesPage from './LostSalesPage'
import OrderLettersPage from './OrderLettersPage'
import PrescriptionsPage from './PrescriptionsPage'
import PurchaseReturnsPage from './PurchaseReturnsPage'

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  calls.length = 0
  useOutletStore.setState({ selected: { id: 'o1', name: 'Pusat', address: 'Jl. B', phone: null } as never })
  window.print = vi.fn()
})
afterEach(() => { flags.scan = false })
afterEach(() => { act(() => root.unmount()); host.remove() })

const wait = (ms = 50) => act(async () => { await new Promise(r => setTimeout(r, ms)) })
function login(vertical: string) {
  useAuthStore.setState({ token: 'x', user: { id: 'u', role: { code: 'OWNER', name: 'Owner' }, permissions: [],
    business: { business_name: 'Apotek Uji', owner_name: 'Uji', business_vertical: { code: vertical }, membership: { status: 'ACTIVE', tier: 'pro', is_active: true, end_date: '2099-12-31T00:00:00Z' } } } as never })
}
async function render(el: React.ReactElement, path = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={[path]}>{el}</MemoryRouter></QueryClientProvider>) })
  await wait()
}
const text = () => document.body.textContent ?? ''
const button = (label: string) => Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === label)!
const click = async (el: HTMLElement) => { await act(async () => { el.click() }); await wait() }
async function type(el: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const field = (label: string) => document.querySelector(`[aria-label="${label}"]`) as HTMLInputElement

async function openReceive() {
  await render(<PurchaseOrdersPage />)
  const row = Array.from(document.querySelectorAll('tr')).find(tr => tr.textContent?.includes('PO-77'))!
  await click(Array.from(row.querySelectorAll('button')).find(b => b.textContent?.includes(t('actionView')))!)
  await click(button(t('poReceiveGoods')))
}
const receiveBody = () => calls.find(c => c.url === '/purchase-order/po1/receive')?.body as { items: unknown[] } | undefined

describe('apotek', () => {
  it('Terima Barang mengirim batch dalam satuan dasar', async () => {
    login('APOTEK')
    await openReceive()
    await click(button(t('apkBatchAdd')))
    await type(field(`${t('pharmBatchCode')} Amoxicillin`), 'LOT9')
    await type(field(`${t('pharmExpiryDate')} Amoxicillin`), '2028-01-31')
    await click(button(t('poConfirmReceipt')))
    expect(receiveBody()?.items).toEqual([{ item_id: 'item1', quantity_received: 200, unit_cost: 500, batches: [{ batch_code: 'LOT9', expiry_date: '2028-01-31', quantity: 200 }] }])
  })

  it('batch yang setengah terisi menahan penerimaan', async () => {
    login('APOTEK')
    await openReceive()
    await click(button(t('apkBatchAdd')))
    await type(field(`${t('pharmBatchCode')} Amoxicillin`), 'LOT9')
    await click(button(t('poConfirmReceipt')))
    expect(receiveBody()).toBeUndefined()
  })

  it('baca foto faktur ditunda: tombolnya tidak tampil', async () => {
    const { INVOICE_SCAN_ENABLED } = await vi.importActual<typeof import('@/lib/invoiceScan')>('@/lib/invoiceScan')
    expect(INVOICE_SCAN_ENABLED).toBe(false)
    login('APOTEK')
    await openReceive()
    expect(document.querySelector('input[type="file"]')).toBeNull()
  })

  it('foto faktur mengisi jumlah, harga, dan batch; yang tak dikenali disebut', async () => {
    flags.scan = true
    login('APOTEK')
    await openReceive()
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'faktur.jpg', { type: 'image/jpeg' })] })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    await wait()
    expect(text()).toContain('KASA STERIL')
    expect(receiveBody()).toBeUndefined() // belum menyimpan apa pun
    await click(button(t('poConfirmReceipt')))
    expect(receiveBody()?.items).toEqual([{ item_id: 'item1', quantity_received: 100, unit_cost: 450, batches: [{ batch_code: 'AA1', expiry_date: '2028-05-31', quantity: 100 }] }])
  })

  it('surat pesanan tampil dan tercetak dengan jumlah berhuruf', async () => {
    login('APOTEK')
    await render(<OrderLettersPage />)
    expect(text()).toContain('SP-N/001/I/2027')
    await click(button(t('apkPrint')))
    const sheet = document.getElementById('pharmacy-print-area')!
    expect(sheet.textContent).toContain('SURAT PESANAN NARKOTIKA')
    expect(sheet.textContent).toContain('dua puluh')
    expect(sheet.textContent).toContain('SIA-9')
    expect(sheet.textContent).toContain(', 1 Januari 2027')
    // Tiga rangkap asli: dua untuk distributor, satu arsip.
    expect(Array.from(sheet.querySelectorAll('section')).map(x => x.textContent?.match(/Rangkap \d dari \d · [a-z ]+/)?.[0])).toEqual([
      'Rangkap 1 dari 3 · untuk distributor ', 'Rangkap 2 dari 3 · untuk distributor ', 'Rangkap 3 dari 3 · arsip apotek '])
    expect(text()).toContain(t('apkLetterMissing', { fields: `${t('apkMissing_SUPPLIER_PHONE')}, ${t('apkMissing_PHARMACY_CITY')}` }))
  })

  it('retur dari pembelian: batch dan jumlah dikirim, melebihi sisa ditolak', async () => {
    login('APOTEK')
    await render(<PurchaseReturnsPage />, '/?po=po2')
    expect(text()).toContain('RT-1')
    const qty = field(`${t('pharmQuantity')} Amoxicillin`)
    // Batas jumlah mengikuti isi batch (80), bukan sisa pembeliannya (150).
    await type(qty, '81')
    expect(text()).toContain(t('apkReturnMax', { count: '80' }))
    expect(button(t('apkReturnSave')).disabled).toBe(true)
    await type(qty, '80')
    await click(button(t('apkReturnSave')))
    expect(calls.find(c => c.method === 'post')?.body).toMatchObject({ purchase_order_id: 'po2', reason: 'EXPIRED', lines: [{ purchase_order_item_id: 'item9', product_id: 'prod1', batch_id: 'b1', quantity: 80 }] })
  })

  it('resep: etiket racikan tercetak dengan aturan pakai', async () => {
    login('APOTEK')
    await render(<PrescriptionsPage />)
    await click(Array.from(document.querySelectorAll('tr')).find(tr => tr.textContent?.includes('Pak Dodi')) as HTMLElement)
    await click(button(t('apkRxLabel')))
    const sheet = document.getElementById('pharmacy-print-area')!
    expect(sheet.querySelectorAll('section')).toHaveLength(1)
    expect(sheet.textContent).toContain('3 x sehari 1 bungkus')
    expect(sheet.textContent).toContain('Pak Dodi')
  })

  it('penjualan tertolak, SIPNAP, Pareto, pengaturan, dan stok tanpa batch tampil', async () => {
    login('APOTEK')
    await render(<LostSalesPage />)
    expect(text()).toContain('Insulin')
    await render(<PharmacyReportPage />)
    await click(document.querySelector('[data-pharm-tab="sipnap"]') as HTMLElement)
    expect(text()).toContain('Tablet 10 mg')
    await click(document.querySelector('[data-pharm-tab="pareto"]') as HTMLElement)
    expect(text()).toContain('Paracetamol')
    await render(<PharmacySettingsPage />)
    expect(Array.from(document.querySelectorAll('input')).map(i => i.value)).toEqual(expect.arrayContaining(['SIA-9', '2000', '1000']))
    await render(<ExpiryPage />)
    expect(text()).toContain('Cetirizine')
    // Obat yang sudah di rak: dibuka dengan "sudah terhitung di stok" menyala.
    await click(button(t('apkBatchAdd')))
    expect((document.querySelector('[role="dialog"] input[type="checkbox"]') as HTMLInputElement).checked).toBe(true)
  })
})

describe('jenis usaha lain', () => {
  it('Terima Barang tetap seperti sebelumnya', async () => {
    login('RETAIL')
    await openReceive()
    expect(document.querySelector('[data-batch-input]')).toBeNull()
    expect(document.querySelector('input[type="file"]')).toBeNull()
    expect(text()).not.toContain(t('apkLetterCreate'))
    await click(button(t('poConfirmReceipt')))
    expect(receiveBody()?.items).toEqual([{ item_id: 'item1', quantity_received: 200, unit_cost: 500 }])
    expect(calls.some(c => c.url.startsWith('/pharmacy'))).toBe(false)
  })
  it('kelontong mengisi tanggal kedaluwarsa tanpa nomor batch', async () => {
    login('MINIMARKET')
    await openReceive()
    await click(button(t('expDateAdd')))
    expect(field(`${t('pharmBatchCode')} Amoxicillin`)).toBeNull()
    await type(field(`${t('pharmExpiryDate')} Amoxicillin`), '2028-01-31')
    await click(button(t('poConfirmReceipt')))
    expect(receiveBody()?.items).toEqual([{ item_id: 'item1', quantity_received: 200, unit_cost: 500, batches: [{ batch_code: '', expiry_date: '2028-01-31', quantity: 200 }] }])

    await render(<ExpiryPage />)
    expect(text()).toContain(t('expUndatedTitle'))
    expect(text()).not.toMatch(/batch|obat/i)
    await click(button(t('expDateAdd')))
    await type(document.querySelector('[role="dialog"] input[type="date"]') as HTMLInputElement, '2028-02-01')
    await click(button(t('actionAdd')))
    expect(calls.find(c => c.method === 'post' && c.url === '/pharmacy/batch')?.body).toMatchObject({ batch_code: '', expiry_date: '2028-02-01', quantity: 20, from_existing_stock: true })
  })
  it('seluruh menu apotek dibatasi jenis usahanya', () => {
    const items = NAV_ITEMS.filter(i => i.path.startsWith('/pharmacy/'))
    expect(items).toHaveLength(4)
    for (const item of items) expect(item.verticals).toEqual(['APOTEK'])
  })
})
