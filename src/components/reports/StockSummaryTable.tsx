import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from '@/components/icons/loka'
import { DataTable } from '@/components/ui/Table'
import Pagination from '@/components/ui/Pagination'
import SearchableSelect from '@/components/ui/SearchableSelect'
import ExportMenu from '@/components/ui/ExportMenu'
import { getStockSummary, STOCK_CARD_EXPORT_LIMIT, type StockSummaryItem } from '@/api/inventoryReports'
import { getCategories } from '@/api/library'
import { formatQuantity, formatStockQuantity, weightUnitScale } from '@/lib/money'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

const LIMIT = 50

export interface StockSummaryFilters {
  kind: 'product' | 'raw_material'
  search: string
  categoryId: string
  page: number
}

interface Props {
  range: { from: string; to: string }
  outletId: string
  filters: StockSummaryFilters
  onFilters: (next: Partial<StockSummaryFilters>) => void
  onOpen: (item: StockSummaryItem) => void
}

type QtyKey = 'opening_qty' | 'in_qty' | 'used_qty' | 'transfer_qty' | 'adjustment_qty' | 'closing_qty'

const TABS: { value: StockSummaryFilters['kind']; label: MessageKey }[] = [
  { value: 'product', label: 'ivrSumTabProducts' },
  { value: 'raw_material', label: 'ivrRawMaterials' },
]

const itemLabel = (it: StockSummaryItem) => (it.variant_name ? `${it.name} — ${it.variant_name}` : it.name)

function qtyText(it: StockSummaryItem, value: number): string {
  if (it.kind === 'raw_material') return `${formatQuantity(value)} ${it.unit}`.trim()
  return formatStockQuantity(value, it.is_weight_based, it.unit || null, it.weight_unit)
}

/** Angka ekspor dalam satuan jual (gram → kg/ons), bukan gram mentah. */
const qtyNumber = (it: StockSummaryItem, value: number) =>
  it.kind !== 'raw_material' && it.is_weight_based ? value / weightUnitScale(it.weight_unit) : value

