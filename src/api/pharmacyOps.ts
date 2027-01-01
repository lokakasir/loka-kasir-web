import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

// Semua endpoint di berkas ini hanya untuk jenis usaha Apotek; server menjawab
// 403 PHARMACY_ONLY untuk usaha lain.

export interface PrescriptionComponent {
  product_id: string
  variant_id?: string | null
  name: string
  quantity: number
  dose: string
}

export interface PrescriptionLine {
  kind: 'SINGLE' | 'COMPOUND'
  name: string
  form: string
  quantity: number
  unit: string
  signa: string
  instruction: string
  external_use: boolean
  beyond_use_date: string
  components: PrescriptionComponent[]
}

export interface Prescription {
  id: string
  transaction_id: string
  bill_number: string
  number: string
  prescribed_on: string | null
  doctor_name: string
  doctor_license: string
  patient_name: string
  patient_age: string
  patient_address: string
  patient_phone: string
  note: string
  tuslah: number
  embalase: number
  lines: PrescriptionLine[]
  created_at: string
}

export type LetterType = 'REGULER' | 'PREKURSOR' | 'OOT' | 'PSIKOTROPIKA' | 'NARKOTIKA'

export interface OrderLetterLine {
  product_id: string
  name: string
  active_substance: string
  strength_form: string
  quantity: number
  /** Jumlah dengan huruf — diwajibkan pada surat narkotika & psikotropika. */
  quantity_text: string
  unit: string
  /** Isi kemasan: 2 box @ 100 tablet. Kosong bila dipesan dalam satuan dasar. */
  pack_size?: number
  pack_unit?: string
}

export interface OrderLetter {
  id: string
  purchase_order_id: string | null
  po_number: string | null
  supplier_name: string
  supplier_address: string
  supplier_phone?: string
  number: string
  letter_type: LetterType
  letter_date: string
  pharmacist_name: string
  pharmacist_license: string
  pharmacist_phone?: string
  pharmacy_license: string
  pharmacy_city?: string
  pharmacy_name: string
  pharmacy_address: string
  pharmacy_phone: string
  note: string
  lines: OrderLetterLine[]
  voided_at: string | null
  void_reason: string | null
  /** Rangkap minimal menurut golongannya. */
  copies?: number
  /** Isian wajib yang masih kosong, mis. SUPPLIER_PHONE. */
  missing?: string[]
}

export type ReturnReason = 'EXPIRED' | 'DAMAGED' | 'WRONG_ITEM' | 'RECALL' | 'OTHER'

export interface PurchaseReturn {
  id: string
  number: string
  outlet_id: string
  supplier_id: string | null
  supplier_name: string
  purchase_order_id: string | null
  po_number: string | null
  reason: ReturnReason
  note: string
  amount: number
  /** Sudah memotong hutang. */
  credited_amount: number
  /** Masih menjadi tagihan apotek ke PBF. */
  remaining_credit: number
  credit_closed_at: string | null
  credit_close_note: string | null
  returned_at: string
  voided_at: string | null
  void_reason: string | null
  lines: { product_id: string; name: string; batch_code: string; expiry_date: string | null; quantity: number; unit_cost: number; amount: number }[]
}

export interface ReturnableItem {
  purchase_order_item_id: string
  product_id: string
  variant_id: string | null
  name: string
  received: number
  returned: number
  unit_cost: number
}

export type LostSaleReason = 'OUT_OF_STOCK' | 'NOT_SOLD' | 'PRICE' | 'NO_PRESCRIPTION' | 'OTHER'

export interface LostSale {
  id: string
  product_id: string | null
  name: string
  quantity: number
  estimated_value: number
  reason: LostSaleReason
  note: string
  created_by_name: string | null
  created_at: string
}

export interface LostSalesReport {
  requests: number
  estimated_value: number
  top: { product_id: string | null; name: string; requests: number; quantity: number; estimated_value: number }[]
  entries: LostSale[]
}

export interface NarcoticsRow {
  product_id: string
  name: string
  drug_class: string
  special_class: string
  active_substance: string
  strength_form: string
  unit: string
  opening: number
  received_pbf: number
  received_other: number
  dispensed: number
  returned_pbf: number
  other_out: number
  closing: number
}

export interface ParetoRow {
  product_id: string
  name: string
  quantity: number
  revenue: number
  profit: number
  share: number
  cumulative: number
  class: 'A' | 'B' | 'C'
  stock: number
}

export interface ParetoReport {
  total_revenue: number
  counts: Record<'A' | 'B' | 'C', number>
  rows: ParetoRow[]
}

