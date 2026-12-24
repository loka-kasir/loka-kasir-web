import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueries, useMutation, useQueryClient } from '@tanstack/react-query'
import * as Loka from '@/components/icons/loka'
import { PublicHeader, HeaderChip, PoweredByLoka, PublicLoading, Spinner, PublicNotice } from './PublicChrome'
import { usePublicLocale } from './publicLocale'
import { productGlyph } from './publicGlyph'
import QRCode from 'qrcode'
import { isAxiosError } from 'axios'
import toast from 'react-hot-toast'
import {
  getAdditionMenu,
  createOrderAddition,
  getPublicMenu,
  createPublicOrder,
  getStoreMenu,
  createStoreOrder,
  payPickupOrder,
  claimPickupPayment,
  payOrderWithDeposit,
  PICKUP_EXPIRED_REASON,
  NO_SHOW_REASON,
  COUNTER_UNCONFIRMED_REASON,
  type PickupPayment,
  type PublicDepositPay,
  getPublicOrderStatus,
  getPublicRental,
  startPublicRental,
  type PublicMenu,
  type PublicMenuCharges,
  type PublicOrderResult,
  type SelfOrderItem,
  checkStoreMember,
  checkTableMember,
} from '@/api/public'
import type { PriceTier, Product } from '@/types'
import { addonSections, missingRequiredGroup, toggleAddon } from '@/lib/modifierGroups'
import AddonPicker from './AddonPicker'
import { formatCurrency, getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { displayedText as titleCase } from '@/lib/textCase'
import { loadOrders, saveOrder, removeOrders, loadContact, saveContact, phoneLooksValid, type SavedPublicOrder } from '@/lib/publicOrderHistory'
import { tableNumber } from '@/lib/tableNumber'
import { orderItemsFromCart, lineTotal, lineUnitPrice, lineUsesMemberPrice, qtyInCart, stockKey, stockLimits } from '@/lib/publicCart'
import { memberPerks, memberPriceBelow, productPrice, variantPrice, type MemberPerks } from '@/lib/publicMenuPrice'
import RentalCard, { type RentalDraft } from './RentalCard'
import { PromoBanners, PromoPopup } from './MenuPromo'
import DepositPayForm from './DepositPay'
import { publicErrorText } from './publicErrors'
import { formatQuantity, activeMoney } from '@/lib/money'
import { AnimatePresence, LazyMotion, LayoutGroup, MotionConfig, useAnimate, useDragControls, useMotionValue, useTransform } from 'motion/react'
import * as m from 'motion/react-m'
import { AnimatedCurrency, PopNumber, Rise, PopIn } from './publicMotion'
import { loadMotionFeatures, springSheet, springSnappy, useFlyToCart, useMotionReady } from './publicMotionHooks'

interface CartLine {
  key: string
  name: string
  unitPrice: number
  /** Harga katalog tanpa add-on — dasar harga grosir. */
  basePrice: number
  tiers?: PriceTier[]
  /** Harga member katalog, bila lebih murah. */
  memberPrice?: number | null
  qty: number
  payload: SelfOrderItem
  /** Produk asal baris ini — penanda jumlah di kartu menu ikut varian. */
  productId: string
}

/** Pencarian longgar: huruf besar-kecil dan spasi berlebih diabaikan. */
const normalize = (v: string) => v.toLowerCase().replace(/\s+/g, ' ').trim()

/** Inisial untuk produk tanpa foto — lebih mudah dikenali daripada kotak abu. */
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')

/** Nama kategori dari server bisa huruf kecil semua ("makanan"). */

/** "table" = QR meja (/menu/:token), "pickup" = link pesan online (/o/:token). */
type MenuMode = 'table' | 'pickup' | 'addition'
type DineInPay = 'qris' | 'deposit' | 'counter'

/** Harga satuan baris keranjang: biasa, katalog (dasar grosir), dan tingkatnya. */
type LinePrice = Pick<CartLine, 'unitPrice' | 'basePrice' | 'tiers' | 'memberPrice'>

/** QR meja biasa: pesanan selama ini dianggap kunjungan yang sedang berjalan. */
const TABLE_VISIT_MS = 4 * 60 * 60 * 1000

/** Pesan online: pesanan lebih tua dari ini bukan lagi pesanan aktif. */
const ONLINE_ACTIVE_MS = 24 * 60 * 60 * 1000

/**
 * Pesanan yang sudah selesai — tidak lagi ditampilkan di "Pesanan saya".
 * Batal/refund (termasuk yang digabung kasir ke tagihan meja), dan pesanan
 * yang sudah lunas DAN sudah diserahkan. Bawa pulang yang lunas tapi belum
 * diambil masih aktif: pembelinya masih menunggu.
 */
const isFinishedOrder = (o: PublicOrderResult) =>
  o.payment_status === 'canceled' || o.payment_status === 'refunded' ||
  (o.payment_status === 'paid' && o.fulfillment_status === 'served')

// Harga dari ekstra: produknya Rp0, totalnya dari pilihan ekstra.

export default function PublicMenuPage({ mode = 'table' }: { mode?: MenuMode }) {
  usePublicLocale()
  const { token = '', bill = '' } = useParams()
  const addition = mode === 'addition'
  const [additionSent, setAdditionSent] = useState(false)
  const pickup = mode === 'pickup'
  const [cart, setCart] = useState<Record<string, CartLine>>({})
  const [customizing, setCustomizing] = useState<Product | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  // Paket sewa yang dipilih di kartu meja (meja belum berjalan). Ikut di
  // keranjang kecuali pembeli menghapusnya; memilih paket lain memasukkannya
  // lagi.
  const [rentalDraft, setRentalDraft] = useState<RentalDraft | null>(null)
  const [rentalDropped, setRentalDropped] = useState(false)
  const onRentalDraft = useCallback((d: RentalDraft | null) => {
    setRentalDraft((prev) => {
      if (d && (!prev || prev.productId !== d.productId || prev.packages !== d.packages)) setRentalDropped(false)
      return d
    })
  }, [])
  // Cara bayar sewa yang dipilih di keranjang. Sengaja tanpa bawaan bila meja
  // bisa dibayar di depan: pembeli harus memilih sendiri, supaya tidak ada
  // yang mengira mejanya sudah dibayar padahal memilih bayar nanti.
  const [rentalPay, setRentalPay] = useState<'now' | 'deposit' | 'cashier' | null>(null)
  // Nota sewa yang baru dimulai dengan "Bayar sekarang" — kartu meja membuka
  // layar QRIS-nya.
  const [rentalPayOrder, setRentalPayOrder] = useState<string | null>(null)
  // Bayangan produk terbang ke ikon keranjang, lalu ikonnya memantul.
  const cartIconRef = useRef<HTMLSpanElement>(null)
  const [bumpScope, bump] = useAnimate()
  const { fly, layer: flyLayer } = useFlyToCart(cartIconRef, () => {
    if (bumpScope.current) void bump(bumpScope.current, { scale: [1, 1.3, 1], rotate: [0, -12, 9, 0] }, { duration: 0.45 })
  })
  // Nama & WA terakhir diisi ulang dari HP pembeli — pesan kedua kali tidak
  // perlu mengetik ulang.
  const [customerName, setCustomerName] = useState(() => loadContact().name)
  const [customerPhone, setCustomerPhone] = useState(() => loadContact().phone)
  const [serviceType, setServiceType] = useState<'pickup' | 'dine_in'>('pickup')
  // Cara bayar makan di tempat: QRIS, Saldo Member, atau di kasir.
  const [dineInPay, setDineInPay] = useState<DineInPay>('qris')
  const [depositOrderId, setDepositOrderId] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  // ?order=<id> membuka status pesanan langsung — dipakai "Pesanan saya" untuk
  // pesanan dari meja/toko lain, dan bisa di-bookmark pembeli.
  const [searchParams] = useSearchParams()
  // ?service=dine_in: dibuka dari QR Cek Pesanan di kasir — pembeli sudah di
  // toko, jadi langsung makan di tempat tanpa menawarkan bawa pulang.
  const dineInOnly = pickup && searchParams.get('service') === 'dine_in'
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(() => searchParams.get('order'))
  const [historyOpen, setHistoryOpen] = useState(false)
  const [savedOrders, setSavedOrders] = useState<SavedPublicOrder[]>(() => loadOrders())
  // Patokan "kunjungan ini" untuk QR meja biasa, diambil sekali saat halaman dibuka.
  const [openedAt] = useState(() => Date.now())
  // Jenis pesanan yang dikirim — dipegang sendiri supaya halaman bayar tidak
  // bergantung pada data status yang belum dimuat atau tidak lengkap.
  const [placedService, setPlacedService] = useState<'pickup' | 'dine_in'>('dine_in')
  // Pesanan terkirim yang wajib dibayar di depan — bawa pulang, atau makan
  // di tempat di outlet yang menyalakan "bayar di depan".
  const [placedPrepay, setPlacedPrepay] = useState(false)

  const { data, isLoading, isError, error, refetch: refetchMenu } = useQuery({
    queryKey: ['public-menu', mode, token, bill],
    queryFn: () => addition ? getAdditionMenu(token, bill) : (pickup ? getStoreMenu(token) : getPublicMenu(token)),
    enabled: !!token,
    retry: false,
  })
  const menu: PublicMenu | undefined = data?.data?.data
  const queryClient = useQueryClient()
  // Meja rental: pesanan tampil di kartu meja, jadi setelah memesan halaman
  // tetap di menu alih-alih pindah ke layar status satu pesanan.
  const rentalTable = !pickup && !!menu?.rental
  // Keadaan meja rental yang dimuat ulang berkala oleh kartu meja — di sini
  // hanya dibaca dari cache yang sama, tanpa permintaan tambahan.
  const { data: liveRental } = useQuery({
    queryKey: ['public-rental', token],
    queryFn: async () => (await getPublicRental(token)).data.data,
    enabled: false,
  })
  const rentalSession = (liveRental ?? menu?.rental)?.session
  const rentalPendingPay = !!(liveRental ?? menu?.rental)?.pending_payment
  // Meja rental: daftar menu baru tampil setelah pembeli menekan "Tambah
  // pesanan" — yang datang untuk main melihat kartu mejanya dulu.
  const [menuOpen, setMenuOpen] = useState(false)
  const showMenu = !rentalTable || menuOpen
  // Bawa pulang dibayar QRIS di muka; toko tanpa QRIS hanya melayani makan
  // di tempat.
  const pickupAvailable = pickup && !!menu?.pickup_payment
  const effectiveService = pickupAvailable && !dineInOnly ? serviceType : 'dine_in'

  const [search, setSearch] = useState('')
  const [activeCat, setActiveCat] = useState<string>('all')

  const lines = Object.values(cart)
  // Jumlah per produk (semua varian & add-on dijumlah) untuk penanda di kartu.
  const qtyByProduct = lines.reduce<Record<string, number>>((acc, l) => {
    acc[l.productId] = (acc[l.productId] ?? 0) + l.qty
    return acc
  }, {})
  const totalQty = lines.reduce((s, l) => s + l.qty, 0)
  // Batas jumlah per barang dari stok outlet (lihat stockLimits).
  const limits = useMemo(() => stockLimits((menu?.categories ?? []).flatMap((c) => c.products)), [menu])

  // Harga member di keranjang: server menjawab apakah nomor HP ini member.
  // Ditunda sebentar supaya tiap ketukan tidak menjadi satu permintaan, dan
  // hanya ditanyakan bila keranjang memang berisi barang berharga member.
  const [memberPhone, setMemberPhone] = useState(customerPhone.trim())
  useEffect(() => {
    const id = setTimeout(() => setMemberPhone(customerPhone.trim()), 500)
    return () => clearTimeout(id)
  }, [customerPhone])
  const cartHasMemberPrice = lines.some((l) => l.memberPrice != null)
  const memberCheckable = !addition && phoneLooksValid(memberPhone) && cartHasMemberPrice
  const { data: memberAnswer, isFetching: memberFetching, isError: memberCheckError, refetch: refetchMember } = useQuery({
    queryKey: ['public-member', mode, token, memberPhone.replace(/\D/g, '')],
    queryFn: async () => (await (pickup ? checkStoreMember : checkTableMember)(token, memberPhone)).data.data.is_member,
    enabled: memberCheckable,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  // Nomor yang sedang diketik ulang belum terjawab — kembali ke harga biasa.
  const phoneSettled = memberPhone === customerPhone.trim()
  const isMember = memberCheckable && memberAnswer === true && phoneSettled
  const memberStatus: MemberCheckStatus = !cartHasMemberPrice
    ? (lines.length > 0 ? 'no-item' : 'idle')
    : !phoneLooksValid(customerPhone)
      ? 'idle'
      : !phoneSettled || memberFetching
        ? 'checking'
        : memberCheckError
          ? 'error'
          : memberAnswer === true
            ? 'verified'
            : memberAnswer === false
              ? 'not-found'
              : 'idle'
  const totalPrice = lines.reduce((s, l) => s + lineTotal(l, isMember), 0)
  const memberSaving = lines.reduce((s, l) => s + lineTotal(l), 0) - totalPrice

  // Tanpa QRIS, pesanan diterima kasir dulu sebelum dapat dibayar saldo.
  // Di atas batas bayar di kasir, pembayaran dilakukan di depan.
  const qrisDineIn = !!menu?.prepay_dine_in
  const counterMax = menu?.pay_at_counter_max ?? 0
  const counterOverLimit = counterMax > 0 && totalPrice > counterMax
  const counterAllowed = pickup && !!menu?.pay_at_counter && (!counterOverLimit || !qrisDineIn)
  const effectiveDineInPay: DineInPay = dineInPay === 'deposit' && menu?.deposit_pay
    ? 'deposit'
    : !qrisDineIn ? 'counter' : dineInPay === 'counter' && counterAllowed ? 'counter' : 'qris'
  const payAtCounter = pickup && effectiveService === 'dine_in'
    && (effectiveDineInPay === 'counter' || effectiveDineInPay === 'deposit')

  const orderMut = useMutation({
    mutationFn: (balanceCode?: string) =>
      addition ? createOrderAddition(token, bill, { items: orderItemsFromCart(lines), notes: notes.trim() || null }) : pickup
        ? createStoreOrder(token, {
            customer_name: customerName.trim(),
            customer_phone: customerPhone.trim(),
            service_type: effectiveService,
            pay_at_counter: payAtCounter,
            ...(effectiveService === 'dine_in' && effectiveDineInPay === 'deposit'
              ? { pay_with: 'deposit' as const, balance_code: balanceCode } : {}),
            notes: notes.trim() || null,
            items: orderItemsFromCart(lines),
          })
        : createPublicOrder(token, {
            customer_name: customerName.trim() || null,
            customer_phone: customerPhone.trim() || null,
            notes: notes.trim() || null,
            items: orderItemsFromCart(lines),
          }),
    onSuccess: (res) => {
      if (addition) { setAdditionSent(true); setCart({}); setCartOpen(false); return }
      setPlacedService(pickup ? effectiveService : 'dine_in')
      // Yang menentukan adalah SERVER — keputusan bayar-di-depan tercatat di
      // pesanannya. Menebak dari menu pernah membuat halaman membuka QRIS
      // untuk pesanan yang server anggap bayar biasa, lalu buntu di
      // "Pesanan belum diterima kasir".
      const prepay = !!res.data.data.requires_prepayment || (pickup && effectiveService === 'pickup')
      setPlacedPrepay(prepay)
      setDepositOrderId(res.data.data.deposit_on_confirmation ? res.data.data.transaction_id : null)
      if (rentalTable && !prepay) {
        toast.success(t('rentalOrderSent'))
        setMenuOpen(false)
        void queryClient.invalidateQueries({ queryKey: ['public-rental', token] })
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        setPlacedOrderId(res.data.data.transaction_id)
      }
      if (menu) {
        saveOrder({
          id: res.data.data.transaction_id,
          token,
          mode: pickup ? 'pickup' : 'table',
          businessName: menu.business_name,
          outletName: menu.outlet_name,
          tableNumber: pickup ? undefined : menu.table_number,
          createdAt: new Date().toISOString(),
          items: lines.map((l) => `${formatQuantity(l.qty)}× ${l.name}`),
          total: totalPrice,
        })
        setSavedOrders(loadOrders())
      }
      if (customerName.trim() || customerPhone.trim()) {
        saveContact({ name: customerName.trim(), phone: customerPhone.trim() })
      }
      setCart({})
      setCartOpen(false)
    },
    onError: (err) => {
      toast.error(getErrorMessage(err))
      // Ditolak karena stok baru saja habis: muat ulang menu supaya produk
      // yang habis ikut hilang dari layar pembeli.
      void refetchMenu()
    },
  })

  // Sewa meja ikut terkirim bersama pesanan: "Kirim Pesanan" lebih dulu
  // memulai meja (atau menyiapkan pembayaran di muka),
  // baru mengirim pesanannya. Pembeli tidak perlu menekan dua tombol.
  const rentalInCart = rentalTable && !addition && !!rentalDraft && !rentalDropped
  // Jika tidak ada pembayaran di muka, bayar nanti adalah satu-satunya pilihan.
  const rentalPayChoice = rentalDraft?.prepayAvailable || rentalDraft?.depositPay
    ? rentalPay === 'now' && !rentalDraft.prepayAvailable || rentalPay === 'deposit' && !rentalDraft.depositPay ? null : rentalPay
    : 'cashier'
  // Pembeli menghapus sewa dari keranjang padahal mejanya belum menyala:
  // pesanannya terkirim tanpa meja — keranjang memperingatkannya.
  const rentalSkipped = rentalTable && !addition && !!rentalDraft && rentalDropped
  const rentalStartMut = useMutation({
    mutationFn: async ({ draft, prepay, code }: { draft: RentalDraft; prepay: boolean; code?: string }) => (await startPublicRental(token, {
      product_id: draft.productId,
      packages: draft.packages,
      customer_name: customerName.trim() || null,
      customer_phone: customerPhone.trim() || null,
      prepay,
      ...(code ? { pay_with: 'deposit' as const, balance_code: code } : {}),
    })).data.data,
    onSuccess: (next, { prepay }) => {
      setRentalDraft(null)
      setRentalPay(null)
      if (prepay && next?.pending_payment) setRentalPayOrder(next.pending_payment.order_id)
      void queryClient.invalidateQueries({ queryKey: ['public-rental', token] })
    },
  })

  /** Masih ada stok untuk `extra` lagi? Bila tidak, pembeli diberi tahu sisanya. */
  const hasRoom = (payload: SelfOrderItem, name: string, extra = 1): boolean => {
    const k = stockKey(payload)
    const cap = limits.get(k)
    if (cap == null || qtyInCart(lines, k) + extra <= cap) return true
    toast.error(cap <= 0 ? t('menuSoldOutToast', { name }) : t('menuStockLeftToast', { name, n: cap }))
    return false
  }

  const addLine = (key: string, name: string, price: LinePrice, payload: SelfOrderItem, productId: string): boolean => {
    if (!hasRoom(payload, name)) return false
    setCart((prev) => {
      const existing = prev[key]
      return { ...prev, [key]: existing
        ? { ...existing, qty: existing.qty + 1 }
        : { key, name, ...price, qty: 1, payload, productId } }
    })
    return true
  }

  const changeQty = (key: string, delta: number) => {
    const current = cart[key]
    if (current && delta > 0 && !hasRoom(current.payload, current.name, delta)) return
    setCart((prev) => {
      const line = prev[key]
      if (!line) return prev
      const qty = line.qty + delta
      if (qty <= 0) {
        const rest = { ...prev }
        delete rest[key]
        return rest
      }
      return { ...prev, [key]: { ...line, qty } }
    })
  }

  // Simple add: produk tanpa varian & tanpa add-on langsung masuk keranjang.
  // `source` = elemen yang ditekan; foto produk di kartunya dipakai sebagai
  // titik awal bayangan yang terbang ke keranjang.
  const quickAdd = (p: Product, source?: Element | null) => {
    // Produk habis tetap tampil supaya katalognya utuh, tetapi tidak bisa
    // dipesan; server juga menolaknya (checkPublicOrderStock).
    if (p.sold_out || limits.get(stockKey({ item_type: 'PRODUCT', reference_id: p.id })) === 0) { toast.error(t('menuSoldOutToast', { name: p.name })); return }
    if (p.has_variant || (p.attributes && p.attributes.length > 0)) {
      setCustomizing(p)
      return
    }
    const added = addLine(`p:${p.id}`, p.name, { unitPrice: productPrice(p), basePrice: productPrice(p), tiers: p.price_tiers, memberPrice: memberPriceBelow(p.member_price, productPrice(p)) }, {
      item_type: 'PRODUCT', reference_id: p.id, quantity: 1, attributes: [],
    }, p.id)
    if (!added) return
    fly(source?.closest('[data-product-card]')?.querySelector('[data-thumb]') ?? source, { image: p.image, label: initials(p.name) })
    toast.success(t('menuItemAdded', { name: p.name }))
  }

  // Nama & WA wajib di kedua jalur. Pesan online: itulah satu-satunya cara
  // kasir memanggil pembeli. QR meja: kasir memakainya untuk mencocokkan dan
  // menggabungkan pesanan ke tagihan meja yang benar.
  const submitOrder = (balanceCode?: string) => {
    if (addition) { if (lines.length) orderMut.mutate(undefined); return }
    if (!customerName.trim() || !customerPhone.trim()) {
      toast.error(t(pickup ? 'menuPickupNeedContact' : 'menuTableNeedContact'))
      return
    }
    if (!phoneLooksValid(customerPhone)) { toast.error(t('menuPhoneInvalid')); return }
    if (rentalInCart && rentalDraft) {
      if (!rentalPayChoice) { toast.error(t('rentalChoosePay')); return }
      if (rentalPayChoice === 'deposit' && !/^\d{6}$/.test(balanceCode ?? '')) {
        toast.error(t('rentalBalanceCodeRequired')); return
      }
      const prepay = rentalPayChoice === 'now'
      // Meja dulu. Bila gagal, pesanan tidak dikirim: pembeli melihat
      // alasannya dan keranjangnya utuh, bukan setengah terkirim.
      rentalStartMut.mutate({ draft: rentalDraft, prepay, ...(rentalPayChoice === 'deposit' ? { code: balanceCode } : {}) }, {
        onSuccess: () => {
          if (lines.length) orderMut.mutate(undefined)
          else {
            if (!prepay) toast.success(t('rentalStartRequested'))
            setCartOpen(false)
          }
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      })
      return
    }
    const autoDeposit = pickup && effectiveService === 'dine_in' && effectiveDineInPay === 'deposit'
    if (autoDeposit && !/^\d{6}$/.test(balanceCode ?? '')) {
      toast.error(t('rentalBalanceCodeRequired')); return
    }
    orderMut.mutate(autoDeposit ? balanceCode : undefined)
  }

  // "Pesanan saya" hanya memuat pesanan AKTIF — yang sudah berlalu tidak bisa
  // dilihat lagi. QR meja: kunjungan yang sedang berjalan (meja rental per
  // sesi mejanya, cocok per id pesanan; meja biasa beberapa jam terakhir).
  // Pesan online: 24 jam terakhir. Lalu keduanya disaring statusnya: pesanan
  // yang sudah selesai disembunyikan dan dibuang dari HP.
  const sessionOrderIds = new Set(
    rentalSession && rentalSession.status !== 'CANCELED' ? rentalSession.orders.map((o) => o.id) : [],
  )
  const visitCutoff = openedAt - TABLE_VISIT_MS
  const candidateOrders = pickup
    ? savedOrders.filter((o) => new Date(o.createdAt).getTime() > openedAt - ONLINE_ACTIVE_MS)
    : savedOrders.filter((o) => o.token === token && o.mode === mode && (rentalTable
      // QRIS sewa belum lunas: sesinya belum ada, padahal makanan dari
      // keranjang yang sama sudah terkirim — tetap tampilkan kunjungan ini.
      ? sessionOrderIds.has(o.id) || (rentalPendingPay && new Date(o.createdAt).getTime() > visitCutoff)
      : new Date(o.createdAt).getTime() > visitCutoff))
  // Kunci yang sama dengan MyOrdersSheet: jawabannya dipakai bersama.
  const candidateStatuses = useQueries({
    queries: candidateOrders.map((o) => ({
      queryKey: ['public-order', o.id],
      queryFn: () => getPublicOrderStatus(o.id),
      retry: false,
      staleTime: 30_000,
      refetchInterval: 30_000,
    })),
  })
  // Selesai, atau tidak dikenal server lagi (404). Galat lain (sinyal putus)
  // bukan alasan membuang pesanan.
  const finishedIds = candidateOrders
    .filter((_, i) => {
      const q = candidateStatuses[i]
      const order = q?.data?.data?.data
      if (order) return isFinishedOrder(order)
      return isAxiosError(q?.error) && q.error.response?.status === 404
    })
    .map((o) => o.id)
  const finishedKey = finishedIds.join(',')
  // Dibuang dari HP — daftar di layar sudah disaring finishedIds, jadi state
  // tidak perlu ikut diubah; pembukaan berikutnya tidak lagi memuatnya.
  useEffect(() => {
    if (finishedKey) removeOrders(finishedKey.split(','))
  }, [finishedKey])
  const visibleOrders = candidateOrders.filter((o) => !finishedIds.includes(o.id))

  const openSavedOrder = (o: SavedPublicOrder) => {
    setHistoryOpen(false)
    if (o.token === token && o.mode === mode) {
      setPlacedOrderId(o.id)
      return
    }
    // Pesanan dari meja/toko lain: buka di halamannya sendiri supaya nama
    // outlet, nomor meja, dan cara bayarnya benar.
    window.location.assign(`${o.mode === 'pickup' ? '/o' : '/menu'}/${o.token}?order=${o.id}`)
  }

  if (additionSent) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center px-5"><div className="max-w-md w-full rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-gray-200/70"><Loka.CheckCircle className="mx-auto text-green-700 mb-4" size={48}/><h1 className="text-lg font-semibold">{t('ocAddSent')}</h1><p className="mt-3 text-sm text-gray-600">{t('ocAddPending', { bill })}</p><a className="mt-6 block rounded-xl bg-blue-600 p-3 text-white font-semibold" href={`/cek/${encodeURIComponent(token)}?bill=${encodeURIComponent(bill)}`}>{t('ocAddBack')}</a></div></div>
  }
  if (placedOrderId && !addition) {
    return (
      <OrderPlaced
        key={placedOrderId}
        menu={menu}
        orderId={placedOrderId}
        pickup={pickup}
        placedPickup={placedService === 'pickup'}
        placedPrepay={placedPrepay}
        placedAutoDeposit={depositOrderId === placedOrderId}
      />
    )
  }

  if (isLoading) return <MenuSkeleton />
  if (isError || !menu) {
    // "Terjadi kesalahan" tidak menambah apa pun pada judulnya; hanya alasan
    // khusus dari server yang ditampilkan.
    const reason = getErrorMessage(error)
    const errorBody = reason === t('errorGeneric') ? undefined : reason
    return (
      <PublicNotice icon={Loka.Qr} title={t('menuUnavailable')} body={errorBody} />
    )
  }

  const q = normalize(search)
  // Server lama mengirim null untuk outlet tanpa produk.
  const categories = menu.categories ?? []
  // Tambahan pesanan menempel ke nota yang pelanggannya sudah tercatat —
  // ajakan mendaftar tidak ada gunanya di sana.
  const perks = addition ? null : memberPerks(categories.flatMap((c) => c.products))
  const sections = categories
    .filter((c) => activeCat === 'all' || (c.id ?? c.name) === activeCat)
    .map((c) => ({
      ...c,
      products: q
        ? c.products.filter((p) => normalize(`${p.name} ${p.description ?? ''} ${c.name}`).includes(q))
        : c.products,
    }))
    .filter((c) => c.products.length > 0)

  return (
    <LazyMotion features={loadMotionFeatures} strict>
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-gray-50 pb-28">
      {/* Promo pemilik saat menu dibuka — bukan di tambahan pesanan, yang
          dibuka pembeli yang sudah sedang makan. */}
      {!addition && menu.promo_popup && <PromoPopup url={menu.promo_popup} scope={menu.outlet_id} />}
      {/* Kepala toko */}
      <PublicHeader
        logo={menu.business_logo}
        name={menu.business_name}
        subtitle={menu.outlet_name}
        motif={rentalTable ? Loka.Gamepad : pickup ? Loka.Bag : Loka.Cloche}
        actions={<>
          {!addition && visibleOrders.length > 0 && (
            // Hanya ikon + jumlah: nama toko tetap terbaca di HP sempit.
            <HeaderChip icon={Loka.Receipt} onClick={() => setHistoryOpen(true)} label={t('menuMyOrders')} className="tabular-nums">
              {visibleOrders.length}
            </HeaderChip>
          )}
          <HeaderChip icon={addition ? Loka.Receipt : pickup ? Loka.Bag : Loka.Table} className="max-w-[45%]">
            {addition ? t('ocAddBill', { bill }) : pickup ? (dineInOnly ? t('menuServiceDineIn') : t('menuPickupBadge')) : t('menuTableBadge', { n: tableNumber(menu.table_number) })}
          </HeaderChip>
        </>}
      >
        {!addition && !rentalTable && (
          <p className="mt-4 text-lg font-semibold tracking-tight">{t(pickup ? 'menuHeroPickup' : 'menuHeroTable')}</p>
        )}
      </PublicHeader>

      {/* Pencarian + kategori — menempel saat digulir. */}
      {showMenu && (
      <div className="sticky top-0 z-10 -mt-5">
        <div className="max-w-2xl mx-auto px-4">
          <div className="bg-white rounded-2xl shadow-lg shadow-black/5 ring-1 ring-gray-200/70 p-1.5">
            <div className="relative">
              <Loka.Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('menuSearchPlaceholder')}
                aria-label={t('menuSearchPlaceholder')}
                type="search"
                className="w-full pl-9 pr-9 py-2 text-sm bg-gray-50 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
              {search && (
                <button onClick={() => setSearch('')} aria-label={t('actionClose')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500">
                  <Loka.X size={14} />
                </button>
              )}
            </div>
            {categories.length > 1 && (
              <LayoutGroup id="public-cat">
              <div className="flex gap-1.5 overflow-x-auto pt-1.5 [scrollbar-width:none]">
                {[{ key: 'all', label: t('menuAllCategories') }, ...categories.map((c) => ({ key: c.id ?? c.name, label: titleCase(c.name) }))].map((c) => {
                  const active = activeCat === c.key
                  return (
                    <m.button
                      key={c.key}
                      onClick={() => setActiveCat(c.key)}
                      whileTap={{ scale: 0.94 }}
                      className={`relative shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${active ? 'text-white' : 'bg-gray-50 text-gray-600 ring-1 ring-gray-200/80 active:bg-gray-100'}`}
                    >
                      {/* Pil biru brand meluncur dari kategori lama ke yang baru. */}
                      {active && <m.span layoutId="public-cat-pill" className="absolute inset-0 rounded-full bg-blue-600" transition={springSnappy} />}
                      <span className="relative z-10">{c.label}</span>
                    </m.button>
                  )
                })}
              </div>
              </LayoutGroup>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Menu */}
      <div className="max-w-2xl mx-auto px-4 pt-3 space-y-5">
        {rentalTable && menu.rental && (
          <RentalCard
            token={token}
            tableNumber={menu.table_number}
            initial={menu.rental}
            renderPay={(orderId) => <PickupPay orderId={orderId} />}
            onDraft={onRentalDraft}
            openPayFor={rentalPayOrder}
          />
        )}
        {rentalTable && (
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className={`w-full rounded-2xl py-3 font-semibold flex items-center justify-center gap-1.5 ${menuOpen
              ? 'bg-white text-gray-600 ring-1 ring-gray-200 active:bg-gray-50'
              : 'bg-white text-blue-700 ring-1 ring-blue-200 active:bg-blue-50'}`}
          >
            {menuOpen ? <><Loka.X size={16} /> {t('rentalHideMenu')}</> : <><Loka.Plus size={16} /> {t('rentalAddOrder')}</>}
          </button>
        )}
        {showMenu && (<>
        {categories.length === 0 && (
          <p className="text-center text-sm text-gray-500 py-16">{t('menuEmpty')}</p>
        )}
        {!addition && !q && activeCat === 'all' && (menu.promo_banners?.length ?? 0) > 0 && (
          <PromoBanners urls={menu.promo_banners ?? []} />
        )}
        {perks && perks.count > 0 && !q && <MemberPerksCard perks={perks} />}
        {categories.length > 0 && sections.length === 0 && (
          <div className="text-center py-16">
            <Loka.Search size={32} className="mx-auto text-gray-300 mb-2" />
            <p className="text-sm text-gray-500">{t('menuNoMatch')}</p>
          </div>
        )}
        {sections.map((cat) => {
          const CatGlyph = productGlyph(cat.name)
          return (
          <section key={cat.id ?? cat.name}>
            <div className="flex items-center gap-2 mb-2 px-1">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <CatGlyph size={16} />
              </span>
              <h2 className="flex-1 text-sm font-semibold text-gray-900">{titleCase(cat.name)}</h2>
              <span className="text-xs text-gray-500">{t('menuItemsCount', { n: cat.products.length })}</span>
            </div>
            <div className="space-y-2">
              {cat.products.map((p, i) => {
                const qty = qtyByProduct[p.id] ?? 0
                const left = limits.get(stockKey({ item_type: 'PRODUCT', reference_id: p.id }))
                const soldOut = p.sold_out || left === 0
                const Glyph = productGlyph(cat.name, p.name)
                const needsChoice = p.has_variant || (p.attributes && p.attributes.length > 0)
                return (
                  <Rise key={p.id} index={i} className="bg-white rounded-2xl ring-1 ring-gray-200/70 p-2.5 flex gap-3" data-product-card>
                    {/* Redup di isi kartu, bukan di kartunya: animasi Rise memegang opacity kartu. */}
                    <m.button onClick={(e) => quickAdd(p, e.currentTarget)} whileTap={{ scale: 0.92 }} className={`shrink-0 ${soldOut ? 'opacity-50 grayscale' : ''}`} aria-label={p.name}>
                      {p.image ? (
                        <img data-thumb src={p.image} alt="" loading="lazy" className="w-16 h-16 rounded-xl object-cover bg-gray-100" />
                      ) : (
                        <div data-thumb className="w-16 h-16 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                          <Glyph size={32} />
                        </div>
                      )}
                    </m.button>
                    <div className="flex-1 min-w-0 flex flex-col">
                      <button onClick={(e) => quickAdd(p, e.currentTarget)} className={`text-left ${soldOut ? 'opacity-70' : ''}`}>
                        <p className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2">{p.name}</p>
                        {p.description && <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{p.description}</p>}
                        {!soldOut && left != null && left <= 10 && (
                          <p className="text-xs font-medium text-amber-700 mt-0.5">{t('menuStockLeft', { n: left })}</p>
                        )}
                      </button>
                      <div className="mt-auto pt-1 flex items-center justify-between gap-2">
                        <p className={`text-sm font-semibold text-gray-900 ${soldOut ? 'opacity-70' : ''}`}>
                          {p.price_from_extras ? t('menuPriceFromExtras') : formatCurrency(productPrice(p))}
                          {p.has_variant && <span className="text-xs text-gray-500 font-normal"> {t('menuPickVariant')}</span>}
                          {!p.has_variant && !p.price_from_extras && memberPriceBelow(p.member_price, productPrice(p)) != null && (
                            <span className="block text-xs font-medium text-blue-600">
                              {t('menuMemberPrice', { price: formatCurrency(p.member_price!) })}
                            </span>
                          )}
                          {!p.has_variant && p.price_tiers && p.price_tiers.length > 0 && (
                            <span className="block text-xs font-medium text-emerald-700">
                              {t('menuWholesaleFrom', { qty: p.price_tiers[0].min_qty, price: formatCurrency(p.price_tiers[0].price) })}
                            </span>
                          )}
                        </p>
                        {soldOut ? (
                          <span className="h-7 px-2.5 rounded-full bg-gray-100 text-gray-600 text-xs font-semibold flex items-center">
                            {t('menuSoldOut')}
                          </span>
                        ) : needsChoice ? (
                          <m.button onClick={(e) => quickAdd(p, e.currentTarget)} whileTap={{ scale: 0.92 }}
                            className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1 transition-colors ${qty > 0 ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 active:bg-blue-100'}`}>
                            {qty > 0 ? <><PopNumber value={qty} /> · {t('menuChoose')}</> : <><Loka.Plus size={14} /> {t('menuChoose')}</>}
                          </m.button>
                        ) : qty > 0 ? (
                          // Tombol "+" mengembang menjadi pengatur jumlah begitu barang pertama masuk.
                          <m.div
                            key="stepper"
                            initial={{ scale: 0.6, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={springSnappy}
                            className="flex items-center gap-1 bg-blue-600 text-white rounded-full p-0.5"
                          >
                            <m.button onClick={() => changeQty(`p:${p.id}`, -1)} whileTap={{ scale: 0.85 }} aria-label="-" className="w-7 h-7 rounded-full flex items-center justify-center active:bg-white/15"><Loka.Minus size={14} /></m.button>
                            <PopNumber value={qty} className="min-w-5 text-center text-sm font-semibold" />
                            <m.button onClick={(e) => quickAdd(p, e.currentTarget)} whileTap={{ scale: 0.85 }} aria-label="+" className="w-7 h-7 rounded-full flex items-center justify-center active:bg-white/15"><Loka.Plus size={14} /></m.button>
                          </m.div>
                        ) : (
                          <m.button
                            key="add"
                            onClick={(e) => quickAdd(p, e.currentTarget)}
                            aria-label="+"
                            initial={{ scale: 0.6, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            whileTap={{ scale: 0.85 }}
                            transition={springSnappy}
                            className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center active:bg-blue-100"
                          >
                            <Loka.Plus size={16} />
                          </m.button>
                        )}
                      </div>
                    </div>
                  </Rise>
                )
              })}
            </div>
          </section>
          )
        })}
        </>)}
        {!addition && <PoweredByLoka />}
      </div>

      {/* Bilah keranjang tampil untuk sewa meja saja maupun makanan/minuman. */}
      <AnimatePresence>
        {(totalQty > 0 || rentalInCart) && (
          <m.div
            key="cart-bar"
            className="fixed inset-x-0 bottom-0 z-20 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-gray-50 via-gray-50/90 to-transparent"
            initial={{ y: 96, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 96, opacity: 0, transition: { duration: 0.2 } }}
            transition={springSheet}
          >
            <m.button
              onClick={() => setCartOpen(true)}
              whileTap={{ scale: 0.97 }}
              className="w-full max-w-2xl mx-auto bg-blue-600 text-white rounded-2xl pl-3 pr-5 py-3 flex items-center gap-3 shadow-lg shadow-black/15"
            >
              <span ref={cartIconRef} className="relative w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <m.span ref={bumpScope} className="flex"><Loka.Cart size={20} accent="#fff" accentOpacity={0.3} /></m.span>
                <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-white text-blue-700 text-xs font-semibold flex items-center justify-center shadow">
                  <PopNumber value={totalQty + (rentalInCart ? 1 : 0)} />
                </span>
              </span>
              <span className="flex-1 text-left font-semibold">{t('menuViewOrder')}</span>
              {/* Sewa per jam baru diketahui biayanya saat sesi selesai (perkiraan 0):
                  jangan tampilkan "Rp 0" seolah pesanannya gratis. */}
              {totalPrice + (rentalInCart ? rentalDraft?.estimate ?? 0 : 0) > 0 && (
                <AnimatedCurrency value={totalPrice + (rentalInCart ? rentalDraft?.estimate ?? 0 : 0)} className="font-semibold tabular-nums" />
              )}
            </m.button>
          </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {customizing && (
          <CustomizeSheet
            key="customize"
            product={customizing}
            onClose={() => setCustomizing(null)}
            onAdd={(key, name, price, payload, source) => {
              if (!addLine(key, name, price, payload, customizing.id)) return false
              fly(source, { image: customizing.image, label: initials(customizing.name) })
              return true
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {cartOpen && (
        <CartSheet
          key="cart"
          additionBill={addition ? bill : undefined}
          lines={lines}
          totalQty={totalQty}
          totalPrice={totalPrice}
          isMember={isMember}
          memberSaving={memberSaving}
          pickup={pickup}
          pickupAvailable={pickupAvailable}
          dineInOnly={dineInOnly}
          prepayDineIn={!!menu.prepay_dine_in && !payAtCounter}
          charges={pickup && effectiveService === 'pickup' ? menu.takeaway_charges : menu.charges}
          serviceType={effectiveService}
          onServiceType={setServiceType}
          counterOffered={pickup && !!menu.pay_at_counter}
          counterAllowed={counterAllowed}
          counterMax={counterMax}
          counterOverLimit={counterOverLimit}
          qrisDineIn={qrisDineIn}
          depositPay={pickup ? menu.deposit_pay : null}
          dineInPay={effectiveDineInPay}
          onDineInPay={setDineInPay}
          customerName={customerName}
          customerPhone={customerPhone}
          notes={notes}
          submitting={orderMut.isPending || rentalStartMut.isPending}
          onName={setCustomerName}
          onPhone={setCustomerPhone}
          memberHint={!!perks && perks.count > 0}
          memberStatus={memberStatus}
          onRetryMember={() => void refetchMember()}
          onNotes={setNotes}
          onChangeQty={changeQty}
          onClose={() => setCartOpen(false)}
          onSubmit={submitOrder}
          rental={rentalInCart ? rentalDraft : null}
          onRemoveRental={() => setRentalDropped(true)}
          rentalPay={rentalPayChoice}
          onRentalPay={setRentalPay}
          rentalSkipped={rentalSkipped && lines.length > 0}
          onRestoreRental={() => setRentalDropped(false)}
        />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {historyOpen && (
          <MyOrdersSheet key="history" orders={visibleOrders} onOpen={openSavedOrder} onClose={() => setHistoryOpen(false)} />
        )}
      </AnimatePresence>
      {flyLayer}
    </div>
    </MotionConfig>
    </LazyMotion>
  )
}

// ─── Pesanan saya (riwayat di HP pembeli) ────────────────────────────────────

function MyOrdersSheet({ orders, onOpen, onClose }: {
  orders: SavedPublicOrder[]
  onOpen: (o: SavedPublicOrder) => void
  onClose: () => void
}) {
  // Status diambil ulang dari server — yang tersimpan di HP hanya penunjuknya.
  const statuses = useQueries({
    queries: orders.map((o) => ({
      queryKey: ['public-order', o.id],
      queryFn: () => getPublicOrderStatus(o.id),
      retry: false,
      staleTime: 30_000,
    })),
  })

  return (
    <Sheet title={t('menuMyOrders')} onClose={onClose}>
      <div className="space-y-2.5">
        {orders.map((o, i) => {
          const q = statuses[i]
          const order = q?.data?.data?.data
          const code = order?.queue_number || order?.bill_number
          const badge = historyBadge(order, !!q?.isError)
          const total = order?.final_price ?? o.total
          const items = o.items ?? []
          return (
            <button
              key={o.id}
              onClick={() => onOpen(o)}
              className="w-full text-left bg-white ring-1 ring-gray-200/80 active:bg-gray-50 rounded-2xl px-4 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-semibold text-gray-900 tracking-wide truncate">
                    {code ?? (q?.isLoading ? '…' : t('menuOrderNumber'))}
                  </p>
                  <p className="text-xs text-gray-500 truncate mt-0.5">
                    {o.tableNumber ? t('menuTableAt', { n: o.tableNumber.toUpperCase(), outlet: o.outletName }) : o.outletName}
                    {' · '}
                    {new Date(o.createdAt).toLocaleString(activeMoney().intlLocale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <span className={`shrink-0 text-xs font-semibold rounded-full px-2.5 py-1 ${badgeClasses[badge.tone]}`}>
                  {badge.label}
                </span>
              </div>
              {items.length > 0 && (
                <p className="text-sm text-gray-700 mt-2 line-clamp-2">
                  {items.slice(0, 3).map((it) => titleCase(it)).join(', ')}
                  {items.length > 3 && <span className="text-gray-500"> {t('menuHistoryMore', { n: items.length - 3 })}</span>}
                </p>
              )}
              <div className="flex items-center justify-between mt-2 pt-2 border-t border-dashed border-gray-200">
                <span className="text-sm font-semibold text-gray-900 tabular-nums">{total ? formatCurrency(total) : ''}</span>
                <Loka.ChevronRight size={16} className="text-gray-300" />
              </div>
            </button>
          )
        })}
      </div>
      <p className="text-xs text-gray-500 text-center mt-4">{t('menuMyOrdersHint')}</p>
    </Sheet>
  )
}

type BadgeTone = 'neutral' | 'warning' | 'success' | 'danger' | 'info'
const badgeClasses: Record<BadgeTone, string> = {
  neutral: 'bg-gray-100 text-gray-600',
  warning: 'bg-amber-50 text-amber-700',
  success: 'bg-emerald-50 text-emerald-700',
  danger: 'bg-red-50 text-red-700',
  info: 'bg-blue-50 text-blue-700',
}

/**
 * Label status di "Pesanan saya" — dibaca dengan aturan yang sama dengan
 * layar status pesanan (OrderPlaced). Pesanan yang dibatalkan SETELAH diterima
 * berarti digabung kasir ke tagihan, bukan dibatalkan.
 */
function historyBadge(order: PublicOrderResult | undefined, failed: boolean): { label: string; tone: BadgeTone } {
  if (!order) return failed ? { label: t('menuHistoryUnknown'), tone: 'neutral' } : { label: '…', tone: 'neutral' }
  const accepted = !!order.fulfillment_status && order.fulfillment_status !== 'pending'
  if (order.payment_status === 'canceled') {
    if (order.canceled_reason === NO_SHOW_REASON) return { label: t('menuHistoryNoShow'), tone: 'danger' }
    if (order.canceled_reason === PICKUP_EXPIRED_REASON || order.canceled_reason === COUNTER_UNCONFIRMED_REASON) {
      return { label: t('menuHistoryExpired'), tone: 'neutral' }
    }
    return accepted ? { label: t('menuHistoryMerged'), tone: 'success' } : { label: t('menuHistoryRejected'), tone: 'danger' }
  }
  if (order.fulfillment_status === 'served') return { label: t('menuHistoryServed'), tone: 'success' }
  if (order.fulfillment_status === 'ready') return { label: t('menuHistoryReady'), tone: 'success' }
  if (order.payment_status === 'paid') return { label: t('menuHistoryPaid'), tone: 'success' }
  if (order.requires_prepayment && !order.payment_claimed_at) return { label: t('menuHistoryAwaitPay'), tone: 'warning' }
  if (!accepted) return { label: t('menuHistoryWaiting'), tone: 'warning' }
  return { label: t('menuHistoryInProgress'), tone: 'info' }
}

// ─── Customize sheet (variants + add-ons) ────────────────────────────────────

function CustomizeSheet({
  product, onClose, onAdd,
}: {
  product: Product
  onClose: () => void
  /** `source` = tombol tambah; titik awal bayangan yang terbang ke keranjang. */
  /** false = tidak masuk keranjang (stok tidak cukup); lembarnya tetap terbuka. */
  onAdd: (key: string, name: string, price: LinePrice, payload: SelfOrderItem, source?: Element | null) => boolean
}) {
  const addButtonRef = useRef<HTMLButtonElement>(null)
  // Varian habis ikut tampil (berlabel Habis, tidak bisa dipilih).
  const variants = (product.variants ?? []).filter((v) => v.is_active && (v.is_available || v.sold_out))
  const sections = useMemo(() => addonSections(product), [product])
  const addons = sections.flatMap((s) => s.addons)
  const [variantId, setVariantId] = useState<string>(variants.find((v) => !v.sold_out)?.id ?? '')
  // Grup wajib sengaja tidak dipilihkan: pembeli yang memutuskan levelnya.
  const [selectedAddons, setSelectedAddons] = useState<Set<string>>(() => new Set())
  // Menyala setelah "Tambahkan" ditekan dengan grup wajib kosong: grupnya
  // diberi bingkai merah dan lembar digulir ke sana.
  const [flagMissing, setFlagMissing] = useState(false)
  const [sectionEls] = useState(() => new Map<string, HTMLElement>())

  const variant = variants.find((v) => v.id === variantId)
  const base = product.has_variant && variant ? variantPrice(variant) : productPrice(product)
  const addonPrice = addons.filter((a) => selectedAddons.has(a.id)).reduce((s, a) => s + a.price, 0)
  const unitPrice = base + addonPrice
  const needsVariant = product.has_variant && variants.length > 0

  const handleAdd = () => {
    if (needsVariant && !variant) { toast.error(t('menuPickVariantFirst')); return }
    const missing = missingRequiredGroup(sections, selectedAddons)
    if (missing) {
      setFlagMissing(true)
      sectionEls.get(missing.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      toast.error(t('menuPickGroupFirst', { group: missing.name }))
      return
    }
    if (product.price_from_extras && addonPrice <= 0) { toast.error(t('menuPickExtrasFirst')); return }
    const chosenAddons = addons.filter((a) => selectedAddons.has(a.id))
    const key = `${variant ? `v:${variant.id}` : `p:${product.id}`}|${chosenAddons.map((a) => a.id).sort().join(',')}`
    const name = variant ? `${product.name} (${variant.name})` : product.name
    const added = onAdd(key, name, {
      unitPrice, basePrice: base, tiers: variant ? variant.price_tiers : product.price_tiers,
      memberPrice: memberPriceBelow(variant ? variant.member_price : product.member_price, base),
    }, {
      item_type: variant ? 'VARIANT' : 'PRODUCT',
      reference_id: variant ? variant.id : product.id,
      quantity: 1,
      attributes: chosenAddons.map((a) => ({ product_attribute_id: a.id, additional_price: a.price })),
    }, addButtonRef.current)
    if (!added) return
    toast.success(t('menuItemAdded', { name }))
    onClose()
  }

  return (
    <Sheet
      onClose={onClose}
      title={product.name}
      footer={
        <m.button ref={addButtonRef} onClick={handleAdd} whileTap={{ scale: 0.97 }} className="w-full bg-blue-600 text-white font-semibold rounded-2xl py-3.5 active:bg-blue-700">
          {t('menuAddPrice', { price: formatCurrency(unitPrice) })}
        </m.button>
      }
    >
      {product.image && (
        <div className="w-full max-w-[260px] mx-auto aspect-square rounded-2xl overflow-hidden mb-4 bg-gray-100">
          <img src={product.image} alt="" className="w-full h-full object-cover" />
        </div>
      )}
      {product.description && <p className="text-sm text-gray-500 mb-4">{product.description}</p>}
      {needsVariant && (
        <OptionGroup title={t('menuVariant')}>
          {variants.map((v) => (
            <OptionRow
              key={v.id}
              selected={variantId === v.id}
              round
              label={v.name}
              price={v.sold_out ? t('menuSoldOut') : formatCurrency(variantPrice(v))}
              hint={!v.sold_out && memberPriceBelow(v.member_price, variantPrice(v)) != null ? t('menuMemberPrice', { price: formatCurrency(v.member_price!) }) : undefined}
              disabled={v.sold_out}
              onClick={() => setVariantId(v.id)}
            />
          ))}
        </OptionGroup>
      )}
      {sections.length > 0 && (
        <AddonPicker
          sections={sections}
          selected={selectedAddons}
          onToggle={(section, id) => setSelectedAddons((prev) => toggleAddon(prev, section, id))}
          flagMissing={flagMissing}
          registerSection={(key, el) => { if (el) sectionEls.set(key, el); else sectionEls.delete(key) }}
        />
      )}
    </Sheet>
  )
}

/** Ajakan menjadi member: keuntungannya dihitung dari harga member di menu. */
function MemberPerksCard({ perks }: { perks: MemberPerks }) {
  return (
    <div className="rounded-2xl bg-blue-50 ring-1 ring-blue-100 p-3 flex gap-3">
      <Loka.BadgePercent size={20} className="shrink-0 text-blue-600 mt-0.5" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-blue-800">{t('menuMemberPerksTitle')}</p>
        <p className="mt-0.5 text-xs text-blue-700">
          {t('menuMemberPerksBody', { count: perks.count, saving: formatCurrency(perks.maxSaving) })}
        </p>
        <p className="mt-1 text-xs text-blue-700">{t('menuMemberPerksJoin')}</p>
      </div>
    </div>
  )
}

function OptionGroup({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <p className="text-xs font-semibold text-gray-500">{title}</p>
        {hint && <p className="text-xs text-gray-500">{hint}</p>}
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

function OptionRow({ selected, label, price, hint, onClick, round = false, disabled = false }: {
  selected: boolean
  label: string
  price: string
  /** Keterangan kecil di bawah harga, mis. harga member. */
  hint?: string
  onClick: () => void
  round?: boolean
  /** Pilihan habis: tampil redup dan tidak bisa dipilih. */
  disabled?: boolean
}) {
  return (
    <m.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${disabled ? 'border-gray-200 opacity-50 cursor-not-allowed' : selected ? 'border-blue-600 bg-blue-50/60' : 'border-gray-200 active:bg-gray-50'}`}
    >
      <span className={`w-5 h-5 shrink-0 flex items-center justify-center border-2 transition-colors ${round ? 'rounded-full' : 'rounded-md'} ${selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300'}`}>
        <AnimatePresence initial={false}>
          {selected && (
            <m.span key="check" className="flex" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, opacity: 0 }} transition={springSnappy}>
              <Loka.Check size={12} strokeWidth={3} />
            </m.span>
          )}
        </AnimatePresence>
      </span>
      <span className="flex-1 text-sm font-medium text-gray-900">{label}</span>
      <span className="text-right">
        <span className="block text-sm font-semibold text-gray-700">{price}</span>
        {hint && <span className="block text-xs font-medium text-blue-600">{hint}</span>}
      </span>
    </m.button>
  )
}

// ─── Cart sheet ──────────────────────────────────────────────────────────────

type MemberCheckStatus = 'idle' | 'no-item' | 'checking' | 'verified' | 'not-found' | 'error'

function CartSheet({
  lines, totalQty, totalPrice, isMember, memberSaving, pickup, pickupAvailable, dineInOnly, prepayDineIn, serviceType, onServiceType,
  counterOffered, counterAllowed, counterMax, counterOverLimit, qrisDineIn, dineInPay, onDineInPay, customerName, customerPhone, notes, submitting,
  additionBill, memberHint, memberStatus, onRetryMember, onName, onPhone, onNotes, onChangeQty, onClose, onSubmit, rental, onRemoveRental,
  rentalPay, onRentalPay, rentalSkipped, onRestoreRental, charges, depositPay,
}: {
  /** Paket sewa yang ikut dikirim (meja belum berjalan), atau null. */
  rental?: RentalDraft | null
  onRemoveRental?: () => void
  /** Cara bayar sewa; null = belum dipilih (wajib bila bisa bayar di depan). */
  rentalPay?: 'now' | 'deposit' | 'cashier' | null
  onRentalPay?: (v: 'now' | 'deposit' | 'cashier') => void
  /** Sewa dihapus dari keranjang padahal meja belum menyala. */
  rentalSkipped?: boolean
  /** Pajak & biaya layanan yang ditambahkan ke nota — disebut di bawah total. */
  charges?: PublicMenuCharges | null
  onRestoreRental?: () => void
  additionBill?: string
  /** Menu punya harga member: ingatkan member mengisi nomor HP terdaftar. */
  memberHint: boolean
  /** Keadaan pengecekan status member dari nomor HP di keranjang. */
  memberStatus: MemberCheckStatus
  onRetryMember: () => void
  lines: CartLine[]
  totalQty: number
  totalPrice: number
  /** Nomor HP pembeli dikenali server sebagai member. */
  isMember: boolean
  /** Selisih total harga biasa dan total harga member. */
  memberSaving: number
  pickup: boolean
  pickupAvailable: boolean
  /** Dari QR Cek Pesanan: makan di tempat saja, tanpa pilihan bawa pulang. */
  dineInOnly: boolean
  /** Makan di tempat juga wajib dibayar QRIS saat dipesan. */
  prepayDineIn: boolean
  serviceType: 'pickup' | 'dine_in'
  onServiceType: (v: 'pickup' | 'dine_in') => void
  /** Outlet menawarkan bayar di tempat untuk makan di tempat. */
  counterOffered: boolean
  /** Bayar di tempat bisa dipilih untuk keranjang ini (batas nominal). */
  counterAllowed: boolean
  counterMax: number
  counterOverLimit: boolean
  /** QRIS di depan tersedia untuk makan di tempat. */
  qrisDineIn: boolean
  depositPay?: PublicDepositPay | null
  dineInPay: DineInPay
  onDineInPay: (v: DineInPay) => void
  customerName: string
  customerPhone: string
  notes: string
  submitting: boolean
  onName: (v: string) => void
  onPhone: (v: string) => void
  onNotes: (v: string) => void
  onChangeQty: (key: string, delta: number) => void
  onClose: () => void
  onSubmit: (balanceCode?: string) => void
}) {
  const [balanceCode, setBalanceCode] = useState('')
  const depositChosen = !!rental && rentalPay === 'deposit'
  const depositOverLimit = depositChosen && !!rental.depositPay?.max_per_tx && (rental.estimate ?? 0) > rental.depositPay.max_per_tx
  const orderDepositChosen = pickup && serviceType === 'dine_in' && dineInPay === 'deposit' && !!depositPay
  const orderDepositOverLimit = orderDepositChosen && depositPay.max_per_tx > 0 && totalPrice > depositPay.max_per_tx
  const counterChosen = counterOffered && serviceType === 'dine_in' && dineInPay === 'counter'
  // Total di keranjang adalah harga menu; pajak & biaya layanan ditambahkan
  // nota. Disebut terang supaya angka QRIS/nota tidak terasa "naik sendiri".
  const chargeParts = [
    charges && charges.tax_rate > 0 ? t('menuChargesTax', { rate: formatQuantity(charges.tax_rate) }) : null,
    charges && charges.service_fee > 0
      ? charges.service_fee_fixed
        ? t('menuChargesServiceFixed', { amount: formatCurrency(charges.service_fee) })
        : t('menuChargesServicePct', { rate: formatQuantity(charges.service_fee) })
      : null,
  ].filter(Boolean)
  const chargesNote = chargeParts.length > 0 ? t('menuChargesNote', { list: chargeParts.join(' & ') }) : null
  const payNote = additionBill ? t('ocAddHint') : orderDepositChosen
    ? t('menuDepositAfterConfirmNote')
    : depositChosen
    ? t(lines.length > 0 ? 'rentalCartDepositFooter' : 'rentalCartDepositNote')
    : rental && rentalPay === 'now' && !prepayDineIn
    ? t(lines.length > 0 ? 'rentalCartPayNowFooter' : 'rentalCartPayNowNote')
    : counterChosen
    ? t('menuCounterOrderNote')
    : pickup && serviceType === 'pickup'
      ? t('menuServicePickupNote')
      : prepayDineIn ? t('menuQrisOrderNote') : t('menuPayAtCounter')
  const inputCls = 'w-full px-3.5 py-3 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white'

  return (
    <Sheet
      onClose={onClose}
      title={t('menuYourOrder')}
      footer={
        <>
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-gray-500">{t(chargesNote ? 'menuSubtotalLabel' : 'menuSubtotalItems', { n: totalQty + (rental ? 1 : 0) })}</span>
            <AnimatedCurrency value={totalPrice + (rental?.estimate ?? 0)} className="text-lg font-semibold text-gray-900 tabular-nums" />
          </div>
          {chargesNote && (
            <p className="-mt-2 mb-3 flex items-start gap-1.5 text-xs leading-snug text-gray-500">
              <Loka.Info size={14} accentOpacity={0} className="shrink-0 mt-px text-gray-500" />
              {chargesNote}
            </p>
          )}
          {isMember && memberSaving > 0 && (
            <p className="-mt-2 mb-3 text-xs font-medium text-blue-700 text-right">
              {t('menuMemberSaving', { amount: formatCurrency(memberSaving) })}
            </p>
          )}
          <m.button
            onClick={() => { onSubmit(depositChosen || orderDepositChosen ? balanceCode : undefined); setBalanceCode('') }}
            disabled={submitting || (lines.length === 0 && !rental) || (!!rental && !rentalPay) || (orderDepositChosen && (balanceCode.length !== 6 || orderDepositOverLimit)) || (depositChosen && (balanceCode.length !== 6 || depositOverLimit))}
            whileTap={{ scale: 0.97 }}
            className="w-full bg-blue-600 text-white font-semibold rounded-2xl py-3.5 disabled:opacity-60 active:bg-blue-700"
          >
            {submitting ? t('menuSendingOrder') : t(additionBill ? 'ocAddSend' : 'menuSendOrder')}
          </m.button>
          <p className="text-xs text-gray-500 text-center mt-2">{payNote}</p>
        </>
      }
    >
      {/* Sewa meja di baris paling atas: pembeli melihat mejanya ikut dimulai
          saat menekan Kirim Pesanan, dan bisa membatalkannya di sini. */}
      {rental && (
        <div className="mb-4 flex items-center gap-3 rounded-xl bg-blue-50 ring-1 ring-blue-200 px-3 py-2.5">
          <div className="w-9 h-9 rounded-lg bg-white text-blue-600 flex items-center justify-center shrink-0">
            <Loka.Gamepad size={18} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-900 truncate">{rental.title}</p>
            <p className="text-xs text-gray-600 truncate">{rental.rate}</p>
            <p className="text-xs font-medium text-blue-700">{t(rentalPay === 'now' || rentalPay === 'deposit' ? 'rentalCartPaidStartHint' : 'rentalInCartHint')}</p>
          </div>
          {rental.estimate != null && (
            <span className="text-sm font-semibold text-gray-900 tabular-nums">{formatCurrency(rental.estimate)}</span>
          )}
          <button
            type="button"
            onClick={onRemoveRental}
            aria-label={t('rentalRemoveFromCart')}
            className="w-7 h-7 rounded-full bg-white ring-1 ring-gray-200 flex items-center justify-center text-gray-500 active:bg-gray-50"
          >
            <Loka.X size={14} />
          </button>
        </div>
      )}
      {/* Cara bayar sewa — dipilih sendiri oleh pembeli, tepat di bawah
          mejanya, sebelum ia bisa mengirim pesanan. */}
      {rental && (
        <div className="mb-5" data-testid="rental-pay">
          <p className={`text-xs font-semibold mb-2 ${rentalPay ? 'text-gray-500' : 'text-blue-700'}`}>
            {t('rentalCartPayTitle')}
          </p>
          <div className="grid gap-2">
            {([
              ...(rental.depositPay ? [{ key: 'deposit' as const, label: t('rentalMemberBalance'), note: t('rentalCartDepositNote') }] : []),
              ...(rental.prepayAvailable ? [{ key: 'now' as const, label: 'QRIS', note: t('rentalCartPayNowNote') }] : []),
              { key: 'cashier' as const, label: t('rentalAskCashier'), note: t('rentalCartCashierNote') },
            ] as const).map((opt) => (
              <m.button
                key={opt.key}
                type="button"
                aria-pressed={rentalPay === opt.key}
                onClick={() => { setBalanceCode(''); onRentalPay?.(opt.key) }}
                disabled={submitting}
                whileTap={{ scale: 0.97 }}
                className={`rounded-2xl border-2 px-3 py-3 text-left transition-colors ${rentalPay === opt.key ? 'border-blue-600 bg-blue-50/60' : rentalPay ? 'border-gray-200' : 'border-blue-200'}`}
              >
                <p className={`text-sm font-semibold ${rentalPay === opt.key ? 'text-blue-700' : 'text-gray-900'}`}>{opt.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{opt.note}</p>
              </m.button>
            ))}
          </div>
          {!rentalPay && <p className="text-xs font-medium text-blue-700 mt-2">{t('rentalChoosePay')}</p>}
        </div>
      )}
      {depositChosen && rental.depositPay && (
        <div className="mb-5 space-y-2">
          <p className="text-xs text-gray-600">{t('depositPayIntro')}</p>
          <input aria-label={t('bqCode')} placeholder={t('bqCode')} value={balanceCode}
            onChange={(e) => setBalanceCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric" autoComplete="one-time-code" maxLength={6} disabled={submitting}
            className={inputCls} />
          {depositOverLimit && <p role="alert" className="text-xs text-amber-700">{t('depositPayOverLimit', { max: formatCurrency(rental.depositPay.max_per_tx) })}</p>}
          {rental.depositPay.min_remaining > 0 && <p className="text-xs text-gray-500">{t('depositPayMinHint', { min: formatCurrency(rental.depositPay.min_remaining) })}</p>}
          <p className="text-xs text-gray-500">{t('bqForgot')}</p>
        </div>
      )}
      {rentalSkipped && (
        <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-xl bg-amber-50 ring-1 ring-amber-200 px-3 py-2.5">
          <Loka.Gamepad size={18} className="shrink-0 mt-0.5 text-amber-700" />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-amber-900">{t('rentalSkippedWarning')}</p>
            <button type="button" onClick={onRestoreRental} className="mt-1 text-sm font-semibold text-blue-700 active:opacity-70">
              {t('rentalAddBack')}
            </button>
          </div>
        </div>
      )}
      {/* Baris yang dihapus memudar di tempatnya; baris di bawahnya naik mengisi. */}
      <m.div layout className="relative divide-y divide-gray-100 mb-5">
        <AnimatePresence initial={false} mode="popLayout">
          {lines.map((l) => (
            <m.div
              key={l.key}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: -24, transition: { duration: 0.18 } }}
              transition={springSnappy}
              className="flex items-center gap-3 py-3 first:pt-0 bg-white"
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 line-clamp-2">{l.name}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {lineUsesMemberPrice(l, isMember) && (
                    <span className="mr-1 text-gray-500 line-through tabular-nums">{formatCurrency(lineTotal(l))}</span>
                  )}
                  <AnimatedCurrency value={lineTotal(l, isMember)} className="tabular-nums" />
                  {lineUsesMemberPrice(l, isMember)
                    ? <span className="ml-1 text-blue-600 font-medium">· {t('menuMemberApplied')}</span>
                    : lineUnitPrice(l) < l.unitPrice && <span className="ml-1 text-emerald-700 font-medium">· {t('menuWholesaleApplied')}</span>}
                </p>
              </div>
              <div className="flex items-center gap-1 bg-gray-100 rounded-full p-0.5">
                <m.button onClick={() => onChangeQty(l.key, -1)} whileTap={{ scale: 0.85 }} aria-label="-" className="w-7 h-7 rounded-full bg-white shadow-sm flex items-center justify-center"><Loka.Minus size={14} /></m.button>
                <PopNumber value={l.qty} className="min-w-6 text-center text-sm font-semibold" />
                <m.button onClick={() => onChangeQty(l.key, 1)} whileTap={{ scale: 0.85 }} aria-label="+" className="w-7 h-7 rounded-full bg-white shadow-sm flex items-center justify-center"><Loka.Plus size={14} /></m.button>
              </div>
            </m.div>
          ))}
        </AnimatePresence>
      </m.div>

      {pickup && dineInOnly && (
        <div className="mb-5 rounded-xl bg-blue-50 p-3">
          <p className="text-sm font-semibold text-blue-800">{t('menuServiceDineIn')}</p>
          <p className="mt-1 text-xs text-blue-700">{t('menuDineInOnlyNote')}</p>
        </div>
      )}

      {pickup && !dineInOnly && (
        <div className="mb-5">
          <p className="text-xs font-semibold text-gray-500 mb-2">{t('menuSectionService')}</p>
          <div className="grid grid-cols-2 gap-2">
            {([
              { key: 'pickup', label: t('menuServicePickup'), note: t('menuServicePickupNote'), disabled: !pickupAvailable },
              // Keterangan makan di tempat mengikuti cara bayarnya di outlet ini.
              { key: 'dine_in', label: t('menuServiceDineIn'), note: counterOffered ? (qrisDineIn ? t('menuServiceDineInChooseNote') : t('menuServiceDineInNote')) : prepayDineIn ? t('menuServicePickupNote') : t('menuServiceDineInNote'), disabled: false },
            ] as const).map((opt) => (
              <m.button
                key={opt.key}
                type="button"
                disabled={opt.disabled}
                onClick={() => onServiceType(opt.key)}
                whileTap={opt.disabled ? undefined : { scale: 0.97 }}
                className={`rounded-2xl border-2 px-3 py-3 text-left transition-colors disabled:opacity-40 ${serviceType === opt.key ? 'border-blue-600 bg-blue-50/60' : 'border-gray-200'}`}
              >
                <p className={`text-sm font-semibold ${serviceType === opt.key ? 'text-blue-700' : 'text-gray-900'}`}>{opt.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{opt.note}</p>
              </m.button>
            ))}
          </div>
          {!pickupAvailable && <p className="text-xs text-gray-500 mt-2">{t('menuPickupNoQris')}</p>}
        </div>
      )}

      {pickup && serviceType === 'dine_in' && ((counterOffered && qrisDineIn) || depositPay) && (
        <div className="mb-5" data-testid="order-pay">
          <p className="text-xs font-semibold text-gray-500 mb-2">{t('menuSectionPayment')}</p>
          <div role="radiogroup" aria-label={t('menuSectionPayment')} className="grid gap-2">
            {([
              ...(depositPay ? [{ key: 'deposit' as const, label: t('rentalMemberBalance'), note: t('menuDepositAfterConfirmNote'), disabled: false }] : []),
              ...(qrisDineIn ? [{ key: 'qris' as const, label: t('menuPayQrisNow'), note: t('menuQrisOrderNote'), disabled: false }] : []),
              ...(counterOffered ? [{ key: 'counter' as const, label: t('menuPayAtCounterOption'), note: t('menuCounterOrderNote'), disabled: !counterAllowed }] : []),
            ]).map((opt) => (
              <m.button
                key={opt.key}
                type="button"
                role="radio"
                aria-checked={dineInPay === opt.key}
                disabled={opt.disabled}
                onClick={() => { setBalanceCode(''); onDineInPay(opt.key) }}
                whileTap={opt.disabled ? undefined : { scale: 0.97 }}
                className={`rounded-2xl border-2 px-3 py-3 text-left transition-colors disabled:opacity-40 ${dineInPay === opt.key ? 'border-blue-600 bg-blue-50/60' : 'border-gray-200'}`}
              >
                <p className={`text-sm font-semibold ${dineInPay === opt.key ? 'text-blue-700' : 'text-gray-900'}`}>{opt.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{opt.note}</p>
              </m.button>
            ))}
          </div>
          {orderDepositChosen && depositPay && (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-gray-600">{t('menuDepositAuthorizeHint')}</p>
              <input aria-label={t('bqCode')} placeholder={t('bqCode')} value={balanceCode}
                onChange={(e) => setBalanceCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric" autoComplete="one-time-code" maxLength={6} disabled={submitting}
                className={inputCls} />
              {orderDepositOverLimit && <p role="alert" className="text-xs text-amber-700">{t('depositPayOverLimit', { max: formatCurrency(depositPay.max_per_tx) })}</p>}
              {depositPay.min_remaining > 0 && <p className="text-xs text-gray-500">{t('depositPayMinHint', { min: formatCurrency(depositPay.min_remaining) })}</p>}
              <p className="text-xs text-gray-500">{t('bqForgot')}</p>
            </div>
          )}
          {counterOverLimit && qrisDineIn && <p className="text-xs text-gray-500 mt-2">{t(depositPay ? 'menuCounterOverLimitWithBalance' : 'menuCounterOverLimit', { max: formatCurrency(counterMax) })}</p>}
        </div>
      )}
      {counterOffered && serviceType === 'dine_in' && !qrisDineIn && counterOverLimit && (
        <p className="text-xs text-red-600 mb-5">{t('menuCounterOverLimitNoQris', { max: formatCurrency(counterMax) })}</p>
      )}

      {additionBill ? <div className="mb-5 rounded-xl bg-blue-50 p-3"><p className="text-sm font-semibold text-blue-800">{t('ocAddBill', { bill: additionBill })}</p><p className="mt-1 text-xs text-blue-700">{t('ocAddHint')}</p></div> : (
      <div className="mb-5">
        <p className="text-xs font-semibold text-gray-500 mb-2">{t('menuSectionContact')}</p>
        <div className="space-y-2">
          <input
            value={customerName}
            onChange={(e) => onName(e.target.value)}
            placeholder={t('menuCustomerName')}
            aria-label={t('menuCustomerName')}
            maxLength={60}
            autoComplete="name"
            className={inputCls}
          />
          <input
            value={customerPhone}
            onChange={(e) => onPhone(e.target.value)}
            placeholder={t('menuCustomerPhone')}
            aria-label={t('menuCustomerPhone')}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={20}
            className={inputCls}
          />
          {memberHint && (
            memberStatus === 'verified' ? (
              <p className="text-xs font-medium text-emerald-700">{t('menuMemberVerified')}</p>
            ) : memberStatus === 'checking' ? (
              <p className="text-xs text-gray-500">{t('menuMemberChecking')}</p>
            ) : memberStatus === 'not-found' ? (
              <p className="text-xs text-amber-700">{t('menuMemberNotFound')}</p>
            ) : memberStatus === 'error' ? (
              <p className="text-xs text-amber-700">
                {t('menuMemberCheckFailed')}{' '}
                <button type="button" onClick={onRetryMember} className="font-semibold underline text-blue-700">
                  {t('menuMemberRetry')}
                </button>
              </p>
            ) : memberStatus === 'no-item' ? (
              <p className="text-xs text-gray-500">{t('menuMemberCartNoPrice')}</p>
            ) : (
              <p className="text-xs text-blue-700">{t('menuMemberPhoneHint')}</p>
            )
          )}
        </div>
      </div>

      )}

      <div className="mb-1">
        <p className="text-xs font-semibold text-gray-500 mb-2">{t('menuSectionNote')}</p>
        <textarea
          aria-label={t('menuSectionNote')}
          value={notes}
          onChange={(e) => onNotes(e.target.value)}
          placeholder={t('menuNoteExample')}
          rows={2}
          className={`${inputCls} resize-none`}
        />
      </div>
    </Sheet>
  )
}

// ─── Order placed confirmation ───────────────────────────────────────────────

/**
 * Layar setelah pesanan terkirim: bayar (bila wajib di depan), menunggu kasir,
 * lalu mengikuti pesanan sampai siap atau diantar.
 *
 * Pemantauan berhenti di keadaan akhir — batal, atau selesai diantar/diambil.
 */
function OrderPlaced({ menu, orderId, pickup, placedPickup = false, placedPrepay = false, placedAutoDeposit = false }: {
  menu: PublicMenu | undefined
  orderId: string
  pickup: boolean
  placedPickup?: boolean
  placedPrepay?: boolean
  placedAutoDeposit?: boolean
}) {
  // Pembeli memilih bayar pakai Saldo Member alih-alih QRIS / kasir.
  const [depositMode, setDepositMode] = useState(false)

  const { data } = useQuery({
    queryKey: ['public-order', orderId],
    queryFn: () => getPublicOrderStatus(orderId),
    refetchInterval: (q) => {
      const o = q.state.data?.data?.data
      if (o?.payment_status === 'canceled') return false
      if (o?.payment_status === 'paid') {
        // Lunas belum berarti selesai: pembeli masih mengikuti pesanannya
        // (diterima → disiapkan → siap → diantar). Berhenti saat sudah diantar.
        const pickupOrder = o.order_type?.code === 'TKA'
        const done = o.fulfillment_status === 'served' || (pickupOrder && o.fulfillment_status === 'ready')
        if (done) return false
        // Tanpa dapur tidak ada lagi yang memajukan status setelah diterima.
        if (!menu?.has_kitchen && o.fulfillment_status && o.fulfillment_status !== 'pending') return false
      }
      return 5000
    },
    retry: false,
  })
  const order = data?.data?.data
  const autoDeposit = order ? !!order.deposit_on_confirmation : placedAutoDeposit
  const paid = order?.payment_status === 'paid'
  // Nota yang dibatalkan SETELAH diterima berarti digabung kasir ke tagihan
  // meja/pesanan yang sedang berjalan — bukan ditolak. Penolakan selalu
  // terjadi selagi pesanan masih menunggu.
  const closed = order?.payment_status === 'canceled'
  // Tidak datang bisa ditandai setelah pesanan diterima — periksa sebelum
  // "digabung", yang juga berarti batal setelah diterima.
  const noShow = closed && order?.canceled_reason === NO_SHOW_REASON
  const unconfirmed = closed && order?.canceled_reason === COUNTER_UNCONFIRMED_REASON
  const merged = closed && !noShow && !!order?.fulfillment_status && order.fulfillment_status !== 'pending'
  const expired = closed && order?.canceled_reason === PICKUP_EXPIRED_REASON
  const rejected = closed && !merged && !expired && !noShow && !unconfirmed
  const isPickupOrder = placedPickup || order?.order_type?.code === 'TKA'
  // Wajib dibayar sebelum sampai ke kasir: bawa pulang, atau makan di tempat
  // saat outlet menyalakan "bayar di depan" (QR meja maupun pesan online).
  const mustPayFirst = isPickupOrder || (order ? !!order.requires_prepayment : placedPrepay)
  const ready = order?.fulfillment_status === 'ready' || order?.fulfillment_status === 'served'
  const served = order?.fulfillment_status === 'served'
  // Langkah "Siap"/"Diantar" hanya digerakkan dapur (KDS). Tanpa dapur
  // langkahnya disembunyikan — kecuali kasir sempat memajukannya manual.
  const hasKitchen = !!menu?.has_kitchen
  const orderCode = order?.queue_number || order?.bill_number
  const confirmed = !!order?.fulfillment_status && order.fulfillment_status !== 'pending'
  const claimed = !!order?.payment_claimed_at
  const where = menu
    ? pickup
      ? t('menuPickupAt', { outlet: menu.outlet_name })
      : t('menuTableAt', { n: tableNumber(menu.table_number), outlet: menu.outlet_name })
    : ''
  const again = (
    <button onClick={() => window.location.assign(window.location.pathname)} className="w-full rounded-2xl py-3 text-sm font-semibold text-blue-700 bg-blue-50 active:bg-blue-100">
      {t('menuOrderAgain')}
    </button>
  )

  if (noShow) {
    return (
      <StatusShell tone="danger" icon={<Loka.XCircle size={40} />} title={t('menuOrderNoShow')} subtitle={where}>
        {again}
      </StatusShell>
    )
  }
  if (unconfirmed) {
    return (
      <StatusShell tone="warning" icon={<Loka.Clock size={40} />} title={t('menuOrderUnconfirmed')} subtitle={where}>
        {again}
      </StatusShell>
    )
  }

  if (merged) {
    return (
      <StatusShell tone="success" icon={<Loka.CheckCircle size={40} />} title={t('menuOrderMerged')} subtitle={where}>
        {again}
      </StatusShell>
    )
  }
  if (expired) {
    return (
      <StatusShell tone="warning" icon={<Loka.Clock size={40} />} title={t('menuPickupExpired')} subtitle={where}>
        {again}
      </StatusShell>
    )
  }

  // Wajib bayar di depan dan belum dibayar: tampilkan QRIS-nya dulu — atau
  // Saldo Member bila outlet membukanya.
  if (mustPayFirst && !paid && !claimed && !closed) {
    if (depositMode && menu?.deposit_pay) {
      return (
        <StatusShell tone="neutral" icon={<Loka.Wallet size={40} />} title={t('depositPayButton')} subtitle={where}>
          {/* final_price di sini masih memuat selisih nominal unik QRIS yang
              baru dibuka; server mengembalikannya sebelum memotong saldo.
              Jangan tampilkan/cek batas dengan angka itu — Rp8.000 tampil
              Rp8.046 dan tagihan pas di batas per transaksi tertolak. */}
          <OrderDepositPay orderId={orderId} info={menu.deposit_pay} amount={undefined} onCancel={() => setDepositMode(false)} />
        </StatusShell>
      )
    }
    return (
      <PickupPay orderId={orderId} orderCode={orderCode}
        onUseDeposit={menu?.deposit_pay ? () => setDepositMode(true) : undefined} />
    )
  }

  if (rejected) {
    return (
      <StatusShell tone="danger" icon={<Loka.XCircle size={40} />} title={t('menuOrderRejected')} subtitle={where}>
        {again}
      </StatusShell>
    )
  }

  // Garis kemajuan pesanan. Langkah "Dibayar" hanya muncul bila sudah lunas
  // atau memang wajib dibayar di depan — pesanan bayar-nanti tidak menunggu itu.
  const steps: { label: string; done: boolean }[] = [
    { label: t('menuStepOrdered'), done: true },
    ...(mustPayFirst || paid ? [{ label: t('menuStepPaid'), done: paid }] : []),
    { label: t('menuStepAccepted'), done: confirmed },
    ...(hasKitchen || ready ? [{ label: t('menuStepReady'), done: ready }] : []),
    ...(!isPickupOrder && (hasKitchen || served) ? [{ label: t('menuStepServed'), done: served }] : []),
  ]

  const status: { tone: Tone; text: string } = claimed && !paid
    ? { tone: 'warning', text: t('menuPaymentChecking') }
    : !confirmed
      ? { tone: 'warning', text: paid ? t('menuPaidAwaitAccept') : t('menuAwaitingCashier') }
      : isPickupOrder
        ? { tone: 'success', text: ready ? t('menuOrderReady') : hasKitchen ? t('menuOrderConfirmed') : t('menuPickupPreparing') }
        : served
          ? { tone: 'success', text: t('menuServedEnjoy') }
          : ready
            ? { tone: 'success', text: t('menuReadyToTable') }
            : paid || !hasKitchen
              ? { tone: 'success', text: t('menuPreparingToTable') }
              : { tone: 'success', text: t('menuOrderConfirmed') }

  return (
    <StatusShell
      tone={status.tone}
      icon={status.tone === 'warning' ? <Loka.Clock size={40} /> : <Loka.CheckCircle size={40} />}
      title={paid ? t('menuThanksPaid') : t('menuOrderSent')}
      subtitle={where}
    >
      {orderCode && (
        <div className="bg-white rounded-2xl ring-1 ring-gray-200/70 py-3 px-4 text-center">
          <p className="text-xs text-gray-500">{isPickupOrder ? t('menuPickupShowCode') : t('menuOrderNumber')}</p>
          <p className="text-2xl font-semibold text-gray-900 tracking-wide mt-0.5">{orderCode}</p>
          {order?.final_price ? <p className="text-xs text-gray-500 mt-0.5">{formatCurrency(order.final_price)}{paid ? ` · ${t('menuPaidShort')}` : ''}</p> : null}
        </div>
      )}

      <Stepper steps={steps} />

      <div className={`flex items-start gap-2 text-sm rounded-2xl py-3 px-4 ${toneClasses[status.tone]}`}>
        {status.tone === 'warning' ? <Loka.Clock size={16} className="mt-0.5 shrink-0" /> : <Loka.CheckCircle size={16} className="mt-0.5 shrink-0" />}
        <span className="text-left">{status.text}</span>
      </div>

      {/* Bayar di belakang: cara bayarnya sudah diputuskan saat memesan —
          dibayar di kasir, tanpa tawaran QRIS dari HP sesudahnya. */}
      {!isPickupOrder && confirmed && !paid && !claimed && !depositMode && !autoDeposit && (
        <p className="text-sm text-gray-500 text-center">{t('menuPayAtCashier')}</p>
      )}
      {/* Saldo Member: setelah kasir menerima pesanannya — pesanan yang sudah
          lunas tidak bisa lagi ditolak. */}
      {!isPickupOrder && confirmed && !paid && !claimed && !closed && !autoDeposit && menu?.deposit_pay && (depositMode ? (
        <OrderDepositPay orderId={orderId} info={menu.deposit_pay} amount={order?.final_price} onCancel={() => setDepositMode(false)} />
      ) : (
        <button onClick={() => setDepositMode(true)}
          className="w-full rounded-2xl py-3 text-sm font-semibold bg-emerald-600 text-white active:bg-emerald-700 flex items-center justify-center gap-2">
          <Loka.Wallet size={16} /> {t('depositPayButton')}
        </button>
      ))}
      {(depositMode || autoDeposit) && !confirmed && !paid && !claimed && !closed && menu?.deposit_pay && (
        <p className="text-sm text-emerald-700 text-center">{t('menuDepositAfterConfirmNote')}</p>
      )}

      {isPickupOrder && <p className="text-xs text-gray-500 text-center">{t('menuPickupReadyHint')}</p>}
      {paid && !isPickupOrder && <p className="text-xs text-gray-500 text-center">{t('menuOrderMoreHint')}</p>}
      {again}
    </StatusShell>
  )
}

/** Lunasi pesanan memakai Saldo Member (nomor HP + kode cek saldo). */
function OrderDepositPay({ orderId, info, amount, onCancel }: {
  orderId: string
  info: PublicDepositPay
  amount?: number
  onCancel: () => void
}) {
  const queryClient = useQueryClient()
  const [phone, setPhone] = useState(() => loadContact().phone)
  const [error, setError] = useState<string | null>(null)
  const pay = useMutation({
    mutationFn: async (code: string) => (await payOrderWithDeposit(orderId, { phone: phone.trim(), code })).data.data,
    onSuccess: () => {
      saveContact({ name: loadContact().name, phone: phone.trim() })
      toast.success(t('depositPayPaid'))
      queryClient.invalidateQueries({ queryKey: ['public-order', orderId] })
    },
    onError: (err) => setError(publicErrorText(err, 'depositPayFailed')),
  })
  return (
    <DepositPayForm
      info={info}
      amount={amount}
      phone={phone}
      onPhoneChange={setPhone}
      pending={pay.isPending}
      error={error}
      onSubmit={(code) => { setError(null); pay.mutate(code) }}
      onCancel={onCancel}
    />
  )
}

/**
 * Pembayaran QRIS: tampil langsung untuk pesanan yang wajib dibayar di depan,
 * atau saat pembeli makan di tempat memilih bayar dari HP.
 *
 * Mode "auto": QR bernominal, lunas sendiri begitu dana masuk — halaman
 * induknya memantau status dan berpindah saat lunas. Mode "manual": QRIS toko
 * yang dicek kasir; pembeli menekan "Saya sudah bayar". Tombol itu tetap ada
 * di mode auto sebagai jalan keluar bila pelunasan otomatis terlambat.
 */
export function PickupPay({ orderId, orderCode, onBack, onUseDeposit }: {
  orderId: string
  orderCode?: string | null
  /** Makan di tempat: kembali ke status dan bayar di kasir saja. */
  onBack?: () => void
  /** Outlet membuka Saldo Member: beralih ke bayar pakai saldo. */
  onUseDeposit?: () => void
}) {
  const [qr, setQr] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  // Tagihan dimuat lewat useQuery, BUKAN useMutation yang dipanggil di
  // useEffect. Di StrictMode (mode pengembangan) komponen dipasang dua kali,
  // dan mutation yang dimulai sebelum pemasangan ulang kehilangan
  // pengamatnya: tagihannya jadi di server, tetapi hasilnya tidak pernah sampai
  // ke layar — spinner berputar selamanya. Server memakai ulang tagihan yang
  // masih menunggu, jadi memuat ulang tidak menambah selisih nominal unik.
  const billQuery = useQuery({
    queryKey: ['pickup-pay', orderId],
    queryFn: () => payPickupOrder(orderId),
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const bill: PickupPayment | null = billQuery.data?.data?.data ?? null
  const claimMut = useMutation({
    mutationFn: () => claimPickupPayment(orderId),
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  useEffect(() => {
    if (!bill?.qris_payload) return
    QRCode.toDataURL(bill.qris_payload, { width: 512, margin: 2, errorCorrectionLevel: 'M' })
      .then(setQr)
      .catch(() => setQr(null))
  }, [bill?.qris_payload])

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  if (!bill) {
    return billQuery.isError ? (
      <StatusShell tone="warning" icon={<Loka.Clock size={40} />} title={getErrorMessage(billQuery.error)}>
        {onUseDeposit && (
          <button onClick={onUseDeposit} className="w-full rounded-2xl py-3 text-sm font-semibold bg-emerald-600 text-white flex items-center justify-center gap-2">
            <Loka.Wallet size={16} /> {t('depositPayButton')}
          </button>
        )}
        {onBack && (
          <button onClick={onBack} className="w-full rounded-2xl py-3 text-sm font-semibold text-gray-600 bg-gray-100">
            {t('menuPayAtCashierInstead')}
          </button>
        )}
      </StatusShell>
    ) : <PublicLoading />
  }

  const left = Math.max(0, Math.floor((new Date(bill.expires_at).getTime() - now) / 1000))
  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  const claimed = claimMut.isSuccess
  const urgent = left <= 60

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="relative overflow-hidden bg-blue-600 text-white text-center pt-8 pb-16 px-6">
        <Loka.Qr size={168} strokeWidth={1.5} accent="#fff" accentOpacity={0.08}
          className="pointer-events-none absolute -right-8 -top-6 text-white/10 rotate-[-12deg]" />
        {orderCode && <p className="relative text-xs text-white/70 mb-1">#{orderCode}</p>}
        <p className="relative text-sm text-white/80">{t('menuPayAmount')}</p>
        <p className="relative text-3xl font-semibold mt-1 tracking-tight">{formatCurrency(bill.amount)}</p>
      </div>
      <div className="max-w-sm mx-auto px-4 -mt-12 pb-8">
        <div className="bg-white rounded-3xl shadow-xl ring-1 ring-gray-200/70 p-5 text-center">
          <p className="text-xs font-semibold tracking-widest text-gray-900">QRIS</p>
          <div className="mt-3">
            {qr ? (
              <img src={qr} alt="QRIS" className="w-full max-w-[250px] mx-auto rounded-xl" />
            ) : bill.qris_image_url ? (
              <img src={bill.qris_image_url} alt="QRIS" className="w-full max-w-[250px] mx-auto rounded-xl" />
            ) : (
              <div className="w-full max-w-[250px] mx-auto aspect-square rounded-xl bg-gray-50 flex items-center justify-center">
                <Spinner />
              </div>
            )}
          </div>
          <p className="text-sm text-gray-600 mt-4">
            {qr ? t('menuPayHint') : t('menuPayTypeAmount', { amount: formatCurrency(bill.amount) })}
          </p>
          <div className={`inline-flex items-center gap-1.5 text-xs font-semibold rounded-full py-1.5 px-3 mt-3 ${urgent ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}>
            <Loka.Clock size={12} />
            {t('menuPayWithin', { time: mmss })}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {claimed ? (
            <div className="flex items-center justify-center gap-2 text-sm text-amber-700 bg-amber-50 rounded-2xl py-3 px-4">
              <Loka.Clock size={16} /> {t('menuPaymentChecking')}
            </div>
          ) : (
            <button
              onClick={() => claimMut.mutate()}
              disabled={claimMut.isPending || left === 0}
              className={`w-full rounded-2xl py-3.5 font-semibold disabled:opacity-60 ${bill.mode === 'manual' ? 'bg-blue-600 text-white active:bg-blue-700' : 'bg-white text-blue-700 ring-1 ring-gray-200'}`}
            >
              {claimMut.isPending ? '...' : t('menuIHavePaid')}
            </button>
          )}
          {onUseDeposit && !claimed && (
            <button onClick={onUseDeposit}
              className="w-full rounded-2xl py-3.5 font-semibold bg-white text-emerald-700 ring-1 ring-emerald-200 active:bg-emerald-50 flex items-center justify-center gap-2">
              <Loka.Wallet size={16} /> {t('depositPayButton')}
            </button>
          )}
          {onBack && !claimed && (
            <button onClick={onBack} className="w-full py-2 text-sm font-semibold text-gray-500">
              {t('menuPayAtCashierInstead')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Shared UI ───────────────────────────────────────────────────────────────

type Tone = 'success' | 'warning' | 'danger' | 'neutral'

const toneClasses: Record<Tone, string> = {
  success: 'bg-green-50 text-green-700',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-red-50 text-red-700',
  neutral: 'bg-gray-100 text-gray-600',
}

// Tile ikon status: bidang lembut + cincin halo, ikon Loka beraksen di dalamnya.
const toneIcon: Record<Tone, string> = {
  success: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  warning: 'bg-amber-50 text-amber-600 ring-amber-100',
  danger: 'bg-red-50 text-red-600 ring-red-100',
  neutral: 'bg-blue-50 text-blue-600 ring-blue-100',
}

/** Kerangka layar status: ikon berwarna, judul, keterangan, lalu isi. */
function StatusShell({ tone, icon, title, subtitle, children }: {
  tone: Tone
  icon: React.ReactNode
  title: string
  subtitle?: string
  children?: React.ReactNode
}) {
  const ready = useMotionReady()
  return (
    <LazyMotion features={loadMotionFeatures} strict>
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5">
      <m.div className="w-full max-w-sm" initial={ready ? { opacity: 0, y: 16 } : false} animate={{ opacity: 1, y: 0 }} transition={springSheet}>
        <div className="text-center mb-5">
          {/* Ikon status mengembang masuk; warnanya berganti halus saat status berubah. */}
          <PopIn className={`w-20 h-20 rounded-3xl ring-1 mx-auto flex items-center justify-center transition-colors duration-300 ${toneIcon[tone]}`}>
            <AnimatePresence mode="wait" initial={false}>
              <m.span key={tone} className="flex" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={springSnappy}>
                {icon}
              </m.span>
            </AnimatePresence>
          </PopIn>
          <h1 className="text-xl font-semibold text-gray-900 mt-4 leading-snug">{title}</h1>
          {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
        </div>
        <div className="space-y-3">{children}</div>
        <PoweredByLoka />
      </m.div>
    </div>
    </MotionConfig>
    </LazyMotion>
  )
}

/** Garis kemajuan pesanan: langkah selesai berwarna, yang sedang berjalan menyala. */
function Stepper({ steps }: { steps: { label: string; done: boolean }[] }) {
  const current = steps.findIndex((s) => !s.done)
  return (
    <div className="bg-white rounded-2xl ring-1 ring-gray-200/70 px-3 py-4">
      <div className="flex items-start">
        {steps.map((s, i) => {
          const active = i === current
          return (
            <div key={s.label} className="flex-1 flex flex-col items-center relative">
              {i > 0 && (
                <span className="absolute top-3 right-1/2 w-full h-0.5 -z-0 bg-gray-200 overflow-hidden">
                  {/* Garis penghubung terisi dari kiri saat langkah tercapai. */}
                  <m.span
                    className="block h-full w-full origin-left bg-blue-600"
                    initial={false}
                    animate={{ scaleX: s.done || active ? 1 : 0 }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                  />
                </span>
              )}
              <m.span
                initial={false}
                animate={s.done ? { scale: [1, 1.25, 1] } : { scale: 1 }}
                transition={{ duration: 0.35 }}
                className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold transition-colors duration-300 ${s.done ? 'bg-blue-600 text-white' : active ? 'bg-white text-blue-600 ring-2 ring-blue-600' : 'bg-gray-100 text-gray-500'}`}
              >
                {s.done ? <Loka.Check size={14} strokeWidth={3} /> : i + 1}
                {active && (
                  // Langkah yang sedang berjalan berdenyut pelan.
                  <m.span
                    aria-hidden
                    className="absolute inset-0 rounded-full ring-2 ring-blue-400"
                    animate={{ scale: [1, 1.6], opacity: [0.6, 0] }}
                    transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
                  />
                )}
              </m.span>
              <span className={`text-[11px] mt-1.5 text-center leading-tight ${s.done || active ? 'text-gray-900 font-semibold' : 'text-gray-500'}`}>{s.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Kerangka menu selagi dimuat — bentuknya sama dengan menu aslinya. */
function MenuSkeleton() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-blue-600 h-20" />
      <div className="max-w-2xl mx-auto px-4 -mt-4 space-y-3 animate-pulse">
        <div className="h-24 bg-white rounded-2xl ring-1 ring-gray-200/70" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="bg-white rounded-2xl ring-1 ring-gray-200/70 p-2.5 flex gap-3">
            <div className="w-16 h-16 rounded-xl bg-gray-100" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-3.5 bg-gray-100 rounded w-3/4" />
              <div className="h-3 bg-gray-100 rounded w-1/2" />
              <div className="h-3.5 bg-gray-100 rounded w-1/4 mt-4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Sheet({ title, onClose, children, footer }: {
  title: string
  onClose: () => void
  children: React.ReactNode
  /** Bagian yang menempel di dasar lembar — tombol utama tetap terlihat. */
  footer?: React.ReactNode
}) {
  // Lembar bisa ditarik turun dari pegangan/judulnya untuk menutup; isi yang
  // bisa digulir tidak ikut menarik supaya tidak bentrok dengan gulirannya.
  const dragY = useMotionValue(0)
  const dragControls = useDragControls()
  // Latar gelap ikut memudar seiring lembar ditarik turun.
  const dragDim = useTransform(dragY, [0, 320], [1, 0.15])
  return (
    <m.div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" initial="hidden" animate="shown" exit="hidden">
      <m.div
        className="absolute inset-0"
        variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      >
        <m.div className="absolute inset-0 bg-black/40" style={{ opacity: dragDim }} />
      </m.div>
      {/* Lapisan luar: masuk/keluar meluncur. Lapisan dalam: ditarik tangan. */}
      <m.div
        className="relative w-full max-w-2xl flex min-h-0 max-h-[88dvh]"
        variants={{ hidden: { y: '100%' }, shown: { y: 0 } }}
        transition={springSheet}
      >
      <m.div
        className="w-full bg-white rounded-t-3xl min-h-0 flex flex-col shadow-2xl"
        style={{ y: dragY }}
        drag="y"
        dragListener={false}
        dragControls={dragControls}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.9 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120 || info.velocity.y > 700) onClose()
        }}
      >
        <div
          className="touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => dragControls.start(e)}
        >
          <div className="pt-2.5 pb-1 flex justify-center"><span className="w-10 h-1 rounded-full bg-gray-200" /></div>
          <div className="flex items-center justify-between px-5 pb-3">
            <h3 className="text-base font-semibold text-gray-900 line-clamp-1">{title}</h3>
            <m.button onClick={onClose} whileTap={{ scale: 0.9 }} aria-label={t('actionClose')} className="w-11 h-11 shrink-0 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center"><Loka.X size={16} /></m.button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer && (
          <div className="border-t border-gray-100 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>
        )}
      </m.div>
      </m.div>
    </m.div>
  )
}
