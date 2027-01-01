import { useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Camera } from '@/components/icons/loka'
import { scanInvoice, type InvoiceScan } from '@/api/pharmacyOps'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'

/** Batas yang sama dengan server; ditolak di sini supaya tidak menunggu unggahan. */
const MAX_BYTES = 8 * 1024 * 1024

/** Foto faktur → usulan isian. Tidak ada yang tersimpan sebelum pemilik menekan simpan. */
export default function InvoiceScanButton({ onResult }: { onResult: (scan: InvoiceScan) => void | Promise<void> }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const scan = useMutation({
    mutationFn: async (file: File) => { await onResult(await scanInvoice(file)) },
    onError: err => toast.error(getErrorMessage(err)),
  })
  return (
    <div>
      <button type="button" disabled={scan.isPending} onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-60">
        <Camera size={16} />{scan.isPending ? t('apkScanReading') : t('apkScanButton')}
      </button>
      <p className="mt-1 text-xs text-muted-foreground">{t('apkScanHint')}</p>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label={t('apkScanButton')}
        onChange={e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          if (file.size > MAX_BYTES) { toast.error(t('apkScanTooLarge')); return }
          scan.mutate(file)
        }} />
    </div>
  )
}

/** Catatan hasil baca: peringatan server dan baris yang barangnya tidak dikenali. */
export function InvoiceScanNotes({ scan, unmatched }: { scan: InvoiceScan; unmatched: string[] }) {
  return (
    <div role="status" className="space-y-1 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-300">
      <p className="font-semibold">{t('apkScanCheck', { number: scan.invoice_number || '—' })}</p>
      {(scan.warnings ?? []).map(text => <p key={text}>{text}</p>)}
      {unmatched.length > 0 && <p>{t('apkScanUnmatched', { items: unmatched.join(', ') })}</p>}
    </div>
  )
}
