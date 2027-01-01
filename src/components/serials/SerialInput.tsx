import { useId } from 'react'
import { countSerials, mistypedSerials } from '@/lib/serials'
import { t } from '@/lib/i18n'

/**
 * IMEI satu barang, satu nomor per baris. Pemindai barcode mengakhiri setiap
 * bacaan dengan Enter, jadi dus bisa dipindai beruntun tanpa menyentuh tetikus.
 */
export default function SerialInput({ value, onChange, max, itemName, autoFocus }: {
  value: string
  onChange: (next: string) => void
  /** Jumlah unitnya; kosong = bebas. */
  max?: number
  itemName: string
  autoFocus?: boolean
}) {
  const id = useId()
  const count = countSerials(value)
  const wrong = mistypedSerials(value)
  const over = max !== undefined && count > max
  return (
    <div data-serial-input>
      <label htmlFor={id} className="mb-1 block text-xs text-muted-foreground">
        {max === undefined ? t('snField') : t('snFieldCount', { filled: count, total: max })}
      </label>
      <textarea id={id} rows={Math.min(Math.max(count + 1, 2), 8)} value={value} autoFocus={autoFocus} spellCheck={false}
        aria-label={`${t('snField')} ${itemName}`} aria-invalid={over} aria-describedby={`${id}-hint`}
        onChange={e => onChange(e.target.value)} placeholder={t('snWebHint')}
        className="w-full min-w-0 rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-primary" />
      <div id={`${id}-hint`} aria-live="polite" className="text-xs">
        {over && <p className="text-destructive">{t('snFull', { max })}</p>}
        {wrong.length > 0 && <p className="text-warning">{wrong.join(', ')}: {t('snMistyped')}</p>}
      </div>
    </div>
  )
}
