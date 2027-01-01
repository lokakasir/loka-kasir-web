import { validWholeNumberInput } from '@/lib/materialUnits'
import NumericInput from '@/components/ui/NumericInput'
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash as Trash2, Pencil } from '@/components/icons/loka'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import Modal from '@/components/ui/Modal'
import { DataTable } from '@/components/ui/Table'
import {
  getExpiring, getBatches, receiveBatch, updateBatch, adjustBatch, deleteBatch,
  daysUntilExpiry,
  type ExpiringBatch, type ProductBatch,
} from '@/api/pharmacy'
import { getUnbatched, type UnbatchedStock } from '@/api/pharmacyOps'
import { ActionButton } from '@/components/ui/RowActions'
import { useIsPharmacy } from '@/hooks/usePharmacy'
import { getOutletStocksAll } from '@/api/stock'
import { useOutletStore } from '@/store/outletStore'
import { drugClassAccent } from '@/lib/constants'
import { getErrorMessage, formatCurrency, formatDate, toTitleCase } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { formatQuantity } from '@/lib/money'

/** Lencana sisa umur sebuah batch.
 *
 *  Warnanya mengikuti mendesaknya, bukan jenis obatnya: merah untuk yang sudah
 *  lewat, jingga untuk yang tinggal sebulan. Yang perlu terbaca dalam sekali
 *  lihat adalah apakah baris ini menuntut tindakan hari ini. */
