import { publicApi } from '@/lib/axios'
import type { ApiResponse, Product } from '@/types'

// ─── QR Scan-to-Order (public, no auth) ──────────────────────────────────────

export interface PublicMenuCategory {
  id: string | null
  name: string
  products: Product[]
}

export interface PublicMenu {
  business_name: string
  business_logo: string | null
  outlet_name: string
  outlet_id: string
  table_number: string
  /** "table" = QR meja, "pickup" = link pesan online (ambil sendiri). */
  mode?: 'table' | 'pickup' | 'addition'
  categories: PublicMenuCategory[]
  /** Gambar promo yang bergeser di bawah kepala menu (maks. 5). */
  promo_banners?: string[]
  /** Satu gambar promo yang muncul sekali saat menu dibuka. */
  promo_popup?: string | null
  /** Outlet siap menerima pembayaran QRIS langsung dari meja. */
  self_payment_enabled: boolean
  /** Mode pickup: "auto" | "manual"; kosong = bawa pulang tidak tersedia. */
  pickup_payment?: 'auto' | 'manual' | ''
  pickup_payment_minutes?: number
  /** Bayar QRIS dari HP untuk pesanan makan di tempat yang sudah diterima. */
  self_payment_mode?: 'auto' | 'manual' | ''
  /** Makan di tempat wajib dibayar QRIS saat dipesan (setiap pesanan). */
  prepay_dine_in?: boolean
  /** Pesan online: makan di tempat boleh dibayar di kasir. */
  pay_at_counter?: boolean
  /** Total di atas ini wajib QRIS (0/kosong = tanpa batas). */
  pay_at_counter_max?: number
  /** Outlet menjalankan dapur (KDS) — hanya dengan dapur status "siap" &
   * "diantar" bergerak sendiri. Rental PS/biliar selalu false. */
  has_kitchen?: boolean
  /** Hanya untuk meja rental (PS, biliar): sesi waktu & pesanannya. */
  rental?: PublicRental
  /** Outlet membuka bayar pakai saldo pelanggan dari HP; kosong = tidak. */
  deposit_pay?: PublicDepositPay | null
  /** Pajak & biaya layanan yang ditambahkan ke tagihan makan di tempat. */
  charges?: PublicMenuCharges | null
  /** Sama, untuk bawa pulang (hanya link pesan online). */
  takeaway_charges?: PublicMenuCharges | null
}

/** Tambahan di atas harga menu: pajak (%) dan biaya layanan (% atau Rp). */
export interface PublicMenuCharges {
  tax_rate: number
  service_fee: number
  service_fee_fixed?: boolean
}

/** Syarat bayar pakai saldo pelanggan dari QR. */
export interface PublicDepositPay {
  /** Tagihan di atas ini tidak bisa dibayar saldo (0 = tanpa batas). */
  max_per_tx: number
  /** Saldo yang harus tetap tersisa sesudah dibayar. */
  min_remaining: number
}

// ─── Meja rental ─────────────────────────────────────────────────────────────

export interface PublicRentalProduct {
  promo_name?: string
  id: string
  name: string
  image: string | null
  /** PAKET = bayar paket, timer mundur. METER = per jam, timer maju.
   * FLAT = harga tetap sampai batas jam, tanpa biaya lewat waktu. */
  mode: 'PAKET' | 'METER' | 'FLAT'
  /** Harga satu paket (PAKET/FLAT) atau tarif per jam (METER). */
  price: number
  /** Harga yang sama untuk pelanggan member — hanya bila lebih murah dari
   * price (promo yang lebih murah tetap berlaku untuk member). */
  member_price?: number | null
  package_minutes: number
  min_minutes: number
  max_packages: number
}

export interface PublicRentalOrderItem {
  name: string
  quantity: number
  total: number
  kitchen_status: string | null
}

