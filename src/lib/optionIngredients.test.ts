import { describe, expect, it } from 'vitest'
import { ingredientDrafts, ingredientPayload, ingredientsCost, ingredientsValid, withUnit } from './optionIngredients'

const kopi = {
  raw_material_id: 'kopi', quantity: 0.018,
  raw_material: { id: 'kopi', name: 'Kopi', avg_cost: 200000, unit: { name: 'Kilogram', alias: 'kg' } },
}

describe('optionIngredients', () => {
  it('ganti satuan tidak mengubah jumlah yang dikirim maupun modalnya', () => {
    const [row] = ingredientDrafts({ ingredients: [kopi] })
    const gram = withUnit(row, 0.001)
    expect(gram.quantity).toBe('18')
    expect(ingredientPayload([gram])).toEqual([{ raw_material_id: 'kopi', quantity: 0.018 }])
    expect(ingredientsCost([gram])).toBeCloseTo(3600)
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
})
