import type { Business } from '@/types'
import type { MessageKey } from '@/lib/messages'
import { parseNumericInput } from '@/lib/materialUnits'

/** Jenis usaha Apotek — satu-satunya yang melihat isian batch, retur, dan resep. */
export const isPharmacyBusiness = (business?: Pick<Business, 'business_vertical'> | null) =>
  business?.business_vertical?.code?.toUpperCase() === 'APOTEK'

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
export function batchPayload(drafts: BatchDraft[], received: number): { batches: ReceiptBatch[] } | { error: MessageKey } {
  const filled = drafts.filter(d => d.code.trim() || d.expiry || d.quantity.trim())
  if (received <= 0) return { batches: [] }
  const batches: ReceiptBatch[] = []
  const seen = new Set<string>()
  let left = received
  for (const draft of filled) {
    const code = draft.code.trim()
    if (!code || !draft.expiry) return { error: 'apkBatchIncomplete' }
    if (seen.has(code.toLowerCase())) return { error: 'apkBatchDuplicate' }
    seen.add(code.toLowerCase())
    const quantity = draft.quantity.trim() ? parseNumericInput(draft.quantity) : left
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > left) return { error: 'apkBatchQuantity' }
    left -= quantity
    batches.push({ batch_code: code, expiry_date: draft.expiry, quantity })
  }
  return { batches }
}
