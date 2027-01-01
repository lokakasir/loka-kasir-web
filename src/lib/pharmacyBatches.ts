import type { Business } from '@/types'
import type { MessageKey } from '@/lib/messages'
import { parseNumericInput } from '@/lib/materialUnits'

/** Jenis usaha Apotek — satu-satunya yang melihat isian batch, retur, dan resep. */
export const isPharmacyBusiness = (business?: Pick<Business, 'business_vertical'> | null) =>
  business?.business_vertical?.code?.toUpperCase() === 'APOTEK'

/** Sama dengan `entity.ExpiryVerticals` di server. */
export const EXPIRY_VERTICALS = ['APOTEK', 'MINIMARKET', 'RETAIL_LAINNYA', 'FNB_LAINNYA']

/** Usaha yang mencatat tanggal kedaluwarsa. Apotek memakai nomor batch; yang
 *  lain cukup tanggalnya. */
export const tracksExpiry = (business?: Pick<Business, 'business_vertical'> | null) =>
  EXPIRY_VERTICALS.includes(business?.business_vertical?.code?.toUpperCase() ?? '')

/** Satu lot pada baris penerimaan, selagi diketik. */
export interface BatchDraft {
  code: string
  expiry: string
  /** Dalam satuan dasar. Kosong = seluruh sisa barang yang diterima. */
  quantity: string
}

export interface ReceiptBatch {
  batch_code: string
  expiry_date: string
  quantity: number
}

export const emptyBatch = (): BatchDraft => ({ code: '', expiry: '', quantity: '' })

/**
 * Draf batch → payload, dengan `received` dalam satuan dasar.
 *
 * Batch boleh kurang dari yang diterima (sisanya menjadi stok tanpa batch),
 * tetapi tidak boleh lebih. Baris yang seluruhnya kosong diabaikan; baris yang
 * terisi sebagian ditolak, sebab kode tanpa tanggal tidak berguna untuk FEFO.
 */
export function batchPayload(drafts: BatchDraft[], received: number, withCode = true): { batches: ReceiptBatch[] } | { error: MessageKey } {
  const filled = drafts.filter(d => d.code.trim() || d.expiry || d.quantity.trim())
  if (received <= 0) return { batches: [] }
  const batches: ReceiptBatch[] = []
  const seen = new Set<string>()
  let left = received
  for (const draft of filled) {
    const code = draft.code.trim()
    if (withCode ? !code || !draft.expiry : !draft.expiry) return { error: withCode ? 'apkBatchIncomplete' : 'expDateMissing' }
    const key = withCode ? code.toLowerCase() : draft.expiry
    if (seen.has(key)) return { error: withCode ? 'apkBatchDuplicate' : 'expDateDuplicate' }
    seen.add(key)
    const quantity = draft.quantity.trim() ? parseNumericInput(draft.quantity) : left
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > left) return { error: withCode ? 'apkBatchQuantity' : 'expDateQuantity' }
    left -= quantity
    batches.push({ batch_code: code, expiry_date: draft.expiry, quantity })
  }
  return { batches }
}