export interface PublicRentalOrder {
  id: string
  /** pending = menunggu kasir; selain itu sudah diterima. */
  status: string
  created_at: string
  items: PublicRentalOrderItem[]
  total: number
}

export interface PublicRentalSession {
  id: string
  status: 'REQUESTED' | 'RUNNING' | 'STOPPED' | 'CANCELED'
  /** Sesi gratis (meja gratis hari ini): tampilkan "Gratis", bukan biaya. */
  is_free?: boolean
  /** Tarif sesi ini tarif member. Server lama tidak mengirimnya. */
  member_price?: boolean
  mode: 'PAKET' | 'METER' | 'FLAT'
  requested_at: string
  started_at: string | null
  ended_at: string | null
  planned_minutes: number
  /** PAKET berjalan: kapan paket habis. */
  ends_at: string | null
  elapsed_minutes: number
  remaining_minutes: number | null
  overtime_minutes: number
  /** Sesi sedang dijeda kasir sejak jam ini. Server lama tidak mengirimnya. */
  paused_at?: string | null
  /** Total jeda yang sudah selesai, detik. */
  paused_seconds?: number
  price_per_hour: number
  package_price: number
  round_minutes: number
  /** Ditagih per detik; round_minutes diabaikan. Server lama tidak mengirimnya. */
  per_second?: boolean
  min_minutes: number
  rental_amount: number
  /** Sewa yang sudah dibayar di muka lewat QRIS. */
  prepaid_amount: number
  /** Perpanjangan yang menunggu kasir (0 = tidak ada). */
  extend_request_minutes: number
  request_expires_at: string | null
  /** Alasan penolakan (CANCELED). */
  note: string | null
  orders: PublicRentalOrder[]
  orders_total: number
}

export interface PublicRentalPayment {
  /** Dibayar lewat payPickupOrder(order_id). */
  order_id: string
  /** START = memulai meja, EXTEND = memperpanjang. */
  kind: 'START' | 'EXTEND'
  packages: number
  minutes: number
  amount: number
  /** Pembeli sudah menekan "Saya sudah bayar"; menunggu dicek kasir. */
  claimed: boolean
  expires_at: string
}

export interface PublicRental {
  /** Meja punya jadwal dan jam ini di luar periodenya: sewa lewat QR ditolak. */
  closed?: boolean
  /** Meja ini gratis hari ini — sesi pertama tanpa bayar. */
  free_today?: boolean
  choices?: PublicRentalProduct[]
  product: PublicRentalProduct
  /** null = meja siap dipakai (kecuali pending_payment terisi). */
  session: PublicRentalSession | null
  /** Paket bisa dibayar QRIS dari HP. */
  prepay_available: boolean
  /** Paket bisa dibayar saldo pelanggan dari HP. */
  deposit_pay?: PublicDepositPay | null
  /** Pembayaran di muka meja ini yang belum lunas. */
  pending_payment: PublicRentalPayment | null
  /** Jam server, untuk mengoreksi selisih jam HP. */
  server_time: string
}

export interface SelfOrderItem {
  item_type: 'PRODUCT' | 'VARIANT' | 'BUNDLE'
  reference_id: string
  quantity: number
  attributes?: { product_attribute_id: string; additional_price: number }[]
}

export interface SelfOrderPayload {
  customer_name?: string | null
  /** Opsional di QR meja: menyambungkan pesanan ke pelanggan bernomor sama. */
  customer_phone?: string | null
  notes?: string | null
  items: SelfOrderItem[]
}

export interface PublicOrderResult {
  deposit_on_confirmation?: boolean
  transaction_id: string
  bill_number?: string
  queue_number?: string | null
  fulfillment_status?: string | null
  payment_status?: string
  final_price?: number
  order_type?: { code?: string } | null
  canceled_reason?: string | null
  payment_claimed_at?: string | null
  /** Wajib dibayar QRIS sebelum sampai ke kasir. */
  requires_prepayment?: boolean
}

