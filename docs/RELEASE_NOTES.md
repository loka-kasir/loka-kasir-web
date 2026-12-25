# Jadwal kelas mundur & paket bervarian — (belum dirilis)

Memerlukan backend **1.24.0**; sejalan dengan aplikasi **1.71.5+17105**. Deploy
web **sesudah** service 1.24.0.

- Kelas & jadwal: hapus sesi (juga yang sudah dibatalkan), "Rapikan jadwal"
  untuk menghapus massal sesi batal dan sisa kelas terhapus, serta navigasi 14
  hari mundur/maju.
- Buat jadwal: pilih tanggal mulai (sampai 92 hari ke belakang) dan jumlah
  minggu. Hapus kelas ikut menghapus sesi mendatangnya.
- Detail member, tambah masa aktif: "Mulai tanggal" sampai 92 hari ke belakang.
- Daftar Online: varian paket tampil dengan harganya masing-masing (dari server,
  halaman ini tidak berubah).

# Release 1.20.0 — (belum dirilis)

Memerlukan backend **1.21.0** (`GET /membership/accounting-addon`, `bundle`
di checkout Pro, endpoint publik booking unit); sejalan dengan aplikasi
**1.71.0+17100**. Deploy web **sesudah** service 1.21.0: push ke `main`
langsung terbit, dan modul akuntansi di web ini menunggu jawaban add-on.

**Add-on Akuntansi**
- Modul akuntansi dibungkus gerbang add-on (`GET /membership/accounting-addon`):
  belum punya → penawaran Rp29rb/bulan atau Rp290rb/tahun, beli di Langganan;
  add-on berakhir → hanya baca. Usaha lama gratis sampai paket Pro yang sedang
  berjalan habis (pita "Gratis untuk Anda sampai …"); add-on mulai ditagih di
  pembayaran berikutnya lewat pilihan di checkout gabungan.

**Checkout Pro satu tagihan**
- Modal bayar Pro bulanan/tahunan menampilkan "Tambahan untuk paket ini":
  outlet tambahan (outlet lunas tidak terhapus saat modal ditutup), member
  aktif, Akuntansi; semua dikirim sebagai `bundle` dalam satu tagihan.
- Paket 3 tahun tidak ditawarkan lagi.

**Booking unit online** (QR Unit Kosong, Pro)
- Halaman publik `PublicUnitBookingPage`: pelanggan memilih unit, tanggal,
  jam, dan durasi dari halaman Unit Kosong, lalu bisa membayar QRIS di muka
  bila QRIS online toko aktif.
- `UnitBookingManagePage` (link kelola dari token pesanan): lihat pesanan,
  bayar, batalkan, atau hubungi toko lewat WhatsApp.
- Halaman Unit Kosong mendapat saringan "Dipesan" (unit dengan pesanan berikutnya) dan, bila booking online menyala, unit bisa dipesan untuk nanti.

**Riwayat**
- Ringkasan uang masuk mengikuti saringan, rincian Tunai/Transfer/QRIS bisa
  diklik untuk menyaring daftar nota.

# Release 1.19.0 — 14 Desember 2026

Memerlukan backend **1.20.0** (akun lawan kas, lokasi kelas, `stock_untracked`,
`unit_name`); sejalan dengan aplikasi **1.70.0+17000**. Field baru semuanya
opsional, jadi web ini tetap jalan di service lama. Bagian bertanda *sudah
live* ter-deploy lebih dulu dari `main`.

**Tanya Loka AI**
- Panel Tanya Loka di header kini chat sendiri (`TanyaLokaChat.tsx`,
  `api/tanyaLoka.ts`), bukan iframe situs. Pertanyaan dikirim ke
  `POST /tanya-loka` (backend 1.20.0) dengan token dan outlet aktif; jawaban
  AI dialirkan lewat `fetch` dan bisa membaca angka toko sesuai izin akun.
  Batas 30 pertanyaan/jam per usaha (429) dan galat lain menampilkan tautan
  Buku Panduan. Di service lama (tanpa rute) panel menampilkan pesan galat.
