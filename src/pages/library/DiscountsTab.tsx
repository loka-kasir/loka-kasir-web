import NumericInput from '@/components/ui/NumericInput'
import Form from '@/components/ui/Form'
import { useState, useMemo, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Tag } from '@/components/icons/loka'
import { EditButton, DeleteButton } from '@/components/ui/RowActions'
import toast from 'react-hot-toast'
import { DataTable } from '@/components/ui/Table'
import Pagination from '@/components/ui/Pagination'
import Modal from '@/components/ui/Modal'
import Badge from '@/components/ui/Badge'
import SearchableSelect, { type SelectOption } from '@/components/ui/SearchableSelect'
import { getDiscounts, createDiscount, updateDiscount, deleteDiscount, getCategories } from '@/api/library'
import { getProducts } from '@/api/products'
import type { Discount, DiscountScope, Category, Product } from '@/types'
import { getErrorMessage, formatCurrency } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { activeMoney } from '@/lib/money'

// ─── Constants ───────────────────────────────────────────────────────────────

// Fungsi, bukan konstanta: labelnya diterjemahkan, dan konstanta modul
// dibekukan pada bahasa yang aktif saat berkas dimuat.
const scopeOptions = (): { value: DiscountScope; label: string; hint: string }[] => [
  { value: 'global',   label: t('discScopeGlobal'),   hint: t('discScopeGlobalDesc') },
  { value: 'category', label: t('labelCategory'),     hint: t('discScopeCategoryDesc') },
  { value: 'product',  label: t('labelProduct'),      hint: t('discScopeProductDesc') },
  { value: 'variant',  label: t('discScopeVariant'),  hint: t('discScopeVariantDesc') },
]

// Fungsi, bukan konstanta: isinya memanggil t(), dan konstanta modul
// dievaluasi sekali saat berkas dimuat — bahasanya akan terkunci pada yang
// kebetulan aktif saat itu.
const scopeBadge = (): Record<DiscountScope, { label: string; variant: 'blue' | 'green' | 'yellow' | 'red' }> => ({
  global:   { label: t('scopeGlobalShort'),  variant: 'blue' },
  category: { label: t('labelCategory'),     variant: 'green' },
  product:  { label: t('labelProduct'),      variant: 'yellow' },
  variant:  { label: t('scopeVariantShort'), variant: 'red' },
})

const emptyForm = {
  name: '',
  description: '',
  amount: 0,
  is_percentage: false,
  scope: 'global' as DiscountScope,
  ref_id: '',
  is_multiple: false,
  is_active: true,
  start_at: '',
  end_at: '',
  minimum_purchase: 0,
  // true = dipotong otomatis (perilaku lama), false = dipilih kasir di layar bayar.
  auto_apply: true,
  // true = hanya untuk pelanggan bertanda Member.
  members_only: false,
}

type DiscountForm = typeof emptyForm

// ─── Component ────────────────────────────────────────────────────────────────