export interface ProductDetail {
  product_id: string
  active_substance: string
  strength_form: string
  special_class: '' | 'PREKURSOR' | 'OOT'
}

export interface UnbatchedStock {
  product_id: string
  product_variant_id: string | null
  product_name: string
  outlet_id: string
  outlet_name: string
  drug_class?: string | null
  stock: number
  unbatched: number
}

export interface InvoiceScanLine {
  name: string
  quantity: number
  unit: string
  unit_cost: number
  amount: number
  batch_code: string
  expiry_date: string
  matches: { product_id: string; variant_id: string | null; name: string; variant_name: string; score: number }[]
}

export interface InvoiceScan {
  supplier_id: string | null
  supplier_name: string
  invoice_number: string
  invoice_date: string
  due_date: string
  total: number
  lines: InvoiceScanLine[]
  warnings: string[]
}

type Params = Record<string, string | number | undefined>
const get = <T>(url: string, params?: Params) => api.get<ApiResponse<T>>(`/pharmacy${url}`, { params }).then(r => r.data.data as T)
const post = <T>(url: string, body: unknown, params?: Params) => api.post<ApiResponse<T>>(`/pharmacy${url}`, body, { params }).then(r => r.data.data as T)

export const getPrescriptions = (params: { outlet_id?: string; search?: string; page?: number }) => get<Prescription[]>('/prescriptions', params)

export const getOrderLetters = (params: { outlet_id?: string; purchase_order_id?: string }) => get<OrderLetter[]>('/order-letters', params)
export const createOrderLetters = (
  body: { purchase_order_id?: string; supplier_id?: string; letter_date?: string; note?: string; lines?: { product_id: string; variant_id?: string; quantity: number; unit?: string }[] },
  outletId?: string,
) => post<OrderLetter[]>('/order-letters', body, { outlet_id: outletId })
export const voidOrderLetter = (id: string, reason: string) => post<OrderLetter>(`/order-letters/${id}/void`, { reason })

export const getPurchaseReturns = (params: { outlet_id?: string; purchase_order_id?: string }) => get<PurchaseReturn[]>('/purchase-returns', params)
export const getReturnable = (poId: string) => get<ReturnableItem[]>(`/purchase-orders/${poId}/returnable`)
export const createPurchaseReturn = (
  body: {
    purchase_order_id?: string
    /** Tanpa pembelian tercatat: PBF-nya disebut sendiri. */
    supplier_id?: string
    reason: ReturnReason
    note?: string
    idempotency_key: string
    lines: { purchase_order_item_id?: string; product_id: string; variant_id?: string | null; batch_id?: string; quantity: number; unit_cost?: number }[]
  },
  outletId?: string,
) => post<PurchaseReturn>('/purchase-returns', body, { outlet_id: outletId })
export const closeReturnCredit = (id: string, reason: string) => post<PurchaseReturn>(`/purchase-returns/${id}/close-credit`, { reason })
export const applyReturnCredit = (id: string, purchaseOrderId: string) => post<PurchaseReturn>(`/purchase-returns/${id}/apply`, { purchase_order_id: purchaseOrderId })
export const voidPurchaseReturn = (id: string, reason: string) => post<PurchaseReturn>(`/purchase-returns/${id}/void`, { reason })

export const getLostSales = (params: { outlet_id?: string; start_date: string; end_date: string }) => get<LostSalesReport>('/lost-sales', params)
export const deleteLostSale = (id: string) => api.delete(`/pharmacy/lost-sales/${id}`)
export const getSipnap = (params: { outlet_id?: string; month: string }) => get<{ month: string; rows: NarcoticsRow[] }>('/report/sipnap', params)
export const getPareto = (params: { outlet_id?: string; start_date: string; end_date: string }) => get<ParetoReport>('/report/pareto', params)

export const getProductDetail = (id: string) => get<ProductDetail>(`/products/${id}/detail`)
export const saveProductDetail = (id: string, body: Omit<ProductDetail, 'product_id'>) =>
  api.put<ApiResponse<ProductDetail>>(`/pharmacy/products/${id}/detail`, body).then(r => r.data.data)

export const getUnbatched = (outletId?: string) => get<UnbatchedStock[]>('/unbatched', { outlet_id: outletId })

/** Foto faktur → usulan isian. Tidak menyimpan apa pun di server. */
export const scanInvoice = (file: File) => {
  const form = new FormData()
  form.append('file', file)
  return api.post<ApiResponse<InvoiceScan>>('/pharmacy/invoice-scan', form, { timeout: 100_000 }).then(r => r.data.data as InvoiceScan)
}