- Jatah 50 pertanyaan AI per pengguna per bulan: "Sisa N dari 50" di atas
  kolom ketik (`GET /tanya-loka/quota`, header `X-Tanya-Loka-Remaining`).
  Habis (429 `TANYA_LOKA_QUOTA`) = keterangan tanggal isi ulang plus tautan
  Buku Panduan, FAQ, dan WhatsApp admin berisi pertanyaannya.
- Tautan WhatsApp di panel dihapus *sudah live* (`ba19bd2`).

**Daftar Online**
- Kartu pilihan coach di halaman daftar (`SignupPage.tsx`) kini menampilkan
  foto coach (`coaches[].photo_url`, backend 1.20.0); tanpa foto = inisial
  nama. Pengaturan Daftar Online menampilkan foto kecil di tiap coach;
  unggahnya dari aplikasi 1.70.0.

**Kas & Rekening**
- **Akun lawan** di modal Catat Uang Masuk/Keluar (`CashEntryModal.tsx`):
  pemilih perkiraan dari `GET /finance/cash-counter-accounts`; kosong = ikut
  pemetaan kategori. Rincian mutasi menampilkan "Akun lawan: kode · nama".
- **Tanggal saldo awal** di form akun (`CashAccountFormModal.tsx`,
  `opening_date`), *sudah live* (`6b909e5`). Kosong = tanggal akun dibuat;
  jurnal saldo awal ikut bertanggal itu. Dari pertanyaan pelanggan yang
  memindahkan neraca per 31 Oktober.

**Laporan**
- **Tanggal terima** di form Terima Barang (`received_date`, bawaan hari ini,
  paling awal tanggal PO), *sudah live* (`b25f643`).
- **Nilai Persediaan per tanggal** (`InventoryValuationPage.tsx`), *sudah live*
  (`447b8c4`): pilihan
  Per tanggal (`as_of`), kotak **Cocokkan dengan Neraca** (nilai stok, saldo
  akun Persediaan, selisih + penyebab umum) bila server mengirim `ledger`
  (pemegang laporan keuangan, semua outlet), CSV `nilai-persediaan-<tanggal>`.
  Neraca menerima `?as_of=` dari tautan Buka Neraca.
- **Kartu stok** memberi nama mutasi peminjaman barang dari aplikasi: "Dipinjam
  pelanggan" (`LOAN`) dan "Kembali dari pinjaman" (`LOAN_RETURN`), dengan
  nomor nota PJ sebagai referensi. Layar peminjaman sendiri hanya di aplikasi.
- **Ringkasan Penjualan: tab Produk + Unduh rincian item**, *sudah live*
  (`ddfb9b0`): `group_by=product` dan `/sales-report/items` (satu baris per
  barang per nota, peringatan bila terpotong).
- **Produk terlaris memakai satuan produk** (`ReportsPage.tsx`,
  `unit_name`): "12 jam", "56 kg"; tanpa satuan tetap "pcs".

**Pembelian**
- **Peringatan Lacak Stok mati** di Terima Barang (kotak peringatan + catatan
  per baris) dan di baris form PO baru (`stock_untracked`).

**Gym & Renang**
- **Lokasi latihan kelas** (`GymClassesPage.tsx`): nama tempat & link peta di
  form kelas, tautan Buka di Maps di tabel, dialog **Ganti lokasi** per sesi
  (`PUT /gym/class-sessions/:id/location`).
- **Daftar online**: detail paket dibuka sebagai halaman sendiri (gambar besar
  + deskripsi lengkap), daftar paket tidak lagi memanjang.

---

# Release 1.18.0 — 12 Desember 2026

Memerlukan backend **1.19.0**; sejalan dengan aplikasi **1.69.0+16900**.

- **QR Unit Kosong** (`/unit/:token`, `RentalBoardPage.tsx`): papan publik
  unit sewa per outlet (kosong, dipakai + perkiraan selesai, jeda, dipesan),
  diperbarui tiap 20 detik. Pemilik membuka **QR Unit Kosong** di halaman Meja
  (bila outlet punya unit sewa) untuk mencetak, mengunduh, menyalin, atau
  mengganti link.
