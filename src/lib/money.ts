/**
 * Pemformatan uang & tanggal yang mengikuti mata uang bisnis dan bahasa aktif.
 *
 * Sebelum ini `formatCurrency` mengunci `'id-ID'` + `'IDR'`, dan tiga komponen
 * lain menyalin `Intl.NumberFormat('id-ID', …)` sendiri sementara delapan belas
 * tempat memanggil `toLocaleString('id-ID')` langsung di call-site. Berkas ini
 * menjadi satu-satunya tempat yang memutuskan bagaimana angka ditulis.
 *
 * State-nya global dan bisa berubah, seperti `AppFormat` di aplikasi Flutter,
 * dengan alasan yang sama: nilainya berubah dua kali seumur sesi — saat profil
 * bisnis termuat, dan saat pengguna mengganti bahasa — sementara pembacanya
 * ratusan, banyak di antaranya fungsi murni tanpa akses ke store.
 */

/** Locale BCP 47 yang dipakai Intl. Diturunkan dari bahasa + negara bisnis. */
let intlLocale = 'id-ID'
/** Kode ISO 4217 mata uang yang dibukukan bisnis ini. */
let currency = 'IDR'
/** Jumlah angka di belakang koma untuk `currency`. */
let decimals = 0

/**
 * Desimal per mata uang. Cerminan `helper.CurrencyDecimalDigits` di backend dan
 * `AppFormat._decimals` di aplikasi Flutter — ketiganya harus disetel bersamaan
 * bila ada mata uang baru.
 */
const CURRENCY_DECIMALS: Record<string, number> = {
  IDR: 0, JPY: 0, KRW: 0, VND: 0,
  MYR: 2, SGD: 2, THB: 2, CNY: 2, USD: 2, AUD: 2, PHP: 2,
}

/**
 * Locale Intl per bahasa yang kita dukung.
 *
 * Dipakai wilayahnya secara eksplisit ('en-US', bukan 'en') karena Intl memakai
 * wilayah untuk memutuskan pemisah ribuan dan urutan tanggal, dan bahasa tanpa
 * wilayah bisa memberi hasil berbeda antar peramban.
 */
const INTL_LOCALES: Record<string, string> = {
  id: 'id-ID',
  en: 'en-US',
}

export function decimalsFor(currencyCode: string): number {
  // Tak dikenal dianggap 2: menampilkan "10.00" untuk yang sebenarnya bulat jauh
  // lebih ringan akibatnya daripada menampilkan 1000 sen sebagai 10.
  return CURRENCY_DECIMALS[currencyCode.toUpperCase()] ?? 2
}

export function intlLocaleFor(language: string): string {
  return INTL_LOCALES[language] ?? INTL_LOCALES.id
}

/** Menerapkan mata uang bisnis. Nilai kosong dibiarkan seperti sebelumnya. */
export function applyBusinessMoney(opts: {
  currencyCode?: string | null
  decimalDigits?: number | null
}) {
  if (!opts.currencyCode) return
  currency = opts.currencyCode.toUpperCase()
  decimals = opts.decimalDigits ?? decimalsFor(currency)
}

/** Mengganti bahasa saja; mata uang tidak disentuh. */
export function applyMoneyLocale(language: string) {
  intlLocale = intlLocaleFor(language)
}

/** Mata uang & locale yang sedang berlaku — untuk komponen yang perlu tahu. */
export function activeMoney() {
  return { intlLocale, currency, decimals }
}

/**
 * Nominal uang lengkap dengan lambang mata uangnya.
 *
 * `Rp89.000` · `¥1,480` · `RM25.00` — pemisah ribuan dan posisi lambangnya
 * ditentukan Intl sesuai locale, bukan ditulis tangan.
 */