/** Kartu Stok semua barang: satu baris per barang, klik untuk rinciannya. */
export default function StockSummaryTable({ range, outletId, filters, onFilters, onOpen }: Props) {
  const { kind, search, categoryId, page } = filters
  const isMaterial = kind === 'raw_material'
  const [query, setQuery] = useState(search)
  useEffect(() => {
    if (query.trim() === search) return
    const id = setTimeout(() => onFilters({ search: query.trim(), page: 1 }), 300)
    return () => clearTimeout(id)
  }, [query, search, onFilters])

  const params = {
    kind,
    // Bahan baku dicatat per usaha; outlet dan kategori tidak berlaku.
    outlet_id: isMaterial ? undefined : outletId || undefined,
    category_id: isMaterial ? undefined : categoryId || undefined,
    search: search || undefined,
    start_date: range.from,
    end_date: range.to,
  }
  const { data: report, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['stock-summary', params, page],
    queryFn: () => getStockSummary({ ...params, page, limit: LIMIT }),
    select: res => res.data.data,
    enabled: !!range.from && !!range.to,
    // Angka lama hanya dipertahankan di dalam tab yang sama.
    placeholderData: (previous, previousQuery) =>
      (previousQuery?.queryKey[1] as typeof params | undefined)?.kind === kind ? previous : undefined,
  })
  const { data: categories = [] } = useQuery({
    queryKey: ['categories', 'stock-summary'],
    queryFn: () => getCategories({ page: 1, limit: 200 }),
    select: res => res.data.data ?? [],
    staleTime: 60_000,
    enabled: !isMaterial,
  })

  // Kolom pindah outlet hanya bila memang ada barang yang pindah.
  const showTransfer = !isMaterial && (report?.items ?? []).some(it => it.transfer_qty !== 0)
  const qtyColumns: { key: QtyKey; label: string; signed?: boolean }[] = [
    { key: 'opening_qty', label: t('ivrSumOpening') },
    { key: 'in_qty', label: t('ivrColIn') },
    { key: 'used_qty', label: isMaterial ? t('ivrSumUsed') : t('ivrTypeSale') },
    ...(showTransfer ? [{ key: 'transfer_qty' as const, label: t('ivrSumTransfer'), signed: true }] : []),
    { key: 'adjustment_qty', label: t('ivrTypeAdjustment'), signed: true },
    { key: 'closing_qty', label: t('ivrSumClosing') },
  ]
  const columns = [
    {
      key: 'name', label: t('ivrSumItem'), className: 'min-w-44 max-w-72',
      render: (it: StockSummaryItem) => (
        <div className="min-w-0">
          <p className="break-words text-sm font-medium text-foreground">{itemLabel(it)}</p>
          {(it.category_name || it.sku) && <p className="text-xs text-muted-foreground">{[it.category_name, it.sku].filter(Boolean).join(' · ')}</p>}
        </div>
      ),
    },
    ...qtyColumns.map(col => ({
      key: col.key, label: col.label, className: 'text-right whitespace-nowrap',
      render: (it: StockSummaryItem) => {
        const value = it[col.key]
        const closing = col.key === 'closing_qty'
        return (
          <span className={cn('text-sm tabular-nums', closing ? 'font-semibold text-foreground' : value === 0 ? 'text-muted-foreground' : 'text-foreground', value < 0 && 'text-destructive')}>
            {col.signed && value > 0 ? '+' : ''}{qtyText(it, value)}
          </span>
        )
      },
    })),
  ]

  // Ekspor meminta SEMUA barang yang cocok, bukan hanya halaman yang tampil.
  const exportRows = async () => {
    const items: StockSummaryItem[] = []
    for (let next = 1; ; next++) {
      const res = (await getStockSummary({ ...params, page: next, limit: STOCK_CARD_EXPORT_LIMIT })).data.data
      items.push(...res.items)
      if (res.items.length === 0 || items.length >= res.total) break
    }
    return items.map(it => ({
      [t('ivrSumItem')]: itemLabel(it),
      [t('ivrColSku')]: it.sku,
      ...(isMaterial ? {} : { [t('ivrColCategory')]: it.category_name }),
      [t('ivrSumOpening')]: qtyNumber(it, it.opening_qty),
      [t('ivrColIn')]: qtyNumber(it, it.in_qty),
      [isMaterial ? t('ivrSumUsed') : t('ivrTypeSale')]: qtyNumber(it, it.used_qty),
      ...(isMaterial ? {} : { [t('ivrSumTransfer')]: qtyNumber(it, it.transfer_qty) }),
      [t('ivrTypeAdjustment')]: qtyNumber(it, it.adjustment_qty),
      [t('ivrSumClosing')]: qtyNumber(it, it.closing_qty),
      [t('ivrColUnit')]: it.kind !== 'raw_material' && it.is_weight_based ? it.weight_unit : it.unit,
    }))
  }

  const filtered = !!search || (!isMaterial && !!categoryId)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-xl bg-muted p-1" role="tablist" aria-label={t('ivrSumKind')}>
          {TABS.map(tab => (
            <button key={tab.value} type="button" role="tab" aria-selected={kind === tab.value} onClick={() => onFilters({ kind: tab.value, page: 1 })}
              className={cn('min-h-10 rounded-lg px-4 text-sm font-semibold transition-colors', kind === tab.value ? 'bg-card text-foreground shadow' : 'text-muted-foreground hover:text-foreground')}>
              {t(tab.label)}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('ivrSumSearch')} aria-label={t('ivrSumSearch')}
            className="min-h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm text-foreground" />
        </div>
        {!isMaterial && categories.length > 0 && (
          <div className="w-full sm:w-52">
            <SearchableSelect value={categoryId} onChange={v => onFilters({ categoryId: v, page: 1 })} size="sm" label={t('ivrColCategory')}
              options={categories.map(c => ({ value: String(c.id), label: c.name }))} placeholder={t('ivrSumAllCategories')} />
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card" aria-busy={isFetching}>
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
          <div className="w-full min-w-0 sm:w-auto sm:flex-1">
            <p className="text-sm font-semibold text-foreground">{t('ivrSumCount', { count: report?.total ?? 0 })}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{isMaterial ? t('ivrSumMaterialNote') : t('ivrSumHint')}</p>
          </div>
          <ExportMenu rows={exportRows} filename="kartu-stok-semua" title={t('navStockCard')} withTotal={false} disabled={!report?.items.length} />
        </div>
        <DataTable serverPaginated
          columns={columns as never[]}
          data={(report?.items ?? []).map(it => ({ ...it, id: it.variant_id ?? it.raw_material_id ?? it.product_id })) as never[]}
          loading={isLoading} error={error} onRetry={refetch}
          emptyMessage={filtered ? t('ivrNoMatch') : isMaterial ? t('ivrSumEmptyMaterials') : t('ivrSumEmptyProducts')}
          onRowClick={onOpen as never}
        />
        <Pagination page={page} total={report?.total ?? 0} limit={report?.limit || LIMIT} onChange={next => onFilters({ page: next })} />
      </div>
    </div>
  )
}
