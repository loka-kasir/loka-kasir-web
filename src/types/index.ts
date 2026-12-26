// ─── Base ──────────────────────────────────────────────────────────────────
export interface ApiResponse<T> {
  status: boolean
  message: string
  data: T
  /**
   * Terisi pada respons yang GAGAL. Sebagian endpoint — login di antaranya —
   * menjawab kegagalan dengan HTTP 200 dan `status: false`, sehingga axios
   * tidak melemparkannya sebagai error dan pemanggil harus memeriksanya
   * sendiri.
   */
  error?: { code?: string; field?: string; details?: string }
}

export interface PaginatedApiResponse<T> {
  status: boolean
  message: string
  data: T[]
  pagination: {
    page: number
    limit: number
    /** -1 pada halaman yang diminta dengan `cursor` (COUNT tidak dihitung ulang). */
    total: number
    order_by: string
    sort_by: string
    /** Keyset halaman berikutnya — hanya pada daftar yang mendukung `cursor`. */
    next_cursor?: string
  }
}

export interface CursorPaginatedApiResponse<T> {
  status: boolean
  message: string
  data: T[]
  meta: {
    limit: number
    sort_by: string
    order_by: string
    next_cursor: string
    has_next: boolean
  }
}

// ─── Auth ──────────────────────────────────────────────────────────────────
export interface Role {
  id: number
  /** Stable uppercase code, e.g. "KASIR", "KOKI", "GUDANG". Added in RBAC v2. */
  code?: string
  name: string
}

/** Permission codes embedded in the JWT and stored locally. */
export type PermissionCode = string

/** App mode driven by the tenant's BusinessType archetype. */
export type AppMode = 'FNB' | 'RETAIL' | 'SERVICES'

export interface BusinessType {
  id: number
  code: string
  name: string
  description: string
  order_archetype: string
}

/**
 * Sub-jenis usaha (apotek, bengkel, kafe) di bawah salah satu pilar.
 * Menentukan istilah dan contoh isian yang dipakai di dashboard.
 */
export interface BusinessVertical {
  id: number
  code: string
  name: string
  description: string
  business_type_id: number
  order_archetype: string
  order_noun: string
  item_noun: string
}

export interface UserQuota {
  active_users: number
  included_users: number
  included_users_per_outlet: number
  active_outlets: number
  paid_extra_users?: number
  total_allowed_users?: number
  extra_users: number
  extra_user_monthly_price: number
  requires_addon_now?: boolean
  remaining_addon_months?: number
  addon_slot_price?: number
  next_addon_expiry?: string | null
}

export interface ProrataPreview {
  target_plan: string
  current_plan?: string
  full_price: number
  days_remaining: number
  total_days?: number
  remaining_value?: number
  discount: number
  amount_to_pay: number
  is_prorata: boolean
  extra_users?: number
  extra_user_monthly_price?: number
  duration_months?: number
  extra_user_charge?: number
}

export interface Membership {
  id: string
  /** Paket terakhir: "trial" | "pro" | "pro-yearly" | "pro-3year" (legacy: "free") */
  type: string
  start_date: string
  end_date: string
  is_active: boolean
  /** Dihitung backend: "trial" | "pro" | "expired" (legacy: "free") */
  tier: string
  /** "active" | "expired" — usaha terkunci saat "expired". */
  status?: 'active' | 'expired' | string
  /** Kapan aksesnya ditutup setelah berakhir; null = penutupan belum berlaku. */
  closes_at?: string | null
  /** Hari tersisa sampai masa aktif habis (≥ 0) */
  days_remaining: number
  /** Nama baru dari GET /membership untuk days_remaining (0 bila expired). */
  days_left?: number
  /** true jika tier "pro" ATAU trial aktif belum kadaluarsa */
  is_pro: boolean
  /** Kuota pengguna aktif bisnis (5 user/outlet + slot add-on). */
  user_quota?: UserQuota | null
}

export interface Business {
  id: string
  business_name: string
  owner_name: string
  image: string | null
  is_active: boolean
  business_type: BusinessType
  /** Null bila bisnis belum memilih sub-jenis usaha. */
  business_vertical?: BusinessVertical | null
  membership: Membership | null
  /** Kode toko di belakang nama pengguna karyawan ("riki@warungloka"). */
  slug?: string | null

  /**
   * Lokalisasi — menentukan mata uang, bahasa awal, dan zona waktu.
   *
   * Semuanya opsional supaya dasbor ini tetap bisa bicara dengan server versi
   * lama yang belum mengirimkannya; pembacanya jatuh ke Indonesia/IDR.
   */
  country_code?: string
  currency_code?: string
  locale?: string
  timezone?: string
  /** Jumlah angka di belakang koma untuk currency_code (IDR/JPY 0, MYR 2). */
  decimal_digits?: number
  /** Kelipatan pembulatan tunai bawaan; 0 = tidak ada. */
  cash_rounding?: number
  /** Barang pre-order (PO) aktif untuk seluruh usaha. */
  pre_order_enabled?: boolean
  /** Alur Purchase Order dua langkah. Bawaan server NYALA; tidak dikirim
   *  (server lama) = nyala. Mati = menu "Pembelian" sekali jalan. */
  purchase_orders_enabled?: boolean
  /** Saklar "Member & Latihan" (biliar & lapangan). Bawaan mati; baca lewat
   *  hasMemberProgram. */
  member_program_enabled?: boolean
  address?: string
  email?: string
  phone?: string
  provinsi?: string
  kota?: string
  kecamatan?: string
  postal_code?: string
  rating?: string
}

export interface AuthUser {
  id: string
  email: string | null
  phone_number: string
  token: string
  is_verified: boolean
  is_email_verified: boolean
  is_active: boolean
  must_change_password?: boolean
  temporary_password_expires_at?: string | null
  created_at: string
  updated_at: string
  role: Role
  business: Business
  /**
   * Flat list of permission codes decoded from the JWT.
   * Populated client-side by parseJwtPayload() after login.
   * Example: ["pos.create_order", "reports.view", "inventory.view"]
   */
  permissions: PermissionCode[]
  /**
   * UI mode driven by the tenant's BusinessType archetype.
   * Populated client-side from the JWT claim.
   */
  app_mode: AppMode
}