export function formatMoney(value: number): string {
  // Sisa pembulatan (−0,3) dan nol negatif jangan tampil sebagai "-Rp 0".
  if (Number(value.toFixed(decimals)) === 0) value = 0
  return new Intl.NumberFormat(intlLocale, {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

/**
 * Nominal dalam mata uang tertentu, terlepas dari mata uang bisnis.
 *
 * Dipakai halaman langganan: harga ditampilkan dalam mata uang negara pemilik
 * (`display_currency` dari `/subscription-prices`) sementara tagihannya tetap
 * IDR, dan keduanya harus bisa muncul di layar yang sama.
 */
export function formatMoneyIn(value: number, currencyCode: string): string {
  const d = decimalsFor(currencyCode)
  return new Intl.NumberFormat(intlLocale, {
    style: 'currency',
    currency: currencyCode.toUpperCase(),
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(value)
}

/**
 * Mengubah nominal satuan-terkecil dari API menjadi nilai tampil.
 *
 * Backend mengirim `display_amount` dalam satuan terkecil mata uangnya — 1480
 * untuk ¥1.480, tetapi 2500 untuk RM25,00. Tanpa pembagian ini, harga ringgit
 * akan tampil seratus kali lipat.
 */
export function minorToMajor(amount: number, currencyCode: string): number {
  return amount / 10 ** decimalsFor(currencyCode)
}

/**
 * Kuantitas dan stok — sampai tiga desimal, tanpa nol di belakang.
 *
 * Dipisahkan dari [formatNumber] karena stok bahan baku memang berpecahan
 * (0,25 kg) sementara hitungan transaksi tidak pernah begitu. Pemisah ribuannya
 * tetap mengikuti bahasa: "1.250" dibaca seribu dua ratus lima puluh dalam
 * bahasa Indonesia dan satu koma dua lima dalam bahasa Inggris.
 */
export function formatQuantity(value: number): string {
  return new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 3 }).format(value)
}

/** Angka tanpa lambang mata uang — untuk kuantitas, stok, dan hitungan. */
export function formatNumber(value: number, fractionDigits = 0): string {
  return new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value)
}

/** Persen dari angka 0–100, mis. `51,0%`; pemisah desimalnya ikut bahasa. */
export function formatPercent(value: number, fractionDigits = 1): string {
  return `${formatNumber(value, fractionDigits)}%`
}

/** Nama hari menurut bahasa dasbor; 0 = Minggu (1 Jan 2023 hari Minggu). */
export function formatWeekday(day: number): string {
  return new Intl.DateTimeFormat(intlLocale, { weekday: 'long' }).format(new Date(2023, 0, 1 + day))
}

/** Tanggal singkat, mis. `14 Apr 2025`. */
export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat(intlLocale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date))
}

/** Tanggal beserta jam. */
export function formatDateTime(date: string | Date): string {
  return new Intl.DateTimeFormat(intlLocale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date))
}

/**
 * Mata uang yang boleh dipilih pemilik, sejalan dengan `helper.currencyDecimals`
 * di backend dan `AppFormat.supportedCurrencyCodes` di aplikasi kasir.
 *
 * Backend menolak kode di luar daftar ini (`IsSupportedCurrency`), jadi ketiganya
 * harus disetel bersamaan bila ada mata uang baru.
 */
export const SUPPORTED_CURRENCIES = Object.keys(CURRENCY_DECIMALS)

/**
 * Lambang mata uang untuk sebuah kode, apa pun bahasa yang sedang aktif.
 *
 * Dipakai pemilih mata uang supaya pemilik melihat lambang yang akan benar-benar
 * muncul di struk — bukan kode ISO yang tidak berarti apa-apa baginya. Intl
 * dipakai alih-alih tabel tulis tangan agar lambangnya konsisten dengan yang
 * dipakai `formatMoney`.
 */
export function symbolFor(currencyCode: string): string {
  try {
    const parts = new Intl.NumberFormat(intlLocale, {
      style: 'currency',
      currency: currencyCode,
      maximumFractionDigits: 0,
    }).formatToParts(0)
    return parts.find((p) => p.type === 'currency')?.value ?? currencyCode
  } catch {
    return currencyCode
  }
}

/**
 * Apakah satuan ini diukur dalam VOLUME, bukan berat.
 *
 * Produk "kiloan" di Loka sebenarnya berarti "diukur", dan minyak curah diukur
 * dalam liter. Cerminan `isVolumeUnitName` di aplikasi kasir — keduanya harus
 * sepakat, karena 500 yang dicetak dashboard sebagai "0,5 kg" dicetak struk
 * sebagai "0,5 L".
 */
export function isVolumeUnitName(name?: string | null): boolean {
  const value = (name ?? '').trim().toLowerCase()
  return (
    value === 'l' ||
    value === 'ml' ||
    value === 'ltr' ||
    value.includes('liter') ||
    value.includes('litre')
  )
}

/**
 * Satuan TAMPIL barang terukur, milik tiap produk (`products.weight_unit`).
 *
 * Penyimpanan tidak pernah ikut berubah: stok dan kuantitas tetap GRAM (atau
 * mililiter) dan harga produk tetap per KILOGRAM (atau liter). Satuan ini hanya
 * menentukan cara angka itu ditulis dan dibaca — bawang yang dijual per ons
 * tampil "Rp5.000/ons" dan "2 ons", bukan "Rp50.000/kg" dan "0,2 kg".
 * Untuk barang bersatuan volume, kg/ons/gram dibaca L/100 mL/mL.
 */
export type WeightUnit = 'kg' | 'ons' | 'gram' | 'meter' | 'cm' | 'm2'
export const WEIGHT_UNITS: WeightUnit[] = ['kg', 'ons', 'gram']