function ExpiryChip({ date }: { date: string }) {
  const days = daysUntilExpiry(date)
  const label =
    days < 0 ? `${-days} ${t('pharmDaysAgo')}`
      : days === 0 ? t('pharmExpiresToday')
      : `${days} ${t('pharmDaysLeft')}`
  const tone =
    days < 0 ? 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30'
      : days <= 30 ? 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30'
      : 'bg-muted/40 text-muted-foreground border-border'
  return <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${tone}`}>{label}</span>
}

/** Ringkasan nilai yang dipertaruhkan.
 *
 *  "12 batch" tidak menggerakkan siapa pun; "Rp 3.480.000 akan hangus dalam 90
 *  hari" menggerakkan. Karena itu angka rupiahnya yang dibesarkan. */
function SummaryTile({ label, value, count, tone }: {
  label: string; value: number; count: string; tone: 'red' | 'orange'
}) {
  const cls = tone === 'red'
    ? 'border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300'
    : 'border-orange-200 dark:border-orange-500/30 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
  return (
    <div className={`rounded-xl border p-4 ${cls}`}>
      <p className="text-xs font-semibold">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-foreground">{formatCurrency(value)}</p>
      <p className="text-xs text-muted-foreground">{count}</p>
    </div>
  )
}

// ─── Modal batch per produk ──────────────────────────────────────────────────

function BatchModal({ open, onClose, productId, productName, outletId, variantId, unbatched = 0 }: {
  open: boolean; onClose: () => void
  productId: string; productName: string; outletId: string
  /** Varian yang batchnya diisi; hanya dari daftar stok tanpa batch. */
  variantId?: string
  /** Stok produk ini yang belum punya batch. */
  unbatched?: number
}) {
  const qc = useQueryClient()
  // Selain apotek, barangnya cukup dicatat tanggalnya; server membentuk kodenya.
  const withCode = useIsPharmacy()
  const [editing, setEditing] = useState<ProductBatch | null>(null)
  const [code, setCode] = useState('')
  const [expiry, setExpiry] = useState('')
  const [quantity, setQuantity] = useState(unbatched > 0 ? String(unbatched) : '')
  // Obat yang sudah di rak hanya perlu dicatat batchnya; menambah stok lagi
  // akan membuatnya terhitung dua kali.
  const [existing, setExisting] = useState(unbatched > 0)
  const [note, setNote] = useState('')

  const { data: batches = [] } = useQuery({
    queryKey: ['pharmacy-batches', productId, outletId],
    queryFn: () => getBatches(productId, outletId, true).then(r => r.data.data ?? []),
    enabled: open && !!productId,
  })

  function reset() {
    setEditing(null); setCode(''); setExpiry(''); setQuantity(''); setNote('')
  }

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['pharmacy-batches'] })
    void qc.invalidateQueries({ queryKey: ['pharmacy-expiring'] })
    void qc.invalidateQueries({ queryKey: ['pharmacy-unbatched'] })
    void qc.invalidateQueries({ queryKey: ['outlet-stocks'] })
    void qc.invalidateQueries({ queryKey: ['outlet-stocks-all'] })
    void qc.invalidateQueries({ queryKey: ['outlet-stocks-selector'] })
  }

  const save = useMutation({
    mutationFn: async () => {
      if (editing) {
        await updateBatch(editing.id, { batch_code: withCode ? code : '', expiry_date: expiry, note })
        return
      }
      await receiveBatch(outletId, {
        product_id: productId,
        batch_code: withCode ? code : '',
        expiry_date: expiry,
        quantity: Number(quantity),
        note: note || undefined,
        product_variant_id: variantId,
        from_existing_stock: existing || undefined,
      })
    },
    onSuccess: () => { invalidate(); reset(); toast.success(t('saved')) },
    // Pesan server diteruskan apa adanya: di sinilah kalimat yang paling perlu
    // dibaca muncul — kode batch bentrok, tanggal tidak terbaca.
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteBatch(id),
    onSuccess: () => { invalidate(); toast.success(t('saved')) },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const adjust = useMutation({
    mutationFn: ({ id, qty }: { id: string; qty: number }) => adjustBatch(id, qty),
    onSuccess: () => { invalidate(); toast.success(t('saved')) },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  return (
    <Modal open={open} onClose={() => { reset(); onClose() }} title={`${t(withCode ? 'pharmBatchTitle' : 'expModalTitle')}: ${productName}`}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {withCode && <div>
            <p className="text-sm font-medium mb-1">{t('pharmBatchCode')}</p>
            <input className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              value={code} onChange={e => setCode(e.target.value)} placeholder="A23F" />
          </div>}
          <div>
            <p className="text-sm font-medium mb-1">{t('pharmExpiryDate')}</p>
            <input type="date" aria-label={t('pharmExpiryDate')} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              value={expiry} onChange={e => setExpiry(e.target.value)} />
          </div>
        </div>
        {!editing && (
          <div>
            <p className="text-sm font-medium mb-1">{t('pharmQuantity')}</p>
            <NumericInput type="number" min={1}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="0" />
            <label className="mt-2 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={existing} onChange={e => setExisting(e.target.checked)} />
              <span>{t(withCode ? 'apkExistingStock' : 'expOnShelf')}<span className="block text-xs text-muted-foreground">{t(withCode ? 'apkExistingStockHint' : 'expOnShelfHint')}</span></span>
            </label>
          </div>
        )}
        <div className="flex gap-2">
          <button type="button" disabled={save.isPending || (withCode && !code.trim()) || !expiry || (!editing && !validWholeNumberInput(quantity, 1))}
            onClick={() => save.mutate()}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            <Plus className="size-4" />{editing ? t('actionSave') : t('actionAdd')}
          </button>
          {editing && (
            <button type="button" onClick={reset}
              className="rounded-lg border border-border px-4 py-2 text-sm">{t('actionCancel')}</button>
          )}
        </div>

        <div className="rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-xs text-muted-foreground">
              <tr>
                {withCode && <th className="px-3 py-2">{t('pharmBatchCode')}</th>}
                <th className="px-3 py-2">{t('pharmExpiryDate')}</th>
                <th className="px-3 py-2 text-right">{t('pharmQuantity')}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {batches.map(b => (
                <tr key={b.id} className="border-b border-border/60 last:border-0">
                  {withCode && <td className="px-3 py-2 font-medium">{b.batch_code}</td>}
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span>{b.expiry_date ? formatDate(b.expiry_date.slice(0, 10)) : '-'}</span>
                      <ExpiryChip date={b.expiry_date} />
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <NumericInput key={`${b.id}-${b.quantity}`} type="number" required min={0} defaultValue={b.quantity}
                      onBlur={e => {
                        const qty = Number(e.target.value)
                        if (validWholeNumberInput(e.target.value) && qty !== b.quantity) adjust.mutate({ id: b.id, qty })
                      }}
                      className="w-20 rounded border border-border bg-background px-2 py-1 text-right" />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <button type="button"
                        onClick={() => {
                          setEditing(b); setCode(b.batch_code)
                          setExpiry(b.expiry_date?.slice(0, 10) ?? ''); setNote(b.note ?? '')
                        }}
                        aria-label={t('actionEdit')}
                        className="rounded p-1 hover:bg-muted"><Pencil className="size-4" /></button>
                      <button type="button"
                        onClick={() => remove.mutate(b.id)}
                        aria-label={t('actionDelete')}
                        className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"><Trash2 className="size-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {batches.length === 0 && (
                <tr><td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                  {t(withCode ? 'pharmExpiryEmpty' : 'expEmpty')}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  )
}

// ─── Halaman ─────────────────────────────────────────────────────────────────

export default function ExpiryPage() {
  const outletId = useOutletStore(s => s.selected?.id) ?? ''
  const [picked, setPicked] = useState<{ id: string; name: string; variantId?: string; unbatched?: number } | null>(null)
  const isPharmacy = useIsPharmacy()
  const unbatched = useQuery({ queryKey: ['pharmacy-unbatched', outletId], queryFn: () => getUnbatched(outletId || undefined) })

  const { data: board, isLoading } = useQuery({
    queryKey: ['pharmacy-expiring', outletId],
    queryFn: () => getExpiring(outletId).then(r => r.data.data),
  })

  // Daftar produk dipakai untuk membuka batch produk yang BELUM punya batch
  // sama sekali — papan kedaluwarsa hanya memuat yang sudah punya.
  const { data: stocks = [] } = useQuery({
    queryKey: ['outlet-stocks', outletId],
    queryFn: () => getOutletStocksAll(outletId).then(r => r.data.data ?? []),
    enabled: isPharmacy && !!outletId,
  })

  const countText = (n: number) => isPharmacy ? `${formatQuantity(n)} batch` : t('expCount', { count: formatQuantity(n) })
  const rows: ExpiringBatch[] = [...(board?.expired ?? []), ...(board?.soon ?? [])]

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header title={t('pharmExpiryTitle')} subtitle={t(isPharmacy ? 'pharmExpiryEmptyBody' : 'expMenuDesc')} />
      <div className="page-content min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto p-4 md:p-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SummaryTile label={t('pharmExpired')} value={board?.expired_value ?? 0}
          count={countText(board?.expired.length ?? 0)} tone="red" />
        <SummaryTile label={t('pharmExpiringSoon')} value={board?.soon_value ?? 0}
          count={countText(board?.soon.length ?? 0)} tone="orange" />
      </div>

      <DataTable<ExpiringBatch> framed
        loading={isLoading}
        data={rows}
        emptyMessage={t(isPharmacy ? 'pharmExpiryEmpty' : 'expEmpty')}
        columns={[
          {
            key: 'product',
            label: t('pharmProduct'),
            render: r => (
              <button type="button" className="text-left font-medium hover:underline"
                onClick={() => setPicked({ id: r.product_id, name: toTitleCase(r.product_name) })}>
                {toTitleCase(r.product_name)}
                {r.drug_class && (
                  <span className={`ml-2 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${drugClassAccent(r.drug_class)}`}>
                    {t(`drugClass${r.drug_class}` as never)}
                  </span>
                )}
              </button>
            ),
          },
          ...(isPharmacy ? [{ key: 'batch', label: t('pharmBatchCode'), render: (r: ExpiringBatch) => r.batch_code }] : []),
          {
            key: 'expiry',
            label: t('pharmExpiryDate'),
            render: r => (
              <div className="flex items-center gap-2">
                <span>{r.expiry_date ? formatDate(r.expiry_date.slice(0, 10)) : '-'}</span>
                <ExpiryChip date={r.expiry_date} />
              </div>
            ),
          },
          { key: 'qty', label: t('pharmQuantity'), render: r => r.quantity },
          {
            key: 'value',
            label: t('pharmValueAtRisk'),
            render: r => formatCurrency((r.sell_price ?? 0) * r.quantity),
          },
        ]}
      />

      {(unbatched.data?.length ?? 0) > 0 && (
        <section className="space-y-2 pt-2">
          <div>
            <h2 className="font-semibold">{t(isPharmacy ? 'apkUnbatchedTitle' : 'expUndatedTitle')}</h2>
            <p className="text-sm text-muted-foreground">{t(isPharmacy ? 'apkUnbatchedHint' : 'expUndatedHint')}</p>
          </div>
          <DataTable<UnbatchedStock> framed data={unbatched.data ?? []}
            columns={[
              { key: 'product_name', label: t('pharmProduct'), render: r => <div><p className="font-medium">{toTitleCase(r.product_name)}</p>{!outletId && <p className="text-xs text-muted-foreground">{r.outlet_name}</p>}</div> },
              { key: 'stock', label: t('apkStock'), render: r => formatQuantity(r.stock) },
              { key: 'unbatched', label: t(isPharmacy ? 'apkUnbatchedQty' : 'expUndatedQty'), render: r => <span className="font-semibold">{formatQuantity(r.unbatched)}</span> },
              { key: 'actions', label: t('labelActions'), render: r => r.outlet_id === outletId && (
                <ActionButton variant="edit" onClick={() => setPicked({ id: r.product_id, name: toTitleCase(r.product_name), variantId: r.product_variant_id ?? undefined, unbatched: r.unbatched })}>{t(isPharmacy ? 'apkBatchAdd' : 'expDateAdd')}</ActionButton>
              ) },
            ]} />
        </section>
      )}

      {/* Membuka batch produk mana pun, termasuk yang belum punya batch. */}
      {isPharmacy && <details className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer text-sm font-medium">{t('pharmBatchTitle')}</summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {stocks
            .filter(s => s.product?.drug_class)
            .map(s => (
              <button key={s.product_id} type="button"
                onClick={() => setPicked({ id: s.product_id, name: s.product?.name ?? '' })}
                className="rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-muted/50">
                {s.product?.name}
              </button>
            ))}
        </div>
      </details>}
      </div>

      {picked && (
        <BatchModal open onClose={() => setPicked(null)} outletId={outletId}
          productId={picked.id} productName={picked.name} variantId={picked.variantId} unbatched={picked.unbatched} />
      )}
    </div>
  )
}