/** Tagihan QRIS pesanan bawa pulang. */
export interface PickupPayment {
  mode: 'auto' | 'manual'
  amount: number
  qris_payload: string | null
  qris_image_url: string | null
  expires_at: string
}

/** Harus sama persis dengan PickupExpiredReason di server. */
export const PICKUP_EXPIRED_REASON = 'Kedaluwarsa — belum dibayar'
/** Harus sama persis dengan NoShowReason di server. */
export const NO_SHOW_REASON = 'Pembeli tidak datang'
/** Harus sama persis dengan CounterUnconfirmedReason di server. */
export const COUNTER_UNCONFIRMED_REASON = 'Kedaluwarsa — tidak dikonfirmasi kasir'

export const payPickupOrder = (orderId: string) =>
  publicApi.post<ApiResponse<PickupPayment>>(`/public/pickup/${orderId}/pay`)

export const claimPickupPayment = (orderId: string) =>
  publicApi.post<ApiResponse<PublicOrderResult>>(`/public/pickup/${orderId}/claim`)

export const getPublicMenu = (token: string) =>
  publicApi.get<ApiResponse<PublicMenu>>(`/public/menu/${token}`)

export const createPublicOrder = (token: string, payload: SelfOrderPayload) =>
  publicApi.post<ApiResponse<PublicOrderResult>>(`/public/order/${token}`, payload)

/** Pesan online (ambil sendiri, bayar di kasir): nama & WA wajib. */
export interface PickupOrderPayload {
  customer_name: string
  customer_phone: string
  service_type: 'pickup' | 'dine_in'
  /** Makan di tempat, dibayar di kasir (bila outlet mengizinkan). */
  pay_at_counter?: boolean
  pay_with?: 'deposit'
  balance_code?: string
  notes?: string | null
  items: SelfOrderItem[]
}

export const getStoreMenu = (token: string) =>
  publicApi.get<ApiResponse<PublicMenu>>(`/public/store/${token}/menu`)

export const createStoreOrder = (token: string, payload: PickupOrderPayload) =>
  publicApi.post<ApiResponse<PublicOrderResult>>(`/public/store/${token}/order`, payload)

/** Apakah nomor HP pembeli terdaftar sebagai member toko ini (QR meja / pesan online). */
export const checkTableMember = (token: string, phone: string) =>
  publicApi.post<ApiResponse<{ is_member: boolean }>>(`/public/menu/${token}/member`, { phone })
export const checkStoreMember = (token: string, phone: string) =>
  publicApi.post<ApiResponse<{ is_member: boolean }>>(`/public/store/${token}/member`, { phone })

export const getPublicOrderStatus = (orderId: string) =>
  publicApi.get<ApiResponse<PublicOrderResult>>(`/public/order/${orderId}`)

/** Tagihan QRIS untuk satu pesanan meja. Nominal sudah tertanam di payload. */
export interface PublicPaymentOrder {
  id: string
  amount: number
  status: string
  qris_payload: string | null
  expired_at: string
}

/**
 * Terbitkan tagihan QRIS untuk pesanan meja.
 *
 * Ditolak (409) selama kasir belum menerima pesanannya — halaman hanya
 * memanggil ini setelah status pesanan melewati "pending".
 */
export const payPublicOrder = (orderId: string) =>
  publicApi.post<ApiResponse<PublicPaymentOrder>>(`/public/pay/${orderId}`)

// ─── QR Cek Pesanan ──────────────────────────────────────────────────────────

export interface PublicCheckItem {
  name: string
  quantity: number
  /** quantity dalam gram. */
  is_weight_based: boolean
  total: number
}

/** Detail pesanan — hanya dari [lookupOrderCheck], setelah pembeli membuktikan
 *  ia tahu nomor nota/antrean atau nama lengkapnya. */
