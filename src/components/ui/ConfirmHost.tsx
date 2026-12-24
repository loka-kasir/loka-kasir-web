import { useEffect, useId, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useConfirmStore, type ConfirmRequest } from '@/lib/confirm'
import { t } from '@/lib/i18n'

/** Satu-satunya tempat `confirmDialog()` dan `askText()` digambar. */
export default function ConfirmHost() {
  const { open, request, settle } = useConfirmStore()
  const { pathname } = useLocation()
  const cancelRef = useRef<HTMLButtonElement>(null)

  // Pindah halaman berarti pertanyaannya sudah tidak berlaku.
  useEffect(() => () => settle(null), [pathname, settle])

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) settle(null) }}>
      {request && (
        <DialogContent
          size="sm"
          role="alertdialog"
          {...(request.body ? {} : { 'aria-describedby': undefined })}
          onInteractOutside={(event) => event.preventDefault()}
          // Tindakan berbahaya dimulai dari tombol batal, jadi Enter yang
          // terlanjur ditekan tidak langsung menghapus sesuatu.
          onOpenAutoFocus={(event) => {
            if (!request.danger || request.input) return
            event.preventDefault()
            cancelRef.current?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (request.returnFocus?.isConnected) request.returnFocus.focus()
          }}
        >
          <DialogHeader className="border-b-0 pb-0">
            <DialogTitle>{request.title}</DialogTitle>
          </DialogHeader>
          <DialogBody className={request.body ? 'space-y-5 pt-2' : 'pt-5'}>
            {request.body && <DialogDescription>{request.body}</DialogDescription>}
            <ConfirmForm key={String(open)} request={request} cancelRef={cancelRef} settle={settle} />
          </DialogBody>
        </DialogContent>
      )}
    </Dialog>
  )
}

function ConfirmForm({ request, cancelRef, settle }: {
  request: ConfirmRequest
  cancelRef: React.RefObject<HTMLButtonElement | null>
  settle: (answer: string | null) => void
}) {
  const [text, setText] = useState('')
  const inputId = useId()
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        // Portal React meneruskan submit ke formulir di belakangnya.
        event.stopPropagation()
        if (!request.input || text.trim()) settle(text.trim())
      }}
      className="space-y-4"
    >
      {request.input && (
        <div>
          <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-foreground">{t('labelReason')}</label>
          <input id={inputId} autoFocus required value={text} onChange={(event) => setText(event.target.value)}
            className="min-h-11 w-full rounded-xl border border-border bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button ref={cancelRef} type="button" variant="outline" className="min-h-11" onClick={() => settle(null)}>
          {request.cancelLabel ?? t('actionCancel')}
        </Button>
        <Button type="submit" variant={request.danger ? 'destructive' : 'default'} className="min-h-11" disabled={request.input && !text.trim()}
          autoFocus={!request.danger && !request.input}>
          {request.confirmLabel}
        </Button>
      </div>
    </form>
  )
}
