import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { createPublicBooking, type PublicBookingInfo, type PublicBookingResult, type PublicBookingService } from '@/api/public'
import { formatCurrency } from '@/lib/utils'
import { displayedText as titleCase } from '@/lib/textCase'
import { t } from '@/lib/i18n'
import { SlotPicker, StepCard } from './BookingParts'
import { Spinner } from './PublicChrome'
import { addDays, hhmm, todayIn, wallToIso, washSlots, zoneOffset } from './publicBookingTime'
import { publicErrorText } from './publicErrors'

const serviceKey = (s: PublicBookingService) => `${s.product_id}:${s.product_variant_id ?? ''}`

const fieldLabel = (key: string, label: string) =>
  key === 'plat_nomor' ? t('wbPlate') : key === 'jenis_mobil' ? t('wbCarType') : label
const fieldHint = (key: string, hint: string) =>
  key === 'plat_nomor' ? t('wbPlateHint') : key === 'jenis_mobil' ? t('wbCarTypeHint') : hint

const inputClass = 'w-full px-3 py-2.5 text-base sm:text-sm bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500'

function Field({ id, label, required, children }: { id: string; label: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-semibold text-gray-600">
        {label}{required ? <span className="text-red-600"> *</span> : <span className="font-normal text-gray-500"> ({t('wbOptional')})</span>}
      </label>
      {children}
    </div>
  )
}

/**
 * Booking cuci mobil: paket, tanggal, jam, lalu data mobilnya.
 *
 * Jalur cuci tidak ditanyakan. Pelanggan hanya peduli jam berapa mobilnya bisa
 * dicuci, jadi jam yang tampil adalah gabungan semua jalur dan jalur kosong
 * pertama yang dipakai.
 */