export interface PublicCheckOrder {
  can_add?: boolean
  /** Sisa tagihannya boleh dilunasi Saldo Member dari HP. */
  can_pay_deposit?: boolean
  bill_number: string
  queue_number: string | null
  /** Nama lengkap pemesan. */
  customer: string
  table_number: string | null
  created_at: string
  items: PublicCheckItem[]
  total: number
  paid: number
}

/** Baris daftar publik: tanpa nomor nota, antrean, maupun harga. */
export interface PublicCheckListOrder {
  /** Disamarkan server ("Od***"). */
  customer: string
  table_number: string | null
  created_at: string
  items: Omit<PublicCheckItem, 'total'>[]
}

export interface PublicOrderCheck {
  business_name: string
  business_logo: string | null
  outlet_name: string
  server_time: string
  orders: PublicCheckListOrder[]
  /** Link Pesan Online outlet untuk pesanan baru; null bila belum bisa dipakai. */
  new_order_url?: string | null
}

/** Pesanan berjalan outlet dari QR "Cek Pesanan" — tanpa autentikasi. */
export const getOrderCheck = (token: string) =>
  publicApi.get<ApiResponse<PublicOrderCheck>>(`/public/order-check/${token}`)

/** Status unit di papan QR "Unit Kosong". */
export type RentalBoardStatus = 'available' | 'in_use' | 'paused' | 'finishing' | 'pending' | 'reserved'

export interface PublicRentalBoardUnit {
  name: string
  product: string | null
  status: RentalBoardStatus
  /** Perkiraan selesai paket berdurasi (jeda sudah dihitung). */
  ends_at: string | null
  /** Mulai main, untuk tarif per jam yang tidak punya ends_at. */
  started_at: string | null
  /** Mode sesi yang sedang berjalan: PAKET, METER (main bebas/per jam), FLAT. */
  mode?: 'PAKET' | 'METER' | 'FLAT' | string
  /** Durasi paket yang sedang berjalan (menit). */
  planned_minutes?: number
  /** Pemesanan berikutnya hari ini — tanpa nama pemesan. */
  next_booking_at?: string | null
  /** Hanya bila booking online menyala: dipakai tombol "Booking". */
  id?: string
}

export interface PublicRentalBoard {
  business_name: string
  business_logo: string | null
  outlet_name: string
  server_time: string
  available: number
  units: PublicRentalBoardUnit[]
  /** Toko menerima booking unit online dari halaman ini. */
  booking_enabled?: boolean
}

/** Semua unit sewa outlet dari QR "Unit Kosong" — tanpa autentikasi. */
export const getRentalBoard = (token: string) =>
  publicApi.get<ApiResponse<PublicRentalBoard>>(`/public/rental-board/${token}`)

// ─── Booking unit online (QR Unit Kosong) ────────────────────────────────────

export type UnitRateMode = 'PAKET' | 'METER' | 'FLAT'

export interface PublicUnitBookingProduct {
  name: string
  /** PAKET: harga per paket · METER: tarif per jam · FLAT: harga tetap sampai batas jam. */
  mode: UnitRateMode
  price: number
  package_minutes: number
  /** Durasi (menit) yang boleh dipesan. */
  durations: number[]
}

export interface PublicUnitBusy {
  start_at: string
  end_at: string
  /** booked: dipesan orang lain · in_use: sedang dipakai (perkiraan). */
  kind: 'booked' | 'in_use'
}

export interface PublicUnitBookingUnit {
  id: string
  name: string
  /** null: unit belum bisa dipesan online (belum ada tarif). */
  product: PublicUnitBookingProduct | null
  busy: PublicUnitBusy[]
}

export interface PublicUnitBookingInfo {
  business_name: string
  business_logo: string | null
  outlet_name: string
  contact_phone: string
  timezone: string
  date: string
  today: string
  last_date: string
  server_time: string
  earliest_start: string
  slot_minutes: number
  /** QRIS toko siap: pemesan boleh membayar di muka. */
  pay_now: boolean
  units: PublicUnitBookingUnit[]
}

