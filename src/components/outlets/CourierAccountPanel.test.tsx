import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import toast from 'react-hot-toast'
import { deleteCourierAccount, getCourierAccount, saveCourierAccount } from '@/api/courier'
import { setActiveLocale, t } from '@/lib/i18n'
import CourierAccountPanel from './CourierAccountPanel'

vi.mock('@/api/courier')
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }))

let host: HTMLDivElement, root: Root, client: QueryClient
const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })
const button = (text: string) => Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim() === text)
const click = async (text: string) => { expect(button(text), text).toBeTruthy(); await act(async () => { button(text)!.click() }); await wait() }
const connected = { connected: true, test_mode: true, key_hint: '1234', couriers: ['gojek', 'grab'] as ('gojek' | 'grab')[], webhook_url: 'https://api.example/webhooks/biteship/abc' }

async function open(account: object) {
  vi.mocked(getCourierAccount).mockResolvedValue(account as never)
  await act(async () => { root.render(<QueryClientProvider client={client}><CourierAccountPanel inputCls="" /></QueryClientProvider>) })
  await wait()
}
async function typeKey(value: string) {
  const el = host.querySelector<HTMLInputElement>('input[type="password"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  setActiveLocale('id')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); client.clear(); vi.clearAllMocks() })

it('menyambungkan akun lalu membuang kuncinya dari layar', async () => {
  await open({ connected: false, test_mode: false, couriers: ['gojek', 'grab', 'lalamove'] })
  expect(host.textContent).toContain(t('crrNotConnected'))
  vi.mocked(saveCourierAccount).mockResolvedValue(connected as never)
  await typeKey('  biteship_test.rahasia1234 ')
  await click(t('crrConnect'))
  expect(vi.mocked(saveCourierAccount).mock.calls[0][0]).toEqual({ api_key: 'biteship_test.rahasia1234', couriers: ['gojek', 'grab', 'lalamove'] })
  expect(host.textContent).toContain(t('crrConnectedTest'))
  expect(host.textContent).toContain(t('crrTestNote'))
  expect(host.innerHTML).not.toContain('rahasia')
})

it('kunci yang salah dijelaskan dan isiannya tetap ada', async () => {
  await open({ connected: false, test_mode: false, couriers: ['gojek'] })
  vi.mocked(saveCourierAccount).mockRejectedValue({ response: { data: { error: { code: 'COURIER_KEY_INVALID' } } } })
  await typeKey('salah')
  await click(t('crrConnect'))
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(t('crrErrKey'))
  expect(host.querySelector<HTMLInputElement>('input[type="password"]')?.value).toBe('salah')
})

it('memutuskan akun selalu bertanya dulu', async () => {
  await open(connected)
  await click(t('crrDisconnect'))
  expect(deleteCourierAccount).not.toHaveBeenCalled()
  expect(host.textContent).toContain(t('crrDisconnectAsk'))
  await click(t('crrDisconnect'))
  expect(deleteCourierAccount).toHaveBeenCalledTimes(1)
})

it('kurir terakhir tidak bisa dimatikan', async () => {
  await open({ ...connected, couriers: ['grab'] })
  const boxes = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
  expect(boxes.map((b) => [b.checked, b.disabled])).toEqual([[false, false], [true, true], [false, false]])
})

it('alamat webhook dipilih bila browser menolak menyalin', async () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('ditolak')) } })
  await open(connected)
  await click(t('crrCopy'))
  expect(vi.mocked(toast.error)).toHaveBeenCalledWith(t('crrCopyFailed'))
  expect((document.activeElement as HTMLInputElement).value).toBe(connected.webhook_url)
  if (original) Object.defineProperty(navigator, 'clipboard', original); else delete (navigator as { clipboard?: unknown }).clipboard
})
