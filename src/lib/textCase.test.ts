import { describe, expect, it } from 'vitest'
import { displayedText, medicineText, normalizeCsvText, normalizeTextData, storedText } from './textCase'

describe('kapitalisasi data', () => {
  it('menyimpan huruf kecil dan menampilkan setiap awal kata besar', () => {
    expect(storedText('nASI GORENG SPESIAL')).toBe('nasi goreng spesial')
    expect(displayedText('nASI GORENG SPESIAL')).toBe('Nasi Goreng Spesial')
    expect(displayedText('iphone 13 128gb')).toBe('iPhone 13 128GB')
    expect(displayedText('redmi note 14 8/256gb')).toBe('Redmi Note 14 8/256GB')
    expect(displayedText('  ÉCLAIR\nroti-manis')).toBe('  Éclair\nRoti-Manis')
  })
  it('apotek: satuan sediaan tetap kecil, usaha lain tidak berubah', () => {
    const source = { name: 'amoxicillin 500 mg', supplier_name: 'pbf sehat (pt. maju)' }
    expect(normalizeTextData(source, 'display', medicineText)).toEqual({ name: 'Amoxicillin 500 mg', supplier_name: 'PBF Sehat (PT. Maju)' })
    expect(normalizeTextData(source, 'display')).toEqual({ name: 'Amoxicillin 500 Mg', supplier_name: 'Pbf Sehat (Pt. Maju)' })
    expect(medicineText('OBH Combi 100 ml')).toBe('OBH Combi 100 ml')
    expect(normalizeTextData({ pharmacist_name: ' apt. Siti, S.Farm. ' }, 'storage')).toEqual({ pharmacist_name: 'apt. Siti, S.Farm.' })
  })
  it('mencakup objek bersarang, varian dan supplier tanpa mengubah objek asal', () => {
    const source = { name: 'BERAS MERAH', variants: [{ name: 'KEMASAN KECIL' }], supplier_name: 'TOKO MAKMUR', notes: 'KIRIM BESOK', count: 3, deleted_at: null }
    expect(normalizeTextData(source, 'storage')).toEqual({ name: 'beras merah', variants: [{ name: 'kemasan kecil' }], supplier_name: 'toko makmur', notes: 'KIRIM BESOK', count: 3, deleted_at: null })
    expect(normalizeTextData(source, 'display').variants[0].name).toBe('Kemasan Kecil')
    expect(source.name).toBe('BERAS MERAH')
  })
  it('catatan (note/notes) disimpan dan ditampilkan persis seperti diketik', () => {
    const source = { note: 'kurang gula, Es dipisah', items: [{ name: 'KOPI', note: 'tanpa ES' }], notes: 'Kirim BESOK pagi' }
    expect(normalizeTextData(source, 'display')).toEqual({ note: 'kurang gula, Es dipisah', items: [{ name: 'Kopi', note: 'tanpa ES' }], notes: 'Kirim BESOK pagi' })
    expect(normalizeTextData(source, 'storage')).toEqual({ note: 'kurang gula, Es dipisah', items: [{ name: 'kopi', note: 'tanpa ES' }], notes: 'Kirim BESOK pagi' })
    expect(normalizeCsvText('name,notes\nBERAS,Simpan di RAK 2')).toBe('name,notes\nberas,Simpan di RAK 2')
  })
  it('teks bebas (struk, deskripsi, alamat, label biaya) disimpan dan ditampilkan persis seperti diketik', () => {
    const source = {
      header_text: 'Terima kasih atas kunjungan anda', footer_text: 'WIFI: tokoku123', note_text: 'Harga sudah termasuk PPN',
      description: 'Bersertifikat BPOM, cocok untuk iPhone', address: 'Jl. Melati RT 02/RW 05', service_fee_label: 'PB1 10%',
      reason: 'Barang rusak saat DIKIRIM', active_ingredient: 'Paracetamol 500mg',
    }
    expect(normalizeTextData(source, 'display')).toEqual(source)
    expect(normalizeTextData(source, 'storage')).toEqual(source)
  })
  it('menjaga password, token, enum, barcode, ID, simbol satuan dan URL', () => {
    const source = { password: 'AbC123!', new_password: 'XyZ987', token: 'AaBbC', code: 'OWNER', sku: 'SKU-AbC', barcodes: ['AbC-123'], id: 'CaseID', unit_alias: 'mL', image: 'data:image/png;base64,AaBbC', url: 'https://example.com/AbC', status: 'PENDING' }
    expect(normalizeTextData(source, 'storage')).toEqual(source)
    expect(normalizeTextData(source, 'display')).toEqual(source)
    const prose = 'LIHAT https://example.com/AbC?Key=XyZ SEKARANG'
    expect(storedText(prose)).toBe('lihat https://example.com/AbC?Key=XyZ sekarang')
    expect(displayedText(prose)).toBe('Lihat https://example.com/AbC?Key=XyZ Sekarang')
  })
  it('email disimpan lowercase dan tetap terbaca sebagai email', () => {
    const source = { email: 'ADMIN@TOKO.ID', username: 'KasirSatu' }
    expect(normalizeTextData(source, 'storage')).toEqual({ email: 'admin@toko.id', username: 'kasirsatu' })
    expect(normalizeTextData({ email: 'admin@toko.id' }, 'display').email).toBe('admin@toko.id')
  })
  it('tidak mengubah file, FormData, tanggal, atau alasan status pesanan', () => {
    const payload = new FormData(); payload.append('name', 'File ASLI')
    expect(normalizeTextData(payload, 'storage')).toBe(payload)
    const date = new Date()
    expect(normalizeTextData(date, 'display')).toBe(date)
    expect(normalizeTextData({ canceled_reason: 'Pembeli tidak datang' }, 'display').canceled_reason).toBe('Pembeli tidak datang')
  })
})