export interface PublicUnitBooking {
  manage_token: string
  manage_url: string
  board_url: string
  business_name: string
  business_logo: string | null
  outlet_name: string
  contact_phone: string
  timezone: string
  unit_name: string
  product_name: string
  mode: UnitRateMode | ''
  customer_name: string
  start_at: string
  end_at: string
  minutes: number
  status: 'BOOKED' | 'STARTED' | 'CANCELED' | 'NO_SHOW'
  estimate: number
  paid_amount: number
  /** Nota QRIS yang menunggu dibayar (dibayar lewat /public/pickup/:id/pay). */
  pay_order_id: string | null
  payment_claimed: boolean
  can_pay: boolean
  can_cancel: boolean
}

export interface PublicUnitBookingInput {
  table_id: string
  start_at: string
  minutes: number
  customer_name: string
  customer_phone: string
  note?: string
  pay_now: boolean
}

export const getUnitBookingInfo = (token: string, date: string) =>
  publicApi.get<ApiResponse<PublicUnitBookingInfo>>(`/public/rental-board/${token}/booking`, { params: date ? { date } : {} })

export const createUnitBooking = (token: string, input: PublicUnitBookingInput) =>
  publicApi.post<ApiResponse<PublicUnitBooking>>(`/public/rental-board/${token}/booking`, input)

export const getUnitBooking = (manageToken: string) =>
  publicApi.get<ApiResponse<PublicUnitBooking>>(`/public/unit-booking/${manageToken}`)

export const payUnitBooking = (manageToken: string) =>
  publicApi.post<ApiResponse<PublicUnitBooking>>(`/public/unit-booking/${manageToken}/pay`)

export const cancelUnitBooking = (manageToken: string) =>
  publicApi.post<ApiResponse<PublicUnitBooking>>(`/public/unit-booking/${manageToken}/cancel`)

/** Buka detail pesanan dengan nomor nota/antrean atau nama lengkap pemesan. */
export const lookupOrderCheck = (token: string, query: string) =>
  publicApi.post<ApiResponse<PublicOrderCheckLookup>>(`/public/order-check/${token}/lookup`, { query })

export interface PublicOrderCheckLookup {
  orders: PublicCheckOrder[]
  /** Syarat bayar Saldo Member; null bila outlet tidak membukanya. */
  deposit_pay?: PublicDepositPay | null
}

/** Lunasi sisa nota berjalan memakai Saldo Member (nomor HP + kode cek saldo). */
export const payOrderCheckWithDeposit = (token: string, bill: string, payload: { phone: string; code: string }) =>
  publicApi.post<ApiResponse<unknown>>(`/public/order-check/${encodeURIComponent(token)}/orders/${encodeURIComponent(bill)}/deposit`, payload)

/** Keadaan meja rental — dipanggil berkala selama halaman QR terbuka. */
export const getPublicRental = (token: string) =>
  publicApi.get<ApiResponse<PublicRental>>(`/public/rental/${token}`)

/** Mulai meja langsung untuk bayar nanti; QRIS/saldo mulai setelah pembayaran berhasil. */
/** Bayar pakai saldo pelanggan: nomor HP (customer_phone) + kode cek saldo. */
export interface RentalDepositPayload {
  pay_with?: 'deposit'
  balance_code?: string
}

export const startPublicRental = (token: string, payload: { product_id?: string; packages?: number; customer_name?: string | null; customer_phone?: string | null; prepay?: boolean } & RentalDepositPayload) =>
  publicApi.post<ApiResponse<PublicRental>>(`/public/rental/${token}/start`, payload)

/** Minta paket yang berjalan diperpanjang — bayar QRIS sekarang, atau lewat kasir. */
export const extendPublicRental = (token: string, payload: { packages?: number; prepay?: boolean; customer_phone?: string | null } & RentalDepositPayload) =>
  publicApi.post<ApiResponse<PublicRental>>(`/public/rental/${token}/extend`, payload)

