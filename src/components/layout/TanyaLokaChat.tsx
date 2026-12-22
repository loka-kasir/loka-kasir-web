import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Send } from '@/components/icons/loka'

import { askTanyaLoka, getTanyaLokaQuota, TanyaLokaError, type TanyaLokaAudience, type TanyaLokaQuota, type TanyaLokaTurn } from '@/api/tanyaLoka'
import { Button } from '@/components/ui/button'
import { whatsappContactUrlWith } from '@/lib/constants'
import { activeLocale, t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'
import { cn } from '@/lib/utils'

const guideUrl = 'https://www.lokakasir.id/panduan'
const faqUrl = 'https://www.lokakasir.id/faq'
const linkClass = 'font-semibold text-primary underline underline-offset-2'
const suggestions: MessageKey[] = ['supportChatSuggestSales', 'supportChatSuggestTop', 'supportChatSuggestRefund', 'supportChatSuggestPrinter']

// Portal mitra seluruhnya berbahasa Indonesia (lihat salesPortal.ts), jadi
// teksnya tidak lewat i18n.
const mitraWelcome = 'Halo! Saya Tanya Loka, asisten AI untuk mitra. Tanya fitur dan harga Loka Kasir, minta dibuatkan pesan WhatsApp untuk calon pelanggan, cara menjawab keberatan, atau ketentuan komisi.'
const mitraSuggestions = [
  'Buatkan pesan WhatsApp untuk menawarkan Loka Kasir ke pemilik kafe',
  'Bagaimana menjawab calon pelanggan yang bilang aplikasinya mahal?',
  'Fitur apa yang paling cocok untuk laundry?',
  'Bagaimana cara komisi saya dihitung?',
]

type Turn = TanyaLokaTurn & { failed?: 'limit' | 'quota' | 'error' }

const markup = /(https?:\/\/[^\s)]+[^\s).,!?])|\*\*([^*]+)\*\*/g

/** Jawaban AI memakai **tebal** untuk nama tombol dan URL lengkap untuk panduan. */
function AnswerText({ text }: { text: string }) {
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(markup)) {
    parts.push(text.slice(last, match.index))
    parts.push(match[1]
      ? <a key={match.index} href={match[1]} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-2">{match[1].replace(/^https:\/\/www\./, '')}</a>
      : <strong key={match.index}>{match[2]}</strong>)
    last = match.index + match[0].length
  }
  parts.push(text.slice(last))
  return <p className="whitespace-pre-line">{parts}</p>
}

// Tanggal isi ulang dibaca dari tanggal yang ditulis server (zona usaha,
// mis. 2027-01-01T00:00:00+07:00), bukan dari zona waktu browser: dulu
// browser ber-UTC menampilkan "31 Desember".
function resetDate(quota?: TanyaLokaQuota) {
  if (!quota) return '-'
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(quota.resets_at)
  const date = day ? new Date(Date.UTC(+day[1], +day[2] - 1, +day[3], 12)) : new Date(quota.resets_at)
  return date.toLocaleDateString(activeLocale() === 'en' ? 'en-US' : 'id-ID', { day: 'numeric', month: 'long', timeZone: day ? 'UTC' : undefined })
}