- **Petugas Timbang (SCALE)** tampil sebagai peran sistem di Hak Akses.
- **Honor coach per murid hadir**: tarif paket bisa per pertemuan atau per
  murid yang check-in (`rate_basis`).
- **Absen otomatis saat buka kasir** di Pengaturan Absensi
  (`attendance_auto_on_shift`, bawaan mati).
- **Mitra**: kode aktif begitu mendaftar, verifikasi cukup rekening (tanpa
  KTP), dan bagian **Akun demo** di Bahan Jualan dengan tombol salin ke
  WhatsApp.

---

# Release 1.17.0 — 7 Desember 2026

Memerlukan backend **1.18.0** (rekening & coach di info daftar,
`renew-transfer`, jadwal private, `coach_note` di daftar check-in); sejalan dengan aplikasi **1.68.0+16800**.

**Daftar online bertahap** (`SignupPage.tsx`, `/daftar/:token`)
- Wizard 4 langkah: data siswa & orang tua/wali → paket & coach → bayar →
  selesai. Paket tampil sebagai baris dengan gambar 64px (atau ubin gradasi),
  nama, keterangan, dan harga, seperti menu publik.
- Bayar **QRIS** atau **transfer bank** (rekening dari pengaturan toko,
  tombol salin, kirim bukti ke WhatsApp Admin). Tanpa rekening: pendaftar
  diminta menanyakannya lewat WhatsApp.
- Selesai: **2 QR** — QR absen (`LKM:<kode kartu>`, bisa dicetak) dan QR
  data siswa ke halaman member.
- `lib/textCase.ts`: `bank_name` tidak di-title-case ("BCA" tetap "BCA").

**Promo di menu QR** (`MenuPromo.tsx`, `PublicMenuPage.tsx`): banner promo
(geser, maks 5) di atas menu QR meja & pesan online, dan popup gambar yang
tampil sekali per 12 jam per HP. Data dari `promo_banners`/`promo_popup` menu
publik (service 1.18.0); kedua kolom opsional, jadi service lama tetap aman.
Belum ada layar web untuk mengatur promo — diatur dari aplikasi kasir
(Pengaturan → Toko → Promo Menu QR).

**Paritas dengan aplikasi kasir — Gym & Renang** (menu hanya untuk vertikal
`GYM`/`RENANG`, `MEMBERSHIP_VERTICALS`; izin `member.manage`/`member.checkin`
ditambahkan ke `PERMS`)
- `/gym/members` (Member & Murid): tab Aktif/Hampir habis/Kedaluwarsa/Cuti
  dengan jumlah, cari nama/HP/kode kartu, paket, masa aktif, coach.
- `/gym/members/:id`: paket per akses (status, masa aktif, kuota, coach,
  **jadwal private**), Cuti, Tambah hari, Pasang/Ganti coach, **Atur jadwal**
  (`PUT /gym/members/:id/private-slots`), akhiri cuti, batalkan periode,
  riwayat latihan dengan **catatan coach** yang bisa ditulis pengelola
  (`PUT /gym/checkins/:id/note`), kartu member (QR, buka halaman member,
  ganti kartu).
- `/gym/classes` (Kelas & Jadwal): templat kelas mingguan (hari, jam, durasi,
  kuota, coach, khusus paket), buat jadwal 4 minggu, sesi 14 hari, batalkan.
- `/gym/coaches`: rekap coach per bulan + **tarif honor** per paket & per kelas
  (`GET/PUT /payroll/session-rates`, pemilik).
- `/gym/plans` (Paket Member): masa aktif & kuota pertemuan per paket.
- `/gym/signup-settings` (Daftar Online): rekening transfer & coach yang tampil.

**Paritas — laporan & pengaturan**
- `/reports/dead-stock` Barang Tidak Laku (30/60/90 hari, modal tertahan, CSV;
  `GET /inventory-report/dead-stock`).
- `/settings/invoice` Faktur & Surat Jalan per outlet (logo, kop, catatan kaki,
  format nomor, termin, NPWP, salin ke semua outlet).