/** Lunasi pesanan QR memakai saldo pelanggan (nomor HP + kode cek saldo). */
export const payOrderWithDeposit = (orderId: string, payload: { phone: string; code: string }) =>
  publicApi.post<ApiResponse<PublicOrderResult>>(`/public/pay/${orderId}/deposit`, payload)

export const getAdditionMenu = (token: string, bill: string) =>
 publicApi.get<ApiResponse<PublicMenu>>(`/public/order-check/${encodeURIComponent(token)}/orders/${encodeURIComponent(bill)}/menu`)
export const createOrderAddition = (token: string, bill: string, payload: Pick<SelfOrderPayload, 'items' | 'notes'>) =>
 publicApi.post<ApiResponse<PublicOrderResult>>(`/public/order-check/${encodeURIComponent(token)}/orders/${encodeURIComponent(bill)}/additions`, payload)

// ─── Booking online (lapangan / stylist) ─────────────────────────────────────

export interface PublicBookingCourt {
  id: string
  name: string
  sport: string
  hourly_rate: number
  /** Menit sejak tengah malam, jam dinding toko. */
  open_minute: number
  close_minute: number
  slot_minutes: number
}

export interface PublicBookingInfo {
  store_name: string
  outlet_name: string
  /** Nomor WhatsApp outlet (62…), kosong bila belum diisi pemilik. */
  contact_phone?: string
  /** YYYY-MM-DD */
  date: string
  /** Zona IANA toko, mis. "Asia/Jakarta". */
  timezone: string
  courts: PublicBookingCourt[]
  busy: { court_id: string; starts_at: string; ends_at: string }[]
}

export interface PublicBookingInput {
  court_id: string
  /** RFC3339 lengkap dengan zona. */
  starts_at: string
  ends_at: string
  customer_name: string
  customer_phone: string
  note?: string
}

export interface PublicBookingResult {
  booking_number: string
  court_name: string
  starts_at: string
  ends_at: string
  total_price: number
  /** Link kelola booking ini: lihat jadwal, hubungi toko, ubah jadwal. */
  manage_url?: string
}

export const getPublicBooking = (token: string, date: string) =>
  publicApi.get<ApiResponse<PublicBookingInfo>>(`/public/booking/${token}`, { params: { date } })

export const createPublicBooking = (token: string, input: PublicBookingInput) =>
  publicApi.post<ApiResponse<PublicBookingResult>>(`/public/booking/${token}`, input)

// ── Kelola booking oleh pelanggan ────────────────────────────────────────────

export interface PublicManagedBooking {
  booking_number: string
  customer_name: string
  court_id: string
  court_name: string
  starts_at: string
  ends_at: string
  total_price: number
  deposit_amount: number
  status: string
  customer_reschedules: number
}

export interface PublicBookingManage {
  booking: PublicManagedBooking
  store_name: string
  outlet_name: string
  contact_phone: string
  timezone: string
  /**
   * false disertai alasannya: reschedule_block (kalimat Indonesia dari server)
   * dan reschedule_block_code + params untuk diterjemahkan halaman.
   */
  can_reschedule: boolean
  reschedule_block: string
  reschedule_block_code?: string
  reschedule_block_params?: Record<string, string | number>
  /** Batal sendiri — hanya booking tanpa uang; alasannya berbentuk sama. */
  can_cancel?: boolean
  cancel_block?: string
  cancel_block_code?: string
  cancel_block_params?: Record<string, string | number>
  reschedule_min_hours: number
  reschedule_left: number
  /** Jadwal hari [date] — hanya terisi bila can_reschedule. */
  date?: string
  courts: PublicBookingCourt[]
  busy: { court_id: string; starts_at: string; ends_at: string }[]
}

export interface PublicRescheduleInput {
  court_id: string
  starts_at: string
  ends_at: string
  /** true: hanya hitung harga, tidak menyimpan. */
  preview?: boolean
}

