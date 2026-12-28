import { expect, it } from 'vitest'
import { qrisHasAmount } from './qrisAmount'

it('membedakan QR bernominal dari QR statis toko', () => {
  expect(qrisHasAmount('00020101021226580011COM.UJI.WWW')).toBe(true)
  expect(qrisHasAmount('00020101021126580011COM.UJI.WWW')).toBe(false)
  expect(qrisHasAmount(null)).toBe(false)
})