/**
 * Satuan PANJANG (toko bangunan: kabel, selang, pipa potong). Skalanya sejajar
 * dengan berat — kuantitas tersimpan dalam MILIMETER (1 m = 1000) dan harga
 * per METER — jadi hitungan server tidak berubah. Cerminan `lengthUnits` di
 * aplikasi kasir dan `entity.WeightUnitMeter` di server.
 */
export const LENGTH_UNITS: WeightUnit[] = ['meter', 'cm']

/**
 * Satuan LUAS: banner, kaca, gorden. Tersimpan dalam seperseribu m² (1 m² =
 * 1000), harga per m². Cerminan `areaUnits` di aplikasi kasir.
 */
export const AREA_UNITS: WeightUnit[] = ['m2']

/** Satuan produk yang dijual per luas: "m²", "m2", "Meter Persegi". */
export function isAreaUnitName(name?: string | null): boolean {
  const value = (name ?? '').trim().toLowerCase()
  return value === 'm2' || value === 'm²' || value.includes('persegi')
}

/** Satuan produk yang dijual per panjang: "Meter", "m", "mtr", "cm". */
export function isLengthUnitName(name?: string | null): boolean {
  const value = (name ?? '').trim().toLowerCase()
  if (isAreaUnitName(value)) return false
  return value === 'm' || value === 'mtr' || value === 'cm' || value.includes('meter')
}

export function isLengthWeightUnit(unit?: string | null): boolean {
  return LENGTH_UNITS.includes(normalizeWeightUnit(unit))
}

/** Pilihan satuan jual untuk produk bersatuan [unitName]. */
export function measureUnitsFor(unitName?: string | null): WeightUnit[] {
  if (isAreaUnitName(unitName)) return AREA_UNITS
  return isLengthUnitName(unitName) ? LENGTH_UNITS : WEIGHT_UNITS
}

/** Satuan dari server; kosong atau tak dikenal berarti kg — bawaan produk lama. */
export function normalizeWeightUnit(unit?: string | null): WeightUnit {
  const v = (unit ?? '').trim().toLowerCase()
  if (v === 'ons') return 'ons'
  if (v === 'gram' || v === 'g') return 'gram'
  if (v === 'meter' || v === 'm' || v === 'mtr') return 'meter'
  if (v === 'cm') return 'cm'
  if (v === 'm2' || v === 'm²') return 'm2'
  return 'kg'
}

/** Banyaknya gram (atau mililiter, atau milimeter) dalam satu satuan. */
export function weightUnitScale(unit?: string | null): 1000 | 100 | 10 | 1 {
  const u = normalizeWeightUnit(unit)
  return u === 'kg' || u === 'meter' || u === 'm2' ? 1000 : u === 'ons' ? 100 : u === 'cm' ? 10 : 1
}

/** Label satuan: "kg"/"ons"/"gram", "L"/"100 mL"/"mL" untuk volume, "m"/"cm" untuk panjang. */
export function weightUnitLabel(unit?: string | null, unitName?: string | null): string {
  const u = normalizeWeightUnit(unit)
  if (u === 'meter') return 'm'
  if (u === 'cm') return 'cm'
  if (u === 'm2') return 'm²'
  if (isVolumeUnitName(unitName)) return u === 'kg' ? 'L' : u === 'ons' ? '100 mL' : 'mL'
  return u
}

/** Harga per kg/L dari server → harga per satuan jual produk. */
export function pricePerWeightUnit(perKilo: number, unit?: string | null): number {
  return (perKilo * weightUnitScale(unit)) / 1000
}

/**
 * Kuantitas terukur apa adanya dari server — barang kiloan menyimpannya dalam
 * satuan terkecil: GRAM untuk berat, MILILITER untuk volume.
 *
 * Tanpa pembagian ini, beras 350,35 kg muncul sebagai "350350" dan pemilik yang
 * membacanya akan mengira gudangnya berisi tiga ratus ribu karung.
 */
export function formatStockQuantity(
  value: number,
  isWeightBased?: boolean,
  unitName?: string | null,
  weightUnit?: string | null,
): string {
  if (!isWeightBased) return formatQuantity(value)
  return `${formatQuantity(value / weightUnitScale(weightUnit))} ${weightUnitLabel(weightUnit, unitName)}`
}

/** Label satuan yang dipakai kolom isian barang terukur, mis. "kg", "ons", "L". */
export function measuredUnitLabel(unitName?: string | null, weightUnit?: string | null): string {
  return weightUnitLabel(weightUnit, unitName)
}

/** Jumlah barang kiloan (gram): 250 → "250 g", 1500 → "1,5 kg". */
export function formatGrams(g: number): string {
  return g >= 1000 ? `${(g / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg` : `${g} g`
}