/** Percakapan Tanya Loka AI di Web Admin, atas nama akun yang sedang login. */
export default function TanyaLokaChat({ open, audience = 'owner' }: { open: boolean; audience?: TanyaLokaAudience }) {
  const mitra = audience === 'mitra'
  const suggestionTexts = mitra ? mitraSuggestions : suggestions.map(key => t(key))
  const [turns, setTurns] = useState<Turn[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [quota, setQuota] = useState<TanyaLokaQuota>()
  const input = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const abort = useRef<AbortController>(undefined)

  useEffect(() => {
    if (open) input.current?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => () => abort.current?.abort(), [])

  useEffect(() => {
    // Sisa jatah tidak tampil bila gagal dibaca; pertanyaannya tetap bisa dikirim.
    getTanyaLokaQuota(audience).then(setQuota, () => {})
  }, [audience])

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [turns])

  async function ask(question: string) {
    const history = [...turns.filter(turn => !turn.failed && turn.content), { role: 'user' as const, content: question }]
    setTurns(current => [...current, { role: 'user', content: question }, { role: 'assistant', content: '' }])
    setBusy(true)
    abort.current = new AbortController()
    const answer = (patch: Partial<Turn>) => setTurns(current => [...current.slice(0, -1), { ...current[current.length - 1], ...patch }])
    try {
      await askTanyaLoka(history, content => answer({ content }), abort.current.signal,
        remaining => setQuota(current => current && { ...current, remaining }), audience)
    } catch (error) {
      if ((error as Error).name === 'AbortError') return
      if (error instanceof TanyaLokaError && error.quota) setQuota(error.quota)
      // Jawaban yang terputus di tengah tetap dibiarkan tampil.
      setTurns(current => {
        const last = current[current.length - 1]
        if (last.content) return current
        const failed = !(error instanceof TanyaLokaError) ? 'error' : error.quota ? 'quota' : error.status === 429 ? 'limit' : 'error'
        return [...current.slice(0, -1), { ...last, failed }]
      })
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const question = draft.trim()
    if (!question || busy) return
    setDraft('')
    void ask(question)
  }

  const bubble = 'max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere]'

  return (
    <div className="flex size-full flex-col">
      <div ref={log} role="log" aria-label="Tanya Loka" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-muted/40 p-4">
        <p className={cn(bubble, 'rounded-tl-sm border border-border bg-card')}>{mitra ? mitraWelcome : t('supportChatWelcome')}</p>
        {turns.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestionTexts.map(text => (
              <Button key={text} type="button" variant="outline" size="sm" className="h-auto whitespace-normal rounded-full py-1.5 text-left" onClick={() => void ask(text)}>
                {text}
              </Button>
            ))}
          </div>
        )}
        {turns.map((turn, index) => turn.role === 'user' ? (
          <p key={index} className={cn(bubble, 'self-end rounded-tr-sm bg-primary text-primary-foreground')}>{turn.content}</p>
        ) : (
          <div key={index} className={cn(bubble, 'rounded-tl-sm border border-border bg-card')}>
            {turn.failed === 'quota' ? (
              <div>
                <p>{t('supportChatQuotaUsedUp', { limit: quota?.limit ?? 50, date: resetDate(quota) })}</p>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  <a href={guideUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>{t('supportChatOpenGuide')}</a>
                  <a href={faqUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>{t('supportChatOpenFaq')}</a>
                  <a href={whatsappContactUrlWith(`${t('whatsappHelpMessage')} "${turns[index - 1]?.content ?? ''}"`)} target="_blank" rel="noopener noreferrer" className={linkClass}>{t('supportChatWhatsApp')}</a>
                </p>
              </div>
            ) : turn.failed ? (
              <p>
                {t(turn.failed === 'limit' ? 'supportChatLimit' : 'supportChatUnavailable')}{' '}
                <a href={guideUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>{t('supportChatOpenGuide')}</a>
              </p>
            ) : turn.content ? <AnswerText text={turn.content} /> : (
              <p role="status" className="flex h-5 items-center gap-1.5">
                <span className="sr-only">{t('supportChatTyping')}</span>
                {[0, 150, 300].map(delay => <span key={delay} aria-hidden className="size-1.5 rounded-full bg-muted-foreground/60 motion-safe:animate-pulse" style={{ animationDelay: `${delay}ms` }} />)}
              </p>
            )}
          </div>
        ))}
      </div>
      {quota && (
        <p className={cn('shrink-0 border-t border-border px-3 pt-2 text-xs', quota.remaining === 0 ? 'text-destructive' : 'text-muted-foreground')}>
          {t('supportChatQuotaLeft', { count: quota.remaining, limit: quota.limit })}
        </p>
      )}
      <form onSubmit={submit} className={cn('flex shrink-0 gap-2 p-3', !quota && 'border-t border-border')}>
        <input
          ref={input}
          value={draft}
          onChange={event => setDraft(event.target.value)}
          maxLength={1000}
          autoComplete="off"
          enterKeyHint="send"
          placeholder={t('supportChatPlaceholder')}
          aria-label={t('supportChatPlaceholder')}
          className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm"
        />
        <Button type="submit" size="icon" aria-label={t('supportChatSend')} disabled={busy || !draft.trim()}>
          <Send aria-hidden="true" />
        </Button>
      </form>
    </div>
  )
}
