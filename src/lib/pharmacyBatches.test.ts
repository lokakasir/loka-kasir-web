import { describe, expect, it } from 'vitest'
import { batchPayload, isPharmacyBusiness } from './pharmacyBatches'

const b = (code: string, expiry: string, quantity = '') => ({ code, expiry, quantity })

describe('batchPayload', () => {
  it('jumlah kosong berarti seluruh sisa yang diterima', () => {
    expect(batchPayload([b('A1', '2028-01-31', '30'), b('A2', '2028-06-30')], 100)).toEqual({ batches: [
      { batch_code: 'A1', expiry_date: '2028-01-31', quantity: 30 },
      { batch_code: 'A2', expiry_date: '2028-06-30', quantity: 70 },
    ] })
  })
  it('baris kosong diabaikan, batch boleh kurang dari yang diterima', () => {
    expect(batchPayload([b('', '')], 10)).toEqual({ batches: [] })
    expect(batchPayload([b('A', '2028-01-01', '4')], 10)).toEqual({ batches: [{ batch_code: 'A', expiry_date: '2028-01-01', quantity: 4 }] })
  })
  it('menolak yang setengah terisi, ganda, berlebih, dan pecahan', () => {
    expect(batchPayload([b('A', '')], 10)).toEqual({ error: 'apkBatchIncomplete' })
    expect(batchPayload([b('A', '2028-01-01', '1'), b('a', '2028-01-01', '1')], 10)).toEqual({ error: 'apkBatchDuplicate' })
    expect(batchPayload([b('A', '2028-01-01', '11')], 10)).toEqual({ error: 'apkBatchQuantity' })
    expect(batchPayload([b('A', '2028-01-01', '1.5')], 10)).toEqual({ error: 'apkBatchQuantity' })
    expect(batchPayload([b('A', '2028-01-01'), b('B', '2028-01-01')], 10)).toEqual({ error: 'apkBatchQuantity' })
  })
  it('hanya usaha apotek', () => {
    expect(isPharmacyBusiness({ business_vertical: { code: 'apotek' } } as never)).toBe(true)
    expect(isPharmacyBusiness({ business_vertical: { code: 'RETAIL' } } as never)).toBe(false)
    expect(isPharmacyBusiness(null)).toBe(false)
  })
})
