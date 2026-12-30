import type { ModifierGroupOption } from '@/types'
import { convertMaterialQuantity, parseNumericInput, validNumericInput } from '@/lib/materialUnits'

/** Satu baris bahan di lembar pilihan ekstra; jumlahnya masih teks ketikan. */
export interface IngredientDraft {
  id: string
  name: string
  unit: string
  avgCost: number
  quantity: string
  /** Satuan yang dipilih ÷ satuan dasar bahan (gram di bahan ber-kg = 0,001). */
  factor: number
}

export const ingredientDrafts = (option: Pick<ModifierGroupOption, 'ingredients'>): IngredientDraft[] =>
  (option.ingredients ?? []).map((i) => ({
    id: i.raw_material_id,
    name: i.raw_material.name,
    unit: i.raw_material.unit?.alias || i.raw_material.unit?.name || '',
    avgCost: i.raw_material.avg_cost,
    quantity: String(i.quantity),
    factor: 1,
  }))

export const ingredientCost = (r: IngredientDraft) => (parseNumericInput(r.quantity) || 0) * r.factor * r.avgCost

export const ingredientsCost = (rows: IngredientDraft[]) => rows.reduce((sum, r) => sum + ingredientCost(r), 0)

export const ingredientsValid = (rows: IngredientDraft[]) => rows.every((r) => validNumericInput(r.quantity, 0, true))

export const ingredientPayload = (rows: IngredientDraft[]) =>
  rows.map((r) => ({ raw_material_id: r.id, quantity: convertMaterialQuantity(parseNumericInput(r.quantity), r.factor) }))

/** Ganti satuan tanpa mengubah banyaknya bahan: 0,018 kg menjadi 18 gram. */
export const withUnit = (r: IngredientDraft, factor: number): IngredientDraft => ({
  ...r,
  factor,
  quantity: validNumericInput(r.quantity)
    ? String(convertMaterialQuantity(parseNumericInput(r.quantity), r.factor / factor))
    : r.quantity,
})