- `/settings/attendance` Pengaturan Absensi (jam masuk/pulang, toleransi telat,
  hari libur, uang hadir hangus, absen berbasis lokasi + koordinat outlet;
  pemilik).
- `/settings/sales-channels` Kanal Ojol (GoFood/GrabFood/ShopeeFood: nyala,
  markup, pembulatan, komisi; harga khusus per produk tetap dari aplikasi).
- `/products/sale-units` Satuan Jual (dus/pak: isi, harga, barcode;
  `PUT /product-sale-unit/product/:id`).
- `/products/session-packages` Paket Sesi (salon/jasa) dan
  `/products/time-packages` Paket Jam (rental) — produk yang memberi saldo
  sesi/menit.
- `/quotations` Penawaran Harga (lihat isi, ubah penerima & masa berlaku,
  batalkan; jadi nota tetap dari kasir).
- Saldo sesi (salon/jasa) & saldo jam (rental) per pelanggan dengan
  penyesuaian (`PackageBalancesModal` di Pelanggan).
- Pemantauan operasional (aksi uang tetap di kasir karena butuh shift):
  `/kitchen` Pesanan Dapur (ubah status item, semua siap, disajikan; muat
  ulang 10 dtk), `/job-queue` Antrean Kerja (pindah status sesuai jenis
  usaha; server menolak bila sudah diubah perangkat lain), `/timers` Timer Sewa
  (berjalan + riwayat 7 hari, jeda/lanjut/hentikan), `/booking/car-board`
  Papan Rental Mobil, `/tables-board` Meja & Pesanan Terbuka.
- Batch produk apotek sudah ada di halaman Kedaluwarsa (terima, ubah,
  sesuaikan, hapus).
- Lint seluruh repo bersih: QR kode sales (`mitra/SalesHomePage`) dibuat lewat
  `useQuery`, bukan setState di efek; `PublicQRAccess` diberi pengecualian
  beralasan (sinyal penjaga axios terpasang).
- Test: `src/pages/gym/gymPages.test.tsx`.

**Bahasa halaman publik**
- Bawaan selalu **Bahasa Indonesia** (`localeStore.initialLocale()` tidak
  lagi menebak dari zona waktu/negara). Tombol **ID/EN** (`LanguageToggle`)
  di header semua halaman publik; pilihan diingat. Halaman publik memanggil
  `usePublicLocale()` supaya ikut berganti bahasa.

---

# Release 1.16.1 — 2 Desember 2026

Memerlukan backend **1.17.1** (field `earn_step_idr`); sejalan dengan
aplikasi **1.64.1+16401**.

**Kelipatan poin loyalti bisa diatur**
- `LoyaltySettingsPage.tsx`: kolom baru "Kelipatan belanja" (Rp1 sampai
  Rp100.000.000) di atas kolom poin, dikirim sebagai `earn_step_idr`. Label
  & petunjuk kolom poin mengikuti kelipatan ("Poin per Rp50.000 yang
  dibelanjakan"); simulasi memakai Rp50.000, atau 2× kelipatan bila
  kelipatannya di atas Rp25.000 (`lib/loyaltyRates.ts`, rumus sama dengan
  server: dibulatkan ke bawah per kelipatan).
- Saklar nyala/mati ikut mengirim kelipatan yang tersimpan. Backend lama
  tanpa `earn_step_idr` dibaca sebagai Rp1.000.
- Tipe: `LoyaltyConfig.earn_step_idr?`, `UpsertLoyaltyConfigPayload.earn_step_idr?`.

**Cara pakai**: Pengaturan Loyalti → isi "Kelipatan belanja" (mis. 50000)
dan poinnya (mis. 1) → Simpan Pengaturan. Belanja Rp149.000 → 2 poin.

---

# Release 1.16.0 — 2 Desember 2026

Memerlukan backend **1.17.0**; sejalan dengan aplikasi **1.64.0+16400**.

**Harga berlabel (khusus toko retail)**
- `ProductFormModal.tsx` (tab Harga, di bawah harga grosir): bagian "Harga
  lain" — baris nama harga + harga (`PriceOptionRows.tsx`,
  `lib/priceOptions.ts`), maks. 5, nama 1–20 karakter, unik tanpa beda huruf
  besar, harga > 0. Dikirim sebagai `price_options` `[{label, price}]`.
