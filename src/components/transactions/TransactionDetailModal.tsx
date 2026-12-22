import { useQuery } from '@tanstack/react-query'
import { Utensils, CreditCard, Replay as RotateCcw, XCircle, Trash as Trash2 } from '@/components/icons/loka'
import Modal from '@/components/ui/Modal'
import Badge from '@/components/ui/Badge'
import { getTransactionById } from '@/api/transactions'
import PreOrderPanel from '@/components/transactions/PreOrderPanel'
import type { Transaction, TransactionItem, KitchenStatus } from '@/types'
import { formatCurrency, formatDateTime, modifierLabel, transactionProfit } from '@/lib/utils'
import { formatStockQuantity, formatQuantity } from '@/lib/money'
import { usePermissions, PERMS } from '@/hooks/usePermissions'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

// Label disimpan sebagai KUNCI: tabel ini dievaluasi sekali saat modul dimuat,
// jadi t() di sini akan mengunci bahasa yang aktif saat itu.
const KITCHEN_STATUS_CONFIG: Record<KitchenStatus, { labelKey: MessageKey; variant: 'gray' | 'yellow' | 'blue' | 'green' }> = {
  WAITING:   { labelKey: 'statusPending',  variant: 'gray' },
  PREPARING: { labelKey: 'kitchenCooking',   variant: 'yellow' },
  READY:     { labelKey: 'kitchenReady',      variant: 'blue' },
  SERVED:    { labelKey: 'kitchenServed', variant: 'green' },
}

function kitchenBadge(status: KitchenStatus | null) {
  if (!status) return null
  const cfg = KITCHEN_STATUS_CONFIG[status]
  return <Badge variant={cfg.variant}>{t(cfg.labelKey)}</Badge>
}

/**
 * Kuantitas satu baris nota.
 *
 * Baris kiloan menyimpan GRAM (atau mililiter), jadi 5,8 kg beras tersimpan
 * sebagai 5800 — mencetaknya sebagai "x5800" membuat pemilik mengira ia menjual
 * lima ribu delapan ratus karung. Sejalan dengan `formatLineQuantity` di
 * aplikasi kasir, yang mencetak angka yang sama di struk pelanggan.
 */
function lineQuantity(item: TransactionItem) {
  if (!item.is_weight_based) return `x${formatQuantity(item.quantity)}`
  return formatStockQuantity(item.quantity, true, item.product?.unit?.name, item.weight_unit)
}

function itemDisplayName(item: TransactionItem) {
  return item.name || item.product?.name || item.bundle?.name || 'Item'
}

function statusBadge(tx: Transaction) {
  if (tx.is_canceled) return <Badge variant="red">{t('statusCancelled')}</Badge>
  if (tx.is_refunded) return <Badge variant="yellow">{t('statusRefundedShort')}</Badge>
  if (tx.payment_status === 'paid') return <Badge variant="green">{t('statusPaid')}</Badge>
  // Kasbon: barangnya sudah diserahkan dan sebagian uangnya sudah masuk.
  // Menyebutnya "Menunggu" menyamakannya dengan pesanan yang belum dibayar
  // sepeser pun — padahal yang satu adalah piutang yang harus ditagih.
  if (tx.payment_status === 'partial_paid') return <Badge variant="yellow">{t('statusPartial')}</Badge>
  return <Badge variant="blue">{t('statusPending')}</Badge>
}

interface TransactionDetailModalProps {
  transactionId: string | null
  onClose: () => void
  onRefund: (id: string) => void
  onCancel: (id: string) => void
  onDelete: (id: string) => void
}

