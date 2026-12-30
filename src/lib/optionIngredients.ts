import type { ModifierGroupOption, ProductBOM } from '@/types'
import { convertMaterialQuantity, materialUnitOptions, parseNumericInput, validNumericInput } from '@/lib/materialUnits'

/** Satu baris bahan di formulir produk dan ekstra; jumlahnya masih teks ketikan. */
export interface IngredientDraft {
  id: string
  name: string
  unit: string
  avgCost: number
  quantity: string
  /** Satuan yang dipilih ÷ satuan dasar bahan (gram di bahan ber-kg = 0,001). */
  factor: number
  /** Takaran varian yang berbeda, menurut variantKey. Kosong = ikut quantity. */
  variants: Record<string, string>
}

interface MaterialLike {
  id: string
  name: string
  avg_cost: number
  unit?: { name?: string; alias?: string } | null
}

export interface VariantRef { id?: string; name: string }

/** Varian tersimpan dikenali dari id-nya, supaya takarannya ikut saat namanya diganti. */
export const variantKey = (v: VariantRef) => v.id ?? v.name.trim().toLowerCase()

/** Bahan ber-kg atau ber-liter diisi dalam gram atau mL, kecuali jumlahnya sudah 1 ke atas. */
function entryFactor(unit: string, amounts: number[]) {
  const used = amounts.filter((q) => q > 0)
  if (used.length > 0 && Math.min(...used) >= 1) return 1
  return materialUnitOptions(unit).find((o) => (o.label === 'gram' || o.label === 'mL') && o.factor < 1)?.factor ?? 1
}

export function newIngredient(m: MaterialLike, quantity?: number, variants: Record<string, number> = {}): IngredientDraft {
  const unit = m.unit?.alias || m.unit?.name || ''
  const factor = entryFactor(unit, [quantity ?? 0, ...Object.values(variants)])
  const shown = (q: number) => String(convertMaterialQuantity(q, 1 / factor))
  return {
    id: m.id, name: m.name, unit, avgCost: m.avg_cost, factor,
    quantity: quantity === undefined ? '' : shown(quantity),
    variants: Object.fromEntries(Object.entries(variants).map(([k, q]) => [k, shown(q)])),
  }
}

export const ingredientDrafts = (option: Pick<ModifierGroupOption, 'ingredients'>): IngredientDraft[] =>
  (option.ingredients ?? []).map((i) => newIngredient({ ...i.raw_material, id: i.raw_material_id }, i.quantity))

/** Resep produk beserta takaran variannya, satu baris per bahan. */
export function recipeDrafts(bom: ProductBOM): IngredientDraft[] {
  const byId = new Map<string, { material: MaterialLike; quantity?: number; variants: Record<string, number> }>()
  const row = (i: ProductBOM['ingredients'][number]) => {
    const found = byId.get(i.raw_material_id)
      ?? { material: { ...(i.raw_material ?? { name: '', avg_cost: 0 }), id: i.raw_material_id }, variants: {} }
    byId.set(i.raw_material_id, found)
    return found
  }
  bom.ingredients.forEach((i) => { row(i).quantity = i.quantity })
  bom.variants?.forEach((v) => v.ingredients.forEach((i) => { row(i).variants[v.variant_id] = i.quantity }))
  return [...byId.values()].map((r) => newIngredient(r.material, r.quantity, r.variants))
}

const variantText = (r: IngredientDraft, variant?: VariantRef) => {
  const own = variant === undefined ? '' : (r.variants[variantKey(variant)] ?? '')
  return validNumericInput(own) ? own : r.quantity
}

export const ingredientCost = (r: IngredientDraft, variant?: VariantRef) =>
  (parseNumericInput(variantText(r, variant)) || 0) * r.factor * r.avgCost

export const ingredientsCost = (rows: IngredientDraft[], variant?: VariantRef) =>
  rows.reduce((sum, r) => sum + ingredientCost(r, variant), 0)

/** Terisi bila ada takaran umum, atau sedikitnya satu varian memakainya. */
export const ingredientFilled = (r: IngredientDraft, variants: VariantRef[] = []) => {
  const own = variants.map((v) => r.variants[variantKey(v)] ?? '').filter((q) => q !== '')
  if (!own.every((q) => validNumericInput(q)) || (r.quantity !== '' && !validNumericInput(r.quantity))) return false
  return validNumericInput(r.quantity, 0, true) || own.some((q) => validNumericInput(q, 0, true))
}

export const ingredientsValid = (rows: IngredientDraft[], variants: VariantRef[] = []) => rows.every((r) => ingredientFilled(r, variants))

const item = (r: IngredientDraft, quantity: string) =>
  ({ raw_material_id: r.id, quantity: convertMaterialQuantity(parseNumericInput(quantity), r.factor) })

export const ingredientPayload = (rows: IngredientDraft[]) =>
  rows.filter((r) => validNumericInput(r.quantity, 0, true)).map((r) => item(r, r.quantity))

/** Hanya varian dan bahan yang berbeda; varian baru dikenali server dari namanya. */
export const variantPayload = (rows: IngredientDraft[], variants: VariantRef[]) =>
  variants
    .map((v) => ({
      ...(v.id ? { variant_id: v.id } : {}),
      variant_name: v.name.trim(),
      ingredients: rows.flatMap((r) => {
        const own = r.variants[variantKey(v)] ?? ''
        return validNumericInput(own) ? [item(r, own)] : []
      }),
    }))
    .filter((v) => v.ingredients.length > 0)

/** Ganti satuan tanpa mengubah banyaknya bahan: 0,018 kg menjadi 18 gram. */
export function withUnit(r: IngredientDraft, factor: number): IngredientDraft {
  const convert = (q: string) => validNumericInput(q)
    ? String(convertMaterialQuantity(parseNumericInput(q), r.factor / factor))
    : q
  return {
    ...r, factor,
    quantity: convert(r.quantity),
    variants: Object.fromEntries(Object.entries(r.variants).map(([k, q]) => [k, convert(q)])),
  }
}
