import { parseNumericInput, validWholeNumberInput } from '@/lib/materialUnits'
import NumericInput from '@/components/ui/NumericInput'
import { useState, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Box, Search, Store as GitBranch, Plus, Sliders as SlidersHorizontal, Layers, Printer } from '@/components/icons/loka'
import Switch from '@/components/ui/Switch'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import OutletRequiredState from '@/components/ui/OutletRequiredState'
import { DataTable } from '@/components/ui/Table'
import Badge from '@/components/ui/Badge'
import Modal from '@/components/ui/Modal'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { getOutletStocksAll, updateProductAvailability, addStock, adjustStock, exportStockReport, setMinStock } from '@/api/stock'
import { usePermissions, PERMS } from '@/hooks/usePermissions'
import StockCostField from '@/components/stock/StockCostField'
import { stockEntryUnitCost } from '@/lib/productCost'
import { useOutletStore } from '@/store/outletStore'
import type { OutletStock, ProductVariant, StockAdjustmentReason } from '@/types'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { formatStockQuantity, measuredUnitLabel, weightUnitScale, formatQuantity } from '@/lib/money'

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Produk perlu muncul di Stok Masuk jika dilacak (product-level), bervarian,
 *  atau merupakan barang titipan (konsinyasi). Produk konsinyasi perlu dicatat
 *  stoknya meski track_stock belum diaktifkan secara eksplisit — stok adalah
 *  dasar dari proses retur dan settlement penitip. */
function isTrackable(s: OutletStock) {
  return s.product?.track_stock || s.product?.has_variant || !!s.product?.consignor_id
}

/**
 * Barang kiloan disimpan server dalam GRAM; pemilik toko berpikir dalam KILOGRAM.
 *
 * Kedua arah harus dikonversi di satu tempat: tanpa [toStoredQty], beras 350,67 kg
 * masuk sebagai 350 gram; tanpa [showQty], stok yang sama terbaca "350670" dan
 * pemilik mengira gudangnya berisi tiga ratus ribu karung.
 */
function isWeight(s?: OutletStock | null) {
  return !!s?.product?.is_weight_based
}

function showQty(s: OutletStock | null | undefined, value?: number | null) {
  const qty = value ?? s?.quantity
  if (qty == null) return '-'
  return formatStockQuantity(qty, isWeight(s), s?.product?.unit?.name, s?.product?.weight_unit)
}

/** "kg", "ons", "gram", atau "L" — satuan jual produk untuk kolom isian. */
function unitOf(s?: OutletStock | null) {
  return measuredUnitLabel(s?.product?.unit?.name, s?.product?.weight_unit)
}

function toStoredQty(input: string, weight?: boolean, weightUnit?: string | null): number {
  const n = parseNumericInput(input)
  if (!Number.isFinite(n) || (!weight && !Number.isSafeInteger(n))) return NaN
  return weight ? Math.round(n * weightUnitScale(weightUnit)) : Math.trunc(n)
}

// ─── Stock Entry Modal ────────────────────────────────────────────────────────