- Hanya tampil bila `appMode === 'RETAIL'` dan produknya bukan varian,
  kiloan, harga bebas, atau harga dari ekstra. Usaha non-retail tidak
  mengirim `price_options` sama sekali (nilai tersimpan tidak tersentuh);
  produk retail yang kini tidak berhak mengirim `[]` bila sebelumnya punya.
- Tipe: `PriceOption`, `Product.price_options`, `TransactionItem.price_label`.
  Detail transaksi tidak berubah — nama baris dari server sudah memuat
  labelnya, mis. "Gula 1kg (Ecer)".

**Rental mobil (unit harian)**
- Halaman baru `/booking/car-units` (`CarUnitsPage.tsx`, menu Pengaturan ›
  Toko › Unit Mobil, khusus `RENTAL_MOBIL`, izin settings.edit): tambah/ubah/
  hapus unit dengan `billing_unit: 'DAY'`, tarif per hari, denda telat per
  jam, toleransi, jaminan bawaan. Sewa, serah terima, dan pengembalian tetap
  dari aplikasi kasir.
- Tipe `Court` menambah `billing_unit`, `daily_rate`, `late_fee_per_hour`,
  `late_grace_minutes`, `security_deposit`; `isDailyUnit()`.
- Kalender Lapangan & daftar Lapangan menyaring unit harian. `RENTAL_PS`
  ikut `RENTAL_VERTICALS` (dulu tertinggal).

**Cara pakai**: Produk → ubah/tambah produk → tab Harga → Harga lain →
Tambah harga → isi nama (mis. "Ecer") dan harganya → Simpan. Kasir di
aplikasi memilih harga ini saat menambahkan produk ke keranjang.

---

# Release 1.15.0 — 1 Desember 2026

Memerlukan backend **1.16.0**; sejalan dengan aplikasi **1.63.0+16300**.

**Pelanggan: tanggal terdaftar bisa diubah pemilik**
- `CustomersPage.tsx`: pemilik (`roleCode === 'OWNER'`) melihat ikon kalender
  di kolom Terdaftar (dan di kartu ponsel) yang membuka `RegisteredAtModal`
  (input `datetime-local`, dikirim RFC3339 ke
  `PUT /customer/:id/registered-at` lewat `setCustomerRegisteredAt`).
  Teks baru: `customerEditRegistered`, `customerRegisteredSaved`.

**Cara pakai**: Pelanggan → ikon kalender di samping tanggal kolom Terdaftar
→ pilih tanggal & jam → Simpan. Hanya terlihat untuk pemilik; daftar
langsung terurut ulang menurut tanggal barunya.

---

# Release 1.14.0 — 30 November 2026

Memerlukan backend **1.15.0**; sejalan dengan aplikasi **1.62.0+16200**.

**Kolam & kursus renang**
- `MemberCardPoolModal.tsx`: usaha `RENANG` diperlakukan seperti gym
  (`MEMBERSHIP_VERTICALS`), dan kartu cetaknya berjudul "KARTU MURID RENANG"
  (`mcpCardTitleSwim`).

**Purchase Order: subtotal bisa diisi**
- `PurchaseOrdersPage.tsx` (`purchaseOrderSubtotal.ts`): kolom Subtotal tiap
  baris kini input; harga satuan dibagi otomatis (4 desimal) dan subtotal yang
  diketik dipertahankan saat jumlah atau satuan diganti.

**Daftar & info harga** (`/daftar/:token`, `SignupPage.tsx`)
- Paket & harga tiket untuk pengunjung, formulir daftar (nama, HP, orang
  tua/wali, tanggal lahir, paket opsional), lalu QRIS paket dengan status
  yang dipantau dan tombol "Saya sudah bayar" untuk QRIS manual.

---

# Release 1.13.0 — 28 November 2026

Memerlukan backend **1.14.0**; sejalan dengan aplikasi **1.61.1+16101**. Aman
dipasang sebelum backend: tanpa `GET /payment-order/methods` pembayaran jatuh
ke halaman checkout Duitku seperti sebelumnya.

