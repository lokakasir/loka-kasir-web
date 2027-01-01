import { describe, expect, it } from 'vitest'
import { scanUnit, trustedMatch } from './invoiceScan'

const match = (product_id: string, score: number) => ({ product_id, variant_id: null, name: product_id, variant_name: '', score })
const line = (...matches: ReturnType<typeof match>[]) => ({ name: 'X', quantity: 1, unit: '', unit_cost: 0, amount: 0, batch_code: '', expiry_date: '', matches })

describe('foto faktur', () => {
  it('hanya memasangkan barang yang jelas', () => {
    expect(trustedMatch(line(match('a', 0.9), match('b', 0.5)))?.product_id).toBe('a')
    expect(trustedMatch(line(match('a', 0.5)))).toBeUndefined()
    expect(trustedMatch(line(match('a', 0.8), match('b', 0.8)))).toBeUndefined()
    expect(trustedMatch({ ...line(), matches: null as never })).toBeUndefined()
  })
  it('mengenali satuan faktur, selain itu satuan dasar', () => {
    const units = [{ key: 'base', label: 'tablet', factor: 1 }, { key: 'purchase', label: 'Box (isi 100)', factor: 100 }]
    expect(scanUnit(units, 'BOX').key).toBe('purchase')
    expect(scanUnit(units, 'botol').key).toBe('base')
    expect(scanUnit(units, '').key).toBe('base')
  })
})
