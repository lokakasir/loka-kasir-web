import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

export type CourierCode = 'gojek' | 'grab' | 'lalamove'

export interface CourierAccount {
  connected: boolean
  test_mode: boolean
  /** Empat huruf terakhir kuncinya; kunci utuh tidak pernah dikirim server. */
  key_hint?: string
  couriers: CourierCode[]
  webhook_url?: string
}

const path = '/courier/account'

export const getCourierAccount = async () => (await api.get<ApiResponse<CourierAccount>>(path)).data.data

export const saveCourierAccount = async (body: { api_key?: string; couriers: CourierCode[] }) =>
  (await api.put<ApiResponse<CourierAccount>>(path, body)).data.data

export const deleteCourierAccount = async () => { await api.delete(path) }