// ─── Users ─────────────────────────────────────────────────────────────────
export interface UserBusiness {
  id: string
  email: string | null
  phone_number: string
  token?: string
  is_verified: boolean
  is_email_verified: boolean
  is_active: boolean
  created_at: string
  updated_at: string
  role: Role
  business: Business
}

// ─── Employee ──────────────────────────────────────────────────────────────
export interface Employee {
  id: string
  business: Business
  email: string | null
  phone_number: string | null
  /** Nama masuk lengkap dengan kode tokonya, mis. "riki@warungloka". */
  username: string | null
  name: string
  role: Role
  shift_schedule: ShiftSchedule | null
  /** Outlet tempat karyawan bertugas. Kosong/tidak ada = semua outlet. */
  outlet_ids?: string[]
  is_active: boolean
  created_at: string
  updated_at: string
}

// ─── Category ──────────────────────────────────────────────────────────────
export interface Category {
  id: string
  name: string
  parent_id: string | null
  /** Jumlah produk yang memakai kategori ini. Hanya dikirim oleh daftar
   *  kategori — respons produk tidak membawanya. */
  product_count?: number
  /** Urutan pilihan pemilik toko (diatur di aplikasi kasir: Atur urutan) —
   *  juga urutan chip kategori di layar Kasir. Daftar kategori tanpa sort_by
   *  sudah diurutkan server menurut nilai ini, lalu nama. */
  sort_order?: number
  /** Produk kategori ini tidak dihitung ke omzet karyawan (Beranda kasir,
   *  laporan shift, komisi). Laporan toko tetap memuatnya. */
  exclude_from_staff_sales?: boolean
}

// ─── Brand ─────────────────────────────────────────────────────────────────
export interface Brand {
  id: string
  name: string
  /** Jumlah produk (yang belum dihapus) bermerek ini — hanya dari daftar brand. */
  product_count?: number
}

// ─── Tax ───────────────────────────────────────────────────────────────────
export interface Tax {
  id: string
  name: string
  is_percentage: boolean
  amount: number
  is_global: boolean
  is_active: boolean
}

// ─── Unit ──────────────────────────────────────────────────────────────────
export interface Unit {
  id: string
  business_id: string
  name: string
  alias: string
  /** Jumlah produk (yang belum dihapus) bersatuan ini — hanya dari daftar satuan. */
  product_count?: number
}

// ─── Discount ──────────────────────────────────────────────────────────────
export type DiscountScope = 'global' | 'category' | 'product' | 'variant'

export interface Discount {
  id: string
  name: string
  description: string | null
  amount: number
  is_percentage: boolean
  /** Scope hierarki diskon: global | category | product | variant */
  scope: DiscountScope | null
  /** ID entitas yang dikenai diskon (category_id / product_id / variant_id). Null jika scope=global. */
  ref_id: string | null
  /** @deprecated gunakan scope="global". Dipertahankan untuk backward compat. */
  is_global: boolean
  is_multiple: boolean
  is_active: boolean
  start_at: string | null
  end_at: string | null
  /**
   * Minimum total transaksi (base_price) agar diskon ini diterapkan otomatis.
   * 0 = tidak ada batas minimum — berlaku untuk semua transaksi.
   */
  minimum_purchase: number
  /**
   * Cara diskon ini masuk ke transaksi.
   *   true (bawaan) — dipotong otomatis begitu syaratnya terpenuhi.
   *   false         — hanya berlaku bila DIPILIH kasir di layar bayar.
   * Berlaku untuk semua cakupan: global, kategori, produk, maupun varian.
   */
  auto_apply: boolean
  /**
   * true = hanya untuk nota yang pelanggannya bertanda member. Bersama
   * auto_apply=true, diskon langsung terpotong begitu pelanggan member dipilih.
   */
  members_only?: boolean
}