describe('impor CSV', () => {
  it('menormalkan teks dengan koma dan newline dalam sel, menjaga SKU dan nominal', () => {
    const source = '\uFEFFname,sku,description,unit_name,initial_stock\r\n"BERAS, MERAH",SKU-AbC,"ENAK\nUNTUK SEMUA",KG,2.5\r\n'
    expect(normalizeCsvText(source)).toBe('\uFEFFname,sku,description,unit_name,initial_stock\r\n"beras, merah",SKU-AbC,"ENAK\nUNTUK SEMUA",kg,2.5\r\n')
  })
  it('menjaga kutip ganda dan tidak mencoba memperbaiki CSV yang rusak', () => {
    expect(normalizeCsvText('name,sku\n"KOPI ""SUSU""",AbC')).toBe('name,sku\n"kopi ""susu""",AbC')
    expect(normalizeCsvText('name\n"BELUM TUTUP')).toBe('name\n"BELUM TUTUP')
  })
})

describe('catatan tidak diubah hurufnya', () => {
  it('disimpan dan ditampilkan persis seperti diketik', () => {
    const source = { note: 'kurang gula, es dipisah', notes: 'Antar ke Meja 3', items: [{ note: 'tanpa sambal' }] }
    expect(normalizeTextData(source, 'storage')).toEqual(source)
    expect(normalizeTextData(source, 'display')).toEqual(source)
  })
})

describe('nama bank tetap singkatan', () => {
  it('BCA tidak menjadi Bca, nama pemilik rekening tetap seperti diketik', () => {
    const source = { transfer: { bank_name: 'BCA', account_holder: 'Athena Swim Club', account_number: '123' } }
    expect(normalizeTextData(source, 'display')).toEqual(source)
  })
})

describe('simbol satuan', () => {
  it('mL dan g tetap, nama satuan panjang dibesarkan awalnya', () => {
    const rows = [{ unit_name: 'mL' }, { unit_name: 'g' }, { unit_name: 'gelas' }]
    expect(normalizeTextData(rows, 'display')).toEqual([{ unit_name: 'mL' }, { unit_name: 'g' }, { unit_name: 'Gelas' }])
  })
})
