import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Trash, X } from '@/components/icons/loka'
import Modal from '@/components/ui/Modal'
import NumericInput from '@/components/ui/NumericInput'
import SearchableSelect from '@/components/ui/SearchableSelect'
import QueryErrorState from '@/components/ui/QueryErrorState'
import MaterialUnitSelect from '@/components/raw-materials/MaterialUnitSelect'
import { getRawMaterialRecipe, getRawMaterials, saveRawMaterialRecipe, type RawMaterialRecipe } from '@/api/rawMaterials'
import { convertMaterialQuantity, parseNumericInput, validNumericInput } from '@/lib/materialUnits'
import { formatCurrency, getErrorMessage } from '@/lib/utils'
import { confirmDialog } from '@/lib/confirm'
import { t } from '@/lib/i18n'
import type { RawMaterial } from '@/types'

interface Row {
  id: string
  name: string
  unit: string
  avgCost: number
  quantity: string
  factor: number
}

interface Props {
  material: RawMaterial
  onClose: () => void
  /** Setelah resep tersimpan, lanjut mencatat produksinya. */
  onProduce: () => void
}

/** Resep bahan setengah jadi: "18 g bubuk kopi, sekali bikin jadi 20 mL". */
export default function RawMaterialRecipeModal({ material, onClose, onProduce }: Props) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['raw-material-recipe', material.id],
    queryFn: () => getRawMaterialRecipe(material.id),
    select: res => res.data.data,
    refetchOnWindowFocus: false,
  })
  return (
    <Modal open onClose={onClose} title={t('rmRecipeTitle', { name: material.name })} size="lg">
      {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">{t('loading')}</p>}
      <QueryErrorState error={error} onRetry={refetch} />
      {data && <RecipeForm key={material.id} material={material} recipe={data} onClose={onClose} onProduce={onProduce} />}
    </Modal>
  )
}

