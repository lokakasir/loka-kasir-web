import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Modal from '@/components/ui/Modal'
import { getTransactionById, refundTransaction } from '@/api/transactions'
import { unitName, unitSerials } from '@/lib/serials'
import { formatCurrency, getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'

interface TransactionRefundModalProps {
  transactionId: string
  onClose: () => void
  onSuccess: () => void
}

export default function TransactionRefundModal({
  transactionId,
  onClose,
  onSuccess,
}: TransactionRefundModalProps) {
  const qc = useQueryClient()
  const [reason, setReason] = useState('')

  const [tradeInCash, setTradeInCash] = useState(false)
  const held = useQuery({
    queryKey: ['transaction', transactionId],
    queryFn: () => getTransactionById(transactionId),
    select: r => (r.data.data?.trade_ins ?? []).filter(x => x.status === 'TAKEN'),
  }).data ?? []
  const paidOut = held.reduce((sum, x) => sum + x.cash_out, 0)
  const credit = held.reduce((sum, x) => sum + x.credit, 0)

  const refundMut = useMutation({
    mutationFn: () => refundTransaction(transactionId, reason, held.length > 0 && tradeInCash ? 'cash' : undefined),
    onSuccess: () => {
      toast.success(t('txRefunded'))
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['transaction', transactionId] })
      // Nota batal/refund tidak lagi dihitung omzet & laba — ringkasan di atas tabel ikut berubah.
      qc.invalidateQueries({ queryKey: ['profit-summary'] })
      qc.invalidateQueries({ queryKey: ['sold-products'] })
      qc.invalidateQueries({ queryKey: ['sales-summary'] })
      qc.invalidateQueries({ queryKey: ['home'] })
      if (held.length > 0) qc.invalidateQueries({ queryKey: ['serials'] })
      setReason('')
      onSuccess()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const handleClose = () => {
    setReason('')
    onClose()
  }

  return (
    <Modal open onClose={handleClose} title={t('txRefundTitle')} size="sm">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('txRefundHint')}</p>
        {held.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-foreground">{t('tiRefundAsk')}</legend>
            {held.map(x => <p key={x.id} className="text-sm text-muted-foreground">{unitName(x)} ({unitSerials(x)})</p>)}
            {([
              [false, t('tiRefundReturn'), [t('tiRefundReturnHint'), paidOut > 0 && t('tiRefundCollect', { amount: formatCurrency(paidOut) })].filter(Boolean).join(' ')],
              [true, t('tiRefundCash'), t('tiRefundCashHint', { amount: formatCurrency(credit) })],
            ] as const).map(([cash, label, hint]) => (
              <label key={label} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${tradeInCash === cash ? 'border-primary bg-primary/5' : 'border-border'}`}>
                <input type="radio" name="trade-in" className="mt-0.5" checked={tradeInCash === cash} onChange={() => setTradeInCash(cash)} />
                <span>
                  <span className="block text-sm font-medium text-foreground">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('txRefundReasonPlaceholder')}
          className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
        />
        <div className="flex gap-3">
          <button onClick={handleClose} className="flex-1 py-2.5 border border-border text-muted-foreground text-sm rounded-xl hover:bg-muted">{t('actionCancel')}</button>
          <button
            onClick={() => refundMut.mutate()}
            disabled={refundMut.isPending || !reason}
            className="flex-1 py-2.5 bg-yellow-500 hover:bg-yellow-600 text-white text-sm font-semibold rounded-xl disabled:opacity-60"
          >
            {refundMut.isPending ? t('processing') : t('txRefundAction')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
