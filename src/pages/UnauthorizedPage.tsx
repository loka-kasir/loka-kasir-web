import { useNavigate } from 'react-router-dom'
import { ShieldOff } from '@/components/icons/loka'
import { t } from '@/lib/i18n'

export default function UnauthorizedPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted">
      <div className="text-center max-w-sm px-6">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-red-100 dark:bg-red-500/15 mb-6">
          <ShieldOff className="text-red-500 dark:text-red-400" size={32} />
        </div>
        <h1 className="text-2xl font-semibold text-foreground mb-2">{t('errorAccessDenied')}</h1>
        <p className="text-muted-foreground text-sm mb-6">
          {t('unauthorizedBody')}
        </p>
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          {t('actionBack')}
        </button>
      </div>
    </div>
  )
}
