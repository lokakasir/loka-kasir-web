import type { OrderLetter } from '@/api/pharmacyOps'
import { formatQuantity } from '@/lib/money'
import { toTitleCase } from '@/lib/utils'

// Isi surat sengaja berbahasa Indonesia di kedua bahasa dasbor: ini dokumen
// resmi untuk PBF dan Dinas Kesehatan, bukan antarmuka.
//
// Susunannya mengikuti Gambar 6–8 dan butir 2.10/3.9 PerBPOM 5/2026 serta pasal
// 41 Permenkes 5/2023. `subject` adalah kata yang dipakai kalimat contohnya.
const TYPES: Record<OrderLetter['letter_type'], { title: string; subject: string }> = {
  REGULER: { title: 'SURAT PESANAN OBAT', subject: 'Obat' },
  PREKURSOR: { title: 'SURAT PESANAN PREKURSOR FARMASI', subject: 'Prekursor Farmasi' },
  OOT: { title: 'SURAT PESANAN OBAT-OBAT TERTENTU', subject: 'Obat-Obat Tertentu' },
  PSIKOTROPIKA: { title: 'SURAT PESANAN PSIKOTROPIKA', subject: 'Psikotropika' },
  NARKOTIKA: { title: 'SURAT PESANAN NARKOTIKA', subject: 'Narkotika' },
}

const BLANK = '................................'

// Tanggal surat selalu ditulis lengkap dalam bahasa Indonesia, apa pun bahasa dasbor.
// Tanggal tanpa jam dibaca sebagai tanggal setempat, supaya tidak mundur sehari.
const letterDate = (value: string) =>
  new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

function Field({ label, value }: { label: string; value?: string }) {
  return <tr><td className="w-44 align-top">{label}</td><td className="w-3 align-top">:</td><td>{value || BLANK}</td></tr>
}

function Sheet({ letter, copy, copies }: { letter: OrderLetter; copy: number; copies: number }) {
  const { title, subject } = TYPES[letter.letter_type]
  const cell = 'border border-black px-2 py-1 align-top'
  return (
    <section className="relative text-[12px] leading-snug">
      {letter.voided_at && (
        <div className="mb-3 border-2 border-black p-2 text-center">
          <p className="text-lg font-bold tracking-wide">DIBATALKAN</p>
          <p>{letterDate(letter.voided_at)}{letter.void_reason ? ` · ${letter.void_reason}` : ''}</p>
        </div>
      )}
      <div className="mb-4 border-b border-black pb-2 text-center">
        <p className="text-base font-semibold">{letter.pharmacy_name}</p>
        <p>{letter.pharmacy_address}{letter.pharmacy_phone ? ` · Telp. ${letter.pharmacy_phone}` : ''}</p>
        {letter.pharmacy_license && <p>SIA: {letter.pharmacy_license}</p>}
      </div>
      <p className="text-center text-sm font-semibold underline">{title}</p>
      <p className="mb-4 text-center">Nomor: {letter.number}</p>
      <p>Yang bertanda tangan di bawah ini:</p>
      <table className="mb-3"><tbody>
        <Field label="Nama" value={letter.pharmacist_name} />
        <Field label="Jabatan" value="Apoteker Penanggung Jawab" />
        <Field label="Nomor SIPA" value={letter.pharmacist_license} />
        <Field label="Telepon" value={letter.pharmacist_phone} />
      </tbody></table>
      <p>Mengajukan pesanan {subject} kepada:</p>
      <table className="mb-3"><tbody>
        <Field label="Nama distributor" value={letter.supplier_name} />
        <Field label="Alamat" value={letter.supplier_address} />
        <Field label="Telepon" value={letter.supplier_phone} />
      </tbody></table>
      <p className="mb-1">dengan {subject} yang dipesan adalah:</p>
      <table className="mb-3 w-full border-collapse">
        <thead><tr>
          <th className={`${cell} w-8`}>No</th>
          <th className={`${cell} text-left`}>Nama obat</th>
          {letter.letter_type !== 'REGULER' && <th className={`${cell} text-left`}>Zat aktif</th>}
          <th className={`${cell} text-left`}>Bentuk dan kekuatan sediaan</th>
          <th className={`${cell} text-left`}>Jumlah dan isi kemasan</th>
        </tr></thead>
        <tbody>{letter.lines.map((line, i) => (
          <tr key={`${line.product_id}-${i}`}>
            <td className={`${cell} text-center`}>{i + 1}</td>
            <td className={cell}>{toTitleCase(line.name)}</td>
            {letter.letter_type !== 'REGULER' && <td className={cell}>{line.active_substance || '—'}</td>}
            <td className={cell}>{line.strength_form || '................'}</td>
            <td className={cell}>
              {formatQuantity(line.quantity)} ({line.quantity_text}) {line.unit}
              {line.pack_size ? ` @ ${formatQuantity(line.pack_size)} ${line.pack_unit ?? ''}` : ''}
            </td>
          </tr>
        ))}</tbody>
      </table>
      <p>{subject} tersebut akan dipergunakan untuk:</p>
      <table className="mb-3"><tbody>
        <Field label="Nama sarana" value={letter.pharmacy_name} />
        <Field label="Alamat sarana" value={letter.pharmacy_address} />
        <Field label="Telepon" value={letter.pharmacy_phone} />
        <Field label="Nomor izin (SIA)" value={letter.pharmacy_license} />
      </tbody></table>
      {letter.note && <p className="mb-3">Catatan: {letter.note}</p>}
      <div className="ml-auto mt-6 w-64 text-center">
        <p>{letter.pharmacy_city || '................'}, {letterDate(letter.letter_date)}</p>
        <p>Apoteker Penanggung Jawab</p>
        <p className="mb-2 mt-9 text-[10px] text-neutral-500">Tanda tangan dan stempel</p>
        <p className="mt-6 font-semibold underline">{letter.pharmacist_name || BLANK}</p>
        <p>No. SIPA: {letter.pharmacist_license || BLANK}</p>
      </div>
      <p className="mt-8 border-t border-black pt-1 text-[10px]">
        {letter.voided_at ? 'Arsip surat pesanan yang dibatalkan' : `Rangkap ${copy} dari ${copies} · ${copy === copies ? 'arsip apotek' : 'untuk distributor'}`}
        {letter.letter_type === 'NARKOTIKA' ? ' · Satu surat pesanan hanya berlaku untuk satu jenis Narkotika' : ''}
      </p>
    </section>
  )
}

/**
 * Satu surat dalam seluruh rangkapnya. Aturannya menolak fotokopi, jadi setiap
 * rangkap dicetak sendiri untuk ditandatangani. Surat batal cukup satu lembar
 * bertanda batal untuk diarsipkan.
 */
export default function OrderLetterPrint({ letter }: { letter: OrderLetter }) {
  const copies = letter.voided_at ? 1 : letter.copies ?? 3
  return <>{Array.from({ length: copies }, (_, i) => <Sheet key={i} letter={letter} copy={i + 1} copies={copies} />)}</>
}