export interface PublicRescheduleResult {
  total_price: number
  previous_total: number
  booking?: PublicManagedBooking
}

export const getBookingManage = (token: string, date: string) =>
  publicApi.get<ApiResponse<PublicBookingManage>>(`/public/booking-manage/${token}`, { params: { date } })

export const reschedulePublicBooking = (token: string, input: PublicRescheduleInput) =>
  publicApi.put<ApiResponse<PublicRescheduleResult>>(`/public/booking-manage/${token}`, input)

/** Pelanggan membatalkan booking-nya sendiri. */
export const cancelPublicBooking = (token: string) =>
  publicApi.post<ApiResponse<PublicManagedBooking>>(`/public/booking-manage/${token}/cancel`)

export interface PublicBalanceMovement {
  type: 'topup' | 'use' | string
  amount: number
  balance_after: number
  notes?: string | null
  created_at: string
}

/** Saldo berbentuk jumlah: sisa sesi paket, atau menit saldo waktu sewa. */
export interface PublicBalanceItem {
  name: string
  quantity: number
}

export interface PublicBalance {
  business_name: string
  customer_name: string
  is_member?: boolean
  points_balance: number
  deposit_balance: number
  movements: PublicBalanceMovement[]
  /** Bon yang belum dilunasi. */
  kasbon_outstanding?: number
  /** Nota pembentuk bon, terbaru dulu (paling banyak 20). */
  kasbon_bills?: PublicKasbonBill[]
  packages?: PublicBalanceItem[]
  time_balances?: PublicBalanceItem[]
}

export interface PublicKasbonBill {
  bill_number: string
  created_at: string
  total: number
  paid: number
  remaining: number
  items: { name: string; quantity: number; is_weight_based: boolean; total: number }[]
}

/** Saldo & poin pelanggan dari tautan yang dikirim kasir — tanpa autentikasi. */
export const getPublicBalance = (token: string) =>
  publicApi.get<ApiResponse<PublicBalance>>(`/public/saldo/${encodeURIComponent(token)}`)

/** QR cek saldo toko: nama toko sebelum pelanggan memasukkan datanya. */
export const getBalanceCheckStore = (token: string) =>
  publicApi.get<ApiResponse<{ business_name: string; has_members?: boolean }>>(`/public/cek-saldo/${encodeURIComponent(token)}`)

/** QR cek saldo toko: saldo pelanggan yang nomor HP + kodenya cocok. */
export const checkBalance = (token: string, input: { phone: string; code: string }) =>
  publicApi.post<ApiResponse<PublicBalance>>(`/public/cek-saldo/${encodeURIComponent(token)}`, input)

/**
 * QR cek saldo toko: nomor HP + kode yang sama membuka tautan kartu member gym.
 * `url` adalah alamat mutlak app member (https://member.lokakasir.id/m/<token>).
 */
export const openMemberFromBalanceCheck = (token: string, input: { phone: string; code: string }) =>
  publicApi.post<ApiResponse<{ token: string; url: string }>>(`/public/cek-saldo/${encodeURIComponent(token)}/member`, input)

/** Halaman penilaian dari QR struk. */
export interface PublicRatingInfo {
  business_name: string
  business_logo: string | null
  outlet_name: string
  bill_found: boolean
  bill_number: string
  already_rated: boolean
}

export interface PublicRatingPayload {
  bill: string
  rating: number
  comment: string
  name: string
  phone: string
  consent: boolean
}

export const getPublicRating = (token: string, bill?: string) =>
  publicApi.get<ApiResponse<PublicRatingInfo>>(`/public/rating/${encodeURIComponent(token)}`, {
    params: bill ? { n: bill } : undefined,
  })

export const submitPublicRating = (token: string, payload: PublicRatingPayload) =>
  publicApi.post<ApiResponse<{ ok: boolean }>>(`/public/rating/${encodeURIComponent(token)}`, payload)