function StockEntryModal({ open, onClose, outletId, stocks }: {
  open: boolean
  onClose: () => void
  outletId: string
  stocks: OutletStock[]
}) {
  const fieldId = useId()
  const qc = useQueryClient()
  const { can } = usePermissions()
  const canSetCost = can(PERMS.INVENTORY_EDIT)
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [cost, setCost] = useState('')
  const [notes, setNotes] = useState('')
  const [search, setSearch] = useState('')
  // Untuk produk bervarian: map variantId → qty string
  const [variantQtys, setVariantQtys] = useState<Record<string, string>>({})

  const filteredStocks = search.trim()
    ? stocks.filter(s => isTrackable(s) && (
        s.product?.name?.toLowerCase().includes(search.toLowerCase()) ||
        s.product?.sku?.toLowerCase().includes(search.toLowerCase())
      ))
    : stocks.filter(isTrackable)

  const selected = stocks.find(s => s.product_id === productId)
  const isVariant = !!selected?.product?.has_variant
  const variants: ProductVariant[] = selected?.product?.variants ?? []

  function handleSelectProduct(id: string) {
    setProductId(id)
    setQuantity('')
    setCost('')
    setVariantQtys({})
  }

  // Mutasi untuk produk single
  const singleMut = useMutation({
    mutationFn: () => addStock({
      outlet_id: outletId,
      product_id: productId,
      quantity: toStoredQty(quantity, isWeight(selected), selected?.product?.weight_unit),
      notes: notes || null,
      unit_cost: canSetCost ? stockEntryUnitCost(cost, isWeight(selected), selected?.product?.weight_unit) : undefined,
    }),
    onSuccess: () => {
      toast.success(t('stockAdded'))
      qc.invalidateQueries({ queryKey: ['outlet-stocks-all', outletId] })
      qc.invalidateQueries({ queryKey: ['stock-movements'] })
      qc.invalidateQueries({ queryKey: ['product-cost-basis'] })
      qc.invalidateQueries({ queryKey: ['products'] })
      handleClose()
    },
    onError: (err) => handleError(err),
  })

  // Mutasi untuk satu varian (dipanggil berulang via Promise.allSettled agar partial failure tetap terlaporkan)
  const variantMut = useMutation({
    mutationFn: async (vars: { variantId: string; qty: number }[]) => {
      const results = await Promise.allSettled(
        vars.map(v =>
          addStock({
            outlet_id: outletId,
            product_id: productId,
            variant_id: v.variantId,
            quantity: v.qty,
            notes: notes || null,
          })
        )
      )
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      if (failed.length > 0) throw failed[0].reason
    },
    onSuccess: () => {
      toast.success(t('stockVariantAdded'))
      qc.invalidateQueries({ queryKey: ['outlet-stocks-all', outletId] })
      qc.invalidateQueries({ queryKey: ['stock-movements'] })
      handleClose()
    },
    onError: (err) => handleError(err),
  })

  function handleError(err: unknown) {
    const msg = getErrorMessage(err)
    toast.error(msg)
    // Jangan set outlet ke null di sini — itu akan trigger refetch yang error lagi (infinite loop).
    // User perlu memilih outlet yang valid secara manual via outlet selector.
  }

  function handleClose() {
    onClose()
    setProductId(''); setQuantity(''); setCost(''); setNotes(''); setSearch(''); setVariantQtys({})
  }

  function handleSubmit() {
    if (!productId) return
    if (isVariant) {
      const entries = Object.entries(variantQtys)
        .filter(([, q]) => q && validWholeNumberInput(q, 1))
        .map(([variantId, q]) => ({ variantId, qty: parseNumericInput(q) }))
      if (entries.length === 0) {
        toast.error(t('stockFillOneVariant'))
        return
      }
      variantMut.mutate(entries)
    } else {
      if (!(toStoredQty(quantity, isWeight(selected), selected?.product?.weight_unit) > 0)) return
      singleMut.mutate()
    }
  }

  const isPending = singleMut.isPending || variantMut.isPending
  const canSubmit = productId && (
    isVariant
      ? Object.values(variantQtys).some(q => q && validWholeNumberInput(q, 1))
      : (!!quantity && toStoredQty(quantity, isWeight(selected), selected?.product?.weight_unit) > 0)
  )

  return (
    <Modal open={open} onClose={handleClose} title={t('rmStockIn')} size="md">
      <div className="space-y-4">
        {/* Product search */}
        <div>
          <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1.5">{t('labelProduct')}</label>
          <input id={`${fieldId}-1`}
            type="text"
            placeholder={t('stockSearchProduct')}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl mb-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="border border-border rounded-xl overflow-hidden max-h-48 overflow-y-auto">
            {filteredStocks.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">{t('stockNoProductFound')}</p>
            ) : filteredStocks.map(s => (
              <button
                key={s.product_id}
                onClick={() => handleSelectProduct(s.product_id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-muted transition ${productId === s.product_id ? 'bg-blue-50 dark:bg-blue-500/10' : ''}`}
              >
                {s.product?.image
                  ? <img src={s.product.image} className="w-7 h-7 rounded-lg object-cover shrink-0" alt="" />
                  : <div className="w-7 h-7 bg-muted rounded-lg flex items-center justify-center shrink-0"><Box size={12} className="text-muted-foreground" /></div>
                }
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground capitalize truncate">{s.product?.name}</p>
                  {(s.product?.sku || s.product?.has_variant) && <p className="text-xs text-muted-foreground font-mono">{s.product.sku || t('stockHasVariants')}</p>}
                </div>
                {s.product?.has_variant ? (
                  <span className="text-xs text-muted-foreground shrink-0 flex items-center gap-1">
                    <Layers size={11} />{t('variantCountLabel', { count: s.product.variants?.length ?? 0 })}
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground shrink-0">{t('labelStock')}: {showQty(s)}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Selected product info */}
        {selected && (
          <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-500/10 rounded-xl text-sm text-blue-700 dark:text-blue-400">
            <span className="font-medium capitalize">{selected.product?.name}</span>
            {!isVariant && (
              <>
                <span className="text-blue-400">·</span>
                <span>{t('stockCurrentIs')} <strong>{showQty(selected)}</strong></span>
              </>
            )}
          </div>
        )}

        {/* Variant qty grid */}
        {selected && isVariant && variants.length > 0 && (
          <div>
            <p id={`${fieldId}-varian`} className="block text-sm font-medium text-foreground mb-1.5">
              {t('stockQtyInPerVariant')}
            </p>
            <div role="group" aria-labelledby={`${fieldId}-varian`} className="border border-border rounded-xl overflow-hidden">
              <div className="grid grid-cols-[1fr_120px] px-4 py-2 bg-muted text-xs font-semibold text-muted-foreground">
                <span>{t('menuVariant')}</span><span>{t('labelQuantity')}</span>
              </div>
              {variants.map(v => (
                <div key={v.id} className="grid grid-cols-[1fr_120px] px-4 py-2.5 border-t border-border items-center gap-3">
                  <div>
                    <p className="text-sm text-foreground font-medium">{v.name}</p>
                    {v.sku && <p className="text-xs text-muted-foreground font-mono">{v.sku}</p>}
                  </div>
                  <NumericInput
                    type="number"
                    min="0"
                    placeholder="0"
                    value={variantQtys[v.id] ?? ''}
                    onChange={e => setVariantQtys(prev => ({ ...prev, [v.id]: e.target.value }))}
                    className="px-2.5 py-1.5 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Single product qty */}
        {selected && !isVariant && (
          <div>
            <label htmlFor={`${fieldId}-2`} className="block text-sm font-medium text-foreground mb-1.5">
              {t('rmQtyIn')}{isWeight(selected) ? ` (${unitOf(selected)})` : ''}
            </label>
            <NumericInput id={`${fieldId}-2`}
              type="number"
              min="0"
              step={isWeight(selected) ? 'any' : '1'}
              placeholder={t('stockEnterQty')}
              value={quantity}
              onChange={e => setQuantity(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {selected && !isVariant && canSetCost && (
          <StockCostField
            productId={productId}
            storedQty={toStoredQty(quantity, isWeight(selected), selected.product?.weight_unit) || 0}
            weight={isWeight(selected)}
            weightUnit={selected.product?.weight_unit}
            unitName={isWeight(selected) ? unitOf(selected) : (selected.product?.unit?.name || 'pcs')}
            value={cost}
            onChange={setCost}
          />
        )}

        <div>
          <label htmlFor={`${fieldId}-3`} className="block text-sm font-medium text-foreground mb-1.5">{t('labelNoteOptional')}</label>
          <input id={`${fieldId}-3`}
            type="text"
            placeholder={t('stockInNotePlaceholder')}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button onClick={handleClose} className="px-4 py-2 text-sm text-muted-foreground hover:bg-muted rounded-xl transition">{t('actionCancel')}</button>
          <button
            disabled={!canSubmit || isPending}
            onClick={handleSubmit}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {isPending ? t('saving') : t('actionSave')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ─── Stock Adjustment Modal ───────────────────────────────────────────────────

function StockAdjustModal({ open, onClose, outletId, stocks }: {
  open: boolean
  onClose: () => void
  outletId: string
  stocks: OutletStock[]
}) {
  const fieldId = useId()
  const qc = useQueryClient()
  const [productId, setProductId] = useState('')
  const [variantId, setVariantId] = useState('')   // for variant products
  const [actualQty, setActualQty] = useState('')
  const [reason, setReason] = useState<StockAdjustmentReason>('LOSS')
  const [search, setSearch] = useState('')

  const filteredStocks = search.trim()
    ? stocks.filter(s => isTrackable(s) && (
        s.product?.name?.toLowerCase().includes(search.toLowerCase()) ||
        s.product?.sku?.toLowerCase().includes(search.toLowerCase())
      ))
    : stocks.filter(isTrackable)

  const selected = stocks.find(s => s.product_id === productId)
  const isVariant = !!selected?.product?.has_variant
  const variants: ProductVariant[] = selected?.product?.variants ?? []
  const selectedVariant = variants.find(v => v.id === variantId)

  // For single products: delta from system stock
  const delta = selected && !isVariant && actualQty !== ''
    ? toStoredQty(actualQty, isWeight(selected), selected?.product?.weight_unit) - selected.quantity
    : null

  function handleSelectProduct(id: string) {
    setProductId(id)
    setVariantId('')
    setActualQty('')
  }

  function handleClose() {
    onClose()
    setProductId(''); setVariantId(''); setActualQty(''); setReason('LOSS'); setSearch('')
  }

  const mut = useMutation({
    mutationFn: () => adjustStock({
      outlet_id: outletId,
      product_id: productId,
      variant_id: isVariant ? variantId || null : null,
      actual_quantity: toStoredQty(actualQty, isWeight(selected), selected?.product?.weight_unit),
      reason,
    }),
    onSuccess: () => {
      toast.success(t('stockAdjusted'))
      qc.invalidateQueries({ queryKey: ['outlet-stocks-all', outletId] })
      qc.invalidateQueries({ queryKey: ['stock-movements'] })
      handleClose()
    },
    onError: (err) => {
      const msg = getErrorMessage(err)
      toast.error(msg)
      if (msg.toLowerCase().includes(t('stockOutletNotFound'))) {
        useOutletStore.getState().setOutlet(null)
      }
    },
  })

  const canSubmit = productId &&
    (!isVariant || variantId) &&
    actualQty !== '' &&
    toStoredQty(actualQty, isWeight(selected), selected?.product?.weight_unit) >= 0

  return (
    <Modal open={open} onClose={handleClose} title={t('stockAdjustment')} size="md">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {t('stockAdjustBody', { kind: t('stockAdjustmentLower') })}
        </p>

        {/* Product search */}
        <div>
          <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1.5">{t('labelProduct')}</label>
          <input id={`${fieldId}-1`}
            type="text"
            placeholder={t('stockSearchProduct')}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl mb-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="border border-border rounded-xl overflow-hidden max-h-48 overflow-y-auto">
            {filteredStocks.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">{t('stockNoProductFound')}</p>
            ) : filteredStocks.map(s => (
              <button
                key={s.product_id}
                onClick={() => handleSelectProduct(s.product_id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-muted transition ${productId === s.product_id ? 'bg-blue-50 dark:bg-blue-500/10' : ''}`}
              >
                {s.product?.image
                  ? <img src={s.product.image} className="w-7 h-7 rounded-lg object-cover shrink-0" alt="" />
                  : <div className="w-7 h-7 bg-muted rounded-lg flex items-center justify-center shrink-0"><Box size={12} className="text-muted-foreground" /></div>
                }
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground capitalize truncate">{s.product?.name}</p>
                  {(s.product?.sku || s.product?.has_variant) && <p className="text-xs text-muted-foreground font-mono">{s.product.sku || t('stockHasVariants')}</p>}
                </div>
                {s.product?.has_variant ? (
                  <span className="text-xs text-muted-foreground shrink-0 flex items-center gap-1">
                    <Layers size={11} />{t('variantCountLabel', { count: s.product.variants?.length ?? 0 })}
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground shrink-0">{t('labelStock')}: {showQty(s)}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Variant selector (only for variant products) */}
        {selected && isVariant && (
          <div>
            <label htmlFor={`${fieldId}-2`} className="block text-sm font-medium text-foreground mb-1.5">{t('stockPickVariant')}</label>
            <SearchableSelect id={`${fieldId}-2`}
              value={variantId}
              onChange={v => { setVariantId(v); setActualQty('') }}
              options={variants.map(v => ({
                value: v.id,
                label: `${v.name}${v.sku ? ` (${v.sku})` : ''}${v.stock != null ? t('variantStockSuffix', { n: v.stock }) : ''}`,
              }))}
              placeholder={t('stockPickVariantOption')}
              label={t('stockPickVariant')}
              className="w-full"
            />
          </div>
        )}

        {/* System stock info (single product) */}
        {selected && !isVariant && (
          <div className="grid grid-cols-2 gap-3 p-3 bg-muted rounded-xl text-sm">
            <div>
              <p className="text-muted-foreground text-xs mb-0.5">{t('stockSystemQty')}</p>
              <p className="font-semibold text-foreground">{showQty(selected)}</p>
            </div>
            {delta !== null && (
              <div>
                <p className="text-muted-foreground text-xs mb-0.5">{t('labelDifference')}</p>
                <p className={`font-semibold ${delta > 0 ? 'text-green-700 dark:text-green-400' : delta < 0 ? 'text-red-500 dark:text-red-400' : 'text-muted-foreground'}`}>
                  {delta > 0 ? `+${showQty(selected, delta)}` : showQty(selected, delta)}
                </p>
              </div>
            )}
          </div>
        )}

        {/* System stock info (variant) */}
        {selected && isVariant && variantId && selectedVariant?.stock != null && (
          <div className="grid grid-cols-2 gap-3 p-3 bg-muted rounded-xl text-sm">
            <div>
              <p className="text-muted-foreground text-xs mb-0.5">{t('stockSystemQtyOf', { name: selectedVariant.name })}</p>
              <p className="font-semibold text-foreground">{formatQuantity(selectedVariant.stock)}</p>
            </div>
            {actualQty !== '' && (
              <div>
                <p className="text-muted-foreground text-xs mb-0.5">{t('labelDifference')}</p>
                <p className={`font-semibold ${
                  parseInt(actualQty) - selectedVariant.stock! > 0 ? 'text-green-700 dark:text-green-400' :
                  parseInt(actualQty) - selectedVariant.stock! < 0 ? 'text-red-500 dark:text-red-400' : 'text-muted-foreground'
                }`}>
                  {parseInt(actualQty) - selectedVariant.stock! > 0
                    ? `+${parseInt(actualQty) - selectedVariant.stock!}`
                    : parseInt(actualQty) - selectedVariant.stock!}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Actual qty input */}
        {(selected && (!isVariant || variantId)) && (
          <div>
            <label htmlFor={`${fieldId}-3`} className="block text-sm font-medium text-foreground mb-1.5">
              {t('stockPhysicalQty')}{isWeight(selected) ? ` (${unitOf(selected)})` : ''}
            </label>
            <NumericInput id={`${fieldId}-3`}
              type="number"
              min="0"
              step={isWeight(selected) ? 'any' : '1'}
              placeholder={t('stockEnterPhysical')}
              value={actualQty}
              onChange={e => setActualQty(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {/* Alasan: koreksi salah input tidak dihitung sebagai barang hilang */}
        {(selected && (!isVariant || variantId)) && (
          <div>
            <p id={`${fieldId}-alasan`} className="block text-sm font-medium text-foreground mb-1.5">{t('stockAdjustReason')}</p>
            <div role="group" aria-labelledby={`${fieldId}-alasan`} className="grid grid-cols-2 gap-2">
              {(['LOSS', 'CORRECTION'] as const).map(r => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={reason === r}
                  onClick={() => setReason(r)}
                  className={`px-3 py-2 text-sm rounded-xl border transition ${reason === r ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10 text-foreground font-medium' : 'border-border text-muted-foreground hover:bg-muted'}`}
                >
                  {t(r === 'LOSS' ? 'stockAdjustReasonLoss' : 'stockAdjustReasonCorrection')}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              {t(reason === 'LOSS' ? 'stockAdjustReasonLossHint' : 'stockAdjustReasonCorrectionHint')}
            </p>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button onClick={handleClose} className="px-4 py-2 text-sm text-muted-foreground hover:bg-muted rounded-xl transition">{t('actionCancel')}</button>
          <button
            disabled={!canSubmit || mut.isPending}
            onClick={() => mut.mutate()}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {mut.isPending ? t('saving') : t('actionSave')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ─── Variant Stock Modal ─────────────────────────────────────────────────────

function VariantStockModal({ open, onClose, stock, outletId }: {
  open: boolean
  onClose: () => void
  stock: OutletStock | null
  outletId: string
}) {
  const qc = useQueryClient()
  const { can } = usePermissions()
  const canEdit = can(PERMS.INVENTORY_EDIT)
  const variants: ProductVariant[] = stock?.product?.variants ?? []
  // Batas stok minimum per varian. Dulu tidak ada sama sekali: "Large" bisa
  // habis tanpa peringatan walau ukuran lain masih banyak.
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(variants.map(v => [v.id, String(v.min_stock ?? 0)])),
  )
  const changed = variants.filter(v => (drafts[v.id] ?? '') !== String(v.min_stock ?? 0))

  const mut = useMutation({
    mutationFn: async () => {
      for (const v of changed) {
        await setMinStock({
          outlet_id: outletId,
          product_id: stock!.product_id,
          variant_id: v.id,
          min_stock: Math.max(0, Number(drafts[v.id]) || 0),
        })
      }
    },
    onSuccess: () => {
      toast.success(t('stockMinSaved'))
      qc.invalidateQueries({ queryKey: ['outlet-stocks-all', outletId] })
      onClose()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  return (
    <Modal open={open} onClose={onClose} title={t('stockPerVariantTitle', { name: stock?.product?.name ?? '' })} size="sm">
      <div className="space-y-3">
        {variants.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">{t('stockNoVariantData')}</p>
        ) : (
          <div className="border border-border rounded-xl overflow-hidden">
            <div className="grid grid-cols-[1fr_64px_88px] gap-2 px-4 py-2 bg-muted text-xs font-semibold text-muted-foreground">
              <span>{t('menuVariant')}</span>
              <span className="text-right">{t('labelStock')}</span>
              <span className="text-right">{t('stockMinShort')}</span>
            </div>
            {variants.map(v => (
              <div key={v.id} className="grid grid-cols-[1fr_64px_88px] gap-2 px-4 py-2.5 border-t border-border items-center">
                <div className="min-w-0">
                  <p className="text-sm text-foreground font-medium truncate">{v.name}</p>
                  {v.sku && <p className="text-xs text-muted-foreground font-mono">{v.sku}</p>}
                  {v.is_low_stock && <Badge variant="red">{t('stockLowBadge')}</Badge>}
                </div>
                <p className={`text-sm font-semibold tabular-nums text-right ${
                  v.stock === 0 || v.is_low_stock ? 'text-red-500 dark:text-red-400' : v.stock == null ? 'text-muted-foreground' : 'text-foreground'
                }`}>
                  {v.stock ?? '—'}
                </p>
                {canEdit ? (
                  <input
                    type="number"
                    min="0"
                    aria-label={`${t('stockMinShort')} ${v.name}`}
                    value={drafts[v.id] ?? ''}
                    onChange={e => setDrafts(d => ({ ...d, [v.id]: e.target.value }))}
                    className="w-full px-2 py-1.5 text-sm text-right tabular-nums border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : (
                  <p className="text-sm tabular-nums text-right text-muted-foreground">{v.min_stock ?? 0}</p>
                )}
              </div>
            ))}
          </div>
        )}
        {variants.length > 0 && (
          <p className="text-xs text-muted-foreground">{t('stockMinHint')}</p>
        )}
        <div className="flex justify-end gap-3 pt-1">
          <button onClick={onClose} className="px-4 py-2 text-sm text-muted-foreground hover:bg-muted rounded-xl transition">{t('actionClose')}</button>
          {canEdit && variants.length > 0 && (
            <button
              disabled={changed.length === 0 || mut.isPending}
              onClick={() => mut.mutate()}
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {mut.isPending ? t('saving') : t('actionSave')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

// ─── Quick Add Stock Modal ────────────────────────────────────────────────────

function QuickAddStockModal({ open, onClose, outletId, stock }: {
  open: boolean
  onClose: () => void
  outletId: string
  stock: OutletStock | null
}) {
  const fieldId = useId()
  const qc = useQueryClient()
  const { can } = usePermissions()
  const canSetCost = can(PERMS.INVENTORY_EDIT)
  const [quantity, setQuantity] = useState('')
  const [cost, setCost] = useState('')
  const [notes, setNotes] = useState('')
  const [variantQtys, setVariantQtys] = useState<Record<string, string>>({})

  const isVariant = !!stock?.product?.has_variant
  const variants: ProductVariant[] = stock?.product?.variants ?? []

  function handleClose() {
    onClose()
    setQuantity('')
    setCost('')
    setNotes('')
    setVariantQtys({})
  }

  const singleMut = useMutation({
    mutationFn: () => addStock({
      outlet_id: outletId,
      product_id: stock!.product_id,
      quantity: toStoredQty(quantity, isWeight(stock), stock?.product?.weight_unit),
      notes: notes || null,
      unit_cost: canSetCost ? stockEntryUnitCost(cost, isWeight(stock), stock?.product?.weight_unit) : undefined,
    }),
    onSuccess: () => {
      toast.success(t('stockAdded'))
      qc.invalidateQueries({ queryKey: ['outlet-stocks-all', outletId] })
      qc.invalidateQueries({ queryKey: ['stock-movements'] })
      qc.invalidateQueries({ queryKey: ['product-cost-basis'] })
      qc.invalidateQueries({ queryKey: ['products'] })
      handleClose()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const variantMut = useMutation({
    mutationFn: (vars: { variantId: string; qty: number }[]) =>
      Promise.all(
        vars.map(v =>
          addStock({
            outlet_id: outletId,
            product_id: stock!.product_id,
            variant_id: v.variantId,
            quantity: v.qty,
            notes: notes || null,
          })
        )
      ),
    onSuccess: () => {
      toast.success(t('stockVariantAdded'))
      qc.invalidateQueries({ queryKey: ['outlet-stocks-all', outletId] })
      qc.invalidateQueries({ queryKey: ['stock-movements'] })
      handleClose()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  function handleSubmit() {
    if (!stock) return
    if (isVariant) {
      const entries = Object.entries(variantQtys)
        .filter(([, q]) => q && validWholeNumberInput(q, 1))
        .map(([variantId, q]) => ({ variantId, qty: parseNumericInput(q) }))
      if (entries.length === 0) { toast.error(t('stockFillOneVariant')); return }
      variantMut.mutate(entries)
    } else {
      if (!(toStoredQty(quantity, isWeight(stock), stock?.product?.weight_unit) > 0)) return
      singleMut.mutate()
    }
  }

  const isPending = singleMut.isPending || variantMut.isPending
  const canSubmit = isVariant
    ? Object.values(variantQtys).some(q => q && validWholeNumberInput(q, 1))
    : (!!quantity && toStoredQty(quantity, isWeight(stock), stock?.product?.weight_unit) > 0)

  return (
    <Modal open={open} onClose={handleClose} title={t('rmAddStock')} size="sm">
      <div className="space-y-4">
        {/* Product info */}
        {stock && (
          <div className="flex items-center gap-3 px-3 py-2.5 bg-muted rounded-xl">
            {stock.product?.image
              ? <img src={stock.product.image} className="w-8 h-8 rounded-lg object-cover shrink-0" alt="" />
              : <div className="w-8 h-8 bg-muted rounded-lg flex items-center justify-center shrink-0"><Box size={14} className="text-muted-foreground" /></div>
            }
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground capitalize truncate">{stock.product?.name}</p>
              <p className="text-xs text-muted-foreground font-mono">
                {stock.product?.has_variant ? t('stockVariantCountN', { n: variants.length }) : stock.product?.sku}
              </p>
            </div>
            {!isVariant && (
              <span className="text-xs text-muted-foreground shrink-0">{t('stockColon')} <strong>{showQty(stock)}</strong></span>
            )}
          </div>
        )}

        {/* Variant qty grid */}
        {isVariant && variants.length > 0 && (
          <div>
            <p id={`${fieldId}-varian`} className="block text-sm font-medium text-foreground mb-1.5">{t('stockQtyInPerVariant')}</p>
            <div role="group" aria-labelledby={`${fieldId}-varian`} className="border border-border rounded-xl overflow-hidden">
              <div className="grid grid-cols-[1fr_100px] px-4 py-2 bg-muted text-xs font-semibold text-muted-foreground">
                <span>{t('menuVariant')}</span><span>{t('labelQuantity')}</span>
              </div>
              {variants.map(v => (
                <div key={v.id} className="grid grid-cols-[1fr_100px] px-4 py-2.5 border-t border-border items-center gap-3">
                  <div>
                    <p className="text-sm text-foreground font-medium">{v.name}</p>
                    {v.sku && <p className="text-xs text-muted-foreground font-mono">{v.sku}</p>}
                  </div>
                  <NumericInput
                    type="number"
                    min="0"
                    placeholder="0"
                    value={variantQtys[v.id] ?? ''}
                    onChange={e => setVariantQtys(prev => ({ ...prev, [v.id]: e.target.value }))}
                    className="px-2.5 py-1.5 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Single product qty */}
        {!isVariant && (
          <div>
            <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1.5">
              {t('rmQtyIn')}{isWeight(stock) ? ` (${unitOf(stock)})` : ''}
            </label>
            <NumericInput id={`${fieldId}-1`}
              type="number"
              min="0"
              step={isWeight(stock) ? 'any' : '1'}
              placeholder={t('stockEnterQty')}
              value={quantity}
              autoFocus
              onChange={e => setQuantity(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && canSubmit && !isPending && handleSubmit()}
              className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {stock && !isVariant && canSetCost && (
          <StockCostField
            productId={stock.product_id}
            storedQty={toStoredQty(quantity, isWeight(stock), stock.product?.weight_unit) || 0}
            weight={isWeight(stock)}
            weightUnit={stock.product?.weight_unit}
            unitName={isWeight(stock) ? unitOf(stock) : (stock.product?.unit?.name || 'pcs')}
            value={cost}
            onChange={setCost}
          />
        )}

        <div>
          <label htmlFor={`${fieldId}-2`} className="block text-sm font-medium text-foreground mb-1.5">{t('labelNoteOptional')}</label>
          <input id={`${fieldId}-2`}
            type="text"
            placeholder={t('stockInNotePlaceholder')}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button onClick={handleClose} className="px-4 py-2 text-sm text-muted-foreground hover:bg-muted rounded-xl transition">{t('actionCancel')}</button>
          <button
            disabled={!canSubmit || isPending}
            onClick={handleSubmit}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {isPending ? t('saving') : t('actionSave')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function StockCurrentPage() {
  const qc = useQueryClient()
  // Dua izin yang sengaja dipisah. Mencatat barang masuk adalah menuliskan apa
  // yang datang; penyesuaian stok adalah menyatakan bahwa catatannya salah —
  // satu-satunya jalan menutupi barang hilang tanpa jejak penjualan. Peran
  // "Staf Stok Masuk" hanya memegang yang pertama, dan tombol kedua tidak
  // boleh menggodanya lalu ditolak server.
  const { can } = usePermissions()
  const canStockIn = can(PERMS.INVENTORY_STOCK_IN) || can(PERMS.INVENTORY_EDIT)
  const canAdjust = can(PERMS.INVENTORY_EDIT)
  const { selected: activeOutlet } = useOutletStore()
  const [search, setSearch] = useState('')
  const [showEntry, setShowEntry] = useState(false)
  const [showAdjust, setShowAdjust] = useState(false)
  const [variantStockTarget, setVariantStockTarget] = useState<OutletStock | null>(null)
  const [quickAddTarget, setQuickAddTarget] = useState<OutletStock | null>(null)

  async function printStock() {
    if (!activeOutlet) return
    try {
      const response = await exportStockReport(activeOutlet.id)
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `stok-${activeOutlet.name.toLowerCase().replaceAll(' ', '-')}.csv`
      link.click()
      URL.revokeObjectURL(url)
      toast.success(t('stockPrintReady'))
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
  }

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['outlet-stocks-all', activeOutlet?.id],
    queryFn: () => getOutletStocksAll(activeOutlet!.id),
    enabled: !!activeOutlet?.id,
  })

  const availMut = useMutation({
    mutationFn: ({ productId, isAvailable }: { productId: string; isAvailable: boolean }) =>
      updateProductAvailability(productId, isAvailable),
    onSuccess: (_, { isAvailable }) => {
      toast.success(isAvailable ? t('stockMarkedAvailable') : t('stockMarkedUnavailable'))
      qc.invalidateQueries({ queryKey: ['outlet-stocks-all', activeOutlet?.id] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const allStocks: OutletStock[] = data?.data?.data ?? []

  const stocks = search.trim()
    ? allStocks.filter(s => {
        const q = search.toLowerCase()
        return (
          s.product?.name?.toLowerCase().includes(q) ||
          s.product?.sku?.toLowerCase().includes(q)
        )
      })
    : allStocks

  const columns = [
    {
      key: 'product',
      label: t('labelProduct'),
      render: (row: OutletStock) => (
        <div className="flex items-center gap-3">
          {row.product?.image ? (
            <img src={row.product.image} className="w-8 h-8 rounded-lg object-cover shrink-0" alt="" />
          ) : (
            <div className="w-8 h-8 bg-muted rounded-lg flex items-center justify-center shrink-0">
              <Box size={14} className="text-muted-foreground" />
            </div>
          )}
          <div>
            <p className="font-medium text-foreground capitalize">{row.product?.name ?? '—'}</p>
            <p className="text-xs text-muted-foreground font-mono">
              {row.product?.has_variant
                ? <span className="text-muted-foreground flex items-center gap-1"><Layers size={10} />{t('variantCountLabel', { count: row.product.variants?.length ?? 0 })}</span>
                : row.product?.sku}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      label: t('labelCategory'),
      render: (row: OutletStock) => (
        <span className="text-sm text-muted-foreground">{row.product?.category?.name ?? <span className="text-muted-foreground">—</span>}</span>
      ),
    },
    {
      key: 'track_stock',
      label: t('stockTrackLabel'),
      render: (row: OutletStock) => {
        if (row.product?.has_variant) return <Badge variant="purple">{t('stockPerVariant')}</Badge>
        return row.product?.track_stock
          ? <Badge variant="blue">{t('stockTracked')}</Badge>
          : <Badge variant="gray">{t('stockNotTracked')}</Badge>
      },
    },
    {
      key: 'quantity',
      label: t('labelQuantity'),
      render: (row: OutletStock) => {
        if (row.product?.has_variant) {
          return (
            <button
              onClick={() => setVariantStockTarget(row)}
              className="text-xs text-primary font-medium hover:underline transition"
            >
              {t('stockViewPerVariant')}
            </button>
          )
        }
        return row.product?.track_stock
          ? (
            <span className={`font-semibold tabular-nums ${row.quantity === 0 ? 'text-red-500 dark:text-red-400' : 'text-foreground'}`}>
              {showQty(row)}
            </span>
          )
          : <span className="text-muted-foreground text-sm">∞</span>
      },
    },
    {
      key: 'is_available',
      label: t('labelAvailable'),
      render: (row: OutletStock) => {
        if (!row.product) return null
        const pending = availMut.isPending && availMut.variables?.productId === row.product_id
        const isAvailable = row.product.is_available
        // PUT /product/:id/available meminta inventory.edit di server. Peran
        // tanpa izin itu (mis. "Staf Stok Masuk") hanya melihat statusnya.
        if (!canAdjust) {
          return (
            <Switch size="sm" checked={!!isAvailable} disabled onChange={() => {}}
              label={isAvailable ? t('labelAvailable') : t('stockUnavailable')} />
          )
        }
        return (
          <Switch size="sm" checked={!!isAvailable} disabled={pending}
            onChange={(value) => availMut.mutate({ productId: row.product_id, isAvailable: value })}
            label={isAvailable ? t('stockMarkUnavailable') : t('stockMarkAvailable')} />
        )
      },
    },
    {
      key: 'quick_add',
      label: '',
      render: (row: OutletStock) => {
        if (!isTrackable(row) || !canStockIn) return null
        return (
          <button
            onClick={() => setQuickAddTarget(row)}
            title={t('stockAddShort')}
            aria-label={t('stockAddShort')}
            className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-500/15 transition"
          >
            <Plus size={14} />
          </button>
        )
      },
    },
  ]

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('navStock')} subtitle={t('stockPageSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        <div className="bg-card rounded-2xl border border-border">
          <div className="px-5 py-4 border-b border-border flex items-center gap-3 flex-wrap">

            {/* Outlet indicator */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground shrink-0">
              <GitBranch size={14} className="text-muted-foreground" />
              {activeOutlet
                ? <span className="font-medium text-foreground">{activeOutlet.name}</span>
                : <span className="text-muted-foreground">{t('stockNoOutletPicked')}</span>
              }
            </div>

            {activeOutlet && (
              <>
                <div className="relative w-full sm:ml-auto sm:w-auto sm:max-w-xs sm:flex-1">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder={t('stockSearchProduct')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <p className="text-sm text-muted-foreground shrink-0">
                  {t('totalColon')} <span className="font-semibold text-foreground">{allStocks.length}</span>
                </p>
                <button
                  onClick={printStock}
                  className="flex items-center gap-1.5 px-3 py-2 text-sm border border-border text-foreground rounded-xl hover:bg-muted transition shrink-0"
                >
                  <Printer size={14} />
                  {t('stockPrint')}
                </button>
                {canAdjust && (
                  <button
                    onClick={() => setShowAdjust(true)}
                    className="flex items-center gap-1.5 px-3 py-2 text-sm border border-border text-foreground rounded-xl hover:bg-muted transition shrink-0"
                  >
                    <SlidersHorizontal size={14} />
                    {t('stockAdjustment')}
                  </button>
                )}
                {canStockIn && (
                  <button
                    onClick={() => setShowEntry(true)}
                    className="flex items-center gap-1.5 px-3 py-2 text-sm bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition shrink-0"
                  >
                    <Plus size={14} />
                    {t('rmStockIn')}
                  </button>
                )}
              </>
            )}
          </div>

          {!activeOutlet ? (
            <OutletRequiredState />
          ) : (
            <DataTable searchable={false}
              columns={columns as never[]}
              data={stocks as never[]}
              loading={isLoading} error={error} onRetry={refetch}
              emptyMessage={t('stockEmptyForOutlet')}
            />
          )}
        </div>
      </div>

      {activeOutlet && (
        <>
          <StockEntryModal
            open={showEntry}
            onClose={() => setShowEntry(false)}
            outletId={activeOutlet.id}
            stocks={allStocks}
          />
          <StockAdjustModal
            open={showAdjust}
            onClose={() => setShowAdjust(false)}
            outletId={activeOutlet.id}
            stocks={allStocks}
          />
          {/* key: isian batas minimum dimulai ulang untuk setiap produk. */}
          <VariantStockModal
            key={variantStockTarget?.product_id ?? 'none'}
            open={!!variantStockTarget}
            onClose={() => setVariantStockTarget(null)}
            stock={variantStockTarget}
            outletId={activeOutlet.id}
          />
          <QuickAddStockModal
            open={!!quickAddTarget}
            onClose={() => setQuickAddTarget(null)}
            outletId={activeOutlet.id}
            stock={quickAddTarget}
          />
        </>
      )}
    </div>
  )
}
