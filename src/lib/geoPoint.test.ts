import { expect, it } from 'vitest'
import { formatPoint, parsePoint } from './geoPoint'

it.each([
  ['-6.175392, 106.827153'],
  ['(-6.175392, 106.827153)'],
  ['-6.175392 106.827153'],
  ['https://www.google.com/maps/@-6.175392,106.827153,17z'],
  ['https://maps.google.com/?q=-6.175392,106.827153'],
  ['https://www.google.com/maps/search/?api=1&query=-6.175392%2C106.827153'],
])('membaca titik dari %s', (text) => {
  expect(parsePoint(text)).toEqual({ lat: -6.175392, lng: 106.827153 })
})

it('memakai titik tempatnya, bukan tengah layar peta', () => {
  expect(parsePoint('https://www.google.com/maps/place/Monas/@-6.1,106.8,15z/data=!3m1!4b1!4m6!3m5!8m2!3d-6.175392!4d106.827153'))
    .toEqual({ lat: -6.175392, lng: 106.827153 })
})

it.each([[''], ['Jl. Mawar No. 12'], ['https://maps.app.goo.gl/AbCd123'], ['-96.1, 106.8'], ['0, 0']])('menolak %s', (text) => {
  expect(parsePoint(text)).toBeNull()
})

it('menulis titik yang bisa dibaca kembali', () => {
  expect(parsePoint(formatPoint({ lat: -6.1753921234, lng: 106.8271531234 }))).toEqual({ lat: -6.175392, lng: 106.827153 })
})
