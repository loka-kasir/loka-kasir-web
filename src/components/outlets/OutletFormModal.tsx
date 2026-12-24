import NumericInput from '@/components/ui/NumericInput'
import Form from '@/components/ui/Form'
import { useState, useEffect, useId } from 'react'
import { useQueryClient, useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Modal from '@/components/ui/Modal'
import Switch from '@/components/ui/Switch'
import Badge from '@/components/ui/Badge'
import SearchableSelect from '@/components/ui/SearchableSelect'
import {
  createOutlet,
  updateOutlet,
  getOutletConfig,
  upsertOutletConfig,
  updateOutletQris,
  removeOutletQris,
} from '@/api/outlets'
import type { Outlet } from '@/types'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'
import { formatMoney } from '@/lib/money'
import { BILL_PREFIX_MAX, billNumberExample } from '@/lib/billNumber'

type FormState = {
  name: string
  address: string
  phone: string
  is_active: boolean
  has_table: boolean
  has_kitchen: boolean
  require_pin_for_void: boolean
  require_pin_for_open_shift: boolean
  require_order_confirmation: boolean
  self_order_enabled: boolean
  online_order_enabled: boolean
  prepay_dine_in: boolean
  online_pay_at_counter: boolean
  online_pay_at_counter_max: number
  qr_deposit_pay_enabled: boolean
  qr_deposit_min_remaining: number
  qr_deposit_max_per_tx: number
  header_text: string
  footer_text: string
  show_logo: boolean
  show_tax_percentage: boolean
  paper_size: string
  show_social_media: boolean
  instagram_handle: string
  queue_enabled: boolean
  queue_prefix: string
  bill_prefix: string
  queue_suffix: string
  service_fee_enabled: boolean
  service_fee_type: 'percent' | 'fixed'
  service_fee_rate: number
  service_fee_label: string
  service_fee_taxable: boolean
  service_fee_order_types: string
  rounding_enabled: boolean
  rounding_denomination: number
  allow_partial_payment: boolean
  blind_cash_close: boolean
  hide_revenue_from_staff: boolean
  qris_enabled: boolean
  qris_mode: 'static'
  qris_payload: string
  qris_dynamic_enabled: boolean
  payment_link: string
  show_qris_on_receipt: boolean
  qris_auto_confirm_enabled: boolean
  qris_unique_amount_enabled: boolean
  qris_match_window_minutes: number
  qris_notif_packages: string
}

/** Pilihan rentang pencocokan notifikasi QRIS (menit); 0 = bawaan server. */
const QRIS_MATCH_WINDOWS = [0, 5, 10, 15, 30] as const

const emptyForm: FormState = {
  name: '', address: '', phone: '', is_active: true,
  has_table: false, has_kitchen: false, require_pin_for_void: false, require_pin_for_open_shift: true, require_order_confirmation: false, self_order_enabled: false, online_order_enabled: false,
  prepay_dine_in: false, online_pay_at_counter: false, online_pay_at_counter_max: 0,
  qr_deposit_pay_enabled: false, qr_deposit_min_remaining: 0, qr_deposit_max_per_tx: 0,
  header_text: '', footer_text: '', show_logo: false, show_tax_percentage: false,
  paper_size: '58mm', show_social_media: false, instagram_handle: '',
  queue_enabled: false, queue_prefix: '', queue_suffix: '', bill_prefix: '',
  service_fee_enabled: false, service_fee_type: 'percent', service_fee_rate: 0, service_fee_label: '', service_fee_taxable: false, service_fee_order_types: '1,2',
  rounding_enabled: false, rounding_denomination: 100,
  allow_partial_payment: false,
  blind_cash_close: false,
  hide_revenue_from_staff: false,
  // QRIS tidak dinyalakan otomatis. Mode dinamis lewat akun Duitku Loka Kasir
  // baru boleh setelah akun perusahaan disetujui Duitku, jadi outlet baru
  // dimulai dari mode statis dan pemiliknya yang menyalakan.
  qris_enabled: false, qris_mode: 'static', qris_payload: '', qris_dynamic_enabled: false, payment_link: '',
  // QRIS di struk bawaannya tampil — sama dengan bawaan database.
  show_qris_on_receipt: true,
  qris_auto_confirm_enabled: false, qris_unique_amount_enabled: false,
  qris_match_window_minutes: 0, qris_notif_packages: '',
}

interface OutletFormModalProps {
  outlet: Outlet | null
  businessId: string
  open: boolean
  onClose: () => void
  onSuccess: () => void
}

export default function OutletFormModal({ outlet, businessId, open, onClose, onSuccess }: OutletFormModalProps) {
  const fieldId = useId()
  const qc = useQueryClient()
  const isEdit = outlet !== null

  const baseForm = outlet
    ? { ...emptyForm, name: outlet.name, address: outlet.address ?? '', phone: outlet.phone ?? '', is_active: outlet.is_active }
    : emptyForm

  const [form, setForm] = useState<FormState>(baseForm)
  const [qrisImageUrl, setQrisImageUrl] = useState<string | null>(null)
  const [onlineOrderUrl, setOnlineOrderUrl] = useState<string | null>(null)
  const [qrisUploading, setQrisUploading] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm(baseForm) // eslint-disable-line react-hooks/set-state-in-effect
    setOnlineOrderUrl(null)
    if (!outlet) return
    getOutletConfig(outlet.id)
      .then(({ data }) => {
        const c = data.data
        setOnlineOrderUrl(c.online_order_url ?? null)
        setForm(prev => ({
          ...prev,
          has_table: c.has_table, has_kitchen: c.has_kitchen,
          require_pin_for_void: c.require_pin_for_void,
          // Server lama tidak mengirimnya: bawaannya wajib, sama dengan server.
          require_pin_for_open_shift: c.require_pin_for_open_shift ?? true,
          require_order_confirmation: c.require_order_confirmation,
          self_order_enabled: c.self_order_enabled,
          online_order_enabled: c.online_order_enabled ?? false,
          prepay_dine_in: c.prepay_dine_in ?? false,
          online_pay_at_counter: c.online_pay_at_counter ?? false,
          online_pay_at_counter_max: c.online_pay_at_counter_max ?? 0,
          qr_deposit_pay_enabled: c.qr_deposit_pay_enabled ?? false,
          qr_deposit_min_remaining: c.qr_deposit_min_remaining ?? 0,
          qr_deposit_max_per_tx: c.qr_deposit_max_per_tx ?? 0,
          header_text: c.header_text ?? '', footer_text: c.footer_text ?? '',
          show_logo: c.show_logo, show_tax_percentage: c.show_tax_percentage,
          paper_size: c.paper_size || '58mm', show_social_media: c.show_social_media,
          instagram_handle: c.instagram_handle ?? '', queue_enabled: c.queue_enabled,
          queue_prefix: c.queue_prefix ?? '', queue_suffix: c.queue_suffix ?? '',
          bill_prefix: c.bill_prefix ?? '',
          service_fee_enabled: c.service_fee_enabled,
          service_fee_type: c.service_fee_type === 'fixed' ? 'fixed' : 'percent',
          service_fee_rate: c.service_fee_rate,
          service_fee_label: c.service_fee_label ?? '',
          service_fee_taxable: c.service_fee_taxable,
          service_fee_order_types: c.service_fee_order_types ?? '1,2',
          rounding_enabled: c.rounding_enabled, rounding_denomination: c.rounding_denomination || 100,
          allow_partial_payment: c.allow_partial_payment ?? false,
          blind_cash_close: c.blind_cash_close ?? false,
          hide_revenue_from_staff: c.hide_revenue_from_staff ?? false,
          qris_enabled: c.qris_enabled ?? false, qris_mode: 'static',
          qris_payload: c.qris_payload ?? '',
          qris_dynamic_enabled: c.qris_dynamic_enabled ?? false,
          payment_link: c.payment_link ?? '',
          show_qris_on_receipt: c.show_qris_on_receipt ?? true,
          qris_auto_confirm_enabled: c.qris_auto_confirm_enabled ?? false,
          qris_unique_amount_enabled: c.qris_unique_amount_enabled ?? false,
          qris_match_window_minutes: c.qris_match_window_minutes ?? 0,
          qris_notif_packages: c.qris_notif_packages ?? '',
        }))
        setQrisImageUrl(c.qris_image_url ?? null)
      })
      .catch(() => {/* config belum ada — gunakan default */})
  }, [open, outlet]) // eslint-disable-line react-hooks/exhaustive-deps

  // Satu sumber untuk payload konfigurasi — dipakai saat membuat maupun
  // mengubah outlet, supaya kolom baru tidak tertinggal di salah satunya.
  // Server hanya menulis kunci yang ADA di body (lihat presentKeys di
  // outlet_config_service.go), jadi semua saklar dikirim eksplisit.
  const buildConfigPayload = (outletId: string) => ({
    outlet_id: outletId,
    has_table: form.has_table,
    has_kitchen: form.has_kitchen,
    auto_print: false,
    require_pin_for_void: form.require_pin_for_void,
    require_pin_for_open_shift: form.require_pin_for_open_shift,
    require_order_confirmation: form.require_order_confirmation,
    self_order_enabled: form.self_order_enabled,
    online_order_enabled: form.online_order_enabled,
    prepay_dine_in: form.prepay_dine_in,
    online_pay_at_counter: form.online_pay_at_counter,
    online_pay_at_counter_max: form.online_pay_at_counter_max,
    qr_deposit_pay_enabled: form.qr_deposit_pay_enabled,
    qr_deposit_min_remaining: form.qr_deposit_min_remaining,
    qr_deposit_max_per_tx: form.qr_deposit_max_per_tx,
    header_text: form.header_text || null,
    footer_text: form.footer_text || null,
    show_logo: form.show_logo,
    show_tax_percentage: form.show_tax_percentage,
    paper_size: form.paper_size,
    show_social_media: form.show_social_media,
    instagram_handle: form.instagram_handle || null,
    queue_enabled: form.queue_enabled,
    queue_prefix: form.queue_prefix || null,
    bill_prefix: form.bill_prefix,
    queue_suffix: form.queue_suffix || null,
    service_fee_enabled: form.service_fee_enabled,
    service_fee_type: form.service_fee_type,
    service_fee_rate: form.service_fee_rate,
    service_fee_label: form.service_fee_label || null,
    service_fee_taxable: form.service_fee_taxable,
    service_fee_order_types: form.service_fee_order_types,
    rounding_enabled: form.rounding_enabled,
    rounding_denomination: form.rounding_denomination,
    allow_partial_payment: form.allow_partial_payment,
    blind_cash_close: form.blind_cash_close,
    hide_revenue_from_staff: form.hide_revenue_from_staff,
    qris_enabled: form.qris_enabled,
    qris_mode: form.qris_mode,
    qris_payload: form.qris_payload || null,
    qris_dynamic_enabled: form.qris_dynamic_enabled,
    payment_link: form.payment_link || null,
    show_qris_on_receipt: form.show_qris_on_receipt,
    // Konfirmasi otomatis & turunannya hanya bermakna saat QRIS menyala;
    // saat QRIS dimatikan, saklarnya ikut dipadamkan agar tidak hidup diam-diam
    // begitu QRIS dinyalakan lagi.
    qris_auto_confirm_enabled: form.qris_enabled && form.qris_auto_confirm_enabled,
    qris_unique_amount_enabled: form.qris_enabled && form.qris_unique_amount_enabled,
    qris_match_window_minutes: form.qris_match_window_minutes,
    qris_notif_packages: form.qris_notif_packages.trim() || null,
  })

  const createMut = useMutation({
    mutationFn: async () => {
      const res = await createOutlet({
        business_id: businessId,
        name: form.name.trim(),
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        is_active: form.is_active,
      })
      const newOutletId = res.data.data.id
      await upsertOutletConfig(newOutletId, buildConfigPayload(newOutletId))
    },
    onSuccess: () => {
      toast.success(t('outletCreated'))
      qc.invalidateQueries({ queryKey: ['outlets', businessId] })
      // Pemilih outlet di header memakai kunci sendiri — tanpa ini outlet baru tak muncul di sana.
      qc.invalidateQueries({ queryKey: ['outlets-selector'] })
      onSuccess()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const updateMut = useMutation({
    mutationFn: async () => {
      await updateOutlet(outlet!.id, {
        name: form.name.trim(),
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        is_active: form.is_active,
      })
      await upsertOutletConfig(outlet!.id, buildConfigPayload(outlet!.id))
    },
    onSuccess: () => {
      toast.success(t('outletUpdated'))
      qc.invalidateQueries({ queryKey: ['outlets', businessId] })
      qc.invalidateQueries({ queryKey: ['outlets-selector'] })
      // Konfigurasi (meja, dapur, antrean, dst.) dibaca menu navigasi & halaman lain.
      qc.invalidateQueries({ queryKey: ['outlet-config', outlet!.id] })
      onSuccess()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const isPending = createMut.isPending || updateMut.isPending
  // Pilihan "Bayar QRIS saat pesan" baru ada setelah QRIS toko siap —
  // aturan yang sama dengan server (prepayDineInReady).
  // Teks QRIS saja hanya menghasilkan QR bila QR bernominal dinyalakan.
  const qrisReady = form.qris_enabled && (!!qrisImageUrl || (form.qris_dynamic_enabled && form.qris_payload.trim() !== ''))

  const handleQrisUpload = async (file: File) => {
    if (!outlet) {
      toast.error(t('outletSaveBeforeQris'))
      return
    }
    setQrisUploading(true)
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const res = await updateOutletQris(outlet.id, base64)
      setQrisImageUrl(res.data.data.qris_image_url ?? null)
      // Server membaca Teks QRIS dari foto dan sudah menyimpannya. Kolomnya
      // diisi juga: Simpan mengirim isi kolom ini, dan kolom yang masih kosong
      // akan menghapus teks yang barusan terbaca.
      const readText = res.data.data.qris_payload?.trim()
      if (readText) {
        setForm((prev) => ({ ...prev, qris_payload: readText }))
        toast.success(t(form.qris_dynamic_enabled ? 'outletQrisUploadedWithText' : 'outletQrisUploadedSuggestDynamic'))
      } else {
        toast.success(t('outletQrisUploaded'))
      }
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setQrisUploading(false)
    }
  }

  const handleQrisRemove = async () => {
    if (!outlet) return
    setQrisUploading(true)
    try {
      await removeOutletQris(outlet.id)
      setQrisImageUrl(null)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setQrisUploading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) { toast.error(t('outletNameRequired')); return }
    // Mematikan outlet dikonfirmasi sekali lagi sebelum tersimpan.
    //
    // Akibatnya bukan sekadar bendera yang berubah: outlet nonaktif hilang dari
    // pemilih outlet di aplikasi kasir, dan bila itu satu-satunya outlet,
    // seluruh toko terkunci di luar aplikasinya sendiri. Yang terjadi di
    // lapangan pada 2 September 2026 dimulai dari saklar serupa di aplikasi.
    //
    // Hanya untuk arah mematikan, dan hanya bila outletnya tadinya aktif:
    // menyalakan tidak merusak apa pun, dan dialog yang muncul di kedua arah
    // cepat berubah jadi tombol yang diklik tanpa dibaca.
    if (isEdit && outlet?.is_active && !form.is_active) {
      if (!await confirmDialog(t('outletDeactivateConfirm'), { confirmLabel: t('actionDeactivate'), danger: true })) return
    }
    if (isEdit) { updateMut.mutate() } else { createMut.mutate() }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? t('outletEdit') : t('outletAdd')}
      size="sm"
    >
      <Form onSubmit={handleSubmit} className="space-y-4">

        <div>
          <label htmlFor={`${fieldId}-1`} className="block text-xs font-medium text-foreground mb-1">{t('outletName')} <span className="text-red-500 dark:text-red-400">*</span></label>
          <input id={`${fieldId}-1`}
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={t('outletNameExample')}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label htmlFor={`${fieldId}-2`} className="block text-xs font-medium text-foreground mb-1">{t('labelAddress')}</label>
          <textarea id={`${fieldId}-2`}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder={t('outletAddressPlaceholder')}
            rows={2}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>
        <div>
          <label htmlFor={`${fieldId}-3`} className="block text-xs font-medium text-foreground mb-1">{t('labelPhone')}</label>
          <input id={`${fieldId}-3`}
            type="text"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder={t('phonePlaceholder')}
            className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="is_active"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="rounded"
            />
            <label htmlFor="is_active" className="text-sm text-foreground">{t('outletActive')}</label>
          </div>
          <p className="text-xs text-muted-foreground pl-7">{t('outletActiveHint')}</p>
          {/* Peringatan hanya muncul saat kotaknya BENAR-BENAR dilepas, dan
              hanya pada outlet yang tadinya aktif. Peringatan yang selalu
              tampil akan dilewati begitu saja — justru pada saat isinya
              penting. */}
          {isEdit && outlet?.is_active && !form.is_active && (
            <p className="text-sm text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl px-3 py-2.5">
              {t('outletDeactivateWarning')}
            </p>
          )}
        </div>

        <div className="border-t border-border pt-4 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground">{t('outletFeatures')}</p>
          {([
            { key: 'has_table', label: t('featTableMgmt'), desc: t('featTableMgmtDesc') },
            { key: 'has_kitchen', label: t('featKitchenDisplay'), desc: t('featKitchenDisplayDesc') },
            { key: 'require_pin_for_void', label: t('featVoidPin'), desc: t('featVoidPinDesc') },
            { key: 'require_pin_for_open_shift', label: t('featOpenShiftPin'), desc: t('featOpenShiftPinDesc') },
            // Tutup kasir "buta": kasir tidak melihat kas yang diharapkan
            // saat menutup shift, jadi tidak bisa menyamakan hitungannya.
            { key: 'blind_cash_close', label: t('bpBlindCashClose'), desc: t('bpBlindCashCloseDesc') },
            // Omzet disembunyikan dari karyawan: server mengosongkan angkanya
            // di Beranda, Riwayat, Produk Terjual, dan Shift.
            { key: 'hide_revenue_from_staff', label: t('bpHideRevenue'), desc: t('bpHideRevenueDesc') },
            { key: 'require_order_confirmation', label: t('featOrderConfirm'), desc: t('featOrderConfirmDesc') },
          ] as const).map(({ key, label, desc }) => (
            <SwitchRow
              key={key}
              label={label}
              desc={desc}
              checked={form[key]}
              // QR meja menempel di meja: mematikan Manajemen Meja ikut
              // mematikan pesan via QR meja.
              onChange={(v) => setForm({ ...form, [key]: v, ...(key === 'has_table' && !v ? { self_order_enabled: false } : {}) })}
            />
          ))}
        </div>

        {/* Pesanan dari HP pelanggan — QR meja dan pesan online masing-masing
            punya kelompok sendiri, sama seperti di aplikasi kasir: setiap
            pengaturan duduk di bawah fitur yang diaturnya. */}
        <div className="border-t border-border pt-4 space-y-4">
          <p className="text-xs font-semibold text-muted-foreground">{t('customerOrdersSection')}</p>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">{t('groupQrTable')}</p>
            <SwitchRow
              label={t('featSelfOrder')}
              desc={t('featSelfOrderDesc')}
              checked={form.self_order_enabled}
              // QR-nya dicetak dari halaman Meja, jadi Manajemen Meja ikut menyala.
              onChange={(v) => setForm({ ...form, self_order_enabled: v, ...(v ? { has_table: true } : {}) })}
            />
            {form.self_order_enabled && (
              <div className="rounded-xl bg-muted/60 px-3 py-3 space-y-2">
                <p className="text-xs font-semibold text-foreground">{t('qrPayTitle')}</p>
                {qrisReady ? (
                  <div className="space-y-2">
                    {([
                      { value: false, label: t('qrPayLater'), desc: t('qrPayLaterHint') },
                      { value: true, label: t('qrPayFirst'), desc: t('qrPayFirstHint') },
                    ]).map((o) => (
                      <label key={String(o.value)} className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="radio"
                          name="qr_pay"
                          checked={form.prepay_dine_in === o.value}
                          onChange={() => setForm({ ...form, prepay_dine_in: o.value })}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="block text-sm text-foreground">{o.label}</span>
                          <span className="block text-xs text-muted-foreground">{o.desc}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                ) : (
                  // Tanpa QRIS hanya ada satu cara bayar — tidak ada yang dipilih.
                  <>
                    <p className="text-xs text-muted-foreground">{t('qrPayLater')}. {t('qrPayLaterHint')}</p>
                    <p className="text-xs text-muted-foreground">{t('qrPayFirstNeedsQris')}</p>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">{t('groupOnlineOrder')}</p>
            <SwitchRow
              label={t('featOnlineOrder')}
              desc={t('featOnlineOrderDesc')}
              checked={form.online_order_enabled}
              onChange={(v) => setForm({ ...form, online_order_enabled: v })}
            />
            {form.online_order_enabled && (
              <>
                <SwitchRow
                  label={t('payAtCounter')}
                  desc={t('payAtCounterDesc')}
                  checked={form.online_pay_at_counter}
                  onChange={(v) => setForm({ ...form, online_pay_at_counter: v })}
                />
                {form.online_pay_at_counter && (
                  <div>
                    <label htmlFor={`${fieldId}-4`} className="block text-xs font-medium text-foreground mb-1">{t('payAtCounterMax')}</label>
                    <NumericInput id={`${fieldId}-4`}
                      type="number"
                      min={0} step="any"
                      value={form.online_pay_at_counter_max || ''}
                      onChange={(e) => setForm({ ...form, online_pay_at_counter_max: Math.max(0, Number(e.target.value) || 0) })}
                      placeholder="150000"
                      className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-xs text-muted-foreground mt-1">{t('payAtCounterMaxHint')}</p>
                  </div>
                )}
                <div className="rounded-lg bg-muted px-3 py-2">
                  <p className="text-xs font-medium text-foreground">{t('onlineOrderLink')}</p>
                  {onlineOrderUrl ? (
                    <a href={onlineOrderUrl} target="_blank" rel="noreferrer" className="text-xs text-blue-600 break-all">{onlineOrderUrl}</a>
                  ) : (
                    <p className="text-xs text-muted-foreground">{t('onlineOrderLinkAfterSave')}</p>
                  )}
                </div>
              </>
            )}
          </div>

          {(form.self_order_enabled || form.online_order_enabled) && (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">{t('groupQrDepositPay')}</p>
              <SwitchRow
                label={t('qrDepositPay')}
                desc={t('qrDepositPayDesc')}
                checked={form.qr_deposit_pay_enabled}
                onChange={(v) => setForm({ ...form, qr_deposit_pay_enabled: v })}
              />
              {form.qr_deposit_pay_enabled && (
                <>
                  <div>
                    <label htmlFor={`${fieldId}-5`} className="block text-xs font-medium text-foreground mb-1">{t('qrDepositMinRemaining')}</label>
                    <NumericInput id={`${fieldId}-5`}
                      type="number"
                      min={0} step="any"
                      value={form.qr_deposit_min_remaining || ''}
                      onChange={(e) => setForm({ ...form, qr_deposit_min_remaining: Math.max(0, Number(e.target.value) || 0) })}
                      placeholder="0"
                      className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-xs text-muted-foreground mt-1">{t('qrDepositMinRemainingHint')}</p>
                  </div>
                  <div>
                    <label htmlFor={`${fieldId}-6`} className="block text-xs font-medium text-foreground mb-1">{t('qrDepositMaxPerTx')}</label>
                    <NumericInput id={`${fieldId}-6`}
                      type="number"
                      min={0} step="any"
                      value={form.qr_deposit_max_per_tx || ''}
                      onChange={(e) => setForm({ ...form, qr_deposit_max_per_tx: Math.max(0, Number(e.target.value) || 0) })}
                      placeholder="200000"
                      className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-xs text-muted-foreground mt-1">{t('qrDepositMaxPerTxHint')}</p>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-border pt-4 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground">{t('receiptSettings')}</p>
          <div>
            <label htmlFor={`${fieldId}-7`} className="block text-xs font-medium text-foreground mb-1">{t('receiptPaperSize')}</label>
            <SearchableSelect id={`${fieldId}-7`}
              value={form.paper_size}
              onChange={(v) => setForm({ ...form, paper_size: v })}
              options={[{ value: '58mm', label: '58 mm' }, { value: '80mm', label: '80 mm' }]}
              clearable={false}
              label={t('receiptPaperSize')}
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor={`${fieldId}-8`} className="block text-xs font-medium text-foreground mb-1">{t('receiptHeaderText')}</label>
            <input id={`${fieldId}-8`}
              type="text"
              maxLength={100}
              value={form.header_text}
              onChange={(e) => setForm({ ...form, header_text: e.target.value })}
              placeholder={t('receiptHeaderExample')}
              className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor={`${fieldId}-9`} className="block text-xs font-medium text-foreground mb-1">{t('receiptFooterText')}</label>
            <input id={`${fieldId}-9`}
              type="text"
              maxLength={100}
              value={form.footer_text}
              onChange={(e) => setForm({ ...form, footer_text: e.target.value })}
              placeholder={t('receiptFooterExample')}
              className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          {([
            { key: 'show_logo', label: t('receiptShowLogo'), desc: t('receiptShowLogoDesc') },
            { key: 'show_tax_percentage', label: t('receiptShowTaxPct'), desc: t('receiptShowTaxPctDesc') },
            { key: 'show_social_media', label: t('receiptShowInstagram'), desc: t('receiptShowInstagramDesc') },
          ] as const).map(({ key, label, desc }) => (
            <label key={key} className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form[key]}
                onClick={() => setForm({ ...form, [key]: !form[key] })}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${form[key] ? 'bg-blue-600' : 'bg-muted'}`}
              >
                <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-card shadow transform transition-transform ${form[key] ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </label>
          ))}
          {form.show_social_media && (
            <div>
              <label htmlFor={`${fieldId}-10`} className="block text-xs font-medium text-foreground mb-1">{t('receiptInstagramHandle')}</label>
              <div className="flex items-center border border-border rounded-xl focus-within:ring-2 focus-within:ring-blue-500 overflow-hidden">
                <span className="px-3 text-sm text-muted-foreground bg-muted border-r border-border py-2">@</span>
                <input id={`${fieldId}-10`}
                  type="text"
                  maxLength={50}
                  value={form.instagram_handle}
                  onChange={(e) => setForm({ ...form, instagram_handle: e.target.value })}
                  placeholder="username"
                  className="flex-1 px-3 py-2 text-sm outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Nomor Nota — hanya awalannya; urutan harian di belakangnya dipakai
            kasir ("#0001") dan halaman Cek Pesanan, jadi tetap. */}
        <div className="border-t border-border pt-4 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">{t('billNumberSection')}</p>
          <label className="block text-xs font-medium text-foreground mb-1" htmlFor="bill-prefix">{t('billPrefixLabel')}</label>
          <input id="bill-prefix" type="text" maxLength={BILL_PREFIX_MAX} value={form.bill_prefix}
            onChange={(e) => setForm({ ...form, bill_prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
            placeholder="ALS" autoCapitalize="characters"
            className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-sm font-medium text-foreground">{t('billPrefixPreview', { example: billNumberExample(form.bill_prefix) })}</p>
          <p className="text-xs text-muted-foreground">{t('billPrefixDesc')}</p>
        </div>

        {/* Nomor Antrian */}
        <div className="border-t border-border pt-4 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground">{t('queueNumber')}</p>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-foreground">{t('queueEnable')}</p>
              <p className="text-xs text-muted-foreground">{t('queueEnableDesc')}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.queue_enabled}
              onClick={() => setForm({ ...form, queue_enabled: !form.queue_enabled })}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${form.queue_enabled ? 'bg-blue-600' : 'bg-muted'}`}
            >
              <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-card shadow transform transition-transform ${form.queue_enabled ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </label>
          {form.queue_enabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">{t('queuePrefix')}</label>
                <input type="text" maxLength={10} value={form.queue_prefix}
                  onChange={(e) => setForm({ ...form, queue_prefix: e.target.value })}
                  placeholder={t('exampleLetterA')}
                  className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">{t('queueSuffix')}</label>
                <input type="text" maxLength={10} value={form.queue_suffix}
                  onChange={(e) => setForm({ ...form, queue_suffix: e.target.value })}
                  placeholder={t('exampleLetterB')}
                  className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* Biaya Pelayanan */}
        <div className="border-t border-border pt-4 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground">{t('serviceFee')}</p>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-foreground">{t('serviceFeeEnable')}</p>
              <p className="text-xs text-muted-foreground">{t('serviceFeeEnableDesc')}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.service_fee_enabled}
              onClick={() => setForm({ ...form, service_fee_enabled: !form.service_fee_enabled })}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${form.service_fee_enabled ? 'bg-blue-600' : 'bg-muted'}`}
            >
              <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-card shadow transform transition-transform ${form.service_fee_enabled ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </label>
          {form.service_fee_enabled && (
            <>
              <div>
                <p className="text-xs font-medium text-foreground mb-1">{t('serviceFeeMethod')}</p>
                <div className="flex gap-2">
                  {([
                    { val: 'percent', label: t('serviceFeePercent') },
                    { val: 'fixed', label: t('serviceFeeFixed') },
                  ] as const).map(({ val, label }) => (
                    <button
                      key={val}
                      type="button"
                      // Angkanya berarti lain di tiap mode (5 = 5% vs Rp 5),
                      // jadi nilainya di-reset alih-alih ikut terbawa diam-diam.
                      onClick={() => setForm({ ...form, service_fee_type: val, service_fee_rate: 0 })}
                      className={`flex-1 px-3 py-2 text-sm rounded-xl border transition-colors ${
                        form.service_fee_type === val
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-border text-foreground hover:bg-muted'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  {form.service_fee_type === 'fixed' ? t('serviceFeeFixedLabel') : t('serviceFeePercentLabel')}
                </label>
                <NumericInput
                  type="number"
                  min={0}
                  max={form.service_fee_type === 'fixed' ? undefined : 100}
                  step="any"
                  value={form.service_fee_rate}
                  onChange={(e) => setForm({ ...form, service_fee_rate: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {form.service_fee_type === 'fixed'
                    ? t('serviceFeeFixedHint')
                    : t('serviceFeePercentHint')}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">{t('serviceFeeReceiptName')}</label>
                <input
                  type="text"
                  maxLength={50}
                  placeholder={t('serviceFee')}
                  value={form.service_fee_label}
                  onChange={(e) => setForm({ ...form, service_fee_label: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <p className="text-xs font-medium text-foreground mb-1">{t('serviceFeeOrderTypes')}</p>
                <div className="flex gap-4">
                  {/* Id jenis order mengikuti seeder: 1 Dine In, 2 Take Away, 3 Delivery.
                      Delivery dulu tidak ada di sini sehingga tidak pernah bisa dipilih. */}
                  {[
                    { val: '1', label: t('orderTypeDineIn') },
                    { val: '2', label: t('orderTypeTakeAway') },
                    { val: '3', label: t('orderTypeDelivery') },
                  ].map(({ val, label }) => {
                    const types = form.service_fee_order_types.split(',').filter(Boolean)
                    const checked = types.includes(val)
                    return (
                      <label key={val} className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={checked} onChange={() => {
                          const next = checked ? types.filter(t => t !== val) : [...types, val]
                          setForm({ ...form, service_fee_order_types: next.join(',') })
                        }} className="rounded" />
                        <span className="text-sm text-foreground">{label}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-foreground">{t('serviceFeeTaxable')}</p>
                  <p className="text-xs text-muted-foreground">{t('serviceFeeTaxableDesc')}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.service_fee_taxable}
                  onClick={() => setForm({ ...form, service_fee_taxable: !form.service_fee_taxable })}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${form.service_fee_taxable ? 'bg-blue-600' : 'bg-muted'}`}
                >
                  <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-card shadow transform transition-transform ${form.service_fee_taxable ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </label>
            </>
          )}
        </div>

        {/* Pembulatan Tunai */}
        <div className="border-t border-border pt-4 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground">{t('cashRounding')}</p>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-foreground">{t('cashRoundingEnable')}</p>
              <p className="text-xs text-muted-foreground">{t('cashRoundingDesc')}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.rounding_enabled}
              onClick={() => setForm({ ...form, rounding_enabled: !form.rounding_enabled })}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${form.rounding_enabled ? 'bg-blue-600' : 'bg-muted'}`}
            >
              <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-card shadow transform transition-transform ${form.rounding_enabled ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </label>
          {form.rounding_enabled && (
            <div>
              <label htmlFor={`${fieldId}-12`} className="block text-xs font-medium text-foreground mb-1">{t('cashRoundingDenomination')}</label>
              {/* Nominalnya diformat lewat formatCurrency, bukan ditulis
                  "Rp 100": outlet yang membukukan yen atau ringgit tidak
                  boleh melihat rupiah di daftar pilihannya sendiri. */}
              <SearchableSelect id={`${fieldId}-12`}
                value={String(form.rounding_denomination)}
                onChange={(v) => setForm({ ...form, rounding_denomination: parseInt(v) })}
                options={[100, 500, 1000].map((n) => ({ value: String(n), label: formatMoney(n) }))}
                clearable={false}
                label={t('cashRoundingDenomination')}
                className="w-full"
              />
            </div>
          )}
        </div>

        {/* Kasbon / Bayar Sebagian */}
        <div className="space-y-3 border-t border-border pt-4">
          <p className="text-xs font-semibold text-muted-foreground">{t('creditPartial')}</p>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">{t('creditAllowPartial')}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t('creditAllowPartialDesc')}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.allow_partial_payment}
              aria-label={t('creditAllowPartial')}
              onClick={() => setForm({ ...form, allow_partial_payment: !form.allow_partial_payment })}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${form.allow_partial_payment ? 'bg-blue-600' : 'bg-muted'}`}
            >
              <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-card shadow transform transition-transform ${form.allow_partial_payment ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>
        </div>

        {/* QRIS (statis milik merchant) */}
        <div className="space-y-3 border-t border-border pt-4">
          <p className="text-xs font-semibold text-muted-foreground">QRIS</p>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">{t('qrisEnable')}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t('qrisEnableDesc')}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.qris_enabled}
              aria-label={t('qrisEnable')}
              onClick={() => setForm({ ...form, qris_enabled: !form.qris_enabled })}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${form.qris_enabled ? 'bg-blue-600' : 'bg-muted'}`}
            >
              <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-card shadow transform transition-transform ${form.qris_enabled ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          {form.qris_enabled && (
            <>
              <div>
                <label htmlFor={isEdit && !qrisImageUrl ? `${fieldId}-qris` : undefined} className="block text-xs font-medium text-muted-foreground mb-1">{t('qrisStaticImage')}</label>
                {!isEdit ? (
                  <p className="text-xs text-muted-foreground">{t('qrisSaveFirst')}</p>
                ) : qrisImageUrl ? (
                  <div className="flex items-center gap-3">
                    <img src={qrisImageUrl} alt="QRIS" className="h-20 w-20 rounded-lg border border-border object-cover" />
                    <button type="button" onClick={handleQrisRemove} disabled={qrisUploading} className="text-xs text-red-500 hover:underline">
                      {t('actionDelete')}
                    </button>
                  </div>
                ) : (
                  <input
                    id={`${fieldId}-qris`} type="file"
                    accept="image/*"
                    disabled={qrisUploading}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleQrisUpload(f) }}
                    className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:text-xs file:font-semibold"
                  />
                )}
              </div>
              {/* QR bernominal: bawaan mati, jadi selama mati diberi tanda
                  "Disarankan" — pengingat yang paling dekat dengan saklarnya. */}
              <SwitchRow
                label={t('qrisDynamic')}
                desc={t('qrisDynamicDesc')}
                checked={form.qris_dynamic_enabled}
                onChange={(v) => setForm({ ...form, qris_dynamic_enabled: v })}
                badge={form.qris_dynamic_enabled ? undefined : t('qrisCfgRecommended')}
              />
              {form.qris_dynamic_enabled && form.qris_payload.trim() === '' && (
                <p className="text-xs text-amber-700">{t('qrisDynamicNeedsText')}</p>
              )}
              <div>
                <label htmlFor={`${fieldId}-13`} className="block text-xs font-medium text-muted-foreground mb-1">{t('qrisText')}</label>
                <textarea id={`${fieldId}-13`}
                  rows={3}
                  value={form.qris_payload}
                  onChange={(e) => setForm({ ...form, qris_payload: e.target.value })}
                  placeholder="00020101021126…"
                  className="w-full px-3 py-2 text-sm border border-border rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {/* Gambar QRIS hanya bisa ditampilkan apa adanya — pelanggan
                    mengetik nominalnya sendiri, dan salah ketik membuat
                    pelunasan otomatis gagal mencocokkan. Dari TEKS-nya, server
                    bisa menyisipkan nominal dan membuat QR per tagihan. */}
                <p className="text-xs text-muted-foreground mt-1">
                  {t('qrisTextHint')}
                </p>
              </div>
              <div>
                <label htmlFor={`${fieldId}-14`} className="block text-xs font-medium text-muted-foreground mb-1">{t('paymentLink')}</label>
                <input id={`${fieldId}-14`}
                  type="url"
                  value={form.payment_link}
                  onChange={(e) => setForm({ ...form, payment_link: e.target.value })}
                  placeholder={t('paymentLinkPlaceholder')}
                  className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-muted-foreground mt-1">{t('paymentLinkHint')}</p>
              </div>

              {/* Tampil/sembunyi QRIS di struk. Keterangannya menyebut KAPAN
                  ia tercetak — tanpa itu terbaca seolah QRIS muncul di setiap
                  struk, termasuk yang sudah dibayar tunai. */}
              <SwitchRow
                label={t('qrisCfgShowOnReceipt')}
                desc={t('qrisCfgShowOnReceiptDesc')}
                checked={form.show_qris_on_receipt}
                onChange={(v) => setForm({ ...form, show_qris_on_receipt: v })}
              />

              {/* Konfirmasi otomatis lewat notifikasi dana masuk di HP kasir.
                  Izin akses notifikasinya hanya bisa diberikan dari HP itu
                  sendiri — dasbor cuma menyalakan saklarnya. */}
              <SwitchRow
                label={t('qrisCfgAutoConfirm')}
                desc={t('qrisCfgAutoConfirmDesc')}
                checked={form.qris_auto_confirm_enabled}
                onChange={(v) => setForm({ ...form, qris_auto_confirm_enabled: v })}
              />

              {/* Nominal unik berguna dengan ATAU tanpa konfirmasi otomatis:
                  tanpanya, kasir yang mengecek mutasi cukup mencari satu angka
                  persis. Keterangannya mengikuti mana yang sedang berlaku. */}
              <SwitchRow
                label={t('qrisCfgUniqueAmount')}
                badge={t('qrisCfgRecommended')}
                desc={`${form.qris_auto_confirm_enabled ? t('qrisCfgUniqueAmountDesc') : t('qrisCfgUniqueAmountManualDesc')} ${t('qrisCfgUniqueAmountOnlineNote')}`}
                checked={form.qris_unique_amount_enabled}
                onChange={(v) => setForm({ ...form, qris_unique_amount_enabled: v })}
              />

              {form.qris_auto_confirm_enabled && (
                <>
                  <div>
                    <label htmlFor={`${fieldId}-15`} className="block text-xs font-medium text-muted-foreground mb-1">{t('qrisCfgMatchWindow')}</label>
                    <SearchableSelect id={`${fieldId}-15`}
                      value={String(form.qris_match_window_minutes)}
                      onChange={(v) => setForm({ ...form, qris_match_window_minutes: parseInt(v, 10) || 0 })}
                      options={QRIS_MATCH_WINDOWS.map((minutes) => ({
                        value: String(minutes),
                        label: minutes === 0 ? t('qrisCfgMatchDefault') : t('qrisCfgMinutes', { count: minutes }),
                      }))}
                      clearable={false}
                      label={t('qrisCfgMatchWindow')}
                      className="w-full"
                    />
                    <p className="text-xs text-muted-foreground mt-1">{t('qrisCfgMatchWindowHint')}</p>
                  </div>
                  <div>
                    <label htmlFor={`${fieldId}-16`} className="block text-xs font-medium text-muted-foreground mb-1">{t('qrisCfgExtraApps')}</label>
                    <input id={`${fieldId}-16`}
                      type="text"
                      value={form.qris_notif_packages}
                      onChange={(e) => setForm({ ...form, qris_notif_packages: e.target.value })}
                      placeholder="com.contoh.bank, com.contoh.wallet"
                      className="w-full px-3 py-2 text-sm border border-border rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-xs text-muted-foreground mt-1">{t('qrisCfgExtraAppsHint')}</p>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 border border-border text-muted-foreground text-sm font-semibold rounded-xl hover:bg-muted transition"
          >
            {t('actionCancel')}
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="flex-1 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 disabled:opacity-60 transition"
          >
            {isPending ? t('saving') : isEdit ? t('actionSave') : t('outletCreate')}
          </button>
        </div>
      </Form>
    </Modal>
  )
}

/** Satu baris saklar: judul (+ lencana opsional), keterangan, dan tombol geser di kanan. */
function SwitchRow({ label, desc, checked, onChange, badge }: {
  label: string
  desc: string
  checked: boolean
  onChange: (v: boolean) => void
  /** Lencana kecil di samping judul, mis. "Disarankan". */
  badge?: string
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm font-medium text-foreground">
          {label}
          {badge && <Badge variant="success" className="ml-2 align-middle">{badge}</Badge>}
        </p>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  )
}