// ─── Terminal ──────────────────────────────────────────────────────────────
export interface Terminal {
  id: string
  business_id: string
  outlet_id: string | null
  outlet: Outlet | null
  name: string
  location: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

// ─── Product ───────────────────────────────────────────────────────────────
/**
 * Satu tingkat harga grosir: beli minimal `min_qty`, harga satuannya `price`.
 * `min_qty` dalam satuan jual (pcs, atau kg untuk kiloan); `price` searti
 * sell_price (per pcs / per kg). Sama di semua outlet.
 */
export interface PriceTier {
  min_qty: number
  price: number
}

/**
 * Harga berlabel ("harga lain"): pilihan harga tambahan selain harga jual
 * utama, dipilih kasir saat transaksi (mis. Ecer, Reseller). Hanya usaha
 * RETAIL. `price` searti sell_price (per pcs / per kg untuk kiloan).
 */
export interface PriceOption {
  label: string
  price: number
}

export interface ProductVariant {
  id: string
  sku: string | null
  /** Kode batang varian ini. Selalu array; server tidak pernah mengirim null. */
  barcodes: string[]
  name: string
  description: string | null
  base_price: number | null
  sell_price: number | null
  final_price: number | null
  track_stock: boolean
  ignore_stock_check: boolean | null
  stock: number | null
  /** Batas stok menipis varian di outlet yang sama dengan [stock]. */
  min_stock?: number
  is_low_stock?: boolean
  is_available: boolean
  /** Hanya menu publik: tampil tetapi tidak bisa dipesan (stok habis). */
  sold_out?: boolean
  is_active: boolean
  /** Harga grosir varian ini. Selalu array dari server versi baru. */
  price_tiers?: PriceTier[]
  /** Harga untuk pelanggan member; null = sama dengan harga biasa. */
  member_price?: number | null
}

export interface ProductAttribute {
  id: string
  name: string
  price: number
  image: string | null
  is_available: boolean
  is_active: boolean
  /** Grup ekstra asal modifier ini; null = modifier lepas milik produk. */
  group_id?: string | null
}

export type ModifierSelectType = 'SINGLE' | 'MULTIPLE'

/** Grup ekstra yang terpasang pada sebuah produk (bagian respons produk). */
export interface ProductModifierGroup {
  id: string
  name: string
  select_type: ModifierSelectType
  is_required: boolean
  max_select: number | null
}

export interface ModifierGroupOption {
  id: string
  name: string
  price: number
  is_available: boolean
}

/** Grup ekstra milik bisnis, dipasang ke banyak produk sekaligus. */
export interface ModifierGroup {
  id: string
  name: string
  select_type: ModifierSelectType
  is_required: boolean
  max_select: number | null
  options: ModifierGroupOption[]
  product_ids: string[]
}

/** Jenis komisi penjual per produk. NONE = tanpa komisi. */
export type StaffCommissionType = 'NONE' | 'FIXED' | 'PERCENT'

export interface Product {
  id: string
  /** NONE = produk biasa; PAKET/METER/FLAT = produk bertimer (sewa meja, PS).
   * FLAT = harga tetap sekali bayar sampai batas jam. */
  timer_mode?: 'NONE' | 'PAKET' | 'METER' | 'FLAT'
  timer_minutes?: number
  sku: string | null
  /**
   * Kode batang produk. Boleh lebih dari satu — pemasok atau kemasan yang
   * berganti membuat satu barang beredar dengan beberapa kode.
   *
   * Terpisah dari [sku], yang merupakan kode internal pilihan pemilik toko.
   */
  barcodes: string[]
  name: string
  description: string | null
  image: string | null
  base_price: number | null
  sell_price: number | null
  final_price: number | null
  stock: number | null
  track_stock: boolean
  ignore_stock_check: boolean | null
  minimum_sales: number | null
  /** Apakah produk ini dikenakan pajak (PB1/Pajak Restoran). Default true. */
  is_taxable: boolean
  /** Apakah produk ini perlu dimasak/diproses dapur. Jika true, tampil di KDS. */
  is_cookable: boolean
  /** Tidak dihitung ke omzet karyawan — lihat Category.exclude_from_staff_sales. */
  exclude_from_staff_sales?: boolean
  /** Komisi penjual: FIXED = rupiah per satuan terjual (per kg untuk barang
   *  terukur), PERCENT = persen nilai baris setelah diskon item, sebelum
   *  pajak. Diterima karyawan yang dipilih di baris keranjang, atau kasirnya. */
  staff_commission_type?: StaffCommissionType
  staff_commission_value?: number
  /** Barang pre-order (PO) — berlaku hanya bila business.pre_order_enabled. */
  is_pre_order?: boolean
  is_open_price?: boolean
  /** Harga dari ekstra: produk Rp0, totalnya jumlah pilihan grup ekstra. */
  price_from_extras?: boolean
  /** on_sale (bawaan) | produced — "Stok diproduksi dulu". */
  stock_mode?: 'on_sale' | 'produced'
  /** Perkiraan hari sampai barang PO siap. */
  pre_order_days?: number
  /** Harga grosir. Selalu array dari server versi baru. */
  price_tiers?: PriceTier[]
  /** Harga lain berlabel (Ecer, Reseller). Selalu array dari server versi baru. */
  price_options?: PriceOption[]
  /** Harga untuk pelanggan member; null = sama dengan harga biasa. */
  member_price?: number | null
  is_weight_based: boolean
  /** Satuan jual barang terukur (kg/ons/gram). sell_price tetap per kg. */
  weight_unit?: 'kg' | 'ons' | 'gram' | 'meter' | 'cm' | 'm2'