**Pembayaran langganan lewat Duitku API v2**
- `PaymentMethodPicker.tsx` (`usePaymentMethodPicker`): sebelum tagihan dibuat
  di Membership & Karyawan, pemilik memilih kanal (QRIS, E-Wallet, VA, Gerai,
  Kartu) dari `GET /payment-order/methods`; `payment_method` dikirim ke
  `POST /payment-order`. Menutup pemilih = tidak ada tagihan, tanpa toast galat.
  Gagal memuat daftar → halaman checkout Duitku.
- `PaymentOrderModal.tsx`: QRIS dirender (`qrcode`) dengan tombol Unduh QR, VA
  dengan tombol Salin; "Bayar Sekarang" jadi tautan "Buka halaman pembayaran"
  untuk kanal itu. Kotak "metode tersedia" hanya untuk halaman checkout.
- `lib/axios.ts`: respons `/payment-order/methods` tidak di-title-case
  (merusak "ShopeePay QRIS" menjadi "Shopeepay Qris").
- Tipe `PaymentOrder`: `payment_method`, `va_number`, `qr_string`.

---

# Release 1.12.0 — 28 November 2026

Memerlukan backend **1.13.0**; sejalan dengan aplikasi **1.60.2+16002**. Juga
menamai perubahan yang sudah ter-deploy bersama aplikasi 1.58.0 – 1.60.1.

**Sudah berjalan sejak aplikasi 1.58.0 – 1.60.1** (ringkas)
- Tanya Loka di dasbor (peluncur & panel bisa dipindah); Laporan & Produk di
  sidebar; Pelanggan & Kasbon tampil di Mode Sederhana.
- Koneksi Loka Kasir Accounting; laporan penjualan per outlet & tanggal.
- Daftar akun dengan verifikasi email + WhatsApp pemilik; diskon kode mitra
  sales Rp10.000 / 10%.
- Kolom omzet disembunyikan untuk karyawan bila server mengirim
  `X-Revenue-Hidden`; tombol kartu member di QR cek saldo hanya untuk gym.
- Batal/hapus pembelian dengan alasan; kuota 5 pengguna aktif/outlet & add-on
  slot; Kartu Member siap cetak (A4).

**Perbaikan hasil audit 1.12.0**
- **Pelanggan**: foto wajah tampil di daftar pelanggan (`photo_url`, dipasang
  dari aplikasi). Aktivasi kartu dengan nomor HP yang sudah terdaftar
  menawarkan menghubungkan ke pelanggan itu; form aktivasi menjelaskan efek
  kartu ke harga member.
- **Kartu member: desain tersimpan, cetak ulang, halaman kartu publik**
  (`MemberCardPoolModal.tsx`, `MemberCardPublicPage.tsx`, rute `/k/:business/:code`):
  desain dibaca dari server (sama dengan aplikasi) + tombol "Simpan desain
  kartu"; mencetak ikut menyimpan desain; tombol "Cetak ulang" per kartu
  terpakai; QR cetak memakai `qr_url`. Halaman publik menampilkan saldo
  titipan, poin, tingkat, dan masa aktif gym pemegang kartu.
- **Kartu member cetak** (`MemberCardPoolModal.tsx`): watermark "powered by
  lokakasir.id" di pratinjau dan lembar cetak kini diawali logo kecil Loka Kasir
  (`/icon-current.svg`), sama dengan PDF aplikasi.
- **Kartu Member**: daftar memuat semua halaman API (dulu berhenti di 200
  kartu — batch kedua tidak bisa diaktifkan maupun dicetak); lembar cetak hanya
  berisi kartu *tersedia* (dulu ikut mencetak kartu yang sudah dipakai
  pelanggan → kartu fisik kembar); margin cetak A4 8 mm + jarak 2 mm supaya 5
  baris kartu muat satu lembar (dulu baris ke-5 tumpah ke lembar berikutnya);
  baris "Buat N Kartu" tidak lagi meluap di lebar ponsel; seluruh teks modal
  (67 string) kini mengikuti bahasa (`mcp*`).