export default function DiscountsTab() {
  const fieldId = useId()
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Discount | null>(null)
  const [form, setForm] = useState<DiscountForm>(emptyForm)

  const set = (key: keyof DiscountForm, value: unknown) =>
    setForm((f) => ({ ...f, [key]: value }))

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['discounts', { page, limit: 10 }],
    queryFn: () => getDiscounts({ page, limit: 10 }),
  })

  const items = data?.data?.data ?? []
  const pagination = data?.data?.pagination

  // Data referensi untuk memilih target diskon. Sebelumnya UUID harus disalin
  // manual dari halaman Produk/Kategori — sekarang dipilih dari daftar.
  const { data: categoriesData } = useQuery({
    queryKey: ['categories-selector'],
    queryFn: () => getCategories({ limit: 500, page: 1, sort_by: 'name', order_by: 'asc' }),
    staleTime: 60_000,
  })
  const { data: productsData } = useQuery({
    queryKey: ['products-selector'],
    queryFn: () => getProducts({ limit: 500, page: 1, sort_by: 'name', order_by: 'asc' }),
    staleTime: 60_000,
  })

  const refOptions: Record<Exclude<DiscountScope, 'global'>, SelectOption[]> = useMemo(() => {
    const categories: Category[] = categoriesData?.data?.data ?? []
    const products: Product[] = productsData?.data?.data ?? []
    return {
      category: categories.map((c) => ({ value: c.id, label: c.name })),
      product: products.map((p) => ({ value: p.id, label: p.name, hint: p.sku ?? undefined })),
      // Varian dikelompokkan per produk induk agar nama varian yang sama
      // ("Besar", "Kecil") di produk berbeda tetap bisa dibedakan.
      variant: products.flatMap((p) =>
        (p.variants ?? []).map((v) => ({ value: v.id, label: v.name, group: p.name, hint: v.sku ?? undefined })),
      ),
    }
  }, [categoriesData, productsData])

  /** Nama target diskon untuk ditampilkan di tabel, fallback ke UUID mentah. */
  const refLabel = (scope: DiscountScope, refId: string | null | undefined): string | null => {
    if (scope === 'global' || !refId) return null
    const opt = refOptions[scope]?.find((o) => o.value === refId)
    if (!opt) return refId
    return opt.group ? `${opt.group} · ${opt.label}` : opt.label
  }

  // datetime-local input yields "YYYY-MM-DDTHH:mm" (no seconds/timezone).
  // Go's RFC3339 parser requires seconds + timezone, so convert via Date.
  const toRFC3339 = (dt: string): string | null => {
    if (!dt) return null
    const d = new Date(dt) // browser interprets as local time
    return isNaN(d.getTime()) ? null : d.toISOString()
  }

  const toPayload = (f: DiscountForm) => ({
    name: f.name,
    description: f.description || undefined,
    amount: Number(f.amount),
    is_percentage: f.is_percentage,
    scope: f.scope,
    ref_id: f.scope !== 'global' && f.ref_id.trim() ? f.ref_id.trim() : null,
    // Backward compat: kirim is_global=true jika scope=global
    is_global: f.scope === 'global',
    is_multiple: f.is_multiple,
    is_active: f.is_active,
    // Syarat minimum hanya dinilai untuk diskon keranjang; diskon per barang
    // mengabaikannya di server, jadi tidak dikirim agar tidak menyesatkan.
    minimum_purchase: f.scope === 'global' ? Number(f.minimum_purchase) || 0 : 0,
    auto_apply: f.auto_apply,
    members_only: f.members_only,
    start_at: toRFC3339(f.start_at),
    end_at: toRFC3339(f.end_at),
  })

  const createMut = useMutation({
    mutationFn: () => createDiscount(toPayload(form)),
    onSuccess: () => {
      toast.success(t('discountCreated'))
      qc.invalidateQueries({ queryKey: ['discounts'] })
      setModal(false)
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const updateMut = useMutation({
    mutationFn: () => updateDiscount(editing!.id, toPayload(form)),
    onSuccess: () => {
      toast.success(t('discountUpdated'))
      qc.invalidateQueries({ queryKey: ['discounts'] })
      setModal(false)
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteDiscount(id),
    onSuccess: () => {
      toast.success(t('discountDeleted'))
      qc.invalidateQueries({ queryKey: ['discounts'] })
      setDeleteId(null)
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const openCreate = () => { setEditing(null); setForm(emptyForm); setModal(true) }

  // Convert ISO string from API to "YYYY-MM-DDTHH:mm" for datetime-local input
  // using local time so the displayed value matches what the user expects.
  const toDatetimeLocal = (iso: string | null | undefined): string => {
    if (!iso) return ''
    const d = new Date(iso)
    if (isNaN(d.getTime())) return ''
    // Guard against Go zero-time ("0001-01-01T...") from unset time.Time fields
    if (d.getFullYear() < 2000) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  const openEdit = (row: Discount) => {
    setEditing(row)
    // Tentukan scope: pakai field scope baru, fallback ke is_global lama
    const scope: DiscountScope = row.scope ?? (row.is_global ? 'global' : 'global')
    setForm({
      name: row.name,
      description: row.description ?? '',
      amount: row.amount,
      is_percentage: row.is_percentage,
      scope,
      ref_id: row.ref_id ?? '',
      is_multiple: row.is_multiple,
      is_active: row.is_active,
      start_at: toDatetimeLocal(row.start_at),
      end_at: toDatetimeLocal(row.end_at),
      minimum_purchase: row.minimum_purchase ?? 0,
      // Diskon lama (dibuat sebelum kolom ini ada) datang tanpa nilai; itu
      // berarti otomatis, sama seperti perilakunya selama ini.
      auto_apply: row.auto_apply ?? true,
      members_only: row.members_only ?? false,
    })
    setModal(true)
  }

  const resolveScope = (row: Discount): DiscountScope =>
    row.scope ?? (row.is_global ? 'global' : 'global')

  const columns = [
    {
      key: 'name', label: t('labelName'),
      render: (row: Discount) => <span className="font-medium text-foreground">{row.name}</span>,
    },
    {
      key: 'amount', label: t('labelValue'),
      render: (row: Discount) => (
        <span className="font-semibold text-foreground">
          {row.is_percentage ? `${row.amount}%` : formatCurrency(row.amount)}
        </span>
      ),
    },
    {
      key: 'minimum_purchase', label: 'Min. Pembelian',
      render: (row: Discount) => (
        <span className="text-sm text-muted-foreground">
          {row.minimum_purchase > 0 ? formatCurrency(row.minimum_purchase) : <span className="text-xs italic">{t('labelAll')}</span>}
        </span>
      ),
    },
    {
      key: 'scope', label: t('labelScope'),
      render: (row: Discount) => {
        const scope = resolveScope(row)
        const badge = scopeBadge()[scope]
        const target = refLabel(scope, row.ref_id)
        return (
          <div className="flex flex-col gap-0.5">
            <Badge variant={badge.variant}>{badge.label}</Badge>
            {target && (
              <span className="text-[11px] text-muted-foreground truncate max-w-[160px]" title={target}>{target}</span>
            )}
          </div>
        )
      },
    },
    {
      key: 'flags', label: t('labelOption'),
      render: (row: Discount) => (
        <div className="flex gap-1 flex-wrap">
          {row.is_multiple && <Badge variant="blue">{t('discountPerUnit')}</Badge>}
          {row.auto_apply === false && <Badge variant="yellow">Dipilih kasir</Badge>}
          {row.members_only && <Badge variant="purple">Khusus member</Badge>}
        </div>
      ),
    },
    {
      key: 'is_active', label: t('labelStatus'),
      render: (row: Discount) => row.is_active
        ? <Badge variant="green">{t('statusActive')}</Badge>
        : <Badge variant="red">{t('statusInactiveShort')}</Badge>,
    },
    {
      key: 'actions', label: '',
      render: (row: Discount) => (
        <div className="flex gap-1 justify-end">
          <EditButton onClick={() => openEdit(row)} />
          <DeleteButton onClick={() => setDeleteId(row.id)} />
        </div>
      ),
    },
  ]

  const scopes = scopeOptions()
  const selectedScopeOption = scopes.find((o) => o.value === form.scope)

  return (
    <>
      <div className="bg-card rounded-2xl border border-border">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{t('discountCountLabel', { count: pagination?.total ?? 0 })}</span>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition"
          >
            <Plus size={15} /> {t('actionAdd')}
          </button>
        </div>
        <DataTable serverPaginated columns={columns as never[]} data={items as never[]} loading={isLoading} error={error} onRetry={refetch} />
        <Pagination page={page} total={pagination?.total ?? 0} limit={10} onChange={setPage} />
      </div>

      {/* ─── Create / Edit Modal ─── */}
      <Modal open={modal} onClose={() => setModal(false)} title={editing ? t('discountEdit') : t('discountAdd')} size="md">
        <Form
          onSubmit={(e) => {
            e.preventDefault()
            // Selector bukan input native, jadi `required` HTML tidak berlaku.
            if (form.scope !== 'global' && !form.ref_id) {
              toast.error(t('discountPickScopeFirst'))
              return
            }
            if (editing) updateMut.mutate()
            else createMut.mutate()
          }}
          className="space-y-4"
        >
          {/* Nama */}
          <div>
            <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1">{t('discountName')}</label>
            <input id={`${fieldId}-1`}
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder={t('discountNameExample')}
              required
              className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Deskripsi */}
          <div>
            <label htmlFor={`${fieldId}-2`} className="block text-sm font-medium text-foreground mb-1">
              {t('labelDescription')} <span className="text-muted-foreground font-normal">({t('labelOptional')})</span>
            </label>
            <input id={`${fieldId}-2`}
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder={t('discountDescPlaceholder')}
              className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Tipe & Nilai */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${fieldId}-3`} className="block text-sm font-medium text-foreground mb-1">{t('labelTypeShort')}</label>
              <SearchableSelect id={`${fieldId}-3`}
                value={form.is_percentage ? 'pct' : 'fix'}
                onChange={(v) => set('is_percentage', v === 'pct')}
                options={[
                  { value: 'fix', label: t('amountFixed') },
                  { value: 'pct', label: t('amountPercent') },
                ]}
                clearable={false}
                label={t('labelTypeShort')}
                className="w-full"
              />
            </div>
            <div>
              <label htmlFor={`${fieldId}-4`} className="block text-sm font-medium text-foreground mb-1">
                {/* Satuannya ikut mata uang outlet, bukan ditulis "(Rp)":
                    toko yang membukukan yen tidak boleh diminta mengisi rupiah. */}
                {t('valueWithUnit', { unit: form.is_percentage ? '%' : activeMoney().currency })}
              </label>
              <NumericInput id={`${fieldId}-4`}
                type="number"
                min={0} max={form.is_percentage ? 100 : undefined} step="any"
                value={form.amount}
                onChange={(e) => set('amount', e.target.value)}
                required
                className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* ─── Scope ─── */}
          <div>
            <label htmlFor={`${fieldId}-5`} className="block text-sm font-medium text-foreground mb-1">
              {t('labelScope')} <span className="text-muted-foreground font-normal">{t('discountScope')}</span>
            </label>
            <SearchableSelect id={`${fieldId}-5`}
              value={form.scope}
              onChange={(v) => {
                set('scope', v as DiscountScope)
                set('ref_id', '') // reset ref saat scope berubah
              }}
              options={scopes.map((o) => ({ value: o.value, label: o.label }))}
              clearable={false}
              label={t('labelScope')}
              className="w-full"
            />
            {selectedScopeOption && (
              <p className="mt-1 text-xs text-muted-foreground">{selectedScopeOption.hint}</p>
            )}
          </div>

          {/* Ref ID — tampil hanya jika scope bukan global */}
          {form.scope !== 'global' && (
            <div>
              <label htmlFor={`${fieldId}-6`} className="block text-sm font-medium text-foreground mb-1 flex items-center gap-1.5">
                <Tag size={13} className="text-muted-foreground" />
                {form.scope === 'category' ? t('labelCategory') : form.scope === 'product' ? t('labelProduct') : t('discScopeVariant')}
              </label>
              <SearchableSelect id={`${fieldId}-6`}
                value={form.ref_id}
                onChange={(v) => set('ref_id', v)}
                options={refOptions[form.scope]}
                placeholder={t('discountPickTarget', {
                  target:
                    form.scope === 'category'
                      ? t('labelCategory')
                      : form.scope === 'product'
                        ? t('labelProduct')
                        : t('menuVariant'),
                })}
                clearable={false}
              />
              {refOptions[form.scope].length === 0 ? (
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-500">
                  {form.scope === 'variant'
                    ? t('discountNoVariants')
                    : t('discountNoTargets', {
                        target: form.scope === 'category' ? t('labelCategory') : t('labelProduct'),
                      })}
                </p>
              ) : (
                !form.ref_id && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('discountScopeRequired')}
                  </p>
                )
              )}
            </div>
          )}

          {/* Cara diterapkan.

              Sebelum ini setiap diskon selalu dipotong sendiri begitu syaratnya
              terpenuhi, sehingga promo yang hanya berlaku untuk sebagian
              pembeli — anggota, pegawai, pelanggan yang menawar — tidak punya
              cara dibuat sama sekali: menyalakannya berarti seluruh nota ikut
              terpotong. */}
          <div>
            <p id={`${fieldId}-cara`} className="block text-sm font-medium text-foreground mb-1">Cara diterapkan</p>
            <div role="group" aria-labelledby={`${fieldId}-cara`} className="grid grid-cols-2 gap-2">
              {([
                { value: true, label: 'Otomatis', hint: form.members_only ? 'Langsung dipotong begitu pelanggan member dipilih.' : 'Langsung dipotong saat syaratnya terpenuhi.' },
                { value: false, label: 'Dipilih kasir', hint: 'Hanya berlaku bila dicentang kasir di layar bayar.' },
              ]).map((o) => (
                <label
                  key={String(o.value)}
                  className={`cursor-pointer select-none rounded-xl border px-3 py-2.5 text-sm transition ${
                    form.auto_apply === o.value
                      ? 'border-blue-600 ring-2 ring-blue-500/30'
                      : 'border-border hover:border-blue-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="auto_apply"
                    className="sr-only"
                    checked={form.auto_apply === o.value}
                    onChange={() => set('auto_apply', o.value)}
                  />
                  <span className="block font-medium text-foreground">{o.label}</span>
                  <span className="block text-xs text-muted-foreground">{o.hint}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Khusus member */}
          <label className="flex items-start gap-3 cursor-pointer select-none rounded-xl border border-border px-3 py-2.5 hover:border-blue-400">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-blue-600"
              checked={form.members_only}
              onChange={(e) => set('members_only', e.target.checked)}
            />
            <span className="text-sm">
              <span className="block font-medium text-foreground">Khusus member</span>
              <span className="block text-xs text-muted-foreground">
                Hanya berlaku bila pelanggan di nota bertanda Member (atur di halaman Pelanggan).
              </span>
            </span>
          </label>

          {/* Minimum Pembelian — hanya dinilai untuk diskon keranjang */}
          {form.scope === 'global' && (
          <div>
            <label htmlFor={`${fieldId}-7`} className="block text-sm font-medium text-foreground mb-1">
              Minimum Pembelian{' '}
              <span className="text-muted-foreground font-normal">({t('labelOptional')})</span>
            </label>
            <NumericInput id={`${fieldId}-7`}
              type="number"
              min={0} step="any"
              value={form.minimum_purchase}
              onChange={(e) => set('minimum_purchase', e.target.value)}
              placeholder="0"
              className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {form.auto_apply
                ? 'Diskon otomatis diterapkan jika total transaksi ≥ nilai ini. Isi 0 untuk berlaku ke semua transaksi.'
                : 'Kasir baru bisa mencentang diskon ini jika total transaksi ≥ nilai ini. Isi 0 untuk berlaku ke semua transaksi.'}
            </p>
          </div>
          )}

          {/* Waktu */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${fieldId}-8`} className="block text-sm font-medium text-foreground mb-1">
                {t('labelStart')} <span className="text-muted-foreground font-normal">(opsional)</span>
              </label>
              <input id={`${fieldId}-8`}
                type="datetime-local"
                value={form.start_at}
                onChange={(e) => set('start_at', e.target.value)}
                className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor={`${fieldId}-9`} className="block text-sm font-medium text-foreground mb-1">
                {t('labelCompleted')} <span className="text-muted-foreground font-normal">(opsional)</span>
              </label>
              <input id={`${fieldId}-9`}
                type="datetime-local"
                value={form.end_at}
                onChange={(e) => set('end_at', e.target.value)}
                className="w-full px-3 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Flags */}
          <div className="flex flex-wrap gap-4">
            {([
              { key: 'is_multiple' as const, label: t('discountPerUnitHint') },
              { key: 'is_active' as const, label: t('statusActive') },
            ]).map((f) => (
              <label key={f.key} className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form[f.key]}
                  onChange={(e) => set(f.key, e.target.checked)}
                  className="w-4 h-4 rounded accent-blue-600"
                />
                <span className="text-sm text-foreground">{f.label}</span>
              </label>
            ))}
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => setModal(false)}
              className="flex-1 py-2.5 border border-border text-muted-foreground text-sm rounded-xl hover:bg-muted"
            >
              {t('actionCancel')}
            </button>
            <button
              type="submit"
              disabled={createMut.isPending || updateMut.isPending}
              className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl disabled:opacity-60"
            >
              {createMut.isPending || updateMut.isPending ? t('saving') : t('actionSave')}
            </button>
          </div>
        </Form>
      </Modal>

      {/* ─── Delete Confirm ─── */}
      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title={t('discountDelete')} size="sm">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{t('discountDeleteConfirm')}</p>
          <div className="flex gap-3">
            <button
              onClick={() => setDeleteId(null)}
              className="flex-1 py-2.5 border border-border text-muted-foreground text-sm rounded-xl hover:bg-muted"
            >
              {t('actionCancel')}
            </button>
            <button
              onClick={() => deleteMut.mutate(deleteId!)}
              disabled={deleteMut.isPending}
              className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold rounded-xl disabled:opacity-60"
            >
              {deleteMut.isPending ? 'Menghapus...' : t('actionDelete')}
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
