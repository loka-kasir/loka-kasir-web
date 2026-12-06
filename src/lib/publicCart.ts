import type { SelfOrderItem } from '@/api/public'
import type { PriceTier, Product } from '@/types'

/** Satu baris keranjang menu publik, sebatas yang dibutuhkan untuk memesan. */
export interface CartLineForOrder {
  qty: number
  payload: SelfOrderItem
}

/**
 * Item pesanan yang dikirim ke server dari isi keranjang.
 *
 * Jumlahnya diambil dari baris keranjang, BUKAN dari payload. Payload dibuat
 * sekali saat item pertama kali masuk keranjang dengan quantity 1, sedangkan
 * tombol + dan − hanya mengubah `qty` barisnya. Dulu payload dikirim apa
 * adanya: "Es teh × 3" di keranjang tercatat "Es teh × 1" di server — kasir
 * menerima jumlah yang salah, dan pesanan yang dibayar QRIS di depan ditagih
 * kurang dari total yang dilihat pembeli.
 */
export const orderItemsFromCart = (lines: CartLineForOrder[]): SelfOrderItem[] =>
  lines
    .filter((l) => l.qty > 0)
    .map((l) => ({ ...l.payload, quantity: l.qty }))

/**
 * Harga satuan untuk pembelian sebanyak `units`: tingkat grosir dengan jumlah
 * minimum terbesar yang sudah tercapai, dan hanya bila lebih murah dari
 * `base`. Aturannya sama persis dengan server (`PriceTiers.UnitPrice`) —
 * total yang dilihat pembeli harus sama dengan tagihan QRIS-nya.
 */
export const tierUnitPrice = (tiers: PriceTier[] | undefined, units: number, base: number): number => {
  let best: PriceTier | undefined
  for (const t of tiers ?? []) {
    if (t.min_qty <= 0 || units + 1e-9 < t.min_qty) continue
    if (!best || t.min_qty > best.min_qty) best = t
  }
  if (!best || best.price <= 0 || best.price >= base) return base
  return best.price
}

/** Baris keranjang yang tahu harga grosirnya. */
export interface PricedCartLine {
  qty: number
  /** Harga satuan biasa, sudah termasuk add-on. */
  unitPrice: number
  /** Harga katalog produk/varian tanpa add-on — dasar tingkat grosir. */
  basePrice: number
  tiers?: PriceTier[]
  /** Harga member produk/varian (tanpa add-on), bila lebih murah dari katalog. */
  memberPrice?: number | null
}

/**
 * Harga katalog yang ditagih untuk baris ini: grosir, lalu harga member bila
 * pembelinya member dan harganya lebih murah lagi — sama dengan server
 * (`SellUnitPriceSource`).
 */
const lineBasePrice = (l: PricedCartLine, member: boolean): number => {
  const price = tierUnitPrice(l.tiers, l.qty, l.basePrice)
  return member && l.memberPrice != null && l.memberPrice > 0 && l.memberPrice < price ? l.memberPrice : price
}

/** Harga satuan yang ditagih: add-on tetap ditambahkan di atas harga katalog. */
export const lineUnitPrice = (l: PricedCartLine, member = false): number =>
  l.unitPrice - (l.basePrice - lineBasePrice(l, member))

export const lineTotal = (l: PricedCartLine, member = false): number => lineUnitPrice(l, member) * l.qty

/** Baris ini memakai harga member (bukan harga biasa atau grosir). */
export const lineUsesMemberPrice = (l: PricedCartLine, member: boolean): boolean =>
  lineBasePrice(l, member) < tierUnitPrice(l.tiers, l.qty, l.basePrice)

/** Kunci barang untuk batas stok: produk dan varian dihitung terpisah. */
export const stockKey = (p: Pick<SelfOrderItem, 'item_type' | 'reference_id'>): string =>
  `${p.item_type}:${p.reference_id}`

/**
 * Jumlah terbanyak yang bisa dipesan pembeli per barang, menurut stok outlet
 * di menu publik. Barang yang tidak ada di peta ini tidak dibatasi.
 *
 * Aturannya sama dengan pemeriksaan server saat memesan (checkPublicOrderStock):
 * hanya barang yang dilacak stoknya dan tidak mengabaikan cek stok; varian
 * mengikuti setelannya sendiri bila diisi, selain itu produknya. Produk
 * timbang dilewati — stoknya tersimpan dalam gram.
 *
 * Dulu keranjang tidak membaca stok sama sekali: stok 1 bisa dimasukkan 10,
 * dan pembeli baru tahu saat pesanannya ditolak di akhir.
 */
export const stockLimits = (products: Product[]): Map<string, number> => {
  const limits = new Map<string, number>()
  for (const p of products) {
    if (p.is_weight_based) continue
    if (p.has_variant) {
      for (const v of p.variants ?? []) {
        const tracked = v.track_stock ?? p.track_stock
        const ignore = v.ignore_stock_check ?? p.ignore_stock_check
        if (tracked && !ignore) limits.set(stockKey({ item_type: 'VARIANT', reference_id: v.id }), Math.max(0, v.stock ?? 0))
      }
    } else if (p.track_stock && !p.ignore_stock_check) {
      limits.set(stockKey({ item_type: 'PRODUCT', reference_id: p.id }), Math.max(0, p.stock ?? 0))
    }
  }
  return limits
}

/** Jumlah barang ini yang sudah ada di keranjang, semua baris (add-on beda) dijumlah. */
export const qtyInCart = (lines: CartLineForOrder[], key: string): number =>
  lines.reduce((sum, l) => (stockKey(l.payload) === key ? sum + l.qty : sum), 0)
