import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Copy, Download, External as ExternalLink, Printer, Refresh as RefreshCw } from '@/components/icons/loka'
import toast from 'react-hot-toast'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Modal from '@/components/ui/Modal'
import { getRentalBoardLink, regenerateRentalBoardLink } from '@/api/tables'
import { getErrorMessage } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'
import { useAuthStore } from '@/store/authStore'
import { useSubscriptionStatus } from '@/hooks/useSubscription'

interface Props {
  outletId: string
  outletName?: string
  onClose: () => void
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

/**
 * QR "Unit Kosong" satu outlet rental (PS, biliar): ditempel di pintu atau
 * dibagikan di WA/IG supaya pembeli bisa melihat unit yang kosong sebelum
 * datang. Berbeda dengan QR per meja, QR ini hanya untuk melihat.
 */
export default function RentalBoardQrModal({ outletId, outletName, onClose }: Props) {
  // Buat ulang mematikan QR yang sudah dicetak: hanya yang boleh mengubah pengaturan.
  const canRegenerate = useAuthStore((s) => s.can('settings.edit'))
  const subscriptionStatus = useSubscriptionStatus()
  const canUseQR = subscriptionStatus === 'ACTIVE' || subscriptionStatus === 'TRIAL'
  const qc = useQueryClient()
  const [dataUrl, setDataUrl] = useState('')

  const link = useQuery({
    queryKey: ['rental-board-link', outletId],
    queryFn: async () => (await getRentalBoardLink(outletId)).data.data,
    enabled: canUseQR && !!outletId,
    retry: false,
  })
  const url = link.data?.url ?? ''

  useEffect(() => {
    if (!url) return
    let active = true
    QRCode.toDataURL(url, { width: 512, margin: 2, errorCorrectionLevel: 'M' })
      .then((u) => { if (active) setDataUrl(u) })
      .catch(() => { if (active) setDataUrl('') })
    return () => { active = false }
  }, [url])

  const regenMut = useMutation({
    mutationFn: () => regenerateRentalBoardLink(outletId),
    onSuccess: (res) => {
      qc.setQueryData(['rental-board-link', outletId], res.data.data)
      toast.success(t('ubQrRegenerated'))
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(t('ubQrCopied'))
    } catch {
      toast.error(t('ubQrCopyFailed'))
    }
  }

  const handleDownload = () => {
    if (!dataUrl) return
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = 'qr-unit-kosong.png'
    a.click()
  }

  const handlePrint = () => {
    if (!dataUrl) return
    const w = window.open('', '_blank', 'width=480,height=640')
    if (!w) return
    w.document.write(`
      <html>
        <head><title>${escapeHtml(t('ubTitle'))}</title>
        <style>
          body { font-family: system-ui, sans-serif; text-align: center; padding: 32px; }
          h1 { font-size: 20px; margin: 0 0 4px; }
          h2 { font-size: 32px; margin: 0 0 16px; }
          p { color: #555; font-size: 14px; margin-top: 16px; }
          img { width: 320px; height: 320px; }
        </style></head>
        <body>
          ${outletName ? `<h1>${escapeHtml(outletName)}</h1>` : ''}
          <h2>${escapeHtml(t('ubQrHeading'))}</h2>
          <img src="${dataUrl}" />
          <p>${escapeHtml(t('ubQrScan'))}</p>
          <script>window.onload = function () { window.print(); window.onafterprint = function(){ window.close(); }; }</script>
        </body>
      </html>`)
    w.document.close()
  }

  return (
    <Modal open onClose={onClose} title={t('ubQrTitle')} size="sm">
      {!canUseQR ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t('qrProRequired')}</p>
      ) : link.isLoading ? (
        <div className="flex justify-center py-6"><div className="w-56 h-56 rounded-xl bg-muted animate-pulse" /></div>
      ) : link.isError || !url ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{getErrorMessage(link.error) || t('qrNotReady')}</p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{t('ubQrHint')}</p>
          <div className="flex justify-center">
            {dataUrl
              ? <img src={dataUrl} alt={t('ubQrTitle')} className="w-56 h-56 rounded-xl border border-border" />
              : <div className="w-56 h-56 rounded-xl bg-muted animate-pulse" />}
          </div>
          <div className="flex items-center gap-2 px-2">
            <p className="flex-1 text-center text-xs text-muted-foreground break-all">{url}</p>
            <button onClick={handleCopy} title={t('ubQrCopy')} aria-label={t('ubQrCopy')} className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted shrink-0"><Copy size={14} /></button>
            <a href={url} target="_blank" rel="noreferrer" title={t('ubQrOpen')} aria-label={t('ubQrOpen')} className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted shrink-0"><ExternalLink size={14} /></a>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleDownload}
              disabled={!dataUrl}
              className="flex items-center justify-center gap-2 py-2.5 border border-border text-muted-foreground text-sm font-semibold rounded-xl hover:bg-muted disabled:opacity-50 transition"
            >
              <Download size={14} /> {t('actionDownload')}
            </button>
            <button
              onClick={handlePrint}
              disabled={!dataUrl}
              className="flex items-center justify-center gap-2 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 disabled:opacity-50 transition"
            >
              <Printer size={14} /> {t('actionPrint')}
            </button>
          </div>

          {canRegenerate && <button
            onClick={async () => { if (await confirmDialog(t('ubQrRegenerateConfirm'), { confirmLabel: t('qrRegenerate'), danger: true })) regenMut.mutate() }}
            disabled={regenMut.isPending}
            className="w-full flex items-center justify-center gap-2 py-2.5 text-red-600 dark:text-red-400 text-sm font-semibold rounded-xl hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-50 transition"
          >
            <RefreshCw size={14} /> {regenMut.isPending ? t('processing') : t('qrRegenerate')}
          </button>}
        </div>
      )}
    </Modal>
  )
}
