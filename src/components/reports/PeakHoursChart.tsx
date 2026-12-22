import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { formatCurrency } from '@/lib/utils'
import type { PeakHour } from '@/types'
import { t } from '@/lib/i18n'

interface PeakHoursChartProps {
  peakHours: PeakHour[]
  loading: boolean
  /** Periode yang digambar, ditulis di bawah judul. */
  periodLabel?: string
}

export default function PeakHoursChart({ peakHours, loading, periodLabel }: PeakHoursChartProps) {
  return (
    <div className="bg-card rounded-2xl border border-border">
      <div className="px-5 py-4 border-b border-border">
        <p className="text-sm font-semibold text-foreground">{t('reportPeakHours')}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{[t('reportPeakHoursDesc'), periodLabel].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="p-4">
        {loading ? (
          <div className="h-52 bg-muted rounded-xl animate-pulse" />
        ) : peakHours.length === 0 ? (
          <div className="h-52 flex items-center justify-center text-muted-foreground text-sm">{t('emptyNoData')}</div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={peakHours} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="hour"
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false}
                tickFormatter={(v) => `${String(v).padStart(2, '0')}:00`}
              />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
              <Tooltip
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter={(v: any, name: any) => [
                  name === 'revenue' ? formatCurrency(v) : v,
                  name === 'revenue' ? t('labelRevenue') : t('labelTransactions'),
                ]}
                labelFormatter={(l) => `${String(l).padStart(2, '0')}:00`}
                contentStyle={{ background: 'var(--card)', borderColor: 'var(--border)', borderRadius: 12, fontSize: 12 }}
                itemStyle={{ color: 'var(--foreground)' }}
              />
              <Bar
                dataKey="order_count"
                name="order_count"
                fill="var(--primary)"
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
        {/* Peak hour summary */}
        {!loading && peakHours.length > 0 && (() => {
          const peak = peakHours.reduce((a: PeakHour, b: PeakHour) =>
            a.order_count >= b.order_count ? a : b
          )
          return (
            <p className="text-xs text-muted-foreground mt-3 text-center">
              {t('peakHourLabel')}{' '}
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {String(peak.hour).padStart(2, '0')}:00 – {String(peak.hour + 1).padStart(2, '0')}:00
              </span>
              {' '}({peak.order_count} {t('labelTransactions').toLowerCase()} · {formatCurrency(peak.revenue)})
            </p>
          )
        })()}
      </div>
    </div>
  )
}
