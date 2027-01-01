import { useId, useState } from 'react'
import CourierAccountPanel from './CourierAccountPanel'
import NumericInput from '@/components/ui/NumericInput'
import * as Loka from '@/components/icons/loka'
import { t } from '@/lib/i18n'
import { formatCurrency } from '@/lib/utils'
import { formatQuantity } from '@/lib/money'
import { distanceFee } from '@/lib/deliveryFee'
import { formatPoint, locateDevice, parsePoint, type LocateFailure } from '@/lib/geoPoint'

export interface OnlineDeliveryValue {
  online_delivery_fee_mode: 'flat' | 'distance' | 'courier'
  online_delivery_fee: number
  online_delivery_base_km: number
  online_delivery_per_km: number
  online_delivery_max_km: number
}

const inputCls = 'w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500'

/** Ongkir pesan antar satu outlet: tarif tetap, atau tarif awal + per km. */
export default function OnlineDeliverySettings({ value, onChange, qrisReady, contactReady, pointText, onPointText }: {
  value: OnlineDeliveryValue
  onChange: (patch: Partial<OnlineDeliveryValue>) => void
  qrisReady: boolean
  /** Alamat dan nomor telepon outlet terisi; kurir butuh keduanya untuk menjemput. */
  contactReady: boolean
  pointText: string
  onPointText: (v: string) => void
}) {
  const id = useId()
  const [locating, setLocating] = useState(false)
  const [failure, setFailure] = useState<LocateFailure | null>(null)
  const byCourier = value.online_delivery_fee_mode === 'courier'
  const byDistance = value.online_delivery_fee_mode !== 'flat'
  const exampleKm = value.online_delivery_base_km + 3
  const pointOk = parsePoint(pointText) !== null

  const numberField = (key: Exclude<keyof OnlineDeliveryValue, 'online_delivery_fee_mode'>, label: string, placeholder: string, max: number, hint?: string) => (
    <div>
      <label htmlFor={`${id}-${key}`} className="block text-xs font-medium text-foreground mb-1">{label}</label>
      <NumericInput
        id={`${id}-${key}`}
        min={0} max={max} step="any"
        value={value[key] || ''}
        onChange={(e) => onChange({ [key]: Math.max(0, Number(e.target.value) || 0) })}
        placeholder={placeholder}
        aria-describedby={hint ? `${id}-${key}-hint` : undefined}
        className={inputCls}
      />
      {hint && <p id={`${id}-${key}-hint`} className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </div>
  )

  const locate = async () => {
    setLocating(true)
    setFailure(null)
    try {
      onPointText(formatPoint(await locateDevice()))
    } catch (reason) {
      setFailure(reason as LocateFailure)
    } finally {
      setLocating(false)
    }
  }

  return (
    <div className="rounded-xl bg-muted/60 px-3 py-3 space-y-3">
      {!qrisReady && <p className="text-xs text-amber-700 dark:text-amber-400">{t('dlvSetNeedsQris')}</p>}
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-foreground mb-2">{t('dlvSetFeeTitle')}</legend>
        {([
          { mode: 'flat', label: t('dlvSetFlat'), desc: t('dlvSetFlatHint') },
          { mode: 'distance', label: t('dlvSetDistance'), desc: t('dlvSetDistanceHint') },
          { mode: 'courier', label: t('crrSetMode'), desc: t('crrSetModeHint') },
        ] as const).map((o) => (
          <label key={o.mode} className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="radio"
              name={`${id}-mode`}
              checked={value.online_delivery_fee_mode === o.mode}
              onChange={() => onChange({ online_delivery_fee_mode: o.mode })}
              className="mt-0.5"
            />
            <span>
              <span className="block text-sm text-foreground">{o.label}</span>
              <span className="block text-xs text-muted-foreground">{o.desc}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {!byDistance && numberField('online_delivery_fee', t('dlvSetFee'), '10000', 10_000_000, t('dlvSetFeeHint'))}

      {byCourier && !contactReady && <p role="status" className="text-xs text-amber-700 dark:text-amber-400">{t('crrNeedsContact')}</p>}
      {byCourier && <CourierAccountPanel inputCls={inputCls} />}

      {byDistance && (
        <>
          {byCourier && (
            <div>
              <p className="text-xs font-semibold text-foreground">{t('crrFallback')}</p>
              <p className="text-xs text-muted-foreground">{t('crrFallbackHint')}</p>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {numberField('online_delivery_fee', t('dlvSetBaseFee'), '8000', 10_000_000)}
            {numberField('online_delivery_base_km', t('dlvSetBaseKm'), '2', 1000)}
            {numberField('online_delivery_per_km', t('dlvSetPerKm'), '2500', 1_000_000)}
            {numberField('online_delivery_max_km', t('dlvSetMaxKm'), '10', 1000, t('dlvSetMaxKmHint'))}
          </div>
          <p className="text-xs text-foreground">
            {byCourier && !value.online_delivery_fee ? t('crrFallbackOff') : t('dlvSetExample', {
              km: formatQuantity(exampleKm),
              fee: formatCurrency(distanceFee({ fee: value.online_delivery_fee, baseKm: value.online_delivery_base_km, perKm: value.online_delivery_per_km }, exampleKm)),
            })}
          </p>
          <p className="text-xs text-muted-foreground">{t('dlvSetEstimate')}</p>
          <div>
            <label htmlFor={`${id}-point`} className="block text-xs font-medium text-foreground mb-1">{t('dlvSetPoint')}</label>
            <input
              id={`${id}-point`}
              value={pointText}
              onChange={(e) => onPointText(e.target.value)}
              placeholder="-6.175392, 106.827153"
              autoComplete="off"
              aria-invalid={!pointOk}
              aria-describedby={`${id}-point-hint`}
              className={inputCls}
            />
            <p id={`${id}-point-hint`} className={`text-xs mt-1 ${failure || !pointOk ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}`}>
              {failure ? t(failure === 'denied' ? 'dlvLocateDenied' : 'dlvLocateFailed') : pointText.trim() && !pointOk ? t('dlvManualUnreadable') : t(pointOk ? 'dlvSetPointHint' : 'dlvSetPointMissing')}
            </p>
            <button type="button" onClick={() => void locate()} disabled={locating} aria-busy={locating}
              className="mt-1 min-h-11 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 disabled:opacity-60">
              <Loka.Pin size={16} /> {t(locating ? 'dlvLocating' : 'dlvSetPointHere')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
