/**
 * Akun demo production untuk mitra: dipakai bersama saat presentasi ke calon
 * pelanggan. Data ini sama dengan seeder loka-kasir-service/cmd/seed-demo.
 *
 * SATU akun pemilik berisi semua bisnis demo: setelah masuk, ganti bisnis
 * lewat pengganti bisnis di aplikasi — tidak perlu login ulang. Karyawan
 * tetap masuk per bisnis dengan username <peran>@<kode-toko>.
 *
 * Kata sandi dan PIN sengaja ditulis di sini: bisnis demo bertanda is_demo dan
 * backend (middleware BlockDemoBusiness) menolak penggantian kata sandi,
 * email, PIN, ubah/hapus karyawan, dan hapus akun untuk bisnis demo, jadi
 * satu orang tidak bisa mengunci mitra lain.
 *
 * PIN berbeda per peran (sama di semua bisnis): login PIN di perangkat kasir
 * mengambil karyawan pertama yang PIN-nya cocok, jadi PIN tidak boleh kembar.
 */

export const DEMO_EMAIL = 'demo@lokakasir.id'
export const DEMO_PASSWORD = 'admin123'
/** PIN pemilik (persetujuan void, batal sewa, dll.). */
export const DEMO_PIN = '3214'

export const DEMO_PINS = {
  Kasir: '5836',
  Supervisor: '4729',
  Waiter: '6183',
  Dapur: '7395',
  Gudang: '8261',
  Staf: '9174',
  Staf2: '2957',
} as const

export interface DemoLogin { role: string; name: string; username: string; pin: string }

export interface DemoAccount {
  /** Nama bisnis di pengganti bisnis. */
  name: string
  type: string
  staff: DemoLogin[]
  note?: string
}

const team = (slug: string, kasir: string, supervisor: string, ...extra: DemoLogin[]): DemoLogin[] => [
  { role: 'Kasir', name: kasir, username: `kasir@${slug}`, pin: DEMO_PINS.Kasir },
  { role: 'Supervisor', name: supervisor, username: `supervisor@${slug}`, pin: DEMO_PINS.Supervisor },
  ...extra,
]
const waiter = (slug: string, name: string): DemoLogin => ({ role: 'Waiter', name, username: `waiter@${slug}`, pin: DEMO_PINS.Waiter })
const dapur = (slug: string, name: string): DemoLogin => ({ role: 'Dapur', name, username: `dapur@${slug}`, pin: DEMO_PINS.Dapur })

export const demoAccounts: DemoAccount[] = [
  { name: 'Rumah Makan Sari Rasa', type: 'Restoran: meja, dapur, waiter, titipan', staff: team('demokuliner', 'Nur Aini', 'Bayu Saputra', waiter('demokuliner', 'Dimas Prasetyo'), dapur('demokuliner', 'Joko Susilo')) },
  { name: 'Toko Berkah Jaya', type: 'Minimarket: stok, gudang, titipan', staff: team('demoritel', 'Rani Oktaviani', 'Fajar Nugroho', { role: 'Gudang', name: 'Agus Salim', username: 'gudang@demoritel', pin: DEMO_PINS.Gudang }) },
  { name: 'Laundry Bersih Kilat', type: 'Laundry: antrean pekerjaan', staff: team('demojasa', 'Lina Marlina', 'Yoga Pratama', { role: 'Staf produksi', name: 'Wulan Sari', username: 'produksi@demojasa', pin: DEMO_PINS.Staf }) },
  { name: 'Cue Point Biliar', type: 'Biliar: sewa meja bertimer', staff: team('demorental', 'Rizky Maulana', 'Teguh Santoso') },
  { name: 'Ironfit Gym', type: 'Gym & fitness: member, check-in', staff: team('demogym', 'Putri Ayu', 'Hendro Kusuma', { role: 'Trainer', name: 'Coach Raka', username: 'trainer@demogym', pin: DEMO_PINS.Staf }) },
  { name: 'Tirta Swim School', type: 'Les renang: paket sesi ber-coach', staff: team('demorenang', 'Anisa Rahma', 'Dedi Kurniawan') },
  { name: 'Warung Bu Yati', type: 'Warung: kasbon, satuan dus, PO', staff: team('demowarung', 'Sri Wahyuni', 'Bambang Hartono') },
  { name: 'Zona Main PS', type: 'Rental PS: paket jam, jadwal siang/malam, QR meja', staff: team('demops', 'Arif Hidayat', 'Rendy Saputra') },
  { name: 'Kopi Teduh', type: 'Kafe: GoFood/GrabFood, reservasi meja', staff: team('demofnb', 'Citra Lestari', 'Galih Permana', waiter('demofnb', 'Yusuf Ramadhan'), dapur('demofnb', 'Tari Anggraini')) },
  { name: 'Salon Cantika', type: 'Salon: stylist, komisi, paket sesi', staff: team('demosalon', 'Melati Sukma', 'Ratna Dewi', { role: 'Stylist', name: 'Rina', username: 'rina@demosalon', pin: DEMO_PINS.Staf }, { role: 'Stylist', name: 'Dewi', username: 'dewi@demosalon', pin: DEMO_PINS.Staf2 }) },
  { name: 'Padel Hijau Club', type: 'Booking lapangan online', staff: team('demolapangan', 'Nadia Safitri', 'Kevin Halim'), note: 'Link booking: Pengaturan → Booking online di bisnis ini' },
  { name: 'Seblak Teh Nia', type: 'Restoran cepat saji: layar dapur', staff: team('demoseblak', 'Euis Kurnia', 'Asep Sunandar', dapur('demoseblak', 'Neng Ratih')) },
]

/** Satu bisnis dalam format WhatsApp (*tebal*). */
export function demoAccountText(a: DemoAccount, withCredentials = true): string {
  const lines = [`*${a.name}* (${a.type})`, ...a.staff.map((s) => `${s.role} (${s.name}): ${s.username} · PIN ${s.pin}`)]
  if (a.note) lines.push(a.note)
  if (withCredentials) lines.push(`Login pemilik: ${DEMO_EMAIL} · Password: *${DEMO_PASSWORD}* · PIN pemilik: *${DEMO_PIN}*`, `Masuk sebagai pemilik, lalu ganti bisnis ke *${a.name}*.`)
  return lines.join('\n')
}

/** Semua bisnis sekaligus, siap tempel di WhatsApp. */
export function allDemoAccountsText(): string {
  return [
    '*AKUN DEMO LOKA KASIR*',
    `Login pemilik (semua bisnis): *${DEMO_EMAIL}*`,
    `Password semua akun: *${DEMO_PASSWORD}*`,
    `PIN pemilik: *${DEMO_PIN}*`,
    'Setelah masuk, ganti bisnis lewat menu pengganti bisnis. Karyawan masuk per bisnis dengan username & PIN di bawah.',
    ...demoAccounts.map((a, i) => `${i + 1}. ${demoAccountText(a, false)}`),
  ].join('\n\n')
}