function RecipeForm({ material, recipe, onClose, onProduce }: Props & { recipe: RawMaterialRecipe }) {
  const fieldId = useId()
  const qc = useQueryClient()
  const unit = recipe.unit_name ?? ''
  const [yieldText, setYieldText] = useState(recipe.yield > 0 ? String(recipe.yield) : '')
  const [rows, setRows] = useState<Row[]>(() => recipe.items.map(it => ({
    id: it.raw_material_id, name: it.name, unit: it.unit_name ?? '', avgCost: it.avg_cost, quantity: String(it.quantity), factor: 1,
  })))
  const { data: materials = [], isLoading: loadingMaterials } = useQuery({
    queryKey: ['raw-materials-selector'],
    queryFn: () => getRawMaterials({ page: 1, limit: 200 }),
    select: res => (res.data.data ?? []) as RawMaterial[],
  })
  const options = materials.filter(m => m.id !== material.id && !rows.some(r => r.id === m.id))

  const cost = (r: Row) => (parseNumericInput(r.quantity) || 0) * r.factor * r.avgCost
  const total = rows.reduce((sum, r) => sum + cost(r), 0)
  const yieldOk = validNumericInput(yieldText, 0, true)
  const rowsOk = rows.length > 0 && rows.every(r => validNumericInput(r.quantity, 0, true))
  const patch = (id: string, next: Partial<Row>) => setRows(prev => prev.map(r => r.id === id ? { ...r, ...next } : r))

  const saveMut = useMutation({
    mutationFn: ({ clear }: { clear?: boolean; produce?: boolean }) => saveRawMaterialRecipe(material.id, clear
      ? { yield: 0, items: [] }
      : { yield: parseNumericInput(yieldText), items: rows.map(r => ({ raw_material_id: r.id, quantity: convertMaterialQuantity(parseNumericInput(r.quantity), r.factor) })) }),
    onSuccess: (_, { clear, produce }) => {
      toast.success(clear ? t('rmRecipeRemoved') : t('rmRecipeSaved'))
      qc.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('raw-material') })
      qc.invalidateQueries({ queryKey: ['production-products'] })
      qc.invalidateQueries({ queryKey: ['production-preview'] })
      if (produce) onProduce()
      else onClose()
    },
    onError: err => toast.error(getErrorMessage(err)),
  })
  const canSave = yieldOk && rowsOk && !saveMut.isPending
  const inputClass = 'min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground'

  const removeRecipe = async () => {
    if (await confirmDialog(t('rmRecipeRemoveConfirm', { name: material.name }), { confirmLabel: t('rmRecipeRemove'), danger: true })) saveMut.mutate({ clear: true })
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t('rmRecipeIntro')}</p>

      <div className="space-y-2">
        <p className="text-sm font-semibold text-foreground">{t('rmRecipeIngredients')}</p>
        {rows.length > 0 && (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {rows.map(r => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                <div className="min-w-0 flex-1 basis-40">
                  <p className="break-words text-sm font-medium text-foreground">{r.name}</p>
                  <p className="text-xs text-muted-foreground">{r.avgCost > 0 ? formatCurrency(cost(r)) : t('bomNoCost')}</p>
                </div>
                <div className="flex items-center gap-2">
                  <NumericInput value={r.quantity} min={0} step="any" aria-label={t('rmRecipeQtyOf', { name: r.name })}
                    onChange={e => patch(r.id, { quantity: e.target.value })} className={`${inputClass} w-24 text-right`} />
                  <div className="w-24">
                    <MaterialUnitSelect base={r.unit} factor={r.factor} onChange={factor => patch(r.id, {
                      factor, quantity: validNumericInput(r.quantity) ? String(convertMaterialQuantity(parseNumericInput(r.quantity), r.factor / factor)) : r.quantity,
                    })} />
                  </div>
                  <button type="button" aria-label={t('rmRecipeRemoveItem', { name: r.name })} onClick={() => setRows(prev => prev.filter(x => x.id !== r.id))}
                    className="flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-destructive">
                    <X size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <SearchableSelect value="" searchable label={t('rmRecipeAdd')} placeholder={loadingMaterials ? t('loading') : t('rmRecipeAdd')}
          options={options.map(m => ({ value: m.id, label: m.name, hint: m.unit?.alias || m.unit?.name || '' }))}
          onChange={id => {
            const m = materials.find(x => x.id === id)
            if (m) setRows(prev => [...prev, { id: m.id, name: m.name, unit: m.unit?.alias || m.unit?.name || '', avgCost: m.avg_cost, quantity: '', factor: 1 }])
          }} />
        {!loadingMaterials && options.length === 0 && rows.length === 0 && <p className="text-xs text-muted-foreground">{t('rmRecipeNoOther')}</p>}
      </div>

      <div>
        <label htmlFor={`${fieldId}-yield`} className="mb-1 block text-sm font-semibold text-foreground">{t('rmRecipeYield')}</label>
        <div className="flex items-center gap-2">
          <NumericInput id={`${fieldId}-yield`} value={yieldText} min={0} step="any" onChange={e => setYieldText(e.target.value)} className={`${inputClass} max-w-40`} />
          <span className="text-sm text-muted-foreground">{[unit, material.name].filter(Boolean).join(' ')}</span>
        </div>
      </div>

      {rowsOk && yieldOk && (
        <div className="rounded-xl bg-muted px-4 py-3">
          <p className="text-sm text-foreground">
            {t('rmRecipeCost', { total: formatCurrency(total), unit: unit || t('labelUnit').toLowerCase(), cost: formatCurrency(total / parseNumericInput(yieldText)) })}
          </p>
          {rows.some(r => r.avgCost === 0) && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{t('bomIncompleteCost')}</p>}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {recipe.items.length > 0 && (
          <button type="button" onClick={removeRecipe} disabled={saveMut.isPending} className="mr-auto inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10">
            <Trash size={15} /> {t('rmRecipeRemove')}
          </button>
        )}
        <button type="button" disabled={!canSave} onClick={() => saveMut.mutate({ produce: true })}
          className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50">
          {t('rmRecipeSaveProduce')}
        </button>
        <button type="button" disabled={!canSave} onClick={() => saveMut.mutate({})}
          className="min-h-11 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50">
          {saveMut.isPending ? t('saving') : t('bomSave')}
        </button>
      </div>
    </div>
  )
}
