import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

/*
 * Gym & kursus renang (member berperiode) — sama dengan menu Member/Murid di
 * aplikasi kasir: daftar & detail member, paket, coach, jadwal private,
 * rekap coach, pengaturan daftar online, dan tarif honor coach.
 */

export type MemberStatus = 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'FROZEN' | 'UPCOMING' | 'NONE'

export interface MemberListRow {
  customer_id: string
  name: string
  phone: string | null
  card_code: string | null
  photo_url: string | null
  access_id: string
  access_name: string
  status: MemberStatus
  active_until: string
  days_left: number
  last_check_in: string | null
  coach_id?: string | null
  coach_name?: string | null
}

export interface MemberCounts {
  active: number
  expiring: number
  expired: number
  frozen: number
  upcoming: number
  /** Aktif tetapi tidak datang 14 hari terakhir; tidak dikirim server lama. */
  inactive?: number
}

export interface MemberAccess {
  access_id: string
  access_name: string
  status: MemberStatus
  active_from: string | null
  active_until: string | null
  days_left: number
  visits_allowed: number
  visits_used: number
  current_period_id: string | null
  frozen_until: string | null
  coach_id: string | null
  coach_name: string | null
}

export interface MemberPeriod {
  id: string
  access_id: string
  package_name: string
  bill_number: string | null
  price: number
  days: number
  visits_allowed: number
  visits_used: number
  start_date: string
  end_date: string
  source: string
  note: string | null
  voided_at: string | null
  void_reason: string | null
  coach_name: string | null
}

export interface MemberFreeze {
  id: string
  access_id: string
  start_date: string
  end_date: string
  note: string | null
}

/** Jadwal sesi private mingguan; weekday 1 = Senin … 7 = Minggu. */
export interface PrivateSlot {
  access_id: string
  weekday: number
  start_minute: number
  duration_minutes: number
}

export interface MemberDetail {
  customer_id: string
  name: string
  phone: string | null
  card_code: string | null
  photo_url: string | null
  accesses: MemberAccess[]
  periods: MemberPeriod[]
  freezes: MemberFreeze[]
  last_check_in: string | null
  visits_this_month: number
  private_slots?: PrivateSlot[]
}

export interface CheckInRow {
  id: string
  customer_id: string
  name: string
  access_name: string | null
  method: string
  result: string
  counted: boolean
  checked_in_at: string
  created_by: string | null
  coach_id: string | null
  coach_name: string | null
  coach_note?: string | null
}

export interface MemberPlan {
  product_id: string
  name: string
  price: number | null
  member_price: number | null
  days: number
  visits: number
  access_id: string
  access_name: string
  is_active: boolean
}

export interface CoachRecapRow {
  coach_id: string
  coach_name: string
  sessions: number
  students: number
  active_students: number
  class_sessions: number
  class_attendees: number
  paid_meetings?: number | null
  honor?: number | null
}

export interface MemberCard {
  customer_id: string
  card_code: string
  card_qr: string
  web_url: string
}

export interface SignupCoach {
  id: string
  name: string
  visible: boolean
  /** Foto coach di halaman daftar; diunggah dari aplikasi. */
  photo_url?: string | null
}

export interface SignupSettings {
  bank_name: string
  account_number: string
  account_holder: string
  coaches: SignupCoach[]
}

/** Tarif honor coach: paket (ACCESS) per pertemuan atau per murid hadir,
 *  atau per kelas (CLASS). */
export interface SessionRate {
  target_type: 'ACCESS' | 'CLASS'
  target_id: string
  name?: string
  rate: number
  /** Paket saja. Server lama tidak mengirimnya: anggap MEETING. */
  rate_basis?: 'MEETING' | 'STUDENT'
  meeting_minutes: number
  late_penalty: number
  late_after_minutes: number
}

export interface SessionRates {
  rates: SessionRate[]
  accesses: { id: string; name: string }[]
  classes: { id: string; name: string }[]
}

const data = <T,>(p: Promise<{ data: ApiResponse<T> }>) => p.then(r => r.data.data as T)