// ─── Kartu member cetak (QR kartu → halaman ini, public, no auth) ──────────
export const getPublicMemberCard = (businessId: string, code: string) =>
  publicApi.get<ApiResponse<import('@/api/memberCards').PublicMemberCard>>(
    `/public/kartu/${encodeURIComponent(businessId)}/${encodeURIComponent(code)}`,
  )

/** Halaman Daftar & Info Harga (QR toko yang sama dengan cek saldo). */
export interface SignupPlan {
  id: string
  name: string
  price: number
  membership_days: number
  membership_visits: number
  description: string
  /** Gambar produk paket untuk katalog; null bila belum diisi. */
  image_url?: string | null
}
export interface SignupInfo {
  business_name: string
  vertical_code: string
  logo_url: string | null
  address: string
  phone: string
  /** WhatsApp admin (62…) untuk konfirmasi bayar; null → pakai [phone]. */
  contact_whatsapp?: string | null
  plans: SignupPlan[]
  prices: { name: string; price: number; category: string }[]
  /** Coach yang bisa dipilih orang tua; kosong = tanpa langkah coach. */
  coaches?: { id: string; name: string; photo_url?: string | null }[]
  /** Rekening transfer toko; null = rekening ditanyakan lewat WhatsApp. */
  transfer?: SignupBankAccount | null
  /** Ada outlet ber-QRIS untuk membayar paket online. */
  qris_available?: boolean
}
export interface SignupBankAccount {
  bank_name: string
  account_number: string
  account_holder: string
}
/** Paket yang dibayar lewat transfer bank; notanya dibuat saat "sudah transfer". */
export interface SignupTransfer {
  product_id: string
  plan_name: string
  amount: number
}
export interface SignupRenewal {
  order_id: string
  plan_name: string
  status: 'pending' | 'claimed' | 'paid' | 'expired' | 'canceled'
  amount: number
  mode?: 'auto' | 'manual'
  qris_payload?: string | null
  qris_image_url?: string | null
  expires_at: string
}
export interface SignupResult {
  member_url: string
  member_token: string
  /** Isi QR kartu absen cetak (kode kartu tetap, mis. "LKM:K7P2QXMA"). */
  card_qr?: string
  renewal?: SignupRenewal
  /** Paket dipilih tapi belum bisa dibayar online (mis. QRIS belum aktif). */
  payment_note?: string
  /** Paket dipilih dengan bayar transfer bank. */
  transfer?: SignupTransfer
}
export const getSignupInfo = (token: string) =>
  publicApi.get<ApiResponse<SignupInfo>>(`/public/daftar/${encodeURIComponent(token)}`)
export const submitSignup = (token: string, input: {
  name: string; phone: string; parent_name?: string; birth_date?: string; notes?: string; product_id?: string
  coach_id?: string; pay_with?: 'qris' | 'transfer'
}) => publicApi.post<ApiResponse<SignupResult>>(`/public/daftar/${encodeURIComponent(token)}`, input)
export const getSignupRenewal = (memberToken: string, orderId: string) =>
  publicApi.get<ApiResponse<SignupRenewal>>(`/public/member/${encodeURIComponent(memberToken)}/renew/${encodeURIComponent(orderId)}`)
export const claimSignupRenewal = (memberToken: string, orderId: string) =>
  publicApi.post<ApiResponse<SignupRenewal>>(`/public/member/${encodeURIComponent(memberToken)}/renew/${encodeURIComponent(orderId)}/claim`)
/** Orang tua menandai sudah transfer bank untuk paket [productId]; nota dibuat & menunggu dicek admin. */
export const claimSignupTransfer = (memberToken: string, productId: string) =>
  publicApi.post<ApiResponse<SignupRenewal>>(`/public/member/${encodeURIComponent(memberToken)}/renew-transfer`, { product_id: productId })
