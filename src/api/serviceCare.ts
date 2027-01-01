import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

export type CareKind = 'PLATE' | 'IMEI'
export type ReminderStatus = 'OPEN' | 'SENT' | 'DONE'

/** Kendaraan atau HP pelanggan, dikenali dari nomor yang diketik di nota. */
export interface CareAsset {
  key: string
  label: string
  name: string
  customer_name: string
  customer_phone: string
  visit_count: number
  last_visit_at: string | null
}

export interface CareVisit {
  transaction_id: string
  bill_number: string
  outlet_name: string
  visited_at: string
  items: string[] | null
  kilometers: string
  complaint: string
  worker: string
  warranty: string
}

export interface CareReminder {
  id: string
  asset_kind: CareKind
  asset_key: string
  asset_label: string
  asset_name: string
  contact_name: string
  contact_phone: string
  title: string
  due_on: string
  due_km: number | null
  status: ReminderStatus
  sent_at: string | null
  /** Kunjungan setelah pengingat dibuat; pelanggannya mungkin sudah servis. */
  came_back_at: string | null
}

export interface CareHistory {
  asset: CareAsset | null
  visits: CareVisit[] | null
  reminders: CareReminder[] | null
}

export const getCareAssets = (kind: CareKind, q: string) =>
  api.get<ApiResponse<CareAsset[]>>('/service-care/assets', { params: { kind, q: q || undefined } })

export const getCareHistory = (kind: CareKind, key: string) =>
  api.get<ApiResponse<CareHistory>>('/service-care/history', { params: { kind, key } })

export const getCareReminders = () => api.get<ApiResponse<CareReminder[]>>('/service-care/reminders')

export const createCareReminder = (data: {
  kind: CareKind
  key: string
  title: string
  due_on: string
  due_km?: number
  transaction_id?: string
  contact_name?: string
  contact_phone?: string
}) => api.post('/service-care/reminders', data)

export const updateCareReminder = (id: string, data: { title: string; due_on: string; due_km: number | null }) =>
  api.put(`/service-care/reminders/${id}`, data)

export const setCareReminderStatus = (id: string, status: ReminderStatus) =>
  api.put(`/service-care/reminders/${id}/status`, { status })

export const deleteCareReminder = (id: string) => api.delete(`/service-care/reminders/${id}`)
