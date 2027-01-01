import api from '@/lib/axios'
import type { ApiResponse } from '@/types'
import type { CareVisit } from '@/api/serviceCare'

export type ClaimStatus = 'OPEN' | 'DONE' | 'REJECTED'

/** Produk yang dicatat per IMEI, dengan stok dan IMEI yang sudah tercatat. */
export interface SerialProduct {
  product_id: string
  product_name: string
  variant_id: string | null
  variant_name: string | null
  stock: number
  registered: number
}

export interface SerialUnit {
  id: string
  serial: string
  serial2?: string | null
  outlet_id: string
  outlet_name: string
  product_id: string
  product_name: string
  variant_id: string | null
  variant_name: string | null
  po_number: string | null
  created_at: string
}

/** IMEI dan garansi di nota. Serial null = garansi barang tanpa IMEI. */
export interface TransactionUnit {
  id: string
  product_id: string
  variant_id: string | null
  serial: string | null
  serial2?: string | null
  quantity: number
  warranty_days: number
  warranty_until: string | null
  returned_at: string | null
}

/** HP lama pembeli yang memotong nota (tukar tambah). */
export interface TradeIn {
  id: string
  product_name: string
  variant_name: string | null
  serial: string
  serial2?: string | null
  value: number
  /** Bagian yang memotong tagihan; sisanya dibayar toko dari laci. */
  credit: number
  cash_out: number
  note: string
  status: 'TAKEN' | 'RETURNED' | 'CASHED'
}

export interface SoldUnit extends TransactionUnit {
  product_name: string
  variant_name: string | null
  transaction_id: string
  bill_number: string
  sold_at: string
  outlet_name: string
  customer_name: string
  customer_phone: string
  warranty_active: boolean
  /** RETURNED juga untuk nota yang direfund seluruhnya; returned_at-nya kosong. */
  status: 'SOLD' | 'RETURNED'
  open_claims: number
}

export interface WarrantyClaim {
  id: string
  unit_id: string
  transaction_id: string
  bill_number: string
  product_name: string
  variant_name: string | null
  serial: string | null
  customer_name: string
  customer_phone: string
  warranty_until: string | null
  complaint: string
  resolution: string
  status: ClaimStatus
  created_at: string
  closed_at: string | null
}

export interface SerialHistory {
  serial: string
  stock: SerialUnit | null
  sales: SoldUnit[] | null
  claims: WarrantyClaim[] | null
  visits: CareVisit[] | null
}

export interface SerialUnitInput {
  product_id: string
  variant_id?: string | null
  serial: string
}

export const getSerialProducts = (outletId?: string) =>
  api.get<ApiResponse<SerialProduct[]>>('/serials/products', { params: { outlet_id: outletId } })

export const getSerialStock = (params: { outlet_id?: string; product_id?: string; variant_id?: string; q?: string }) =>
  api.get<ApiResponse<SerialUnit[]>>('/serials/stock', { params })

export const registerSerials = (outletId: string | undefined, data: { product_id: string; variant_id?: string | null; serials: string[] }) =>
  api.post('/serials/stock', data, { params: { outlet_id: outletId } })

export const deleteSerial = (id: string) => api.delete(`/serials/stock/${id}`)

export const getSoldUnits = (q: string, warranty: '' | 'active' | 'expired') =>
  api.get<ApiResponse<SoldUnit[]>>('/serials/sold', { params: { q: q || undefined, warranty: warranty || undefined } })

export const getSerialHistory = (serial: string) =>
  api.get<ApiResponse<SerialHistory>>('/serials/history', { params: { serial } })

/** Mengganti seluruh IMEI di nota; yang tidak disebut kembali ke stok. */
export const setTransactionSerials = (transactionId: string, units: SerialUnitInput[]) =>
  api.put(`/serials/transactions/${transactionId}`, { units })

export const getWarrantyClaims = (status: 'open' | 'closed') =>
  api.get<ApiResponse<WarrantyClaim[]>>('/serials/claims', { params: { status } })

export const createWarrantyClaim = (data: { unit_id: string; complaint: string }) =>
  api.post('/serials/claims', data)

export const updateWarrantyClaim = (id: string, data: { status: ClaimStatus; resolution: string }) =>
  api.put(`/serials/claims/${id}`, data)