  // ── Apotek ────────────────────────────────────────────────────────────────
  /** Golongan obat: BEBAS, BEBAS_TERBATAS, KERAS, PSIKOTROPIKA, NARKOTIKA.
   *  null berarti barang ini BUKAN obat — mayoritas isi apotek. */
  drug_class?: string | null
  /** Diturunkan SERVER dari drug_class. Aturan siapa yang butuh resep hanya
   *  boleh tinggal di satu tempat; dasbor yang menghitungnya sendiri akan
   *  tertinggal begitu penggolongannya berubah. */
  requires_prescription?: boolean
  active_ingredient?: string | null
  bpom_registration?: string | null
  purchase_unit?: { id: string; name: string } | null
  units_per_purchase?: number | null
  consignor_id?: string | null
  consignment_notes?: string | null
  /**
   * Harga jual ke toko per unit — nominal yang wajib disetor toko ke penitip
   * setiap unit berhasil terjual. Keuntungan toko = harga jual ke konsumen − nilai ini.
   * null berarti belum diisi (produk bukan titipan atau belum dikonfigurasi).
   */
  consignment_deposit_price?: number | null
  is_consignment?: boolean
  is_available: boolean
  /** Hanya menu publik: tampil berlabel Habis dan tidak bisa dipesan. */
  sold_out?: boolean
  is_active: boolean
  has_variant: boolean
  variants: ProductVariant[] | null
  attributes: ProductAttribute[]
  /** Grup ekstra produk ini, urut tampil. Kosong/tidak ada di server lama. */
  modifier_groups?: ProductModifierGroup[]
  category: Category | null
  brand: Brand | null
  tax: Tax | null
  discount: Discount | null
  unit: Unit | null
  created_at: string
  updated_at: string
}

// ─── Bundle ────────────────────────────────────────────────────────────────
export interface BundleItem {
  id: string
  product_id: string
  /** Varian yang masuk paket — hanya untuk produk bervarian. */
  variant_id?: string | null
  /** Nama varian ("Besar"); kosong untuk produk tanpa varian. */
  variant_name?: string
  name: string
  description: string | null
  image: string | null
  base_price: number | null
  sell_price: number | null
  sku: string | null
  stock: number | null
  is_available: boolean
  is_active: boolean
  quantity: number
}

export interface Bundle {
  id: string
  name: string
  description: string | null
  image: string | null
  base_price: number | null
  sell_price: number | null
  sku: string | null
  stock: number | null
  is_available: boolean
  is_active: boolean
  items: BundleItem[]
}

// ─── Order Type ────────────────────────────────────────────────────────────
export interface OrderType {
  id: number
  code: string
  name: string
}

// ─── Table ─────────────────────────────────────────────────────────────────
export interface Table {
  id: string
  outlet_id: string
  outlet: Outlet | null
  number: string
  status: 'available' | 'occupied' | 'reserved'
  /** QR Scan-to-Order: token publik & URL menu yang di-encode ke QR code. */
  qr_token: string | null
  menu_url: string | null
  /** DINE = meja makan; RENTAL = unit sewa bertimer (PS, biliar). */
  kind?: 'DINE' | 'RENTAL'
  /** Pilihan utama (pertama) meja RENTAL — klien lama. */
  rental_product_id?: string | null
  /** Seluruh pilihan sewa meja (per jam, paket, harga tetap), urut tampil. */
  rental_product_ids?: string[]
  /** Meja gratis hari ini: tanggal (jam toko) yang dipilih pemilik, dan
   *  apakah gratisnya masih berlaku (hari ini & sesi pertama belum dipakai). */
  free_on?: string | null
  free_today?: boolean
  created_at: string
  updated_at: string
}

// ─── Customer ──────────────────────────────────────────────────────────────
export interface Customer {
  id: string
  business_id: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  points_balance: number
  /** Pelanggan bertanda member berhak atas diskon "Khusus member". */
  is_member?: boolean
  /** Foto wajah pelanggan (dipasang dari aplikasi; sama dengan foto member gym). */
  photo_url?: string | null
  created_at: string
  updated_at: string
}

// ─── Payment Method ────────────────────────────────────────────────────────
export interface PaymentMethod {
  id: number
  code: string
  name: string
}

// ─── Sold products (agregasi "Produk Terjual") ───────────────────────────────
export interface SoldProduct {
  product_id: string
  product_name: string
  /** Baris kiloan dihitung 1 per baris, bukan per gram. */
  units_sold: number
  revenue: number
  /** Total berat baris kiloan dalam satuan dasar (gram); 0 untuk barang biasa. */
  weight_sold?: number
  is_weight_based?: boolean
  weight_unit?: string | null
}

// ─── Transaction ───────────────────────────────────────────────────────────
/** Isian khusus jenis usaha yang menempel pada satu nota. */
export interface TransactionFieldValue {
  field_key: string
  label: string
  value: string
  show_on_receipt: boolean
}

export interface TransactionItemAttribute {
  id: string
  product_attribute_id: string
  /** Nama modifier saat dijual ("Extra Shot"). Kosong untuk baris yang sudah tidak bernama. */
  name?: string
  additional_price: number
}

export type KitchenStatus = 'WAITING' | 'PREPARING' | 'READY' | 'SERVED'

export interface TransactionItem {
  id: string
  item_type: 'PRODUCT' | 'VARIANT' | 'BUNDLE'
  reference_id: string | null
  /** Denormalized name at time of purchase — sudah memuat label harga lain, mis. "Gula 1kg (Ecer)". */
  name: string
  /** Label harga lain yang dipilih kasir; null/absen = harga jual utama. */
  price_label?: string | null
  product_id: string | null
  product: Product | null
  bundle_id: string | null
  bundle: Bundle | null
  product_attribute_id: string | null
  product_variant_id: string | null
  /**
   * Untuk baris kiloan, ini GRAM (atau mililiter) — bukan banyaknya potong.
   * Tanpa [is_weight_based] di sebelahnya, 5,8 kg beras tercetak "x5800".
   */
  quantity: number
  /** Quantity baris ini terukur: GRAM untuk berat, MILILITER untuk volume. */
  is_weight_based: boolean
  /** Satuan tampil baris terukur, disalin dari produk saat penjualan. */
  weight_unit?: 'kg' | 'ons' | 'gram' | 'meter' | 'cm' | 'm2'
  /** Catatan khusus baris ini ("tanpa es"). */
  note?: string | null
  attributes: TransactionItemAttribute[]
  /** Harga jual per unit sebelum diskon (termasuk modifier) */
  sell_price: number
  /** Total nominal diskon item-level untuk baris ini (sudah × qty) */
  discount_amount: number
  /** Harga per unit setelah item-level discount, sebelum pajak */
  net_price: number
  /** @deprecated sama dengan discount_amount; dipertahankan untuk backward compat */
  discount: number
  promo: number
  /** Total pajak untuk baris ini */
  tax: number
  unit_price: number
  /** Jumlah akhir baris: (net_price × qty) + tax */
  total: number
  base_price: number
  kitchen_status: KitchenStatus | null
  prepared_at: string | null
  served_at: string | null
  rating: number | null
}

export interface TransactionPayment {
  id: string
  transaction_id: string
  payment_method_id: number
  payment_method: PaymentMethod | null
  /** Nama metode bayar dari server (mis. "Tunai", "QRIS"). */
  payment_method_name?: string | null
  amount: number
  /** QRIS ref, card last 4, etc. */
  reference: string | null
  /** EDC (ECR) reference/trace number. */
  edc_reference_no: string | null
  /** EDC approval (auth) code from the acquirer. */
  edc_approval_code: string | null
  /** Card type / network or DEBIT|CREDIT|QRIS. */
  edc_card_type: string | null
  /** Acquirer/bank of the EDC, e.g. BCA/MANDIRI. */
  edc_acquirer: string | null
  paid_at: string
}

export interface Transaction {
  transaction_id: string
  business_id: string
  outlet_id: string | null
  outlet: Outlet | null
  customer: Customer
  cashier: Employee | null
  payment_method_id: number | null
  bill_number: string
  queue_number?: string | null
  items: TransactionItem[]
  payments: TransactionPayment[] | null
  final_price: number
  base_price: number
  sell_price: number
  discount: number
  promo: number
  tax: number
  /** Biaya pelayanan; nol bila outlet tidak memungutnya. */
  service_fee: number
  /** Pembulatan tunai — bisa negatif bila dibulatkan ke bawah. */
  rounding: number
  /** Potongan yang dibayar dengan poin/voucher pelanggan. */
  loyalty_discount: number
  /** Potongan persen yang melekat pada tingkat keanggotaan pelanggan. */
  tier_discount: number
  /** Isian khusus jenis usaha (plat nomor, IMEI, berat timbangan). */
  field_values: TransactionFieldValue[] | null
  order_type: OrderType
  table: Table | null
  payment_status: string
  fulfillment_status: string | null
  /** Nota pre-order (PO): WAITING | READY | PICKED_UP, perkiraan siap YYYY-MM-DD. */
  is_pre_order?: boolean
  is_open_price?: boolean
  pre_order_status?: 'WAITING' | 'READY' | 'PICKED_UP' | null
  pre_order_ready_date?: string | null
  /** @deprecated use payment_status */
  status: string
  order_status: string | null
  rating: number | null
  notes: string | null
  amount_received: number | null
  change: number | null
  paid_at: string | null
  refunded_at: string | null
  refunded_by: string | null
  refund_reason: string | null
  is_refunded: boolean
  canceled_at: string | null
  canceled_by: string | null
  canceled_reason: string | null
  is_canceled: boolean
  created_at: string
  updated_at: string
}

// ─── Shift ─────────────────────────────────────────────────────────────────
export interface ShiftSchedule {
  id: string
  business: Business
  name: string
  start_hour: number
  start_minute: number
  end_hour: number
  end_minute: number
  is_next_day: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Shift {
  id: string
  business: Business
  terminal: Terminal
  cashier: Employee | null
  outlet: Outlet | null
  shift_schedule: ShiftSchedule | null
  opened_at: string
  closed_at: string | null
  scheduled_end_at: string | null
  opening_cash: number
  closing_cash: number | null
  total_sales: number
  /** Omzet karyawan: total_sales tanpa produk yang dikecualikan dari omzet
   *  karyawan. Tidak ada dari server lama. */
  staff_sales?: number | null
  total_refunds: number
  /** Jumlah transaksi lunas pada shift ini per metode pembayaran + nominalnya. */
  cash_orders?: number | null
  qris_orders?: number | null
  cash_amount?: number | null
  qris_amount?: number | null
  status: string
  notes: string | null
  alert_status: string
  time_remaining_minutes: number | null
  expected_cash: number | null
  discrepancy: number | null
  total_cash_in: number | null
  total_cash_out: number | null
  total_settlement?: number | null
  total_kasbon?: number | null
  total_cancels: number | null
  total_tax?: number | null
}

// ─── Notification ──────────────────────────────────────────────────────────
export interface Notification {
  id: string
  business_id: string
  user_id: string
  title: string
  body: string
  type: string
  reference_id: string | null
  is_read: boolean
  created_at: string
}

// ─── Home/Dashboard ────────────────────────────────────────────────────────
export interface TopProduct {
  product_id: string
  product_name: string
  order_count: number
}

export interface TodaySummary {
  total_revenue: number
  /** Harga modal (HPP) penjualan hari ini. */
  total_cogs?: number
  /** Laba kotor hari ini = (omzet − pajak) − HPP. */
  gross_profit?: number
  total_orders: number
  total_items: number
  cash_orders?: number
  qris_orders?: number
}

/**
 * Ringkasan laba untuk filter daftar transaksi yang sedang aktif.
 *
 * Definisinya identik dengan backend: omzet bersih = final_price − pajak, HPP =
 * base_price, laba kotor = selisihnya. `missing_cost_count` menghitung transaksi
 * yang harga modalnya nol — biasanya berarti produknya belum diisi harga modal,
 * jadi labanya terlalu tinggi.
 */
export interface ProfitSummary {
  total_transactions: number
  total_revenue: number
  total_cogs: number
  gross_profit: number
  gross_margin: number
  missing_cost_count: number
}

export interface DashboardKasbonSummary {
  outstanding_total: number
  outstanding_count: number
}

export interface DashboardLowStockItem {
  product: { name: string }
  quantity: number
  min_stock: number
}

export interface HomeData {
  today_summary: TodaySummary
  recent_orders: Transaction[]
  recent_items: TransactionItem[]
  recent_items_total: number
  top_products: TopProduct[]
  kasbon?: DashboardKasbonSummary
  low_stock?: DashboardLowStockItem[]
}

// ─── Analytics ─────────────────────────────────────────────────────────────
export interface InsightItem {
  type: 'warning' | 'info' | 'success'
  title: string
  description: string
  metric?: string | number
}

export interface PeakHour {
  hour: number
  order_count: number
  revenue: number
}

export interface ProductPerformance {
  product_id: string
  product_name: string
  /** Untuk barang terukur satuannya GRAM — 5,8 kg beras adalah 5800. */
  total_sold: number
  /** Baca total_sold sebagai gram, lalu cetak sebagai kilogram. */
  is_weight_based: boolean
  /** Satuan jual produknya saat ini (kg/ons/gram) — hanya untuk tampilan. */
  weight_unit?: 'kg' | 'ons' | 'gram' | 'meter' | 'cm' | 'm2'
  /** Satuan produk tidak terukur ("jam", "botol"); kosong = pcs. Server lama tidak mengirimnya. */
  unit_name?: string
  total_revenue: number
  growth_percentage: number | null
  is_slow_moving: boolean
}

export interface OutletComparison {
  business_id: string
  business_name: string
  total_revenue: number
  total_orders: number
  growth_percentage: number | null
}

export interface RevenueTrend {
  date: string
  revenue: number
  orders: number
}

export interface AnalyticsInsights {
  insights: InsightItem[]
  generated_at: string
}

// ─── Outlet ────────────────────────────────────────────────────────────────
export type OutletSubscriptionStatus = 'active' | 'trial' | 'expired' | 'inactive'

export interface Outlet {
  id: string
  business_id: string
  name: string
  address: string | null
  phone: string | null
  is_active: boolean
  subscription_status: OutletSubscriptionStatus
  subscription_end_date: string | null
  created_at: string
  updated_at: string
}

export interface OutletStock {
  id: string
  outlet_id: string
  product_id: string
  product: Product | null
  quantity: number
  min_stock?: number | null
  is_available: boolean
}

export interface StockEntryPayload {
  outlet_id: string
  product_id: string
  /** Diisi untuk produk bervarian — stok dicatat di level varian. */
  variant_id?: string | null
  quantity: number
  notes?: string | null
}

export interface StockAdjustmentPayload {
  outlet_id: string
  product_id: string
  /** Diisi untuk produk bervarian. */
  variant_id?: string | null
  actual_quantity: number
  /** LOSS (bawaan) = barang hilang/rusak; CORRECTION = salah input, tidak masuk laporan penyusutan. */
  reason?: StockAdjustmentReason
}

export type StockAdjustmentReason = 'LOSS' | 'CORRECTION'

export interface UserOutlet {
  id: string
  user_id: string
  outlet_id: string
  employee: Employee | null
}

// ─── StockTransfer ─────────────────────────────────────────────────────────
export interface StockTransfer {
  id: string
  business_id: string
  from_outlet_id: string
  from_outlet: Outlet | null
  to_outlet_id: string
  to_outlet: Outlet | null
  product_id: string
  product: Product | null
  variant_id: string | null
  transfer_code: string
  quantity: number
  status: 'PENDING' | 'APPROVED' | 'COMPLETED' | 'CANCELED'
  notes: string | null
  created_by: string
  creator: { id: string; business: { owner_name: string } } | null
  approved_by: string | null
  approved_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

// ─── StockOpname ────────────────────────────────────────────────────────────
//
// system_quantity pada sebuah baris adalah stok saat baris itu DIHITUNG, bukan
// saat sesi dibuka; difference sudah dibekukan server pada saat itu. Karena itu
// jangan pernah menghitung ulang selisih di sisi klien dari stok terkini —
// angkanya akan bergeser setiap kali ada penjualan.
export interface StockOpnameSummary {
  total_items: number
  counted_items: number
  variance_items: number
  surplus_qty: number
  shortage_qty: number
  variance_value: number
}

export interface StockOpnameItem {
  id: string
  opname_id: string
  product_id: string
  product: Product | null
  variant_id: string | null
  system_quantity: number
  counted_quantity: number | null
  difference: number
  counted_by: string | null
  counted_at: string | null
  note: string | null
}

export interface StockOpname {
  id: string
  business_id: string
  outlet_id: string
  outlet: Outlet | null
  opname_code: string
  status: 'COUNTING' | 'POSTED' | 'CANCELED'
  scope_type: 'ALL' | 'CATEGORY'
  scope_ref_id: string | null
  notes: string | null
  started_by: string
  starter: { id: string; business: { owner_name: string } } | null
  started_at: string
  posted_by: string | null
  poster: { id: string; business: { owner_name: string } } | null
  posted_at: string | null
  canceled_at: string | null
  summary: StockOpnameSummary
  items?: StockOpnameItem[]
  created_at: string
  updated_at: string
}

// ─── StockMovement ──────────────────────────────────────────────────────────
export interface StockMovement {
  id: string
  product_id: string
  product: Product | null
  variant_id: string | null
  outlet_id: string | null
  outlet: Outlet | null
  quantity: number
  // PRODUCTION: komponen keluar (negatif) / barang jadi masuk (positif) dari
  // Produksi; PRODUCTION_VOID membaliknya. reference_type = nomor PRD/YYMM/NNNN.
  type: 'IN' | 'OUT' | 'SALE' | 'REFUND' | 'ADJUSTMENT' | 'TRANSFER' | 'PRODUCTION' | 'PRODUCTION_VOID'
  reference_id: string | null
  reference_type: string | null
  created_by: string | null
  created_at: string
}

// ─── OutletConfig ───────────────────────────────────────────────────────────
export interface OutletConfig {
  id: string
  outlet_id: string
  has_table: boolean
  has_kitchen: boolean
  auto_print: boolean
  require_pin_for_void: boolean
  /** Kasir memasukkan PIN saat buka kasir. Server lama tidak mengirimnya. */
  require_pin_for_open_shift?: boolean
  require_order_confirmation: boolean
  /** QR Scan-to-Order: aktifkan menu publik & pemesanan via QR meja. */
  self_order_enabled: boolean
  /** Pesan online per outlet (ambil sendiri, bayar di kasir). */
  online_order_enabled?: boolean
  /** Link publik /o/:token; null sebelum pertama kali dinyalakan. */
  online_order_url?: string | null
  /** QR meja: setiap pesanan dibayar QRIS saat dipesan (butuh QRIS siap). */
  prepay_dine_in?: boolean
  /** Pesan online makan di tempat boleh dibayar di kasir. */
  online_pay_at_counter?: boolean
  /** Batas nominal bayar di kasir; 0 = tanpa batas. */
  online_pay_at_counter_max?: number
  /** Pembeli boleh membayar sendiri dari QR memakai saldo pelanggan. */
  qr_deposit_pay_enabled?: boolean
  /** Saldo yang harus tersisa sesudah bayar; 0 = boleh habis. */
  qr_deposit_min_remaining?: number
  /** Tagihan di atas ini tidak bisa dibayar saldo dari HP; 0 = tanpa batas. */
  qr_deposit_max_per_tx?: number
  /** Awalan nomor nota ("ALS" → "ALS-261031-0001"); '' = nomor bawaan. */
  bill_prefix?: string
  // Receipt / struk settings
  header_text: string | null
  footer_text: string | null
  note_text: string | null
  show_logo: boolean
  show_tax_percentage: boolean
  paper_size: string
  show_social_media: boolean
  instagram_handle: string | null
  logo_url: string | null
  // Queue
  queue_enabled: boolean
  queue_last_number: number
  queue_prefix: string | null
  queue_suffix: string | null
  // Service fee
  service_fee_enabled: boolean
  /** 'percent' → service_fee_rate dibaca sebagai persen; 'fixed' → rupiah tetap per transaksi. */
  service_fee_type: 'percent' | 'fixed'
  service_fee_rate: number
  /** Nama biaya di struk. null → "Biaya Pelayanan". */
  service_fee_label: string | null
  service_fee_taxable: boolean
  service_fee_order_types: string
  // Rounding
  rounding_enabled: boolean
  rounding_denomination: number
  // Kasbon / Bayar Sebagian
  allow_partial_payment: boolean
  /** Kasir menutup shift tanpa melihat kas yang diharapkan maupun selisihnya —
   *  hanya mengetik uang yang benar-benar ada di laci. Selisih tetap tercatat
   *  dan baru tampil di laporan setelah shift tertutup. Hanya berlaku peran KASIR. */
  blind_cash_close?: boolean
  /** Omzet disembunyikan dari karyawan selain Pemilik, Manajer, dan Admin. */
  hide_revenue_from_staff?: boolean
  // QRIS milik merchant (statis: QR/link milik merchant sendiri).
  qris_enabled: boolean
  qris_mode: 'static'
  qris_image_url: string | null
  /** Teks QR statis merchant (EMVCo). Bila terisi, kasir menampilkan QR
   *  dinamis dengan nominal sudah terisi. */
  qris_payload: string | null
  /** QR bernominal dari qris_payload. Bawaan mati; server lama tidak mengirimnya. */
  qris_dynamic_enabled?: boolean
  payment_link: string | null
  /** Konfirmasi otomatis QRIS statis: aplikasi kasir Android membaca notifikasi
   *  dana masuk dari aplikasi bank/e-wallet, server mencocokkannya dengan
   *  tagihan yang menunggu. Butuh izin Notification Access di HP kasir. */
  qris_auto_confirm_enabled?: boolean
  /** Menaikkan total beberapa rupiah agar nominal tiap tagihan QRIS yang
   *  menunggu unik dan bisa dibedakan dari notifikasi dana masuk. */
  qris_unique_amount_enabled?: boolean
  /** Seberapa jauh ke belakang (menit) notifikasi boleh mencocokkan tagihan;
   *  0 = bawaan server (15 menit). */
  qris_match_window_minutes?: number
  /** Package aplikasi tepercaya TAMBAHAN di luar daftar bawaan server,
   *  dipisah koma — mis. aplikasi bank daerah. */
  qris_notif_packages?: string | null
  /** Gambar QRIS dicetak di struk tagihan yang belum lunas. Bawaan true. */
  show_qris_on_receipt?: boolean
  created_at: string
  updated_at: string
}

// ─── PaymentOrder ──────────────────────────────────────────────────────────

export type PaymentOrderStatus = 'pending' | 'paid' | 'expired' | 'cancelled'
export type PaymentOrderType   = 'membership_upgrade' | 'outlet_addon' | 'gym_member_addon' | 'user_addon' | 'accounting_addon' | 'pos_transaction'

export interface PaymentOrder {
  referral_discount?: number
  referral_credit?: number
  id: string
  business_id: string
  type: PaymentOrderType
  reference_id: string | null
  plan: string | null
  /** Nominal yang BENAR-BENAR ditagih, selalu IDR — hanya itu yang diproses Duitku. */
  amount: number
  /**
   * Nominal untuk DITAMPILKAN dalam mata uang negara bisnis, dalam satuan
   * terkecilnya. Null untuk order yang dibuat sebelum harga per negara ada;
   * perlakukan sebagai IDR + `amount`.
   */
  display_currency: string | null
  display_amount: number | null
  status: PaymentOrderStatus
  /** Reference ID dari Duitku, tersedia setelah invoice berhasil dibuat. */
  duitku_reference: string | null
  /** URL halaman checkout Duitku yang dibuka oleh user untuk membayar. */
  payment_url: string | null
  /** Kode kanal Duitku API v2 yang dipilih; null untuk halaman checkout Duitku. */
  payment_method?: string | null
  /** Nomor virtual account (kanal VA, API v2). */
  va_number?: string | null
  /** Teks QRIS untuk dibuat gambar QR (kanal QRIS, API v2). */
  qr_string?: string | null
  expired_at: string
  paid_at: string | null
  created_at: string
}

// ─── Attendance ────────────────────────────────────────────────────────────
export type AttendanceStatus = 'ONTIME' | 'LATE'

export interface AttendanceEmployeeSummary {
  id: string
  name: string
  role: string
}

export interface AttendanceOutletSummary {
  id: string
  name: string
}

export interface Attendance {
  id: string
  business_id: string
  employee_id: string
  employee: AttendanceEmployeeSummary | null
  outlet_id: string | null
  outlet: AttendanceOutletSummary | null
  clock_in: string
  clock_out: string | null
  lat: number | null
  lng: number | null
  status: AttendanceStatus
  /** Path di device kasir (Flutter). Null jika tidak ada foto. */
  local_image_path: string | null
  notes: string | null
  /** Durasi kerja dalam format "Xj Ym" atau "-" jika belum clock-out. */
  duration: string
  created_at: string
  updated_at: string
}

export interface AttendanceFilterParams {
  start_date?: string
  end_date?: string
  outlet_id?: string
  employee_id?: string
  employee_name?: string
  status?: AttendanceStatus | ''
  page?: number
  limit?: number
  /** Keyset dari next_cursor halaman sebelumnya (lib/keyset.ts). */
  cursor?: string
}

// ─── Pagination params ─────────────────────────────────────────────────────
export interface PaginationParams {
  page?: number
  limit?: number
  sort_by?: string
  order_by?: string
  search?: string
  status?: string
}

// ─── Raw Materials (Bahan Baku) ─────────────────────────────────────────────

export interface RawMaterial {
  id: string
  name: string
  sku: string | null
  stock: number
  avg_cost: number
  min_stock: number
  is_low_stock: boolean
  is_active: boolean
  unit: UnitSummary | null
  created_at: string
  updated_at: string
}

export interface UnitSummary {
  id: string
  name: string
  alias: string
}

export interface RawMaterialMovement {
  id: string
  raw_material_id: string
  type: 'IN' | 'OUT' | 'ADJUSTMENT'
  quantity: number
  unit_cost: number
  total_cost: number
  avg_cost_before: number
  avg_cost_after: number
  stock_before: number
  stock_after: number
  notes: string | null
  created_by: string
  created_at: string
}

// ─── Product BOM / Ingredients ───────────────────────────────────────────────

export interface ProductIngredient {
  id: string
  raw_material_id: string
  raw_material: RawMaterial | null
  quantity: number
  line_cost: number
}

export interface ProductBOM {
  product_id: string
  ingredients: ProductIngredient[]
  total_base_hpp: number
}

// ─── Business OPEX ──────────────────────────────────────────────────────────

export interface BusinessOpex {
  id?: string
  business_id: string
  monthly_fixed_costs: number
  target_sales_volume: number
  default_margin: number
  overhead_per_item: number
  created_at?: string
  updated_at?: string
}

// ─── Smart Pricing ──────────────────────────────────────────────────────────

export interface PricingSuggestion {
  product_id: string
  product_name: string
  current_sell_price: number | null
  base_hpp: number
  overhead_per_item: number
  target_margin_percent: number
  suggested_price: number
  suggested_discount_limit: number
  price_diff: number
  is_outdated: boolean
}

// ─── Profitability Report ────────────────────────────────────────────────────

export interface ProductProfitability {
  product_id: string
  product_name: string
  /** Untuk barang terukur satuannya GRAM — 5,8 kg beras adalah 5800. */
  units_sold: number
  /** Baca units_sold sebagai gram, lalu cetak sebagai kilogram. */
  is_weight_based: boolean
  /** Satuan jual produknya saat ini (kg/ons/gram) — hanya untuk tampilan. */
  weight_unit?: 'kg' | 'ons' | 'gram' | 'meter' | 'cm' | 'm2'
  revenue: number
  base_hpp: number
  overhead_per_item: number
  total_cogs: number
  gross_profit: number
  gross_margin: number
  has_bom: boolean
  has_cost?: boolean
}

export interface ProfitabilityReport {
  costs_complete?: boolean
  overhead_cost?: number
  net_profit?: number
  net_margin?: number
  period: string
  /** Rentang yang benar-benar dipakai server (server lama tidak mengirimnya). */
  start_date?: string
  end_date?: string
  /** Panjang rentang dalam hari — dasar prorata biaya operasional. */
  days?: number
  total_revenue: number
  total_cogs: number
  gross_profit: number
  gross_margin: number
  products: ProductProfitability[]
}

// ─── Supplier ────────────────────────────────────────────────────────────────

export interface Supplier {
  id: string
  name: string
  code?: string | null
  contact_name?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  notes?: string | null
  is_consignor: boolean
  is_active: boolean
  created_at: string
}

// ─── Purchase Order ──────────────────────────────────────────────────────────

export interface POItem {
  id: string
  /** Server lama tidak mengirimnya: anggap bahan baku. */
  item_type?: 'raw_material' | 'product'
  raw_material_id: string | null
  product_id?: string | null
  variant_id?: string | null
  name?: string
  variant_name?: string | null
  raw_material_name: string
  unit_alias: string
  unit_name?: string | null
  unit_conversion?: number
  is_weight_based?: boolean
  /** Baris produk yang Lacak Stok-nya mati: diterima tanpa menambah stok. Server lama tidak mengirimnya. */
  stock_untracked?: boolean
  /** Harga modal (produk) / HPP rata-rata (bahan) saat ini per satuan dasar. */
  current_cost?: number
  quantity_ordered: number
  quantity_received: number
  unit_cost: number
  subtotal: number
}

export interface PurchaseOrder {
  id: string
  po_number: string
  status: 'draft' | 'ordered' | 'partial_received' | 'received' | 'cancelled'
  supplier?: Supplier | null
  outlet_id?: string | null
  outlet_name?: string | null
  order_date: string
  expected_date?: string | null
  notes?: string | null
  total_amount: number
  /** Hutang ke supplier (server baru): jatuh tempo YYYY-MM-DD, nilai diterima,
   *  dibayar, sisa, dan status bayar none|unpaid|partial|paid. */
  due_date?: string | null
  received_amount?: number
  paid_amount?: number
  payable_balance?: number
  payment_status?: 'none' | 'unpaid' | 'partial' | 'paid'
  /** Pembelian langsung (nomor "PB-"): dibuat sekaligus diterima. */
  is_direct?: boolean
  items: POItem[]
  created_at: string
}

// ─── Loyalty Program ─────────────────────────────────────────────────────────

export interface LoyaltyConfig {
  id: string
  business_id: string
  /** Poin per kelipatan belanja `earn_step_idr` (nama warisan). */
  points_per_thousand_idr: number
  /** Kelipatan belanja; tidak ada di backend < 1.17.1 → anggap 1000. */
  earn_step_idr?: number
  min_redeem_points: number
  point_value_idr: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface LoyaltyTransaction {
  id: string
  customer_id: string
  type: 'EARN' | 'REDEEM'
  points: number
  balance_before: number
  balance_after: number
  notes: string | null
  ref_transaction_id: string | null
  created_at: string
}

export interface CustomerLoyalty {
  customer_id: string
  customer_name: string
  points_balance: number
  config: LoyaltyConfig | null
}
