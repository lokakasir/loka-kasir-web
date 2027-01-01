import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import ReportDateRange from '@/components/reports/ReportDateRange'
import { DeleteButton } from '@/components/ui/RowActions'
import { DataTable } from '@/components/ui/Table'
import { deleteLostSale, getLostSales, type LostSale, type LostSalesReport } from '@/api/pharmacyOps'
import { usePermissions, PERMS } from '@/hooks/usePermissions'
import { useOutletStore } from '@/store/outletStore'
import { confirmDialog } from '@/lib/confirm'
import { monthStartISO } from '@/lib/reportRange'
import { formatQuantity } from '@/lib/money'
import { formatCurrency, formatDate, getErrorMessage, todayISODate, toTitleCase } from '@/lib/utils'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

type Top = LostSalesReport['top'][number]

/** Obat yang dicari pembeli tetapi tidak jadi terjual, dicatat kasir di aplikasi. */
export default function LostSalesPage() {
  const qc = useQueryClient()
  const { can } = usePermissions()
  const outletId = useOutletStore(s => s.selected?.id)
  const [range, setRange] = useState({ from: monthStartISO(), to: todayISODate() })
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['pharmacy-lost-sales', outletId, range],
    queryFn: () => getLostSales({ outlet_id: outletId, start_date: range.from, end_date: range.to }),
  })
  const remove = useMutation({
    mutationFn: deleteLostSale,
    onSuccess: () => { toast.success(t('saved')); void qc.invalidateQueries({ queryKey: ['pharmacy-lost-sales'] }) },
    onError: err => toast.error(getErrorMessage(err)),
  })
  const tableState = { loading: isLoading, error, onRetry: () => void refetch(), emptyMessage: t('apkLostEmpty') }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Header title={t('apkLostTitle')} subtitle={t('apkLostSubtitle')} />
      <div className="page-content min-h-0 min-w-0 flex-1 space-y-6 overflow-y-auto p-4 md:p-6">
        <div className="space-y-3">
          <ReportDateRange from={range.from} to={range.to} maxDate={todayISODate()} onChange={setRange} />
          {!!data?.requests && <p className="text-sm">{t('apkLostSummary', { count: formatQuantity(data.requests), value: formatCurrency(data.estimated_value) })}</p>}
        </div>
        <section className="space-y-2">
          <h2 className="font-semibold">{t('apkLostTop')}</h2>
          <DataTable<Top> framed {...tableState} data={data?.top ?? []}
            exportOptions={{ filename: `penjualan-tertolak-${range.from}-${range.to}`, title: t('apkLostTitle'), rows: rows => rows.map(r => ({ [t('pharmProduct')]: r.name, [t('apkLostRequests')]: r.requests, [t('pharmQuantity')]: r.quantity, [t('apkLostValue')]: r.estimated_value })) }}
            columns={[
              { key: 'name', label: t('pharmProduct') },
              { key: 'requests', label: t('apkLostRequests'), render: r => formatQuantity(r.requests) },
              { key: 'quantity', label: t('pharmQuantity'), render: r => formatQuantity(r.quantity) },
              { key: 'estimated_value', label: t('apkLostValue'), render: r => formatCurrency(r.estimated_value) },
            ]} />
        </section>
        <section className="space-y-2">
          <h2 className="font-semibold">{t('apkLostEntries')}</h2>
          <DataTable<LostSale> framed {...tableState} data={data?.entries ?? []}
            columns={[
              { key: 'created_at', label: t('pharmColDate'), render: r => formatDate(r.created_at) },
              { key: 'name', label: t('pharmProduct'), render: r => <div><p className="font-medium">{toTitleCase(r.name)}</p>{r.note && <p className="text-xs text-muted-foreground">{r.note}</p>}</div> },
              { key: 'quantity', label: t('pharmQuantity'), render: r => formatQuantity(r.quantity) },
              { key: 'reason', label: t('apkReason'), render: r => t(`apkLost${r.reason}` as MessageKey) },
              { key: 'created_by_name', label: t('apkLostBy'), render: r => r.created_by_name ?? '—' },
              ...(can(PERMS.INVENTORY_EDIT) ? [{ key: 'actions', label: t('labelActions'), render: (r: LostSale) => (
                <DeleteButton onClick={async () => { if (await confirmDialog(t('confirmDeleteNamed', { name: r.name }), { confirmLabel: t('actionDelete'), danger: true })) remove.mutate(r.id) }} />
              ) }] : []),
            ]} />
        </section>
      </div>
    </div>
  )
}
