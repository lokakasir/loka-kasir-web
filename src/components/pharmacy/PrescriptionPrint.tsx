import type { Prescription, PrescriptionLine } from '@/api/pharmacyOps'
import type { PharmacySettings } from '@/api/pharmacy'
import { formatDate, toTitleCase } from '@/lib/utils'
import { formatQuantity } from '@/lib/money'

// Etiket dan salinan resep berbahasa Indonesia di kedua bahasa dasbor: yang
// membacanya pasien dan apoteker lain, bukan pemakai dasbor.

export interface PharmacyIdentity extends Partial<PharmacySettings> {
  name: string
  address?: string | null
  phone?: string | null
}

/** Banyak apoteker menulis gelarnya sendiri; jangan sampai tercetak "Apt. apt.". */
const withTitle = (name: string) => /^apt\b/i.test(name) ? name : `apt. ${name}`
const day = (iso: string) => formatDate(iso.slice(0, 10))

/** Satu etiket untuk satu R/. Obat luar ditandai jelas; kertas biru dipasang di printer. */
export function LabelPrint({ prescription, line, pharmacy }: { prescription: Prescription; line: PrescriptionLine; pharmacy: PharmacyIdentity }) {
  return (
    <section className="flex h-[38mm] w-[58mm] flex-col overflow-hidden p-[1mm] text-[8px] leading-tight">
      <div className="border-b border-black pb-0.5 text-center">
        <p className="text-[10px] font-semibold">{pharmacy.name}</p>
        {pharmacy.address && <p className="truncate">{pharmacy.address}</p>}
        {pharmacy.pharmacist_name && <p className="truncate">{withTitle(pharmacy.pharmacist_name)}{pharmacy.pharmacist_license ? ` · ${pharmacy.pharmacist_license}` : ''}</p>}
      </div>
      <p className="mt-0.5 flex justify-between gap-1"><span className="truncate">No. {prescription.number || prescription.bill_number}</span><span>{day(prescription.prescribed_on ?? prescription.created_at)}</span></p>
      <p className="truncate text-[10px] font-semibold">{prescription.patient_name}</p>
      <p className="my-auto text-center text-[12px] font-semibold">{line.signa}</p>
      {line.instruction && <p className="text-center">{line.instruction}</p>}
      <p className="mt-0.5 flex justify-between gap-1"><span className="truncate">{toTitleCase(line.name)} · {formatQuantity(line.quantity)} {line.unit}</span>{line.beyond_use_date && <span className="shrink-0">BUD {day(line.beyond_use_date)}</span>}</p>
      {line.external_use && <p className="bg-black text-center font-semibold text-white">OBAT LUAR — TIDAK UNTUK DIMINUM</p>}
    </section>
  )
}

/** Salinan resep (copie) dengan tanda det: seluruh obat sudah diserahkan. */
export function PrescriptionCopyPrint({ prescription, pharmacy }: { prescription: Prescription; pharmacy: PharmacyIdentity }) {
  return (
    <section className="text-[12px] leading-snug">
      <div className="mb-3 border-b border-black pb-2 text-center">
        <p className="text-base font-semibold">{pharmacy.name}</p>
        <p>{pharmacy.address}{pharmacy.phone ? ` · Telp. ${pharmacy.phone}` : ''}</p>
        {pharmacy.pharmacy_license && <p>SIA: {pharmacy.pharmacy_license}</p>}
        {pharmacy.pharmacist_name && <p>Apoteker: {pharmacy.pharmacist_name} · SIPA: {pharmacy.pharmacist_license || '—'}</p>}
      </div>
      <p className="mb-3 text-center text-sm font-semibold underline">SALINAN RESEP</p>
      <p>Nomor resep: {prescription.number || '—'} · Nota: {prescription.bill_number}</p>
      <p>Tanggal resep: {prescription.prescribed_on ? day(prescription.prescribed_on) : '—'} · Diserahkan: {day(prescription.created_at)}</p>
      <p>Dokter: {prescription.doctor_name || '—'}{prescription.doctor_license ? ` (SIP ${prescription.doctor_license})` : ''}</p>
      <p>Pasien: {prescription.patient_name || '—'}{prescription.patient_age ? ` · ${prescription.patient_age}` : ''}</p>
      {prescription.patient_address && <p>Alamat: {prescription.patient_address}</p>}
      <div className="mt-4 space-y-3">
        {prescription.lines.map((line, i) => (
          <div key={i}>
            <p className="font-semibold">R/ {line.kind === 'COMPOUND' ? `${line.form || 'racikan'} ${toTitleCase(line.name)}` : toTitleCase(line.name)}</p>
            {line.kind === 'COMPOUND' && line.components.map((c, j) => <p key={j} className="pl-6">{toTitleCase(c.name)}{c.dose ? ` — ${c.dose}` : ''}</p>)}
            <p className="pl-6">No. {formatQuantity(line.quantity)} {line.unit}</p>
            <p className="pl-6">S {line.signa || '—'}{line.instruction ? `, ${line.instruction}` : ''}</p>
            <p className="pl-6">— det —</p>
          </div>
        ))}
      </div>
      <div className="ml-auto mt-10 w-56 text-center">
        <p>p.c.c.</p>
        <p className="mt-14 font-semibold underline">{pharmacy.pharmacist_name || '................................'}</p>
        <p>SIPA: {pharmacy.pharmacist_license || '................................'}</p>
      </div>
    </section>
  )
}
