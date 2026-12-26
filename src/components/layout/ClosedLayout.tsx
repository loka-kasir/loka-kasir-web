import { useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowLeft, Download, Lock, Logout, Refresh, Whatsapp } from '@/components/icons/loka'
import ChangePasswordModal from '@/components/ui/ChangePasswordModal'
import LanguageMenu from '@/components/ui/LanguageMenu'
import { Button } from '@/components/ui/button'
import { useMembershipSync } from '@/hooks/useMembershipSync'
import { PERMS, usePermissions } from '@/hooks/usePermissions'
import { whatsappContactUrl } from '@/lib/constants'
import { formatDeadline } from '@/lib/deadline'
import { t } from '@/lib/i18n'
import { useAuthStore } from '@/store/authStore'
import { deriveStatus } from '@/store/subscriptionStore'

const MEMBERSHIP = '/membership'
const EXPORT = '/reports/master-export'

/**
 * Pengganti MainLayout saat usaha ditutup (useIsClosed): tanpa menu, hanya
 * layar "Langganan berakhir", halaman pembayaran, dan unduh data. Server
 * menolak semua bacaan lain, jadi halaman lain tidak dirender sama sekali.
 */
export default function ClosedLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const clearAuth = useAuthStore((s) => s.clearAuth)
  const { can, roleCode } = usePermissions()
  const isOwner = roleCode === 'OWNER'
  const canRenew = can(PERMS.SETTINGS_VIEW)
  const openPage = (canRenew && pathname === MEMBERSHIP) || (isOwner && pathname === EXPORT)
  const sync = useMembershipSync(true)
  const [checking, setChecking] = useState(false)

  const checkStatus = async () => {
    setChecking(true)
    try {
      const { data, isError } = await sync.refetch()
      if (isError) toast.error(t('subClosedCheckFailed'))
      else if (deriveStatus(data?.data?.data) === 'EXPIRED') toast(t('subClosedStillEnded'))
    } finally {
      setChecking(false)
    }
  }
  const logout = () => { clearAuth(); navigate('/login') }
  const endedAt = sync.membership?.end_date ?? user?.business?.membership?.end_date

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background">
      <a href="#main-content" className="skip-link">{t('skipToContent')}</a>
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3 sm:px-6">
        {openPage ? (
          <Button variant="ghost" size="sm" onClick={() => navigate('/')}><ArrowLeft size={16} />{t('actionBack')}</Button>
        ) : (
          <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
            <img src="/icon-current.svg" alt="" className="h-7 w-7" />
            <span className="truncate">{user?.business?.business_name ?? 'Loka Kasir'}</span>
          </span>
        )}
        <div className="flex shrink-0 items-center gap-1">
          <LanguageMenu className="max-sm:[&>button>span]:sr-only" />
          <Button variant="ghost" size="sm" onClick={logout}><Logout size={16} />{t('navLogout')}</Button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="min-h-0 flex-1 overflow-hidden">
        {openPage ? <Outlet /> : (
          <div className="flex h-full overflow-y-auto p-4">
            <section className="m-auto w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-destructive-subtle">
                <Lock size={22} className="text-destructive" aria-hidden="true" />
              </span>
              <h1 className="mt-4 text-xl font-semibold text-foreground">{t('subClosedTitle')}</h1>
              {endedAt && <p className="mt-1 text-sm font-medium text-destructive">{t('subClosedEndedAt', { date: formatDeadline(endedAt) })}</p>}
              <p className="mt-3 text-sm text-muted-foreground">{t(canRenew ? 'subClosedOwner' : 'subClosedStaff')}</p>
              <div className="mt-6 grid grid-cols-2 gap-2">
                {canRenew && <Button asChild className="col-span-2"><Link to={MEMBERSHIP}>{t('actionRenew')}</Link></Button>}
                {isOwner && <Button asChild variant="outline"><Link to={EXPORT}><Download size={16} />{t('subClosedDownload')}</Link></Button>}
                {canRenew && (
                  <Button asChild variant="outline">
                    <a href={whatsappContactUrl()} target="_blank" rel="noopener noreferrer"><Whatsapp size={16} />{t('subClosedContact')}</a>
                  </Button>
                )}
                <Button variant="outline" onClick={checkStatus} disabled={checking} className="col-span-2">
                  <Refresh size={16} className={checking ? 'animate-spin' : ''} />{t('subClosedCheck')}
                </Button>
              </div>
            </section>
          </div>
        )}
      </main>
      {user?.must_change_password === true && <ChangePasswordModal required onClose={() => {}} />}
    </div>
  )
}
