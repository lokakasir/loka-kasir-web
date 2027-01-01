import { Plus } from '@/components/icons/loka'
import { DeleteButton } from '@/components/ui/RowActions'
import NumericInput from '@/components/ui/NumericInput'
import { emptyBatch, type BatchDraft } from '@/lib/pharmacyBatches'
import { t } from '@/lib/i18n'

const input = 'w-full min-w-0 rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary'
const caption = 'mb-1 block text-xs text-muted-foreground'

/**
 * Lot dan tanggal kedaluwarsa satu barang yang diterima. Diisi saat fakturnya
 * masih di tangan: batch yang dicatat belakangan hampir selalu tidak dicatat.
 */
export default function BatchDraftInput({ value, onChange, unit, itemName, withCode = true }: {
  value: BatchDraft[]
  onChange: (next: BatchDraft[]) => void
  /** Satuan dasar; jumlah batch selalu dalam satuan ini. */
  unit: string
  itemName: string
  /** Apotek mengisi nomor batch; usaha lain cukup tanggalnya. */
  withCode?: boolean
}) {
  const set = (index: number, patch: Partial<BatchDraft>) => onChange(value.map((row, i) => i === index ? { ...row, ...patch } : row))
  return (
    <div className="space-y-2" data-batch-input>
      {value.map((row, index) => (
        <div key={index} className={`grid grid-cols-2 items-end gap-2 ${withCode ? 'sm:grid-cols-[1fr_1fr_6rem_auto]' : 'sm:grid-cols-[1fr_6rem_auto]'}`}>
          {withCode && <label className="col-span-2 sm:col-span-1"><span className={caption}>{t('pharmBatchCode')}</span>
            <input className={input} value={row.code} maxLength={80}
              aria-label={`${t('pharmBatchCode')} ${itemName}`} onChange={e => set(index, { code: e.target.value })} /></label>}
          <label className="col-span-2 sm:col-span-1"><span className={caption}>{t('pharmExpiryDate')}</span>
            <input type="date" className={input} value={row.expiry}
              aria-label={`${t('pharmExpiryDate')} ${itemName}`} onChange={e => set(index, { expiry: e.target.value })} /></label>
          <label><span className={caption}>{t('pharmQuantity')}</span>
            <NumericInput type="number" min={1} className={`${input} text-right`} value={row.quantity} placeholder={t('apkBatchRest')}
              aria-label={`${t('pharmQuantity')} ${itemName} (${unit})`} onChange={e => set(index, { quantity: e.target.value })} /></label>
          <DeleteButton onClick={() => onChange(value.filter((_, i) => i !== index))} />
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, emptyBatch()])}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline sm:min-h-8">
        <Plus size={14} />{t(withCode ? (value.length ? 'apkBatchAddMore' : 'apkBatchAdd') : (value.length ? 'expDateAddMore' : 'expDateAdd'))}
      </button>
      {value.length > 0 && <p className="text-xs text-muted-foreground">{t(withCode ? 'apkBatchHint' : 'expDateHint', { unit })}</p>}
    </div>
  )
}
