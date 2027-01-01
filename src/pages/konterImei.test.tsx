// Stok per IMEI dan garansi konter HP, dengan respons berbentuk sama seperti
// controller Go.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const A = '356938035643809'
const B = '490154203237518'
const calls = vi.hoisted(() => [] as { method: string; url: string; body?: unknown }[])

vi.mock('lottie-react', () => ({ default: () => null }))
vi.mock('@/lib/axios', () => {
  const A = '356938035643809'
  const unit = { id: 'u1', product_id: 'p1', variant_id: null, serial: A, quantity: 1, warranty_days: 30, warranty_until: '2027-01-20', returned_at: null }
  const sold = { ...unit, product_name: 'Redmi Note 14', variant_name: null, transaction_id: 't1', bill_number: 'INV-1', sold_at: '2026-12-21T03:00:00Z', outlet_name: 'Pusat', customer_name: 'Rina', customer_phone: '081234567890', warranty_active: true, status: 'SOLD', open_claims: 0 }
  const refunded = { ...sold, id: 'u9', bill_number: 'INV-9', customer_name: 'Dodi', warranty_active: false, status: 'RETURNED' }
  const claim = { id: 'c1', unit_id: 'u1', transaction_id: 't1', bill_number: 'INV-1', product_name: 'Redmi Note 14', variant_name: null, serial: A, customer_name: 'Rina', customer_phone: '081234567890', warranty_until: '2027-01-20', complaint: 'Layar bergaris', resolution: '', status: 'OPEN', created_at: '2026-12-28T03:00:00Z', closed_at: null }
  const byUrl = (url: string): unknown => {
    if (url === '/serials/products') return [{ product_id: 'p1', product_name: 'Redmi Note 14', variant_id: null, variant_name: null, stock: 5, registered: 3 }]
    if (url === '/serials/stock') return [{ id: 's1', serial: '352099001761481', outlet_id: 'o1', outlet_name: 'Pusat', product_id: 'p1', product_name: 'Redmi Note 14', variant_id: null, variant_name: null, po_number: 'PO-7', created_at: '2026-12-20T03:00:00Z' }]
    if (url === '/serials/sold') return [sold, refunded]
    if (url === '/serials/claims') return [claim]
    if (url === '/serials/history') return { serial: A, stock: null, sales: [sold], claims: [claim], visits: null }
    if (url === '/transaction/t1') return { transaction_id: 't1', bill_number: 'INV-1', created_at: '2026-12-21T03:00:00Z', payment_status: 'paid', items: [
      { id: 'i1', item_type: 'PRODUCT', reference_id: 'p1', serial_product_id: 'p1', name: 'Redmi Note 14', quantity: 2, unit_conversion: 1, total: 5398000, attributes: [] },
    ], units: [unit], final_price: 5398000 }
    if (url === '/transaction/t2') return { transaction_id: 't2', bill_number: 'INV-2', created_at: '2027-01-02T03:00:00Z', payment_status: 'paid', items: [], units: [], final_price: 2000000, trade_ins: [
      { id: 'ti1', product_name: 'iPhone 11 Bekas', variant_name: null, serial: A, serial2: '490154203237518', value: 2500000, credit: 2000000, cash_out: 500000, note: '', status: 'TAKEN' },
    ] }
    if (url === '/outlet-stock/all') return [
      { id: 'os1', outlet_id: 'o1', product_id: 'p1', quantity: 5, is_available: true, product: { id: 'p1', name: 'Redmi Note 14', track_stock: true, track_serial: true } },
      { id: 'os2', outlet_id: 'o1', product_id: 'p2', quantity: 9, is_available: true, product: { id: 'p2', name: 'Charger 25W', track_stock: true, track_serial: false } },
    ]
    return []
  }
  const record = (method: string) => (url: string, body?: unknown) => {
    calls.push({ method, url, body })
    return Promise.resolve({ data: { status: true, data: byUrl(url) } })
  }
  return { default: { get: record('get'), post: record('post'), put: record('put'), patch: record('patch'), delete: record('delete'), interceptors: { request: { use() {} }, response: { use() {} } } } }
})