export const getGymMembers = (params: { status?: string; q?: string; limit?: number; offset?: number; coach_id?: string }) =>
  data<{ items: MemberListRow[]; total: number; counts: MemberCounts }>(api.get('/gym/members', { params }))

export const getGymMember = (id: string) => data<MemberDetail>(api.get(`/gym/members/${id}`))

export const getGymCheckIns = (params: { customer_id?: string; coach_id?: string; outlet_id?: string; from: string; to: string; limit?: number; offset?: number }) =>
  data<{ items: CheckInRow[]; total: number }>(api.get('/gym/checkins', { params }))

export const addGymPeriod = (id: string, body: { access_id: string; days: number; visits?: number; note?: string | null; coach_id?: string | null; start_date?: string }) =>
  data<MemberDetail>(api.post(`/gym/members/${id}/periods`, body))

export const freezeGymMember = (id: string, body: { access_id: string; start_date: string; end_date: string; note?: string | null }) =>
  data<MemberDetail>(api.post(`/gym/members/${id}/freezes`, body))

export const endGymFreeze = (freezeId: string) => api.post(`/gym/freezes/${freezeId}/end`, {})

export const voidGymPeriod = (periodId: string, reason: string) => api.post(`/gym/periods/${periodId}/void`, { reason })

export const setGymCoach = (id: string, accessId: string, coachId: string | null) =>
  data<MemberDetail>(api.put(`/gym/members/${id}/coach`, { access_id: accessId, coach_id: coachId }))

export const setGymPrivateSlots = (id: string, accessId: string, slots: Omit<PrivateSlot, 'access_id'>[]) =>
  data<MemberDetail>(api.put(`/gym/members/${id}/private-slots`, { access_id: accessId, slots }))

export const setGymCheckInNote = (checkInId: string, note: string) =>
  api.put(`/gym/checkins/${checkInId}/note`, { note })

export const getGymCard = (id: string, rotate = false) =>
  data<MemberCard>(rotate ? api.post(`/gym/members/${id}/card/rotate`, {}) : api.get(`/gym/members/${id}/card`))

export const getGymPlans = () => data<MemberPlan[]>(api.get('/gym/plans'))

export const saveGymPlan = (productId: string, body: { days: number; visits: number; access_id?: string | null }) =>
  api.put(`/gym/plans/${productId}`, body)

export const getCoachRecap = (from: string, to: string) =>
  data<CoachRecapRow[]>(api.get('/gym/coaches/recap', { params: { from, to } }))

export const getSessionRates = () => data<SessionRates>(api.get('/payroll/session-rates'))

export const saveSessionRates = (rates: SessionRate[]) =>
  data<SessionRates>(api.put('/payroll/session-rates', { rates }))

export const getSignupSettings = () => data<SignupSettings>(api.get('/gym/signup-settings'))

export const saveSignupSettings = (body: { bank_name: string; account_number: string; account_holder: string; hidden_coach_ids: string[] }) =>
  data<SignupSettings>(api.put('/gym/signup-settings', body))

/** Templat kelas grup mingguan; weekdays ISO 1 = Senin … 7 = Minggu. */
export interface GymClassTemplate {
  id: string
  outlet_id: string | null
  name: string
  description: string | null
  /** Lokasi latihan bawaan kelas; bisa diganti per sesi. */
  location: string | null
  /** Link peta lokasi kelas (Google Maps, Apple Maps, Waze). */
  location_url: string | null
  trainer_id: string | null
  trainer_name: string | null
  access_id: string | null
  access_name: string | null
  capacity: number
  duration_minutes: number
  weekdays: number[]
  start_minute: number
  cancel_cutoff_hours: number
  is_active: boolean
}

export type GymClassTemplateInput = Omit<GymClassTemplate, 'id' | 'trainer_name' | 'access_name'>

