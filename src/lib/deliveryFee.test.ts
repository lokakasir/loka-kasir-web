import { expect, it } from 'vitest'
import { distanceFee } from './deliveryFee'

it.each([[0, 8000], [2, 8000], [2.1, 10500], [3, 10500], [3.1, 13000], [5, 15500]])('%s km = %s, sama dengan server', (km, fee) => {
  expect(distanceFee({ fee: 8000, baseKm: 2, perKm: 2500 }, km)).toBe(fee)
})
