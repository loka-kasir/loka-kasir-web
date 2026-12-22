import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import QRCode from 'qrcode'
import { CheckCircle as CheckCircle2, ArrowRight } from '@/components/icons/loka'
import LanguageMenu from '@/components/ui/LanguageMenu'
import { APP_DOWNLOAD_URL } from '@/lib/constants'
import { t } from '@/lib/i18n'
import AppDownloadButtons from '@/components/ui/AppDownloadButtons'

/**
 * Langkah kedua pendaftaran: memasang aplikasi kasirnya.
 *
 * Dasbor ini tidak bisa melayani pembeli — POS sudah sepenuhnya pindah ke
 * aplikasi (lihat `PosRemovedRedirect` di `App.tsx`). Artinya pemilik yang baru
 * mendaftar lewat browser punya akun yang lengkap tetapi belum bisa berjualan,
 * dan sebelum halaman ini ada ia mendarat langsung di beranda — satu layar
 * penuh menu, tanpa satu pun kalimat yang memberitahunya apa langkah
 * berikutnya. `InstallAppCard` di beranda memang menutupi sebagian, tetapi ia
 * satu kartu di antara banyak hal lain; detik paling tinggi niat pemilik adalah
 * tepat setelah ia menekan "Daftar", bukan nanti.
 *
 * Karena itu halaman ini berdiri sendiri tanpa `MainLayout`: tidak ada sidebar
 * yang menawarkan dua puluh tujuan lain.
 *
 * QR-nya bukan hiasan. Mayoritas pendaftar web datang dari laptop, sementara
 * aplikasinya dipasang di HP — tanpa QR, pemilik harus mengetik ulang alamatnya
 * di perangkat lain, dan di situlah ia berhenti.
 */
export default function GetStartedPage() {
  const [qrDataUrl, setQrDataUrl] = useState('')

  useEffect(() => {
    let active = true
    QRCode.toDataURL(APP_DOWNLOAD_URL, { width: 512, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => { if (active) setQrDataUrl(url) })
      // QR gagal dibuat bukan alasan menahan halaman ini: tombol unduh di
      // bawahnya tetap berfungsi, jadi blok QR-nya cukup menghilang.
      .catch(() => { if (active) setQrDataUrl('') })
    return () => { active = false }
  }, [])

  return (
    <div className="min-h-screen bg-muted flex items-center justify-center p-5 sm:p-8 relative">
      <LanguageMenu className="absolute top-4 right-4" />

      <div className="w-full max-w-lg">
        <div className="text-center mb-6">
          <img src="/logo.svg" alt="Loka Kasir" className="h-9 w-auto mx-auto mb-5" />

          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 size={13} /> {t('onboardAccountReady')}
          </span>

          <h1 className="mt-4 text-2xl sm:text-3xl font-semibold text-foreground leading-tight">
            {t('onboardTitle')}
          </h1>
          <p className="mt-2.5 text-sm text-muted-foreground leading-relaxed">
            {t('onboardSubtitle')}
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6">
          {/* QR hanya masuk akal bila dilihat dari perangkat LAIN — di layar HP
              yang sedang dipegang, ia justru membingungkan. */}
          {qrDataUrl && (
            <div className="hidden sm:block text-center pb-6 mb-6 border-b border-border">
              <img
                src={qrDataUrl}
                alt={t('onboardScanTitle')}
                className="h-44 w-44 mx-auto rounded-xl border border-border bg-white p-2"
              />
              <p className="mt-4 text-sm font-semibold text-foreground">{t('onboardScanTitle')}</p>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                {t('onboardScanBody')}
              </p>
            </div>
          )}

          <p className="text-xs font-semibold text-muted-foreground text-center mb-3">
            {t('onboardDownloadDirect')}
          </p>

          <AppDownloadButtons windows align="center" />

          <p className="mt-4 text-xs text-muted-foreground text-center leading-relaxed">
            {t('onboardSameAccount')}
          </p>
        </div>

        <div className="mt-5 flex flex-col items-center gap-3">
          <Link to="/latihan-kasir" className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-primary hover:bg-muted">
            {t('practiceTitle')}
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground transition"
          >
            {t('onboardSkip')} <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  )
}
