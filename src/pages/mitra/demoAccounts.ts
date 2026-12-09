/**
 * Akun demo production untuk mitra: dipakai bersama saat presentasi ke calon
 * pelanggan. Data ini sama dengan seeder loka-kasir-service/cmd/seed-demo.
 *
 * Kata sandi dan PIN sengaja ditulis di sini: akun demo bertanda is_demo dan
 * backend (middleware BlockDemoBusiness) menolak penggantian kata sandi,
 * email, PIN, ubah/hapus karyawan, dan hapus akun untuk bisnis demo, jadi
 * satu orang tidak bisa mengunci mitra lain.
 */

export const DEMO_PASSWORD = 'admin123'
export const DEMO_PIN = '3214'

export interface DemoLogin { role: string; username: string }

export interface DemoAccount {
  name: string
  type: string
  owner: string
  staff: DemoLogin[]
  note?: string
}

const kasirSupervisor = (slug: string): DemoLogin[] => [
  { role: 'Kasir', username: `kasir@${slug}` },
  { role: 'Supervisor', username: `supervisor@${slug}` },
]

export const demoAccounts: DemoAccount[] = [
  { name: 'Kuliner', type: 'Restoran: meja, dapur, titipan', owner: 'demo.kuliner@lokakasir.id', staff: [{ role: 'Kasir', username: 'kasir@demokuliner' }, { role: 'Waiter', username: 'waiterdemo@warungdemolo2185' }] },
  { name: 'Ritel', type: 'Minimarket: stok, titipan', owner: 'demo.ritel@lokakasir.id', staff: [{ role: 'Kasir', username: 'kasir@demoritel' }] },
  { name: 'Jasa', type: 'Laundry: antrean pekerjaan', owner: 'demo.jasa@lokakasir.id', staff: [{ role: 'Kasir', username: 'kasir@demojasa' }] },
  { name: 'Penyewaan', type: 'Biliar: sewa bertimer', owner: 'demo.rental@lokakasir.id', staff: [{ role: 'Kasir', username: 'kasir@demorental' }] },
  { name: 'Seblak', type: 'Restoran', owner: 'demo.seblak@lokakasir.id', staff: kasirSupervisor('demoseblak') },
  { name: 'Gym', type: 'Gym & fitness: member, kelas', owner: 'demo.gym@lokakasir.id', staff: kasirSupervisor('demogym') },
  { name: 'Les Renang', type: 'Paket sesi ber-coach', owner: 'demo.renang@lokakasir.id', staff: kasirSupervisor('demorenang') },
  { name: 'Warung Kasbon', type: 'Kasbon, satuan dus, PO', owner: 'demo.warung@lokakasir.id', staff: kasirSupervisor('demowarung') },
  { name: 'Rental PS', type: 'Paket jam, jadwal siang/malam, QR meja', owner: 'demo.ps@lokakasir.id', staff: kasirSupervisor('demops') },
  { name: 'Kafe', type: 'GoFood/GrabFood, reservasi meja', owner: 'demo.fnb@lokakasir.id', staff: kasirSupervisor('demofnb') },
  { name: 'Salon', type: 'Stylist, komisi, paket sesi', owner: 'demo.salon@lokakasir.id', staff: [...kasirSupervisor('demosalon'), { role: 'Stylist', username: 'rina@demosalon' }, { role: 'Stylist', username: 'dewi@demosalon' }] },
  { name: 'Padel / Lapangan', type: 'Booking lapangan online', owner: 'demo.lapangan@lokakasir.id', staff: kasirSupervisor('demolapangan'), note: 'Link booking: https://app.lokakasir.id/booking/uiC4WS8hjQJSEpR7b6EvBKnS' },
]

/** Satu akun dalam format WhatsApp (*tebal*). */
export function demoAccountText(a: DemoAccount, withCredentials = true): string {
  const lines = [`*${a.name}* (${a.type})`, `Pemilik: ${a.owner}`, ...a.staff.map((s) => `${s.role}: ${s.username}`)]
  if (a.note) lines.push(a.note)
  if (withCredentials) lines.push(`Password: *${DEMO_PASSWORD}* · PIN: *${DEMO_PIN}*`)
  return lines.join('\n')
}

/** Semua akun sekaligus, siap tempel di WhatsApp. */
export function allDemoAccountsText(): string {
  return [
    '*AKUN DEMO LOKA KASIR*',
    `Password semua akun: *${DEMO_PASSWORD}*`,
    `PIN semua akun: *${DEMO_PIN}*`,
    ...demoAccounts.map((a, i) => `${i + 1}. ${demoAccountText(a, false)}`),
  ].join('\n\n')
}