- **Beranda untuk karyawan dengan omzet disembunyikan**: kartu Pendapatan &
  Laba tidak lagi tampil sebagai Rp0.
- Menu QR publik: toast "… ditambahkan" mengikuti bahasa.
- Teks add-on pengguna (Inggris) tidak lagi "1 months / 1 users".
- `WhatsAppReminderCard` aman bila `localStorage` diblokir.
- Lint `MemberCardPoolModal` (`no-useless-assignment`).

**Cek**: `npx tsc -b` dan `vitest run` hijau. `npm run lint` masih menyisakan 2
galat lama di luar rentang ini (`SalesHomePage.tsx`, `PublicQRAccess.tsx`).

---

# Release 1.11.0 — 19 November 2026

Memerlukan backend **1.12.0**.

- Halaman Langganan: bagian **Kuota member gym** (pemakaian member aktif,
  tenggang, dan beli tambahan 150 / 400 / tanpa batas, bulanan atau tahunan)
  memakai pembayaran Duitku yang sama dengan Pro dan outlet. Hanya tampil
  untuk usaha yang memakai member gym.
- Bagian kuota memakai komponen `Button`, `Badge`, dan warna tema yang sama
  dengan halaman lain (termasuk mode gelap); tingkat yang sedang aktif
  ditandai label **Aktif**.

---

# Release 1.10.0 — 18 November 2026

Memerlukan backend **1.11.0**; terkait aplikasi **1.57.0+15700** dan app member
`loka-member-web` **1.0.0** (`member.lokakasir.id`).

- QR Cek Saldo toko: tombol **Buka kartu member** memakai nomor HP + kode yang
  sama, lalu membuka halaman kartu member di app member. Nomor yang belum
  punya masa aktif mendapat pesan "belum terdaftar sebagai member".
- Halaman kartu member sendiri pindah ke proyek terpisah `loka-member-web`.

**Sudah berjalan sejak 1.9.1** (dicatat di versi ini)
- Mitra: prospek, jadwal demo & tindak lanjut; pendaftaran mitra dan kit
  pemasaran yang bisa diunduh.
- Kas & Rekening: impor CSV dana masuk dan pencocokan dengan pembayaran kasir.
- Latihan kasir untuk merchant, pengelola varian produk dan stok per varian.
- Halaman QR pelanggan butuh Pro aktif (trial tetap bisa), saldo member di
  checkout QR menu, laporan setara iPos, Kas & Rekening, saklar Purchase Order,
  Rapor Toko & Rapor Kasir, komisi penjual, dan halaman booking/cek saldo.

---

# Release 1.9.1 — 18 Oktober 2026

Memerlukan backend 1.10.1; terkait aplikasi 1.42.1+14201.

- Hak Akses: izin baru **Atur Meja & QR** di kelompok Transaksi & Kasir,
  bawaan pemilik/admin/manajer. **Kelola Meja** kini untuk Tandai dipesan.
- Daftar Meja: tombol Tambah, Edit, Hapus, dan klik meja di tampilan denah
  hanya untuk pemegang Atur Meja & QR; tombol Tandai dipesan untuk pemegang
  Kelola Meja. Modal QR menyembunyikan **Buat ulang QR** tanpa izin itu.
- Tandai dipesan memakai `PUT /table/:id/status`, jatuh ke rute lama bila
  backend belum diperbarui.
- Konfirmasi hapus meja menyebut QR di meja itu berhenti berfungsi; menambah
  lagi meja bernomor sama menghidupkan QR lamanya.
- Halaman QR Cek Pesanan: tombol **Pesan baru** bila Pesan Online outlet
  terbuka (sudah di main sejak 1.9.0). Tautannya kini membuka Pesan Online
  langsung **makan di tempat** (`?service=dine_in` dari backend 1.10.1):
  pembeli yang memindai QR di kasir sudah di toko, jadi pilihan bawa pulang
  tidak ditawarkan.

Admin/manajer yang masuk sebelum backend 1.10.1 perlu masuk ulang agar
tombol meja tampil.

---

# Release 1.9.0 — 17 Oktober 2026

