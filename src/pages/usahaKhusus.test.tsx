// Riwayat servis, dengan respons berbentuk sama seperti
// controller Go.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => [] as { method: string; url: string; body?: unknown }[])
const server = vi.hoisted(() => ({ reminders: [] as unknown[] }))

vi.mock('lottie-react', () => ({ default: () => null }))
vi.mock('@/lib/axios', () => {
  const asset = { key: 'B1234XY', label: 'B 1234 XY', name: 'Honda Vario', customer_name: 'Budi', customer_phone: '081234567890', visit_count: 3, last_visit_at: '2026-11-03T03:00:00Z' }
  const byUrl = (url: string): unknown => {
    if (url === '/service-care/assets') return [asset]
    if (url === '/service-care/history') return { asset, visits: [{ transaction_id: 't1', bill_number: 'INV-1', outlet_name: '', visited_at: '2026-11-03T03:00:00Z', items: ['Ganti oli'], kilometers: '12.000', complaint: 'Rem bunyi', worker: 'Andi', warranty: '' }], reminders: null }
    if (url === '/service-care/reminders') return server.reminders
    return []
  }
  const record = (method: string) => (url: string, body?: unknown) => {
    calls.push({ method, url, body })
    return Promise.resolve({ data: { status: true, data: byUrl(url) } })
  }
  return { default: { get: record('get'), post: record('post'), put: record('put'), patch: record('patch'), delete: record('delete'), interceptors: { request: { use() {} }, response: { use() {} } } } }
})

import { t } from '@/lib/i18n'
import { daysLeft, inMonths, reminderMessage } from '@/lib/serviceCare'
import { useAuthStore } from '@/store/authStore'
import ServiceCarePage from './ServiceCarePage'

const reminder = (id: string, due: string, status = 'OPEN') => ({
  id, asset_kind: 'PLATE', asset_key: 'B1234XY', asset_label: 'B 1234 XY', asset_name: 'Honda Vario', contact_name: 'Budi', contact_phone: '081234567890',
  title: 'Ganti oli', due_on: due, due_km: 14000, status, sent_at: null, came_back_at: null,
}) as Parameters<typeof reminderMessage>[0]

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  calls.length = 0
  server.reminders = []
  window.open = vi.fn()
  useAuthStore.setState({ token: 'x', user: { id: 'u', role: { code: 'OWNER', name: 'Owner' }, permissions: [],
    business: { business_name: 'Bengkel Jaya', owner_name: 'Uji', business_vertical: { code: 'BENGKEL' }, membership: { status: 'ACTIVE', tier: 'pro', is_active: true, end_date: '2099-12-31T00:00:00Z' } } } as never })
})
afterEach(() => { act(() => root.unmount()); host.remove() })

const wait = (ms = 50) => act(async () => { await new Promise(r => setTimeout(r, ms)) })
async function render(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={qc}><MemoryRouter>{el}</MemoryRouter></QueryClientProvider>) })
  await wait()
}
const text = () => document.body.textContent ?? ''
const button = (label: string) => Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === label)!
const click = async (el: HTMLElement) => { await act(async () => { el.click() }); await wait() }
const sent = (method: string, url: string) => calls.filter(c => c.method === method && c.url === url).map(c => c.body)

describe('riwayat servis', () => {
  it('membuat pengingat dari riwayat kendaraan', async () => {
    await render(<ServiceCarePage />)
    await click(Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('B 1234 XY'))!)
    expect(text()).toContain('Ganti oli')
    expect(text()).toContain(t('careComplaint', { text: 'Rem bunyi' }))
    await click(button(t('careAddReminder')))
    await click(button(t('careOilChange')))
    await click(button(t('careMonths', { count: 3 })))
    await click(button(t('actionSave')))
    expect(sent('post', '/service-care/reminders')).toEqual([expect.objectContaining({
      kind: 'PLATE', key: 'B1234XY', title: 'Ganti oli', due_on: inMonths(3), transaction_id: 't1', contact_phone: '081234567890',
    })])
  })

  it('pengingat jatuh tempo dibuka lebih dulu dan ditandai terkirim', async () => {
    server.reminders = [reminder('r1', '2026-01-01'), reminder('r2', '2099-01-01')]
    await render(<ServiceCarePage />)
    expect(text()).toContain(t('careGroupDue'))
    expect(text()).toContain(t('careGroupUpcoming'))
    await click(button(t('careSendWa')))
    expect(vi.mocked(window.open).mock.calls[0][0]).toContain('https://wa.me/6281234567890?text=')
    expect(sent('put', '/service-care/reminders/r1/status')).toEqual([{ status: 'SENT' }])
  })

  it('tanggal dihitung per hari kalender', () => {
    expect(daysLeft('2027-01-02', new Date(2027, 0, 1, 23, 50))).toBe(1)
    expect(inMonths(1, new Date(2027, 0, 31))).toBe('2027-02-28')
    expect(reminderMessage(reminder('r', '2027-01-01'), 'Bengkel Jaya')).toContain('ganti oli untuk Honda Vario B 1234 XY')
  })
})