export function WashBookingForm({ token, info, date, fetching, onDate, onBooked, onRefresh, contact }: {
  token: string
  info: PublicBookingInfo
  date: string
  fetching: boolean
  onDate: (date: string) => void
  onBooked: (result: PublicBookingResult) => void
  onRefresh: () => void
  contact: ReactNode
}) {
  const services = info.services ?? []
  const fields = info.fields ?? []
  const [picked, setPicked] = useState<string | null>(services.length === 1 ? serviceKey(services[0]) : null)
  const [start, setStart] = useState<number | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const detailsRef = useRef<HTMLDivElement>(null)

  const service = services.find((s) => serviceKey(s) === picked)
  const slots = washSlots(info)
  const slot = slots.find((s) => s.minute === start && s.state === 'free')
  const today = todayIn(info.timezone)

  useEffect(() => {
    if (start != null) detailsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [start])

  const book = useMutation({
    mutationFn: () => {
      if (!service || !slot?.court) throw new Error('incomplete')
      const offset = zoneOffset(info.timezone, new Date(`${info.date}T12:00:00Z`))
      return createPublicBooking(token, {
        court_id: slot.court.id,
        starts_at: wallToIso(info.date, slot.minute, offset),
        ends_at: wallToIso(info.date, slot.minute + slot.court.slot_minutes, offset),
        customer_name: name.trim(),
        customer_phone: phone.trim(),
        note: note.trim() || undefined,
        services: [{ product_id: service.product_id, product_variant_id: service.product_variant_id ?? undefined }],
        field_values: fields
          .map((f) => ({ field_key: f.key, value: (values[f.key] ?? '').trim() }))
          .filter((f) => f.value !== ''),
      }).then((r) => r.data.data)
    },
    onSuccess: onBooked,
    onError: () => { setStart(null); onRefresh() },
  })

  if (services.length === 0 || info.courts.length === 0) {
    return (
      <div className="relative max-w-2xl mx-auto px-4 -mt-5 space-y-3">
        <p className="bg-white rounded-2xl shadow-sm ring-1 ring-gray-200/70 px-4 py-6 text-sm text-gray-600 text-center">{t('wbNotReady')}</p>
        {contact}
      </div>
    )
  }

  const missingField = fields.some((f) => f.required && !(values[f.key] ?? '').trim())
  const canSubmit = !!service && !!slot && !missingField && name.trim().length > 0 && phone.trim().length >= 9 && !book.isPending

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (canSubmit) book.mutate()
  }

  return (
    <form onSubmit={submit} className="relative max-w-2xl mx-auto px-4 -mt-5 space-y-3">
      <StepCard n={1} title={t('wbStepService')} done={!!service}>
        <div className="space-y-2" role="radiogroup" aria-label={t('wbStepService')}>
          {services.map((s) => {
            const active = serviceKey(s) === picked
            return (
              <button key={serviceKey(s)} type="button" role="radio" aria-checked={active}
                onClick={() => setPicked(serviceKey(s))}
                className={`w-full min-h-12 px-3 py-2.5 rounded-xl ring-1 flex items-center justify-between gap-3 text-left text-sm font-semibold transition ${
                  active ? 'bg-blue-600 text-white ring-blue-600' : 'bg-white text-gray-900 ring-gray-200 hover:ring-blue-300'}`}>
                <span>{titleCase(s.name)}</span>
                <span className="shrink-0 tabular-nums">{formatCurrency(s.price)}</span>
              </button>
            )
          })}
        </div>
      </StepCard>

      <StepCard n={2} title={t('pbStepDate')} done>
        <input type="date" aria-label={t('pbDate')} value={date} min={today} max={addDays(today, 90)}
          onChange={(e) => { if (e.target.value) { onDate(e.target.value); setStart(null) } }}
          className={inputClass} />
      </StepCard>

      <StepCard n={3} title={t('pbStepTime')} done={!!slot}>
        {fetching
          ? <Spinner size="sm" />
          : <SlotPicker options={slots} selected={start} onSelect={(m) => { setStart(m); book.reset() }} />}
      </StepCard>

      {/* Di luar langkah 4: galat (jam keburu dipesan) mengosongkan jamnya. */}
      {book.isError && (
        <p role="alert" className="bg-red-50 ring-1 ring-red-200 rounded-2xl px-4 py-3 text-sm text-red-700">
          {publicErrorText(book.error, 'pbFailed')}
        </p>
      )}

      <div ref={detailsRef} className="scroll-mt-4">
        <StepCard n={4} title={t('wbStepDetails')}>
          {!service || !slot ? (
            <p className="text-sm text-gray-600">{t('wbStepDetailsWait')}</p>
          ) : (
            <>
              <p className="text-sm font-semibold text-gray-900">
                {titleCase(service.name)} · {hhmm(slot.minute)} · {formatCurrency(service.price)}
              </p>
              {fields.map((f) => (
                <Field key={f.key} id={`wb-${f.key}`} label={fieldLabel(f.key, f.label)} required={f.required}>
                  <input id={`wb-${f.key}`} value={values[f.key] ?? ''} maxLength={60}
                    placeholder={fieldHint(f.key, f.hint)}
                    autoCapitalize={f.key === 'plat_nomor' ? 'characters' : 'sentences'} autoComplete="off"
                    onChange={(e) => setValues((v) => ({
                      ...v, [f.key]: f.key === 'plat_nomor' ? e.target.value.toUpperCase() : e.target.value,
                    }))}
                    className={inputClass} />
                </Field>
              ))}
              <Field id="wb-name" label={t('pbName')} required>
                <input id="wb-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={160} autoComplete="name" className={inputClass} />
              </Field>
              <Field id="wb-phone" label={t('pbPhone')} required>
                <input id="wb-phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40}
                  inputMode="tel" autoComplete="tel" placeholder="08123456789" className={inputClass} />
              </Field>
              <Field id="wb-note" label={t('wbNote')}>
                <textarea id="wb-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} className={inputClass} />
              </Field>
              <button type="submit" disabled={!canSubmit}
                className="w-full py-3 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">
                {book.isPending ? t('pbSubmitting') : t('pbSubmit')}
              </button>
              <p className="text-xs text-gray-600 text-center">{t('wbPayLater')}</p>
            </>
          )}
        </StepCard>
      </div>
      {contact}
    </form>
  )
}
