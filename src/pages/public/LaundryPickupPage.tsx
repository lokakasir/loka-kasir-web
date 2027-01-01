import { useState, type FormEvent, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { getLaundryPickup, requestLaundryPickup, type LaundryPickupInfo } from '@/api/laundry'
import * as Loka from '@/components/icons/loka'
import type { GeoPoint } from '@/lib/geoPoint'
import { activeLocale, t } from '@/lib/i18n'
import { formatMoney } from '@/lib/money'
import { displayedText as titleCase } from '@/lib/textCase'
import { addressComplete, DELIVERY_ADDRESS_ID, loadDelivery, saveDelivery } from './delivery'
import DeliveryFields from './DeliveryFields'
import { PoweredByLoka, PublicHeader, PublicLoading, PublicNotice } from './PublicChrome'
import { publicErrorText } from './publicErrors'
import { usePublicLocale } from './publicLocale'
import { waNumber, waUrl } from './publicWhatsApp'

const card = 'rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200/70'
const inputCls = 'w-full rounded-xl border border-gray-300 bg-white px-3.5 py-3 text-base text-gray-900 placeholder:text-gray-500'
const labelCls = 'mb-2 block text-xs font-semibold text-gray-500'

const pad = (n: number) => String(n).padStart(2, '0')
const dayValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Jam bulat terdekat yang masih memberi toko waktu satu jam lebih. */
function firstSlot(now = new Date()) {
  const at = new Date(now.getTime() + 2 * 3_600_000)
  at.setMinutes(0, 0, 0)
  return at
}

export default function LaundryPickupPage() {
  usePublicLocale()
  const { token = '' } = useParams()
  const info = useQuery({
    queryKey: ['laundry-pickup', token],
    queryFn: async () => (await getLaundryPickup(token)).data.data,
    enabled: !!token,
    retry: 1,
  })
  if (info.isLoading) return <PublicLoading />
  if (!info.data) return <PublicNotice role="alert" icon={Loka.Truck} title={t('ldPickupMissing')} body={t('ldPickupMissingBody')} />
  if (!info.data.enabled) return <PublicNotice icon={Loka.Truck} title={t('ldPickupOff', { shop: titleCase(info.data.business_name) })} body={t('ldPickupOffBody')} />
  return <PickupForm token={token} info={info.data} />
}

type Field = 'name' | 'phone' | 'address' | 'when'

function PickupForm({ token, info }: { token: string; info: LaundryPickupInfo }) {
  const [saved] = useState(loadDelivery)
  const [slot] = useState(firstSlot)
  const [openedAt] = useState(() => Date.now())
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState(saved.address)
  const [point, setPoint] = useState<GeoPoint | null>(saved.point)
  const [day, setDay] = useState(dayValue(slot))
  const [time, setTime] = useState(`${pad(slot.getHours())}:00`)
  const [notes, setNotes] = useState('')
  const [checked, setChecked] = useState(false)
  const shopPhone = waNumber(info.outlet_phone)
  const shop = titleCase(info.business_name)

  const at = new Date(`${day}T${time || '00:00'}`)
  const errors: Partial<Record<Field, string>> = {}
  if (!name.trim()) errors.name = t('ldErrName')
  if (!waNumber(phone)) errors.phone = t('ldErrPhone')
  if (!addressComplete(address)) errors.address = t('ldErrAddress')
  if (!day || !time || Number.isNaN(at.getTime()) || at.getTime() < openedAt) errors.when = t('ldErrWhen')
  const shown = checked ? errors : {}

  const send = useMutation({
    mutationFn: () => requestLaundryPickup(token, {
      name: name.trim(), phone: phone.trim(), address: address.trim(), lat: point?.lat, lng: point?.lng,
      scheduled_at: at.toISOString(), notes: notes.trim() || undefined,
    }),
    onSuccess: () => { saveDelivery({ address: address.trim(), point }); window.scrollTo(0, 0) },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setChecked(true)
    const first = (['name', 'phone', 'address', 'when'] as Field[]).find((f) => errors[f])
    if (first) {
      document.getElementById(first === 'address' ? DELIVERY_ADDRESS_ID : `pickup-${first}`)?.focus()
      return
    }
    if (!send.isPending) send.mutate()
  }

  const whenText = new Intl.DateTimeFormat(activeLocale(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  if (send.isSuccess) {
    return (
      <div className="min-h-screen bg-gray-50">
        <PublicHeader name={shop} subtitle={info.outlet_address || titleCase(info.outlet_name)} motif={Loka.Truck} />
        <div className="relative mx-auto -mt-4 max-w-2xl px-4 pb-8">
          <section role="status" className={card}>
            <h2 className="text-xl font-semibold text-gray-900">{t('ldPickupSent')}</h2>
            <p className="mt-2 text-sm text-gray-700">{t('ldPickupSentBody', { when: whenText.format(at), phone: phone.trim() })}</p>
            {shopPhone && (
              <a href={waUrl(shopPhone, t('ldPickupAsk', { name: name.trim(), when: whenText.format(at) }))} target="_blank" rel="noreferrer"
                className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-green-800 ring-1 ring-gray-200 active:bg-gray-50">
                <Loka.Whatsapp size={18} />{t('ldAskShop')}
              </a>
            )}
          </section>
          <PoweredByLoka />
        </div>
      </div>
    )
  }

  const field = (id: Field, label: string, input: (common: object) => ReactNode) => (
    <div>
      <label htmlFor={`pickup-${id}`} className={labelCls}>{label}</label>
      {input({
        id: `pickup-${id}`, required: true, disabled: send.isPending, 'aria-invalid': !!shown[id],
        'aria-describedby': shown[id] ? `pickup-${id}-error` : undefined,
        className: `${inputCls} ${shown[id] ? 'border-red-500' : ''}`,
      })}
      {shown[id] && <p id={`pickup-${id}-error`} role="alert" className="mt-1.5 text-xs text-red-600">{shown[id]}</p>}
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      <PublicHeader name={shop} subtitle={info.outlet_address || titleCase(info.outlet_name)} motif={Loka.Truck} />
      <form noValidate onSubmit={submit} className="relative mx-auto -mt-4 max-w-2xl px-4 pb-8">
        <div className={card}>
          <h2 className="text-xl font-semibold text-gray-900">{t('ldPickupTitle')}</h2>
          <p className="mt-1 mb-5 text-sm text-gray-600">{info.fee > 0 ? t('ldPickupFee', { fee: formatMoney(info.fee) }) : t('ldPickupFree')}</p>
          <div className="mb-5 space-y-4">
            {field('name', t('ldName'), (p) => <input {...p} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} />)}
            {field('phone', t('ldPhone'), (p) => <input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="0812 3456 7890" />)}
          </div>
          <DeliveryFields
            label={t('ldPickupAddress')} address={address} point={point} pointRequired={false} errors={{ address: shown.address }} disabled={send.isPending} inputCls={inputCls}
            onAddress={setAddress} onAddressBlur={() => undefined} onPoint={setPoint}
          />
          <fieldset className="mb-5">
            <legend className={labelCls}>{t('ldWhen')}</legend>
            <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2">
              <input id="pickup-when" type="date" aria-label={t('ldWhenDay')} value={day} min={dayValue(new Date())} onChange={(e) => setDay(e.target.value)} disabled={send.isPending}
                aria-invalid={!!shown.when} aria-describedby={shown.when ? 'pickup-when-error' : undefined} className={`${inputCls} min-w-0 ${shown.when ? 'border-red-500' : ''}`} />
              <input type="time" aria-label={t('ldWhenTime')} value={time} onChange={(e) => setTime(e.target.value)} disabled={send.isPending}
                aria-invalid={!!shown.when} className={`${inputCls} min-w-0 ${shown.when ? 'border-red-500' : ''}`} />
            </div>
            {shown.when && <p id="pickup-when-error" role="alert" className="mt-1.5 text-xs text-red-600">{shown.when}</p>}
          </fieldset>
          <label htmlFor="pickup-notes" className={labelCls}>{t('ldNotes')}</label>
          <input id="pickup-notes" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={send.isPending} maxLength={200} placeholder={t('ldNotesHint')} className={inputCls} />
          {send.isError && <p role="alert" className="mt-4 text-sm text-red-600">{publicErrorText(send.error, 'ldPickupFailed')}</p>}
          <button type="submit" disabled={send.isPending} className="mt-5 min-h-12 w-full rounded-xl bg-blue-600 text-sm font-semibold text-white active:bg-blue-700 disabled:opacity-60">
            {t(send.isPending ? 'ldPickupSending' : 'ldPickupSend')}
          </button>
        </div>
        <PoweredByLoka />
      </form>
    </div>
  )
}
