import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Flag, Info, Box as Package } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import StatCard from '@/components/ui/StatCard'
import Pagination from '@/components/ui/Pagination'
import { DataTable } from '@/components/ui/Table'
import ReportDateRange from '@/components/reports/ReportDateRange'
import StockSummaryTable, { type StockSummaryFilters } from '@/components/reports/StockSummaryTable'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { useBusinessOutlets } from '@/hooks/useBusinessOutlets'
import { getStockCard, STOCK_CARD_EXPORT_LIMIT, type StockCardEntry, type StockCardReport, type StockSummaryItem } from '@/api/inventoryReports'
import { useOutletStore } from '@/store/outletStore'
import { formatDateTime, todayISODate } from '@/lib/utils'
import { formatQuantity, formatStockQuantity, weightUnitScale } from '@/lib/money'
import { monthStartISO } from '@/lib/reportRange'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'
import ExportMenu from '@/components/ui/ExportMenu'

const LIMIT = 100

/** Barang yang kartunya dibuka. */
interface Target {
  productId?: string
  variantId?: string
  rawMaterialId?: string
  name: string
  variantName?: string
}

const targetLabel = (tg: Target) => (tg.variantName ? `${tg.name} — ${tg.variantName}` : tg.name)

const TYPE_LABELS: Record<string, MessageKey> = {
  PURCHASE: 'ivrTypePurchase',
  IN: 'ivrTypeIn',
  OUT: 'ivrTypeOut',
  USE: 'ivrTypeOut',
  SALE: 'ivrTypeSale',
  REFUND: 'ivrTypeRefund',
  RETURN: 'ivrTypeRefund',
  ADJUSTMENT: 'ivrTypeAdjustment',
  ADJUST: 'ivrTypeAdjustment',
  OPNAME: 'ivrTypeOpname',
  TRANSFER_IN: 'ivrTypeTransferIn',
  TRANSFER_OUT: 'ivrTypeTransferOut',
  TRANSFER: 'ivrTypeTransferOut',
  WASTE: 'ivrTypeWaste',
  PRODUCTION: 'ivrTypeProduction',
  PRODUCTION_IN: 'ivrTypeProduction',
  PRODUCTION_OUT: 'ivrTypeProduction',
  PRODUCTION_VOID: 'ivrTypeProductionVoid',
  RETURN_TO_CONSIGNOR: 'ivrTypeConsignmentReturn',
  LOAN: 'ivrTypeLoan',
  LOAN_RETURN: 'ivrTypeLoanReturn',
}

/** Jenis yang belum dikenal (mis. jenis baru dari server) tampil dengan kodenya. */
function stockCardTypeLabel(type: string): string {
  const key = TYPE_LABELS[type]
  return key ? t(key) : type
}

function qtyText(card: StockCardReport, value: number): string {
  if (card.kind === 'raw_material') return `${formatQuantity(value)} ${card.unit}`.trim()
  return formatStockQuantity(value, card.is_weight_based, card.unit || null, card.weight_unit)
}

/** Angka CSV dalam satuan jual (gram → kg/ons), bukan gram mentah. */
function qtyNumber(card: StockCardReport, value: number): number {
  return card.kind !== 'raw_material' && card.is_weight_based ? value / weightUnitScale(card.weight_unit) : value
}

