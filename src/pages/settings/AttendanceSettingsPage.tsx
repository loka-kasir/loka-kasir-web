import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import Form from '@/components/ui/Form'
import NumericInput from '@/components/ui/NumericInput'
import { getAttendanceSettings, saveAttendanceSettings, type AttendanceSettings } from '@/api/storeSettings'
import { getErrorMessage } from '@/lib/utils'
import { activeLocale, t } from '@/lib/i18n'

const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'
const pad = (n: number) => String(n).padStart(2, '0')

/** Absensi: radius lokasi per outlet dan jam kerja toko — padanan Pengaturan
 *  Absensi di aplikasi (lokasi outlet juga bisa diambil dari HP di sana). */
export default function AttendanceSettingsPage() {
  const { data } = useQuery({ queryKey: ['attendance-settings'], queryFn: getAttendanceSettings })
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('attSetTitle')} subtitle={t('attSetHint')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        {data ? <AttendanceForm data={data} /> : <p className="text-sm text-muted-foreground">{t('loading')}</p>}
      </div>
    </div>
  )
}

function AttendanceForm({ data }: { data: AttendanceSettings }) {
  const qc = useQueryClient()
  const [geo, setGeo] = useState(data.geofence_enabled)
  const [radius, setRadius] = useState(data.radius_meters)
  const [start, setStart] = useState(data.attendance_start_hour == null ? '' : `${pad(data.attendance_start_hour)}:${pad(data.attendance_start_minute)}`)
  const [end, setEnd] = useState(data.attendance_end_hour == null ? '' : `${pad(data.attendance_end_hour)}:${pad(data.attendance_end_minute)}`)
  const [tolerance, setTolerance] = useState(data.attendance_late_tolerance_minutes)
  const [forfeit, setForfeit] = useState(data.attendance_allowance_forfeit_on_late)
  const [offDays, setOffDays] = useState(data.attendance_off_days)
  const [autoOnShift, setAutoOnShift] = useState(data.attendance_auto_on_shift ?? false)
  const [coords, setCoords] = useState<Record<string, string>>(() =>
    Object.fromEntries(data.outlets.map(o => [o.id, o.lat != null && o.lng != null ? `${o.lat}, ${o.lng}` : ''])))
  const locale = activeLocale()
  const save = useMutation({
    mutationFn: async () => {
      const [sh, sm] = start.split(':').map(Number)
      const [eh, em] = end.split(':').map(Number)
      // Lokasi outlet yang diubah dikirim satu per satu (server menyimpan satu titik per permintaan).
      for (const o of data.outlets) {
        const prev = o.lat != null && o.lng != null ? `${o.lat}, ${o.lng}` : ''
        const [lat, lng] = coords[o.id].split(',').map(v => Number(v.trim()))
        if (coords[o.id] !== prev && Number.isFinite(lat) && Number.isFinite(lng)) {
          await saveAttendanceSettings({ geofence_enabled: data.geofence_enabled, radius_meters: data.radius_meters, outlet_id: o.id, lat, lng })
        }
      }
      return saveAttendanceSettings({
        geofence_enabled: geo, radius_meters: radius,
        ...(start ? { attendance_start_hour: sh, attendance_start_minute: sm } : { attendance_clear_start: true }),
        ...(end ? { attendance_end_hour: eh, attendance_end_minute: em } : { attendance_clear_end: true }),
        attendance_late_tolerance_minutes: tolerance, attendance_allowance_forfeit_on_late: forfeit, attendance_off_days: offDays,
        attendance_auto_on_shift: autoOnShift,
      })
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['attendance-settings'] }); toast.success(t('saved')) },
    onError: e => toast.error(getErrorMessage(e)),
  })
  const missing = geo && data.outlets.some(o => !coords[o.id])
  return (
    <Form onSubmit={e => { e.preventDefault(); save.mutate() }} className="max-w-2xl space-y-5">
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <p className="font-semibold">{t('attSetHours')}</p>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="block text-xs font-semibold text-muted-foreground">{t('attSetStart')}
            <input type="time" className={`${inputCls} mt-1`} value={start} onChange={e => setStart(e.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">{t('attSetEnd')}
            <input type="time" className={`${inputCls} mt-1`} value={end} onChange={e => setEnd(e.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">{t('attSetTolerance')}
            <NumericInput type="number" min={0} max={data.max_tolerance_minutes || 240} className={`${inputCls} mt-1`} value={tolerance} onChange={e => setTolerance(Number(e.target.value))} />
          </label>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-muted-foreground">{t('attSetOffDays')}</p>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 0].map(d => {
              const on = (offDays & (1 << d)) !== 0
              return (
                <button key={d} type="button" onClick={() => setOffDays(v => v ^ (1 << d))}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}>
                  {new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2024, 0, d === 0 ? 7 : d))}
                </button>
              )
            })}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={forfeit} onChange={e => setForfeit(e.target.checked)} />{t('attSetForfeit')}</label>
      </section>
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={autoOnShift} onChange={e => setAutoOnShift(e.target.checked)} />{t('attSetAutoOnShift')}</label>
        <p className="text-xs text-muted-foreground">{t('attSetAutoOnShiftHint')}</p>
      </section>
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={geo} onChange={e => setGeo(e.target.checked)} />{t('attSetGeofence')}</label>
        <p className="text-xs text-muted-foreground">{t('attSetGeofenceHint')}</p>
        <label className="block text-xs font-semibold text-muted-foreground">{t('attSetRadius', { min: data.min_radius_meters, max: data.max_radius_meters })}
          <NumericInput type="number" min={data.min_radius_meters} max={data.max_radius_meters} className={`${inputCls} mt-1 block max-w-40`} value={radius} onChange={e => setRadius(Number(e.target.value))} />
        </label>
        {data.outlets.map(o => (
          <label key={o.id} className="block text-xs font-semibold text-muted-foreground">{o.name}
            <input className={`${inputCls} mt-1`} placeholder="-6.2, 106.8" value={coords[o.id]} onChange={e => setCoords(c => ({ ...c, [o.id]: e.target.value }))} />
          </label>
        ))}
        {missing && <p className="text-xs text-destructive">{t('attSetMissingCoord')}</p>}
      </section>
      <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={save.isPending || missing}>{t('actionSave')}</button>
    </Form>
  )
}