export default function TransactionDetailModal({
  transactionId,
  onClose,
  onRefund,
  onCancel,
  onDelete,
}: TransactionDetailModalProps) {
  const { can } = usePermissions()
  const { data: detail } = useQuery({
    queryKey: ['transaction', transactionId],
    queryFn: () => getTransactionById(transactionId!),
    enabled: !!transactionId,
  })

  const tx = detail?.data?.data

  return (
    <Modal open={!!transactionId} onClose={onClose} title={t('txDetailTitle')} size="lg">
      {tx ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xl font-semibold font-mono">#{tx.bill_number}</p>
              <p className="text-sm text-muted-foreground">{formatDateTime(tx.created_at)}</p>
            </div>
            {statusBadge(tx)}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="bg-muted rounded-xl p-3">
              <p className="text-xs text-muted-foreground mb-1">{t('navCustomers')}</p>
              <p className="font-medium">{tx.customer?.name || t('txWalkInCustomer')}</p>
            </div>
            <div className="bg-muted rounded-xl p-3">
              <p className="text-xs text-muted-foreground mb-1">{t('labelCashier')}</p>
              <p className="font-medium">{tx.cashier?.name || '-'}</p>
            </div>
            <div className="bg-muted rounded-xl p-3">
              <p className="text-xs text-muted-foreground mb-1">{t('labelOutlet')}</p>
              <p className="font-medium">{tx.outlet?.name || '-'}</p>
            </div>
            <div className="bg-muted rounded-xl p-3">
              <p className="text-xs text-muted-foreground mb-1">{t('txOrderType')}</p>
              <p className="font-medium">{tx.order_type?.name || '-'}</p>
            </div>
            <div className="bg-muted rounded-xl p-3">
              <p className="text-xs text-muted-foreground mb-1">{t('txTable')}</p>
              <p className="font-medium">{tx.table?.number || '-'}</p>
            </div>
          </div>

          <PreOrderPanel tx={tx} />

          {/* Items */}
          <div className="border border-border rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-muted flex items-center gap-2">
              <Utensils size={12} className="text-muted-foreground" />
              <span className="text-xs font-semibold text-muted-foreground">{t('txItems')}</span>
            </div>
            {tx.items?.map((item, i) => (
              <div key={item.id ?? i} className="px-4 py-3 flex items-start justify-between border-t border-border text-sm gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground truncate">{itemDisplayName(item)}</p>
                  {/* Modifier dan catatan: tanpa ini pemilik tidak bisa
                      menjelaskan kenapa kopinya lebih mahal dari papan menu,
                      atau memeriksa permintaan yang dicatat kasir. */}
                  {modifierLabel(item.attributes) && (
                    <p className="text-xs text-foreground mt-0.5">{modifierLabel(item.attributes)}</p>
                  )}
                  {item.note?.trim() && (
                    <p className="text-xs italic text-muted-foreground mt-0.5">{item.note.trim()}</p>
                  )}
                  <div className="flex items-center gap-2 mt-0.5">
                    <p className="text-xs text-muted-foreground">{lineQuantity(item)}</p>
                    {item.kitchen_status && kitchenBadge(item.kitchen_status)}
                  </div>
                </div>
                <p className="font-semibold text-foreground shrink-0">{formatCurrency(item.total)}</p>
              </div>
            ))}
          </div>

          {tx.notes?.trim() && (
            <div className="bg-muted rounded-xl p-3 text-sm">
              <p className="text-xs text-muted-foreground mb-1">{t('txOrderNotes')}</p>
              <p className="font-medium whitespace-pre-line">{tx.notes.trim()}</p>
            </div>
          )}

          {/* Isian khusus jenis usaha — plat nomor bengkel, IMEI konter,
              berat timbangan laundry. Tercetak di struk pelanggan lewat
              aplikasi, tetapi dashboard sebelumnya tidak menampilkannya sama
              sekali, jadi nota yang ditanyakan pelanggan tak bisa ditelusuri
              dari sini. */}
          {!!tx.field_values?.length && (
            <div className="border border-border rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-muted">
                <span className="text-xs font-semibold text-muted-foreground">{t('txFieldValues')}</span>
              </div>
              {tx.field_values.map((f) => (
                <div key={f.field_key} className="px-4 py-2.5 flex items-start justify-between border-t border-border text-sm gap-3">
                  <span className="text-muted-foreground">{f.label || f.field_key}</span>
                  <span className="font-medium text-foreground text-right">{f.value}</span>
                </div>
              ))}
            </div>
          )}

          {/* Totals */}
          <div className="border border-border rounded-xl p-4 space-y-2 text-sm">
            {/* Rinciannya harus MENJUMLAH ke total. Sebelumnya hanya diskon
                dan pajak yang tampil, sehingga nota dengan biaya pelayanan,
                pembulatan, atau potongan poin memperlihatkan total yang tidak
                bisa dijelaskan oleh baris-baris di atasnya. */}
            {tx.sell_price > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t('labelSubtotal')}</span>
                <span>{formatCurrency(tx.sell_price)}</span>
              </div>
            )}
            {tx.discount > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t('labelDiscount')}</span>
                <span>-{formatCurrency(tx.discount)}</span>
              </div>
            )}
            {tx.tier_discount > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t('labelTierDiscount')}</span>
                <span>-{formatCurrency(tx.tier_discount)}</span>
              </div>
            )}
            {tx.loyalty_discount > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t('labelLoyaltyDiscount')}</span>
                <span>-{formatCurrency(tx.loyalty_discount)}</span>
              </div>
            )}
            {tx.tax > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t('labelTax')}</span>
                <span>{formatCurrency(tx.tax)}</span>
              </div>
            )}
            {tx.service_fee > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t('labelServiceFee')}</span>
                <span>{formatCurrency(tx.service_fee)}</span>
              </div>
            )}
            {!!tx.rounding && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t('labelRounding')}</span>
                <span>{formatCurrency(tx.rounding)}</span>
              </div>
            )}
            <div className="flex justify-between font-semibold text-foreground text-base pt-2 border-t border-border">
              <span>{t('labelTotal')}</span>
              <span>{formatCurrency(tx.final_price)}</span>
            </div>
            {/* Laba menyingkap harga modal, jadi hanya untuk yang boleh melihat
                laporan keuangan — sama seperti kartu laba di Beranda. */}
            {can(PERMS.REPORTS_FINANCIAL) && (
              <>
                <div className="flex justify-between text-muted-foreground">
                  <span>{t('txCogs')}</span>
                  <span>{formatCurrency(tx.base_price ?? 0)}</span>
                </div>
                <div className="flex justify-between font-semibold text-foreground">
                  <span>{t('txGrossProfit')}</span>
                  <span>{formatCurrency(transactionProfit(tx))}</span>
                </div>
              </>
            )}
            {!!tx.amount_received && (
              <>
                <div className="flex justify-between text-muted-foreground">
                  <span>{t('txPaid')}</span>
                  <span>{formatCurrency(tx.amount_received)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>{t('txChange')}</span>
                  <span>{formatCurrency(tx.change ?? 0)}</span>
                </div>
              </>
            )}
          </div>

          {/* Payment breakdown */}
          {tx.payments && tx.payments.length > 0 && (
            <div className="border border-border rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-muted flex items-center gap-2">
                <CreditCard size={12} className="text-muted-foreground" />
                <span className="text-xs font-semibold text-muted-foreground">{t('txPaymentBreakdown')}</span>
              </div>
              {tx.payments.map((p) => (
                <div key={p.id} className="px-4 py-2.5 flex items-center justify-between border-t border-border text-sm">
                  <div>
                    <p className="font-medium text-foreground">
                      {p.payment_method_name || p.payment_method?.name || `${t('payMethodColumn')} #${p.payment_method_id}`}
                    </p>
                    {p.reference && <p className="text-xs text-muted-foreground font-mono">{p.reference}</p>}
                  </div>
                  <p className="font-semibold text-foreground">{formatCurrency(p.amount)}</p>
                </div>
              ))}
            </div>
          )}

          {/* Actions */}
          {!tx.is_canceled && !tx.is_refunded && tx.payment_status === 'paid' && (
            <div className="flex gap-3">
              <button
                onClick={() => onRefund(tx.transaction_id)}
                className="flex-auto whitespace-nowrap px-3 flex items-center justify-center gap-2 py-2.5 border border-yellow-200 dark:border-yellow-500/20 text-yellow-700 dark:text-yellow-400 hover:bg-yellow-50 dark:hover:bg-yellow-500/10 text-sm font-medium rounded-xl transition"
              >
                <RotateCcw size={15} />
                {t('txRefundAction')}
              </button>
              <button
                onClick={() => onCancel(tx.transaction_id)}
                className="flex-auto whitespace-nowrap px-3 flex items-center justify-center gap-2 py-2.5 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 text-sm font-medium rounded-xl transition"
              >
                <XCircle size={15} />
                {t('actionCancelOrder')}
              </button>
            </div>
          )}

          {/* Hapus permanen berdiri sendiri di bawah, bukan sebaris dengan
              refund dan batal: ia berlaku untuk transaksi apa pun — termasuk
              yang batal dan yang belum dibayar — dan tidak boleh tertekan
              karena tangan meleset satu tombol. */}
          {can(PERMS.POS_DELETE_TRANSACTION) && (
            <button
              onClick={() => onDelete(tx.transaction_id)}
              className="w-full flex items-center justify-center gap-2 py-2.5 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 text-sm font-medium rounded-xl transition"
            >
              <Trash2 size={15} />
              {t('txDeleteAction')}
            </button>
          )}
        </div>
      ) : (
        <div className="py-8 text-center">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
        </div>
      )}
    </Modal>
  )
}