export default function StockCardPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { selected: selectedOutlet } = useOutletStore()
  const { outlets, isEmployee } = useBusinessOutlets()
  // Null = ikut outlet aktif di sidebar sampai pemakai memilih sendiri di sini.
  const [pickedOutlet, setPickedOutlet] = useState<string | null>(null)
  const outletId = pickedOutlet ?? selectedOutlet?.id ?? ''
  // Barang yang dibuka tinggal di URL: tombol Kembali browser menutup rinciannya,
  // dan halaman lain bisa menautkan langsung ke satu barang.
  const target = useMemo<Target | null>(() => {
    const name = searchParams.get('name') ?? ''
    const raw = searchParams.get('raw_material_id')
    if (raw) return { rawMaterialId: raw, name }
    const product = searchParams.get('product_id')
    if (!product) return null
    return { productId: product, variantId: searchParams.get('variant_id') ?? undefined, name, variantName: searchParams.get('variant_name') ?? undefined }
  }, [searchParams])
  const [range, setRange] = useState(() => ({ from: monthStartISO(), to: todayISODate() }))
  const [filters, setFilters] = useState<StockSummaryFilters>(() => ({ kind: searchParams.get('kind') === 'raw_material' ? 'raw_material' : 'product', search: '', categoryId: '', page: 1 }))
  const changeFilters = useCallback((next: Partial<StockSummaryFilters>) => setFilters(prev => ({ ...prev, ...next })), [])
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState(false)

  const params = target
    ? {
        product_id: target.productId,
        variant_id: target.variantId,
        raw_material_id: target.rawMaterialId,
        // Bahan baku dicatat per usaha; outlet tidak berlaku.
        outlet_id: target.rawMaterialId ? undefined : outletId || undefined,
        start_date: range.from,
        end_date: range.to,
      }
    : null

  const { data: card, isLoading, error, refetch } = useQuery({
    queryKey: ['stock-card', params, page],
    queryFn: () => getStockCard({ ...params!, page, limit: LIMIT }),
    select: (res) => res.data.data,
    enabled: !!params && !!range.from && !!range.to,
  })

  const changeRange = (next: { from: string; to: string }) => { setRange(next); setPage(1); changeFilters({ page: 1 }) }
  const changeOutlet = (next: string) => { setPickedOutlet(next); setPage(1); changeFilters({ page: 1 }) }
  const openItem = (it: StockSummaryItem) => {
    setPage(1)
    setSearchParams(Object.fromEntries(Object.entries({
      raw_material_id: it.raw_material_id, product_id: it.raw_material_id ? null : it.product_id, variant_id: it.variant_id,
      name: it.name, variant_name: it.variant_name,
    }).filter(([, value]) => value)) as Record<string, string>)
  }

  // Ekspor meminta SEMUA baris rentang ini, bukan hanya halaman yang tampil.
  const handleExport = async () => {
    if (!params || !card) return
    setExporting(true)
    try {
      let res = (await getStockCard({ ...params, page: 1, limit: STOCK_CARD_EXPORT_LIMIT })).data.data
      const entries = [...res.entries]
      while (entries.length < res.total && res.entries.length > 0) {
        res = (await getStockCard({ ...params, page: res.page + 1, limit: STOCK_CARD_EXPORT_LIMIT })).data.data
        entries.push(...res.entries)
      }
      const blank = { [t('ivrColDate')]: '', [t('ivrColType')]: '', [t('ivrColReference')]: '', [t('labelOutlet')]: '', [t('ivrColActor')]: '', [t('ivrColIn')]: '', [t('ivrColOut')]: '', [t('ivrColBalance')]: '' } as Record<string, string | number>
      return [
        { ...blank, [t('ivrColType')]: t('ivrCardOpening'), [t('ivrColBalance')]: qtyNumber(res, res.opening_qty) },
        ...entries.map((e) => ({
          [t('ivrColDate')]: formatDateTime(e.occurred_at),
          [t('ivrColType')]: stockCardTypeLabel(e.type),
          [t('ivrColReference')]: [e.reference, e.notes].filter(Boolean).join(' · '),
          [t('labelOutlet')]: e.outlet_name,
          [t('ivrColActor')]: e.actor_name,
          [t('ivrColIn')]: e.in > 0 ? qtyNumber(res, e.in) : '',
          [t('ivrColOut')]: e.out > 0 ? qtyNumber(res, e.out) : '',
          [t('ivrColBalance')]: qtyNumber(res, e.balance),
        })),
        { ...blank, [t('ivrColType')]: t('ivrCardClosing'), [t('ivrColIn')]: qtyNumber(res, res.total_in), [t('ivrColOut')]: qtyNumber(res, res.total_out), [t('ivrColBalance')]: qtyNumber(res, res.closing_qty) },
      ]
    } finally {
      setExporting(false)
    }
  }

  const columns = card ? [
    { key: 'occurred_at', label: t('ivrColDate'), render: (e: StockCardEntry) => <span className="text-xs text-foreground">{formatDateTime(e.occurred_at)}</span> },
    {
      key: 'type',
      label: t('ivrColType'),
      render: (e: StockCardEntry) => (
        <div>
          <p className="text-sm font-medium text-foreground">{stockCardTypeLabel(e.type)}</p>
          {e.actor_name && <p className="text-xs text-muted-foreground">{e.actor_name}</p>}
        </div>
      ),
    },
    {
      key: 'reference',
      label: t('ivrColReference'),
      render: (e: StockCardEntry) => (
        <div>
          <p className="text-sm text-foreground">{e.reference || '—'}</p>
          {(e.notes || (!outletId && e.outlet_name)) && (
            <p className="text-xs text-muted-foreground">{[e.notes, !outletId ? e.outlet_name : ''].filter(Boolean).join(' · ')}</p>
          )}
        </div>
      ),
    },
    { key: 'in', label: t('ivrColIn'), className: 'text-right', render: (e: StockCardEntry) => <span className="text-sm text-green-700 dark:text-green-400">{e.in > 0 ? `+${qtyText(card, e.in)}` : ''}</span> },
    { key: 'out', label: t('ivrColOut'), className: 'text-right', render: (e: StockCardEntry) => <span className="text-sm text-red-600 dark:text-red-400">{e.out > 0 ? `-${qtyText(card, e.out)}` : ''}</span> },
    { key: 'balance', label: t('ivrColBalance'), className: 'text-right', render: (e: StockCardEntry) => <span className={`text-sm font-semibold ${e.balance < 0 ? 'text-destructive' : 'text-foreground'}`}>{qtyText(card, e.balance)}</span> },
  ] : []

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header
        title={t('navStockCard')}
        subtitle={target ? targetLabel(target) : t('ivrCardSubtitle')}
      />

      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-6">
        <div className="flex flex-wrap items-end gap-3">
          {target && (
            <button type="button" onClick={() => { setPage(1); setSearchParams({}) }}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted">
              <ArrowLeft size={16} /> {t('ivrSumBack')}
            </button>
          )}
          <ReportDateRange from={range.from} to={range.to} onChange={changeRange} />
          {outlets.length > 1 && !(target ? target.rawMaterialId : filters.kind === 'raw_material') && (
            <div className="w-full sm:w-52">
              <SearchableSelect value={outletId} onChange={changeOutlet} size="sm" label={t('labelOutlet')} clearable={!isEmployee}
                options={outlets.map(o => ({ value: o.id, label: o.name }))} placeholder={t('labelAllOutlets')} />
            </div>
          )}
        </div>

        {!target ? (
          <StockSummaryTable range={range} outletId={outletId} filters={filters} onFilters={changeFilters} onOpen={openItem} />
        ) : (
          <>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-4">
              <StatCard title={t('ivrCardOpening')} value={card ? qtyText(card, card.opening_qty) : '—'} icon={<Flag size={18} />} color="blue" loading={isLoading} />
              <StatCard title={t('ivrColIn')} value={card ? qtyText(card, card.total_in) : '—'} icon={<ArrowDownLeft size={18} />} color="green" loading={isLoading} />
              <StatCard title={t('ivrColOut')} value={card ? qtyText(card, card.total_out) : '—'} icon={<ArrowUpRight size={18} />} color="red" loading={isLoading} />
              <StatCard title={t('ivrCardClosing')} value={card ? qtyText(card, card.closing_qty) : '—'} icon={<Package size={18} />} color="purple" loading={isLoading} />
            </div>

            {/* Stok tanpa riwayat (stok awal saat produk dibuat, data lama) —
                diberitahukan supaya saldo awal tidak tampak muncul begitu saja. */}
            {card && Math.abs(card.untracked_difference) > 0.0001 && (
              <div className="flex gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3">
                <Info size={16} className="shrink-0 mt-0.5 text-muted-foreground" />
                <p className="text-xs leading-relaxed text-muted-foreground">{t('ivrCardUntracked', { qty: qtyText(card, card.untracked_difference) })}</p>
              </div>
            )}

            <div className="bg-card rounded-2xl border border-border">
              <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
                <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                  <p className="text-sm font-semibold text-foreground">{t('ivrCardListTitle', { count: card?.total ?? 0 })}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {target.rawMaterialId ? t('ivrCardRawMaterialNote') : t('ivrCardListDesc')}
                  </p>
                </div>
                <ExportMenu rows={handleExport} filename="kartu-stok" title={t('navStockCard')} withTotal={false} disabled={!card || exporting} />
              </div>
              <DataTable serverPaginated
                columns={columns as never[]}
                data={(card?.entries ?? []) as never[]}
                loading={isLoading} error={error} onRetry={refetch}
                emptyMessage={t('ivrCardEmpty')}
              />
              <Pagination page={page} total={card?.total ?? 0} limit={card?.limit || LIMIT} onChange={setPage} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
