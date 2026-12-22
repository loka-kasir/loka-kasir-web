import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { formatCurrency } from '@/lib/utils'
import type { RevenueTrend } from '@/types'
import { activeLocale, t } from '@/lib/i18n'

interface RevenueTrendChartProps {
  trends: RevenueTrend[]
  loading: boolean
  /** Periode yang digambar ("7 hari terakhir", "20 Des 2026"). */
  periodLabel: string
}

export default function RevenueTrendChart({ trends, loading, periodLabel }: RevenueTrendChartProps) {
  const total = trends.reduce((sum, d) => sum + d.revenue, 0)
  const orders = trends.reduce((sum, d) => sum + d.orders, 0)
  // Sumbu dibaca seperti grafik Beranda: "16 Des" dan "3,2 jt", bukan "12-16" dan "3200k".
  const day = new Intl.DateTimeFormat(activeLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const amount = new Intl.NumberFormat(activeLocale(), { notation: 'compact' })
  const dayLabel = (value: string) => Number.isNaN(Date.parse(value)) ? value : day.format(Date.parse(value))
  return (
    <div className="bg-card rounded-2xl border border-border">
      <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">{t('reportRevenueTrend')}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{periodLabel}</p>
        </div>
        {!loading && trends.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t('reportTrendTotal', { amount: formatCurrency(total), count: orders })}
          </p>
        )}
      </div>
      <div className="p-4">
        {loading ? (
          <div className="h-52 bg-muted rounded-xl animate-pulse" />
        ) : orders === 0 ? (
          <div className="h-52 flex items-center justify-center text-muted-foreground text-sm">{t('emptyNoData')}</div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={trends} margin={{ left: 0, right: 16, top: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} tickFormatter={dayLabel} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => amount.format(v)} />
              <Tooltip
                  labelFormatter={(value) => dayLabel(String(value))}
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  formatter={(v: any, name: any) => [
                    name === 'revenue' ? formatCurrency(v) : v,
                    name === 'revenue' ? t('labelRevenue') : t('labelTransactions'),
                  ]}
                  contentStyle={{ background: 'var(--card)', borderColor: 'var(--border)', borderRadius: 12, fontSize: 12 }}
                itemStyle={{ color: 'var(--foreground)' }}
                />
              {/* Rentang pendek (mis. satu hari) tidak punya garis untuk dilihat: titiknya digambar. */}
              <Line type="monotone" dataKey="revenue" isAnimationActive={false} stroke="var(--primary)" strokeWidth={2} dot={trends.length <= 14} name="revenue" />
              {/* Jumlah nota hanya di tooltip: di sumbu rupiah garisnya selalu menempel di nol. */}
              <Line dataKey="orders" stroke="none" dot={false} activeDot={false} name="orders" />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
