import type { CourierOption } from '@/api/public'
import { t } from '@/lib/i18n'
import { formatCurrency } from '@/lib/utils'
import { courierKey } from './delivery'

/** Pilihan kurir dan ongkirnya; hanya tampil bila lebih dari satu atau tarifnya dari kurir. */
export default function CourierOptions({ options, selected, disabled, onSelect }: {
  options: CourierOption[]
  selected: CourierOption
  disabled: boolean
  onSelect: (key: string) => void
}) {
  return (
    <div className="mb-5" data-testid="courier-options">
      <p id="courier-options-label" className="text-xs font-semibold text-gray-500 mb-2">{t('crrChoose')}</p>
      <div role="radiogroup" aria-labelledby="courier-options-label" className="grid gap-2">
        {options.map((o) => {
          const active = courierKey(o) === courierKey(selected)
          return (
            <button
              key={courierKey(o)}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onSelect(courierKey(o))}
              className={`min-h-11 w-full rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-left text-sm transition-colors disabled:opacity-60 ${active ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-gray-200 bg-white text-gray-900 active:bg-gray-50'}`}
            >
              <span className="min-w-0">
                <span className="block font-semibold break-words">{o.name}</span>
                {o.duration && <span className={`block text-xs ${active ? 'text-blue-800' : 'text-gray-500'}`}>{t('crrDuration', { range: o.duration })}</span>}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(o.price)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
