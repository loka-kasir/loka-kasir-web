import { useQuery } from '@tanstack/react-query'
import Header from '@/components/layout/Header'
import DashboardStatCards from '@/components/dashboard/DashboardStatCards'
import DashboardSalesOverview from '@/components/dashboard/DashboardSalesOverview'
import SetupChecklistCard from '@/components/dashboard/SetupChecklistCard'
import WhatsAppReminderCard from '@/components/dashboard/WhatsAppReminderCard'
import InstallAppCard from '@/components/dashboard/InstallAppCard'
import RecentTransactionsList from '@/components/dashboard/RecentTransactionsList'
import TopProductsChart from '@/components/dashboard/TopProductsChart'
import ActionCenterCard from '@/components/dashboard/ActionCenterCard'
import { getHomeData } from '@/api/home'
import { getTransactions } from '@/api/transactions'
import { useOutletStore } from '@/store/outletStore'
import { activeLocale, t } from '@/lib/i18n'
import { businessTodayISO } from '@/lib/reportRange'
import { useAuthStore } from '@/store/authStore'
import { PERMS, usePermissions } from '@/hooks/usePermissions'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from '@/components/icons/loka'
import { NAV_ITEMS, navLabel, navDescription, roleAllowsNav } from '@/components/layout/navItems'
import QueryErrorState from '@/components/ui/QueryErrorState'
import { isRevenueHidden } from '@/lib/revenueHidden'

export default function DashboardPage() {
  const { selected: selectedOutlet } = useOutletStore()
  const outletId = selectedOutlet?.id
  const business = useAuthStore(state => state.user?.business)
  const { can, canAny, roleCode, isManager } = usePermissions()
  const showSalesOverview = isManager && can(PERMS.REPORTS_FINANCIAL)
  const shortcuts = ['/transactions', '/products', '/inventory/current-stock', '/reports']
    .flatMap(path => NAV_ITEMS.filter(item => item.path === path))
    .filter(item => roleAllowsNav(item, roleCode) && (item.anyOf?.length ? canAny(...item.anyOf) : !item.permission || can(item.permission)))

  const { data: homeData, isLoading: homeLoading, error: homeError, refetch: reloadHome } = useQuery({
    queryKey: ['home', outletId],
    queryFn: () => getHomeData(outletId ? { outlet_id: outletId } : undefined),
    retry: 1,
  })

  const { data: txData, isLoading: txLoading } = useQuery({
    queryKey: ['transactions', { limit: 5, page: 1, outlet_id: outletId }],
    queryFn: () => getTransactions({ limit: 5, page: 1, outlet_id: outletId || undefined }),
  })

  const summary = homeData?.data?.data?.today_summary
  const revenueHidden = isRevenueHidden(homeData)
  const topProducts = homeData?.data?.data?.top_products ?? []
  const recentTx = txData?.data?.data?.results ?? []

  const subtitle = showSalesOverview
    ? selectedOutlet?.name ?? t('labelAllOutlets')
    : selectedOutlet ? t('dashOutletSubtitle', { outlet: selectedOutlet.name }) : t('dashPageSubtitle')
  const today = new Intl.DateTimeFormat(activeLocale(), {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(businessTodayISO(business?.timezone)))

  // Seperti header tablet aplikasi: nama usaha sebagai judul. Dulu judul
  // "Beranda" di header diulang lagi sebagai blok besar nama usaha + subjudul
  // yang sama, memakan ±110px sebelum angka pertama terlihat.
  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={business?.business_name || t('navHome')} subtitle={`${today} · ${subtitle}`} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 space-y-5">
        <QueryErrorState error={homeError} onRetry={reloadHome} />
        <WhatsAppReminderCard />
        <SetupChecklistCard />
        {showSalesOverview
          ? <DashboardSalesOverview outletId={outletId} />
          : <DashboardStatCards summary={summary} loading={homeLoading} revenueHidden={revenueHidden} />}

        <ActionCenterCard home={homeData?.data?.data} outletId={outletId} />

        <div className={showSalesOverview ? 'grid' : 'grid grid-cols-1 xl:grid-cols-3 gap-5'}>
          <RecentTransactionsList transactions={recentTx} loading={txLoading} outletName={selectedOutlet?.name} fullWidth={showSalesOverview} />
          {!showSalesOverview && <TopProductsChart products={topProducts} loading={homeLoading} />}
        </div>

        {shortcuts.length > 0 && <section aria-labelledby="dashboard-shortcuts">
          <h2 id="dashboard-shortcuts" className="mb-2.5 text-sm font-semibold">{t('dashQuickAccess')}</h2>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 xl:grid-cols-4 gap-3">
            {shortcuts.map(item => <Link key={item.path} to={item.path} title={navDescription(item)} className="group flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 transition-colors hover:border-primary/40 hover:bg-primary-subtle/40">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">{item.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{navLabel(item)}</span>
                <span className="block truncate text-xs text-muted-foreground">{navDescription(item)}</span>
              </span>
              <ArrowUpRight size={15} className="shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
            </Link>)}
          </div>
        </section>}
        <InstallAppCard show={!txLoading && recentTx.length === 0} />
      </div>
    </div>
  )
}
