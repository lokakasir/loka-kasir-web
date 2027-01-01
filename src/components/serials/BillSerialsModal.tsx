import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Modal from '@/components/ui/Modal'
import { Button } from '@/components/ui/button'
import SerialInput from '@/components/serials/SerialInput'
import { setTransactionSerials, type SerialUnitInput } from '@/api/serials'
import { parseSerials, unitSerials } from '@/lib/serials'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import type { Transaction } from '@/types'

/** Mengisi atau membetulkan IMEI pada nota yang sudah jadi. */
export default function BillSerialsModal({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const qc = useQueryClient()
  const [goods, setGoods] = useState(() => {
    const byRef = new Map<string, { productId: string; variantId: string | null; name: string; slots: number; text: string }>()
    for (const item of tx.items ?? []) {
      const ref = item.reference_id
      if (!item.serial_product_id || !ref) continue
      const line = byRef.get(ref) ?? {
        productId: item.serial_product_id, variantId: ref === item.serial_product_id ? null : ref, name: item.name, slots: 0,
        text: (tx.units ?? []).filter(u => u.serial && !u.returned_at && (u.variant_id ?? u.product_id) === ref).map(u => unitSerials(u, '/')).join('\n'),
      }
      line.slots += item.quantity * Math.max(item.unit_conversion ?? 1, 1)
      byRef.set(ref, line)
    }
    return [...byRef.values()]
  })
  const save = useMutation({
    mutationFn: (units: SerialUnitInput[]) => setTransactionSerials(tx.transaction_id, units),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['transaction', tx.transaction_id] })
      void qc.invalidateQueries({ queryKey: ['serials'] })
      toast.success(t('snBillSaved'))
      onClose()
    },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const submit = () => {
    const units: SerialUnitInput[] = []
    for (const g of goods) {
      const parsed = parseSerials(g.text, g.slots)
      if ('error' in parsed) { toast.error(`${g.name}: ${parsed.error}`); return }
      units.push(...parsed.serials.map(serial => ({ product_id: g.productId, variant_id: g.variantId, serial })))
    }
    save.mutate(units)
  }
  return (
    <Modal open onClose={onClose} title={`${t('snBillEdit')} · #${tx.bill_number}`}>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); submit() }}>
        {goods.map((g, index) => (
          <div key={g.variantId ?? g.productId} className="space-y-1">
            <p className="text-sm font-semibold text-foreground">{g.name}</p>
            <SerialInput value={g.text} max={g.slots} itemName={g.name} autoFocus={index === 0}
              onChange={text => setGoods(prev => prev.map((row, i) => i === index ? { ...row, text } : row))} />
          </div>
        ))}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>{t('actionCancel')}</Button>
          <Button type="submit" disabled={save.isPending}>{t('actionSave')}</Button>
        </div>
      </form>
    </Modal>
  )
}
