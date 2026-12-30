import { describe, expect, it } from 'vitest'
import { ingredientDrafts, ingredientPayload, ingredientsCost, ingredientsValid, recipeDrafts, variantPayload, withUnit } from './optionIngredients'

const kopi = {
  raw_material_id: 'kopi', quantity: 0.018,
  raw_material: { id: 'kopi', name: 'Kopi', avg_cost: 200000, unit: { name: 'Kilogram', alias: 'kg' } },
}

describe('optionIngredients', () => {
  it('ganti satuan tidak mengubah jumlah yang dikirim maupun modalnya', () => {
    const [row] = ingredientDrafts({ ingredients: [kopi] })
    expect([row.quantity, row.factor]).toEqual(['18', 0.001])
    const kg = withUnit(row, 1)
    expect(kg.quantity).toBe('0.018')
    for (const r of [row, kg]) {
      expect(ingredientPayload([r])).toEqual([{ raw_material_id: 'kopi', quantity: 0.018 }])
      expect(ingredientsCost([r])).toBeCloseTo(3600)
    }
  })

  it('jumlah kosong atau nol belum sah; tanpa bahan sah', () => {
    const [row] = ingredientDrafts({ ingredients: [kopi] })
    expect(ingredientsValid([{ ...row, quantity: '' }])).toBe(false)
    expect(ingredientsValid([{ ...row, quantity: '0' }])).toBe(false)
    expect(ingredientsValid([])).toBe(true)
  })

  it('server lama tanpa ingredients', () => {
    expect(ingredientDrafts({})).toEqual([])
  })

  it('jumlah 1 kg ke atas tetap ditampilkan dalam kg', () => {
    const [row] = ingredientDrafts({ ingredients: [{ ...kopi, quantity: 1.5 }] })
    expect([row.quantity, row.factor]).toEqual(['1.5', 1])
  })
})

describe('takaran varian', () => {
  const line = { id: 'x', line_cost: 0, ...kopi } as never
  const susu = { id: 'y', line_cost: 0, raw_material_id: 'susu', quantity: 0.05,
    raw_material: { id: 'susu', name: 'Susu', avg_cost: 20000, unit: { name: 'Liter', alias: 'L' } } } as never
  const bom = { product_id: 'p', total_base_hpp: 0, ingredients: [line],
    variants: [{ variant_id: 'v2', variant_name: 'Besar', ingredients: [{ ...(line as object), quantity: 0.025 } as never, susu] }] }
  const variants = [{ id: 'v1', name: 'Kecil' }, { id: 'v2', name: 'Besar' }, { name: 'Baru' }]

  it('dimuat dan dikirim kembali sama, hanya yang berbeda', () => {
    const rows = recipeDrafts(bom)
    expect(rows.map((r) => [r.quantity, r.variants])).toEqual([['18', { v2: '25' }], ['', { v2: '50' }]])
    expect(ingredientPayload(rows)).toEqual([{ raw_material_id: 'kopi', quantity: 0.018 }])
    expect(variantPayload(rows, variants)).toEqual([{ variant_id: 'v2', variant_name: 'Besar',
      ingredients: [{ raw_material_id: 'kopi', quantity: 0.025 }, { raw_material_id: 'susu', quantity: 0.05 }] }])
    expect(ingredientsCost(rows, variants[0])).toBeCloseTo(3600)
    expect(ingredientsCost(rows, variants[1])).toBeCloseTo(6000)
  })

  it('takaran ikut varian yang namanya diganti', () => {
    const [kiriman] = variantPayload(recipeDrafts(bom), [{ id: 'v2', name: 'Jumbo' }])
    expect([kiriman.variant_id, kiriman.variant_name, kiriman.ingredients.length]).toEqual(['v2', 'Jumbo', 2])
  })

  it('0 berarti tidak dipakai; varian baru dikirim dengan namanya', () => {
    const [row] = recipeDrafts({ ...bom, variants: [] })
    const next = [{ ...row, variants: { baru: '0' } }]
    expect(ingredientsValid(next, variants)).toBe(true)
    expect(variantPayload(next, variants)).toEqual([{ variant_name: 'Baru', ingredients: [{ raw_material_id: 'kopi', quantity: 0 }] }])
    expect(ingredientsCost(next, variants[2])).toBe(0)
  })

  it('bahan tanpa takaran sama sekali belum sah', () => {
    const [row] = recipeDrafts(bom)
    expect(ingredientsValid([{ ...row, quantity: '', variants: {} }], variants)).toBe(false)
    expect(ingredientsValid([{ ...row, quantity: '', variants: { v2: '0' } }], variants)).toBe(false)
    expect(ingredientsValid([{ ...row, quantity: '', variants: { v2: '5' } }], variants)).toBe(true)
  })
})