export interface GymClassSession {
  id: string
  template_id: string
  name: string
  /** Lokasi yang berlaku: pengganti sesi, atau lokasi kelas. */
  location: string | null
  /** Pengganti khusus sesi ini; null = ikut lokasi kelas. */
  session_location: string | null
  /** Link peta yang berlaku, dan link pengganti khusus sesi ini. */
  location_url: string | null
  session_location_url: string | null
  trainer_id: string | null
  trainer_name: string | null
  date: string
  start_time: string
  end_time: string
  capacity: number
  booked: number
  attended: number
  spots_left: number
  status: string
}

export const getClassTemplates = () => data<GymClassTemplate[]>(api.get('/gym/classes'))
export const saveClassTemplate = (body: GymClassTemplateInput, id?: string) =>
  id ? api.put(`/gym/classes/${id}`, body) : api.post('/gym/classes', body)
/** Kelas beserta sesi mendatangnya; sesi lampau tersimpan untuk rekap. */
export const deleteClassTemplate = (id: string) => api.delete(`/gym/classes/${id}`, { params: { sessions: 'upcoming' } })
/** Batas mundur jadwal & absen kelas (repository.MaxClassBackdateDays). */
export const CLASS_BACKDATE_DAYS = 92
/** Jumlah sesi baru. from sebelum hari ini = kelas yang sudah berjalan. */
export const generateClassSessions = (id: string, from: string, weeks: number) =>
  data<{ created: number }>(api.post(`/gym/classes/${id}/generate`, { from, weeks })).then(r => r.created)
/** Menghapus sesi salah input; ditolak bila sudah ada peserta hadir. */
export const deleteClassSession = (id: string) => api.delete(`/gym/class-sessions/${id}`)
/** Sesi yang bisa dirapikan: batal, dan sisa kelas yang sudah dihapus. */
export interface ClassCleanup { cancelled: number; deleted_classes: number; bookings: number }
export const getClassCleanup = () => data<ClassCleanup>(api.get('/gym/class-cleanup'))
export const cleanupClassSessions = (pick: { cancelled: boolean; deleted_classes: boolean }) =>
  data<ClassCleanup>(api.post('/gym/class-cleanup', pick))
export const getClassSessions = (from: string, to: string) =>
  data<GymClassSession[]>(api.get('/gym/class-sessions', { params: { from, to } }))
export const cancelClassSession = (id: string, reason: string) => api.post(`/gym/class-sessions/${id}/cancel`, { reason })
export const setClassSessionTrainer = (id: string, trainerId: string | null) =>
  api.put(`/gym/class-sessions/${id}/trainer`, { trainer_id: trainerId })
/** Lokasi latihan satu sesi dan link petanya; keduanya null/'' = kembali
 *  ikut lokasi kelas. Server menerima teks bagikan Google Maps utuh. */
export const setClassSessionLocation = (id: string, location: string | null, locationUrl: string | null = null) =>
  api.put(`/gym/class-sessions/${id}/location`, { location, location_url: locationUrl })

/** Nama hari pendek menurut bahasa; weekday ISO 1 = Senin. */
export function weekdayShort(iso: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2024, 0, iso))
}

/** 960 → "16.00". */
export function minuteLabel(m: number): string {
  const h = Math.floor(m / 60) % 24
  return `${String(h).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}`
}

/** "Sen, Kam · 16.00–17.00" per jam & durasi yang sama. */
export function privateScheduleLines(slots: PrivateSlot[], locale: string): string[] {
  const groups = new Map<string, { start: number; dur: number; days: number[] }>()
  for (const s of slots) {
    const key = `${s.start_minute}-${s.duration_minutes}`
    const g = groups.get(key) ?? { start: s.start_minute, dur: s.duration_minutes, days: [] }
    g.days.push(s.weekday)
    groups.set(key, g)
  }
  return [...groups.values()]
    .sort((a, b) => a.start - b.start)
    .map(g => `${g.days.sort((a, b) => a - b).map(d => weekdayShort(d, locale)).join(', ')} · ${minuteLabel(g.start)}–${minuteLabel(g.start + g.dur)}`)
}
