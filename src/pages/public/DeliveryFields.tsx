import { useId, useState } from 'react'
import * as Loka from '@/components/icons/loka'
import { t } from '@/lib/i18n'
import { locateDevice, mapUrl, parsePoint, type GeoPoint, type LocateFailure } from '@/lib/geoPoint'
import { Spinner } from './PublicChrome'
import { DELIVERY_ADDRESS_ID, DELIVERY_POINT_ID, type DeliveryErrors } from './delivery'

/** Alamat dan titik lokasi pesanan yang diantar. */
export default function DeliveryFields({ address, point, pointRequired, errors, disabled, inputCls, label = t('dlvAddress'), onAddress, onAddressBlur, onPoint }: {
  address: string
  label?: string
  point: GeoPoint | null
  /** Ongkir dihitung per km: tanpa titik, ongkirnya tidak diketahui. */
  pointRequired: boolean
  errors: DeliveryErrors
  disabled: boolean
  inputCls: string
  onAddress: (v: string) => void
  onAddressBlur: () => void
  onPoint: (v: GeoPoint | null) => void
}) {
  const hintId = useId()
  const [locating, setLocating] = useState(false)
  const [failure, setFailure] = useState<LocateFailure | null>(null)
  const [manual, setManual] = useState(false)
  const [text, setText] = useState('')
  const [unreadable, setUnreadable] = useState(false)

  const applyText = () => {
    const parsed = parsePoint(text)
    if (!parsed) { setUnreadable(true); return }
    onPoint(parsed)
    setManual(false)
    setText('')
  }

  const locate = async () => {
    setLocating(true)
    setFailure(null)
    try {
      onPoint(await locateDevice())
      setManual(false)
      setText('')
    } catch (reason) {
      setFailure(reason as LocateFailure)
      setManual(true)
    } finally {
      setLocating(false)
    }
  }

  return (
    <div className="mb-5 space-y-4" data-testid="delivery-fields">
      <div>
        <label htmlFor={DELIVERY_ADDRESS_ID} className="block text-xs font-semibold text-gray-500 mb-2">{label}</label>
        <textarea
          id={DELIVERY_ADDRESS_ID}
          value={address}
          onChange={(e) => onAddress(e.target.value)}
          onBlur={onAddressBlur}
          placeholder={t('dlvAddressExample')}
          autoComplete="street-address"
          rows={2}
          maxLength={160}
          disabled={disabled}
          required
          aria-invalid={!!errors.address}
          aria-describedby={errors.address ? `${hintId}-address` : undefined}
          className={`${inputCls} resize-none ${errors.address ? 'border-red-500' : ''}`}
        />
        {errors.address && <p id={`${hintId}-address`} role="alert" className="mt-1.5 text-xs text-red-600">{errors.address}</p>}
      </div>

      <div>
        <p className="text-xs font-semibold text-gray-500 mb-2">{t(pointRequired ? 'dlvPoint' : 'dlvPointOptional')}</p>
        {point ? (
          <>
            <div className={`flex items-center gap-2 rounded-xl pl-3.5 pr-1.5 py-1 ring-1 ${errors.point ? 'bg-red-50 ring-red-200' : 'bg-emerald-50 ring-emerald-200'}`}>
              <Loka.Pin size={18} className={`shrink-0 ${errors.point ? 'text-red-700' : 'text-emerald-700'}`} />
              <p role="status" className={`flex-1 min-w-0 text-sm font-medium ${errors.point ? 'text-red-900' : 'text-emerald-900'}`}>{t('dlvPointSet')}</p>
              <a href={mapUrl(point)} target="_blank" rel="noreferrer" className="min-h-11 px-2 inline-flex items-center text-sm font-semibold text-blue-700 active:opacity-70">
                {t('dlvPointCheck')}
              </a>
              <button type="button" disabled={disabled} onClick={() => onPoint(null)} className="min-h-11 px-2 text-sm font-semibold text-blue-700 active:opacity-70">
                {t('dlvPointChange')}
              </button>
            </div>
            {errors.point && <p role="alert" className="mt-1.5 text-xs text-red-600">{errors.point}</p>}
          </>
        ) : (
          <>
            <button
              id={DELIVERY_POINT_ID}
              type="button"
              onClick={() => void locate()}
              disabled={locating || disabled}
              aria-busy={locating}
              aria-describedby={`${hintId}-point`}
              className={`w-full min-h-11 rounded-xl border bg-white px-3.5 py-3 text-sm font-semibold text-blue-700 flex items-center justify-center gap-2 active:bg-blue-50 disabled:opacity-60 ${errors.point ? 'border-red-500' : 'border-blue-200'}`}
            >
              {locating ? <Spinner size="sm" /> : <Loka.Pin size={18} />}
              {t(locating ? 'dlvLocating' : 'dlvUseMyLocation')}
            </button>
            <p id={`${hintId}-point`} role={errors.point || failure ? 'alert' : undefined} className={`mt-1.5 text-xs ${errors.point || failure ? 'text-red-600' : 'text-gray-500'}`}>
              {failure ? t(failure === 'denied' ? 'dlvLocateDenied' : 'dlvLocateFailed') : errors.point ?? t(pointRequired ? 'dlvPointHint' : 'dlvPointOptionalHint')}
            </p>
            {manual ? (
              <div className="mt-3">
                <label htmlFor={`${hintId}-manual`} className="block text-xs font-semibold text-gray-500 mb-2">{t('dlvManualLabel')}</label>
                <div className="flex gap-2">
                  <input
                    id={`${hintId}-manual`}
                    value={text}
                    onChange={(e) => { setText(e.target.value); setUnreadable(false) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') applyText() }}
                    placeholder="-6.175392, 106.827153"
                    disabled={disabled}
                    autoComplete="off"
                    aria-invalid={unreadable}
                    aria-describedby={`${hintId}-manual-hint`}
                    className={`${inputCls} min-w-0 ${unreadable ? 'border-red-500' : ''}`}
                  />
                  <button type="button" onClick={applyText} disabled={disabled || !text.trim()} className="shrink-0 min-h-11 rounded-xl bg-blue-50 px-4 text-sm font-semibold text-blue-700 active:bg-blue-100 disabled:opacity-60">
                    {t('dlvManualApply')}
                  </button>
                </div>
                <p id={`${hintId}-manual-hint`} role={unreadable ? 'alert' : undefined} className={`mt-1.5 text-xs ${unreadable ? 'text-red-600' : 'text-gray-500'}`}>
                  {t(unreadable ? 'dlvManualUnreadable' : 'dlvManualHint')}
                </p>
              </div>
            ) : (
              <button type="button" onClick={() => setManual(true)} disabled={disabled} className="min-h-11 text-sm font-semibold text-blue-700 active:opacity-70">
                {t('dlvManualOpen')}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
