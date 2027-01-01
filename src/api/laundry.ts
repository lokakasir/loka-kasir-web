import { publicApi } from '@/lib/axios'
import type { ApiResponse } from '@/types'

export type LaundryStep = 'wash' | 'iron' | 'pack'

export interface PublicOrderStatus {
  business_name: string
  outlet_name: string
  outlet_address?: string
  outlet_phone?: string
  customer_name: string
  bill_number: string
  locale: string
  currency: string
  /** received → processing → completed → picked_up, atau canceled. */
  status: string
  work_step?: LaundryStep | null
  steps: LaundryStep[]
  /** Janji selesai apa adanya: "2027-01-03" atau "2027-01-03 17:00". */
  due?: string
  received_at: string
  ready_at?: string | null
  picked_up_at?: string | null
  total: number
  unpaid: number
  items: { name: string; quantity: number; unit?: string }[]
  photos: string[]
  trip?: { kind: 'pickup' | 'delivery'; status: string; scheduled_at: string } | null
}

export interface LaundryPickupInfo {
  business_name: string
  outlet_name: string
  outlet_address?: string
  outlet_phone?: string
  locale: string
  currency: string
  enabled: boolean
  fee: number
}

export interface LaundryPickupRequest {
  name: string
  phone: string
  address: string
  lat?: number
  lng?: number
  scheduled_at: string
  notes?: string
}

export const getOrderStatus = (token: string) =>
  publicApi.get<ApiResponse<PublicOrderStatus>>(`/public/order-status/${encodeURIComponent(token)}`)
export const getLaundryPickup = (token: string) =>
  publicApi.get<ApiResponse<LaundryPickupInfo>>(`/public/laundry-pickup/${encodeURIComponent(token)}`)
export const requestLaundryPickup = (token: string, input: LaundryPickupRequest) =>
  publicApi.post<ApiResponse<null>>(`/public/laundry-pickup/${encodeURIComponent(token)}`, input)
