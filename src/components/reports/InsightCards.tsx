import { TrendingUp, TrendingDown, Minus, AlertTriangle, Info, CheckCircle } from '@/components/icons/loka'
import type { InsightItem } from '@/types'
import { t } from '@/lib/i18n'
import { formatPercent } from '@/lib/money'

function GrowthBadge({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-muted-foreground text-xs">—</span>
  if (pct > 0) return (
    <span className="flex items-center gap-1 text-green-700 dark:text-green-400 text-xs font-semibold">
      <TrendingUp size={12} /> +{formatPercent(pct)}
    </span>
  )
  if (pct < 0) return (
    <span className="flex items-center gap-1 text-red-500 dark:text-red-400 text-xs font-semibold">
      <TrendingDown size={12} /> {formatPercent(pct)}
    </span>
  )
  return <span className="flex items-center gap-1 text-muted-foreground text-xs"><Minus size={12} /> 0%</span>
}

function InsightCard({ item }: { item: InsightItem }) {
  const map = {
    warning: { icon: <AlertTriangle size={14} />, bg: 'bg-amber-50 dark:bg-amber-500/10', text: 'text-amber-700 dark:text-amber-400', border: 'border-amber-100 dark:border-amber-500/20' },
    success: { icon: <CheckCircle size={14} />,  bg: 'bg-green-50 dark:bg-green-500/10',  text: 'text-green-700 dark:text-green-400',  border: 'border-green-100 dark:border-green-500/20' },
    info:    { icon: <Info size={14} />,         bg: 'bg-blue-50 dark:bg-blue-500/10',   text: 'text-blue-600 dark:text-blue-400',   border: 'border-blue-100 dark:border-blue-500/20' },
  }
  const s = map[item.type] ?? map.info
  return (
    <div className={`flex gap-3 p-3 rounded-xl border ${s.bg} ${s.border}`}>
      <div className={`shrink-0 mt-0.5 ${s.text}`}>{s.icon}</div>
      <div className="min-w-0">
        <p className={`text-xs font-semibold ${s.text}`}>{item.title}</p>
        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{item.description}</p>
        {item.metric !== undefined && (
          <p className={`text-sm font-semibold mt-1 ${s.text}`}>{item.metric}</p>
        )}
      </div>
    </div>
  )
}

interface InsightCardsProps {
  insights: InsightItem[]
}

export { GrowthBadge }

export default function InsightCards({ insights }: InsightCardsProps) {
  if (insights.length === 0) return null

  return (
    <div className="bg-card rounded-2xl border border-border">
      <div className="px-5 py-4 border-b border-border">
        <p className="text-sm font-semibold text-foreground">{t('reportInsights')}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{t('reportInsightsDesc')}</p>
      </div>
      <div className="p-4 grid grid-cols-1 xl:grid-cols-3 gap-3">
        {insights.map((item: InsightItem, i: number) => (
          <InsightCard key={i} item={item} />
        ))}
      </div>
    </div>
  )
}