Memerlukan backend 1.10.0; terkait aplikasi 1.42.0+14200.

- **Meja gratis hari ini** di Daftar Meja: tombol hadiah per meja rental
  (gratiskan / batalkan hari ini) dan tombol **Acak meja gratis** untuk
  outlet terpilih — pemilik/admin, seperti jadwal promo sewa. Meja yang
  gratis berlencana **GRATIS hari ini**.
- Halaman QR rental (`/rental/<token>`) menampilkan "GRATIS hari ini" dan
  spanduk "Meja ini GRATIS hari ini — sesi pertama tanpa bayar"; permintaan
  mulai dikirim seperti biasa dan tercatat gratis di kasir. Selama sesi
  gratis berjalan, biaya sewa di halaman pelanggan tertulis "GRATIS hari
  ini", bukan argo.
- **Tidak dihitung omzet karyawan**: centang di form kategori dan form
  produk. Detail shift dan ekspor shift memuat **Omzet Karyawan** (tampil
  bila berbeda dari Total Penjualan).
- Form pelanggan: nomor telepon **wajib** untuk pelanggan baru dan tidak bisa
  dikosongkan bila sudah terisi (backend menolak tanpa nomor).
- Hak Akses: kelompok izin pelanggan berlabel **Pelanggan** (Kelola
  Pelanggan, Kelola Poin Pelanggan, **Tandai Member**). Centang Tandai Member
  untuk Kasir bila kasir boleh mendaftarkan member.

Rilis backend beserta migrasinya sebelum web agar endpoint baru tersedia.

---

# Release 1.8.0 — 16 Oktober 2026

Memerlukan backend 1.9.0; terkait aplikasi 1.40.0+14000.

- **Booking online lapangan** (`/booking/<token>`): pelanggan memilih tanggal, lapangan, durasi, dan jam kosong, lalu mengisi nama dan nomor WhatsApp.
- **QR rental dengan banyak pilihan**: pelanggan memilih paket sewa (normal per jam, paket jam, Paket Suka-Suka) sesuai jadwal yang berlaku; di luar jadwal QR menolak dengan pesan untuk bertanya ke kasir.
- **Meja dengan banyak produk sewa** dan pilihan per periode di Pengaturan promo sewa.
- Di meja yang punya banyak pilihan sewa, QR tidak lagi menampilkan jumlah paket: satu paket per permintaan, dan Perpanjang menambah satu paket. Meja dengan satu produk paket tetap bisa memilih jumlah paket.
- **PO produk**: tab Produk/Bahan baku saat membuat PO, satuan beli Dus, dan pratinjau harga modal saat terima barang ("Rp2.800 → Rp3.000 ▲7%") dengan saklar perbarui harga modal.
- PO baru langsung berstatus Dipesan, tab Draf dihilangkan, dan PO bisa dihapus selama belum ada barang diterima.
- **Pemisah ribuan** pada angka jumlah di stok, stok opname, kedaluwarsa, penitipan, laporan, katalog, pesanan publik, rental, dan langganan.

---

# Release 1.7.0 — 11 Oktober 2026

Memerlukan backend 1.8.0; terkait aplikasi 1.38.0+13800.

- Pengaturan promo sewa dengan harga rupiah dan jadwal berulang, hanya bagi pemilik/admin.
- Pelanggan QR rental melihat promo yang berlaku dan harga sesi yang terkunci.
- QR Cek Pesanan membuka tambahan item untuk nota yang sudah dicocokkan melalui nama lengkap/nomor nota/antrean.
- Nomor nota tujuan terlihat di menu dan keranjang. Pelanggan tidak perlu memasukkan kontak lagi; tambahan menunggu kasir dan tergabung ke nota asal.
- Rincian nota diperbarui otomatis setelah tambahan diterima; nota yang sudah selesai tidak dapat menerima tambahan.
- Katalog harga langganan mengikuti harga khusus akun dari backend; fitur referral sudah terintegrasi.

Rilis backend beserta migrasinya sebelum web agar endpoint baru tersedia. Tidak ada perubahan kredensial lokal dalam commit.
