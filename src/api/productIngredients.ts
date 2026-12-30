import api from '@/lib/axios'
import type { ApiResponse, ProductBOM } from '@/types'

export interface IngredientItem {
  raw_material_id: string
  quantity: number
}

export const getProductBOM = (productId: string) =>
  api.get<ApiResponse<ProductBOM>>(`/product-bom/${productId}`)

export interface VariantIngredients {
  variant_id?: string
  variant_name: string
  ingredients: IngredientItem[]
}

export const syncProductBOM = (productId: string, ingredients: IngredientItem[], variants: VariantIngredients[]) =>
  api.put<ApiResponse<ProductBOM>>(`/product-bom/${productId}`, { ingredients, variants })
