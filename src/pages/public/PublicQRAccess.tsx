import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import * as Loka from '@/components/icons/loka'
import { PublicNotice } from './PublicChrome'
import { publicApi } from '@/lib/axios'
import { t } from '@/lib/i18n'

export const QR_PRO_REQUIRED = 'QR_PRO_REQUIRED'

/** A server refusal replaces the whole QR page, including cached menus,
 * balance data and an already-open checkout. The visitor's own login or plan
 * never determines access: the server checks the business behind the QR. */
function QRScreen() {
  const [unavailable, setUnavailable] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const interceptor = publicApi.interceptors.response.use(undefined, (error) => {
      if (error.response?.data?.error?.code === QR_PRO_REQUIRED) setUnavailable(true)
      return Promise.reject(error)
    })
    // Axios captures response interceptors when a request starts. Mount the
    // page only after this guard is installed, including on the first visit.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sinyal "penjaga sudah terpasang" dari sistem luar (axios), bukan state turunan.
    setReady(true)
    return () => publicApi.interceptors.response.eject(interceptor)
  }, [])

  if (!ready) return null
  if (!unavailable) return <main><Outlet /></main>
  return (
    <main><PublicNotice role="alert" icon={Loka.Qr} title={t('qrUnavailableTitle')} body={t('errQrProRequired')} /></main>
  )
}

export default function PublicQRAccess() {
  const location = useLocation()
  return <QRScreen key={location.pathname} />
}
