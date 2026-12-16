import { useCallback, useId, useRef, useState } from 'react'
import { GripHorizontal, GripVertical, MessageCircle, RotateCcw, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { t } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { TanyaLokaAudience } from '@/api/tanyaLoka'
import TanyaLokaChat from './TanyaLokaChat'
import { floatingChatStyle, useTanyaLokaPosition } from './useTanyaLokaPosition'

export default function TanyaLoka({ audience = 'owner' }: { audience?: TanyaLokaAudience }) {
  // Posisi tombol mitra disimpan terpisah dari dasbor pemilik.
  const storageKey = audience === 'mitra' ? 'loka.tanya-loka-mitra' : 'loka.tanya-loka'
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const panelId = useId()
  const moveHelpId = useId()
  const launcher = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const panelHandle = useRef<HTMLButtonElement>(null)
  const launcherMove = useTanyaLokaPosition(launcher, `${storageKey}.launcher`)
  const panelMove = useTanyaLokaPosition(panel, `${storageKey}.panel`)
  const launcherStyle = floatingChatStyle(launcherMove.position, 'var(--chat-launcher-width)', '2.75rem')
  const panelStyle = floatingChatStyle(panelMove.position, 'var(--chat-width)', 'var(--chat-height)') ?? (
    launcherStyle && {
      left: `clamp(8px, calc(${launcherStyle.left} + var(--chat-launcher-width) - var(--chat-width)), calc(100vw - var(--chat-width) - 8px))`,
      top: `clamp(8px, calc(${launcherStyle.top} + 3.25rem), calc(100dvh - var(--chat-height) - 8px))`,
    }
  )

  const closeChat = useCallback(() => {
    setOpen(false)
    launcher.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div
      className="relative h-11 w-[var(--chat-launcher-width)] shrink-0 [--chat-launcher-width:3.5rem] xl:[--chat-launcher-width:8.25rem]"
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.stopPropagation()
          closeChat()
        }
      }}
    >
      <span id={moveHelpId} className="sr-only">{t('supportChatMoveHelp')}</span>
      <Button
        ref={launcher}
        type="button"
        aria-label="Tanya Loka"
        title={t('supportChatDragLauncher')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-describedby={moveHelpId}
        aria-controls={mounted ? panelId : undefined}
        className={cn(
          'w-[var(--chat-launcher-width)] cursor-grab touch-none select-none gap-1.5 rounded-full px-2 active:cursor-grabbing',
          launcherStyle && 'fixed z-10 shadow-lg',
        )}
        style={launcherStyle}
        {...launcherMove.handle}
        onClick={event => {
          if (event.detail !== 0 && launcherMove.suppressClick.current) return
          if (open) closeChat()
          else {
            setMounted(true)
            setOpen(true)
          }
        }}
      >
        <GripVertical aria-hidden="true" className="opacity-75" />
        <MessageCircle aria-hidden="true" />
        <span className="hidden xl:inline">Tanya Loka</span>
      </Button>
      {mounted && (
        <section
          ref={panel}
          id={panelId}
          role="dialog"
          aria-label="Tanya Loka"
          hidden={!open}
          style={panelStyle}
          className={cn(
            'z-20 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl',
            '[--chat-width:min(25rem,calc(100vw-2rem))] [--chat-height:min(33rem,calc(100dvh-8.5rem-env(safe-area-inset-bottom)))]',
            'h-[var(--chat-height)] w-[var(--chat-width)]',
            open ? 'flex' : 'hidden',
            panelStyle ? 'fixed' : 'absolute right-0 top-full mt-2',
          )}
        >
          <div className="flex shrink-0 items-center border-b border-border px-1">
            <Button ref={panelHandle} type="button" variant="ghost" size="sm" aria-describedby={moveHelpId}
              className="h-11 flex-1 touch-none select-none justify-start cursor-grab active:cursor-grabbing"
              {...panelMove.handle}>
              <GripHorizontal aria-hidden="true" />
              {t('supportChatMove')}
            </Button>
            {(launcherMove.position || panelMove.position) && (
              <Button type="button" variant="ghost" size="icon" aria-label={t('supportChatResetPosition')}
                title={t('supportChatResetPosition')} onClick={() => {
                  launcherMove.reset()
                  panelMove.reset()
                  panelHandle.current?.focus({ preventScroll: true })
                }}>
                <RotateCcw aria-hidden="true" />
              </Button>
            )}
            <Button type="button" size="icon" variant="ghost" aria-label={t('actionClose')} onClick={closeChat}>
              <X aria-hidden="true" />
            </Button>
          </div>
          <div className="relative min-h-0 flex-1">
            <TanyaLokaChat open={open} audience={audience} />
          </div>
        </section>
      )}
    </div>
  )
}