import { t } from '@/lib/i18n'
import { mistypedSerials, parseSerials, unitsPerLine, warrantyChoices, warrantyLength } from '@/lib/serials'
import TransactionDetailModal from '@/components/transactions/TransactionDetailModal'
import TransactionRefundModal from '@/components/transactions/TransactionRefundModal'
import { useAuthStore } from '@/store/authStore'
import { useOutletStore } from '@/store/outletStore'
import StockCurrentPage from './inventory/StockCurrentPage'
import SerialsPage from './SerialsPage'

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  calls.length = 0
  window.open = vi.fn()
  useAuthStore.setState({ token: 'x', user: { id: 'u', role: { code: 'OWNER', name: 'Owner' }, permissions: [],
    business: { business_name: 'Jaya Cell', owner_name: 'Uji', business_vertical: { code: 'KONTER_HP' }, membership: { status: 'ACTIVE', tier: 'pro', is_active: true, end_date: '2099-12-31T00:00:00Z' } } } as never })
})
afterEach(() => { act(() => root.unmount()); host.remove() })

const wait = (ms = 50) => act(async () => { await new Promise(r => setTimeout(r, ms)) })
async function render(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={qc}><MemoryRouter>{el}</MemoryRouter></QueryClientProvider>) })
  await wait()
}
const text = () => document.body.textContent ?? ''
const button = (label: string) => Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes(label))!
const click = async (el: HTMLElement) => { await act(async () => { el.click() }); await wait() }
const type = async (value: string) => {
  const el = document.querySelector('textarea')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const sent = (method: string, url: string) => calls.filter(c => c.method === method && c.url === url).map(c => c.body)

describe('nomor seri', () => {
  it('dibersihkan dan diperiksa seperti di aplikasi', () => {
    expect(parseSerials(` 3569-3803 5643809\n${B}\n`)).toEqual({ serials: [A, B] })
    expect(parseSerials(`${A}\n${A}`)).toEqual({ error: t('snDuplicate', { serial: A }) })
    expect(parseSerials('12')).toEqual({ error: t('snBadLength', { serial: '12' }) })
    expect(parseSerials(`${A},${B}`, 1)).toEqual({ error: t('snFull', { max: 1 }) })
    expect(mistypedSerials(`${A}\n356938035643808\nSN-77`)).toEqual(['356938035643808'])
  })

  it('HP dua SIM satu baris, dan kedua nomornya tidak boleh terulang', () => {
    expect(parseSerials(`${A} / ${B}`, 1)).toEqual({ serials: [`${A}/${B}`] })
    expect(parseSerials(`${A}/${B}\n${B}`)).toEqual({ error: t('snDuplicate', { serial: B }) })
    expect(parseSerials('SN/1234')).toEqual({ serials: ['SN1234'] })
  })

  it('barang yang sama di dua baris tidak mengulang IMEI-nya', () => {
    const unit = (id: string, serial: string | null) => ({ id, product_id: 'p1', variant_id: null, serial, quantity: 1, warranty_days: 7, warranty_until: '2027-01-08', returned_at: null })
    const lines = unitsPerLine([{ reference_id: 'p1', quantity: 1 }, { reference_id: 'p1', quantity: 1 }, { reference_id: 'x', quantity: 1 }], [unit('1', A), unit('2', B)])
    expect(lines.map(l => l.serials)).toEqual([[A], [B], []])
    expect(lines.map(l => l.until)).toEqual(['2027-01-08', '2027-01-08', null])
  })

  it('garansi yang tidak lazim tetap bisa dipilih', () => {
    expect(warrantyChoices(14)).toContain(14)
    expect([0, 14, 30, 365].map(warrantyLength)).toEqual([t('snWarrantyNone'), t('snDays', { count: 14 }), t('snMonths', { count: 1 }), t('snYears', { count: 1 })])
  })
})

describe('tukar tambah', () => {
  it('tampil di detail nota', async () => {
    await render(<TransactionDetailModal transactionId="t2" onClose={() => undefined} onRefund={() => undefined} onCancel={() => undefined} onDelete={() => undefined} />)
    expect(text()).toContain('iPhone 11 Bekas')
    expect(text()).toContain(`${A} / ${B}`)
    expect(text()).toContain(t('tiCashOut'))
  })

  it('refund menanyakan nasib HP lama', async () => {
    await render(<TransactionRefundModal transactionId="t2" onClose={() => undefined} onSuccess={() => undefined} />)
    expect(text()).toContain('500.000')
    await type('Batal beli')
    await click(Array.from(document.querySelectorAll<HTMLInputElement>('input[type=radio]'))[1])
    await click(button(t('txRefundAction')))
    expect(sent('put', '/transaction/refund/t2')).toEqual([{ reason: 'Batal beli', trade_in: 'cash' }])
  })
})

describe('IMEI & garansi', () => {
  it('melengkapi IMEI stok lama', async () => {
    await render(<SerialsPage />)
    expect(text()).toContain(t('snMissing', { count: 2 }))
    await click(button('Redmi Note 14'))
    await type(`${A}\n${B}`)
    await click(button(t('snRegister')))
    expect(sent('post', '/serials/stock')).toEqual([{ product_id: 'p1', variant_id: null, serials: [A, B] }])
  })

  it('membuat klaim lalu menutupnya dengan hasil', async () => {
    await render(<SerialsPage />)
    await click(button(t('snTabSold')))
    const refunded = Array.from(document.querySelectorAll('li')).find(li => li.textContent?.includes('Dodi'))!
    expect(refunded.textContent).toContain(t('snReturned'))
    expect(refunded.textContent).not.toContain(t('snClaimCreate'))
    await click(button(t('snClaimCreate')))
    await type('Layar bergaris')
    await click(button(t('actionSave')))
    expect(sent('post', '/serials/claims')).toEqual([{ unit_id: 'u1', complaint: 'Layar bergaris' }])

    await click(button(t('snTabClaimsCount', { count: 1 })))
    await click(button(t('snClaimReject')))
    await type('Kena air')
    await click(button(t('actionSave')))
    expect(sent('put', '/serials/claims/c1')).toEqual([{ status: 'REJECTED', resolution: 'Kena air' }])
  })

  it('detail nota menampilkan IMEI dan bisa dibetulkan', async () => {
    const none = () => undefined
    await render(<TransactionDetailModal transactionId="t1" onClose={none} onRefund={none} onCancel={none} onDelete={none} />)
    expect(text()).toContain(t('snReceiptSerial', { serial: A }))
    await click(button(t('snBillEdit')))
    await type(`${A}\n${B}`)
    await click(button(t('actionSave')))
    expect(sent('put', '/serials/transactions/t1')).toEqual([{ units: [
      { product_id: 'p1', variant_id: null, serial: A }, { product_id: 'p1', variant_id: null, serial: B },
    ] }])
  })
})

describe('stok masuk cepat', () => {
  const fill = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const dialog = () => document.querySelector<HTMLElement>('[role=dialog]')!
  const inDialog = (label: string) => Array.from(dialog().querySelectorAll('button')).find(b => b.textContent?.includes(label))!
  const openFor = async (product: string, qty: string) => {
    useOutletStore.setState({ selected: { id: 'o1', name: 'Pusat' } } as never)
    await render(<StockCurrentPage />)
    await click(button(t('rmStockIn')))
    await click(inDialog(product))
    await fill(dialog().querySelector<HTMLInputElement>(`input[placeholder="${t('stockEnterQty')}"]`)!, qty)
  }

  it('menanyakan IMEI dan mengirimnya bersama stoknya', async () => {
    await openFor('Redmi Note 14', '2')
    await type(`${A}\n${B}\nSN-LEBIH`)
    await click(inDialog(t('actionSave')))
    expect(sent('post', '/outlet-stock/entry')).toEqual([])
    await type(`${A}\n${B}`)
    await click(inDialog(t('actionSave')))
    expect(sent('post', '/outlet-stock/entry')).toMatchObject([{ product_id: 'p1', quantity: 2, serials: [A, B] }])
  })

  it('barang tanpa IMEI dan usaha lain tidak ditanya', async () => {
    await openFor('Charger 25W', '2')
    expect(document.querySelector('[data-serial-input]')).toBeNull()
    await click(inDialog(t('actionSave')))
    expect(sent('post', '/outlet-stock/entry')[0]).not.toHaveProperty('serials')
    await act(async () => { useAuthStore.setState(s => ({ user: { ...s.user, business: { ...s.user!.business, business_vertical: { code: 'MINIMARKET' } } } }) as never) })
    await openFor('Redmi Note 14', '2')
    expect(document.querySelector('[data-serial-input]')).toBeNull()
  })
})
