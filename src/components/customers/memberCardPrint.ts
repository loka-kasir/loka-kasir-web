import QRCode from 'qrcode'
import JsBarcode from 'jsbarcode'
import toast from 'react-hot-toast'
import { formatMemberCardCode, type MemberCardPoolItem } from '@/api/memberCards'
import { t } from '@/lib/i18n'
import type { MessageKey } from '@/lib/messages'

export type Purpose = 'general' | 'gym'
export type CodeStyle = 'both' | 'qr' | 'barcode'
export type CardTemplate = 'classic' | 'dark' | 'minimal'
export type AccentKey = 'blue' | 'emerald' | 'espresso' | 'charcoal' | 'crimson'

export const MAX_MEMBER_CARD_BATCH_COUNT = 1000
export const MEMBER_CARD_PRINT_CHUNK_SIZE = 40

export const ACCENTS: Record<AccentKey, { hex: string; soft: string; labelKey: MessageKey }> = {
  blue: { hex: '#1D4ED8', soft: '#DBEAFE', labelKey: 'mcpAccentBlue' },
  emerald: { hex: '#0F766E', soft: '#CCFBF1', labelKey: 'mcpAccentGreen' },
  espresso: { hex: '#6B3F22', soft: '#F3E5D8', labelKey: 'mcpAccentCoffee' },
  charcoal: { hex: '#111827', soft: '#E5E7EB', labelKey: 'mcpAccentBlack' },
  crimson: { hex: '#991B1B', soft: '#FEE2E2', labelKey: 'mcpAccentMaroon' },
}

export const POWERED_BY = 'powered by lokakasir.id'
// Logo kecil Loka Kasir di samping watermark (sama dengan PDF aplikasi).
export const POWERED_BY_LOGO = '/icon-current.svg'

export function memberCardTitle(purpose: Purpose, swim?: boolean): string {
  if (purpose !== 'gym') return t('mcpCardTitle')
  return swim ? t('mcpCardTitleSwim') : t('mcpCardTitleGym')
}

export function defaultTagline(purpose: Purpose): string {
  return purpose === 'gym' ? t('mcpTaglineGym') : t('mcpTaglineGeneral')
}

export function storeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'LK'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderBarcodeSvg(value: string): string {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  JsBarcode(svg, value, {
    format: 'CODE128',
    displayValue: false,
    margin: 0,
    width: 1.4,
    height: 32,
  })
  return new XMLSerializer().serializeToString(svg)
}

export interface RenderCardHtmlOptions {
  cards: MemberCardPoolItem[]
  storeName: string
  logoHtml: string
  title: string
  tagline: string
  storeInfo: string
  template: CardTemplate
  codeStyle: CodeStyle
  chunkSize?: number
  yieldToMain?: () => Promise<void>
  onProgress?: (done: number, total: number) => void
}

const defaultYieldToMain = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0)
  })

/**
 * Merender HTML kartu secara bertahap per chunk agar cetak hingga 1000 kartu
 * tidak membekukan main thread browser.
 */
export async function renderMemberCardItemsInChunks(opts: RenderCardHtmlOptions): Promise<string[]> {
  const {
    cards,
    storeName,
    logoHtml,
    title,
    tagline,
    storeInfo,
    template,
    codeStyle,
    chunkSize = MEMBER_CARD_PRINT_CHUNK_SIZE,
    yieldToMain = defaultYieldToMain,
    onProgress,
  } = opts
  const rendered: string[] = []
  const step = Math.max(1, chunkSize)

  for (let start = 0; start < cards.length; start += step) {
    const slice = cards.slice(start, start + step)
    const chunkHtml = await Promise.all(
      slice.map(async (card) => {
        const qr =
          codeStyle === 'both' || codeStyle === 'qr'
            ? await QRCode.toDataURL(card.qr_url || card.qr_payload, { margin: 1, width: 160 })
            : ''
        const bar =
          codeStyle === 'both' || codeStyle === 'barcode'
            ? renderBarcodeSvg(card.qr_payload)
            : ''
        const codeText = formatMemberCardCode(card.card_code)
        let bodyHtml: string
        if (codeStyle === 'both') {
          bodyHtml = `
          <div class="body-row">
            <div class="qr-box"><img src="${qr}" alt="" /></div>
            <div class="bar-col">
              <div class="bar-box">${bar}</div>
              <div class="code-text">${escapeHtml(codeText)}</div>
              <div class="tagline">${escapeHtml(tagline)}</div>
            </div>
          </div>`
        } else if (codeStyle === 'qr') {
          bodyHtml = `
          <div class="body-row">
            <div class="qr-box qr-lg"><img src="${qr}" alt="" /></div>
            <div class="bar-col left">
              <div class="code-label">${escapeHtml(t('mcpCodeLabel'))}</div>
              <div class="code-text lg">${escapeHtml(codeText)}</div>
              <div class="tagline left">${escapeHtml(tagline)}</div>
            </div>
          </div>`
        } else {
          bodyHtml = `
          <div class="bar-only">
            <div class="bar-box">${bar}</div>
            <div class="code-text">${escapeHtml(codeText)}</div>
            <div class="tagline">${escapeHtml(tagline)}</div>
          </div>`
        }
        return `
        <div class="card ${template}">
          <div class="card-head">
            ${logoHtml}
            <div class="head-left">
              <div class="biz">${escapeHtml(storeName)}</div>
              <div class="title">${escapeHtml(title)}</div>
            </div>
            <div class="serial">${escapeHtml(card.serial_label)}</div>
          </div>
          <div class="card-body">${bodyHtml}</div>
          <div class="card-foot">
            <span class="store-info">${escapeHtml(storeInfo)}</span>
            <span class="powered"><img class="powered-logo" src="${window.location.origin}${POWERED_BY_LOGO}" alt="" />${POWERED_BY}</span>
          </div>
        </div>`
      }),
    )
    rendered.push(...chunkHtml)
    onProgress?.(rendered.length, cards.length)
    if (start + step < cards.length) {
      await yieldToMain()
    }
  }

  return rendered
}

export async function openPrintableCardSheet(opts: {
  cards: MemberCardPoolItem[]
  businessName: string
  logoUrl?: string | null
  showLogo: boolean
  storeInfo: string
  purpose: Purpose
  template: CardTemplate
  accent: AccentKey
  codeStyle: CodeStyle
  tagline?: string
  swim?: boolean
  onProgress?: (done: number, total: number) => void
}) {
  const { cards, businessName, logoUrl, showLogo, storeInfo, purpose, template, codeStyle, onProgress } = opts
  // Buka jendela cetak sebelum proses async bertahap agar user gesture tidak
  // kedaluwarsa dan diblokir popup blocker pada batch besar (hingga 1000 kartu).
  const win = window.open('', '_blank', 'width=960,height=720')
  if (!win) {
    toast.error(t('mcpPopupBlocked'))
    return
  }
  const sheetTitle = escapeHtml(t('mcpSheetTitle', { count: cards.length }))
  win.document.open()
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8" /><title>${sheetTitle}</title></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;color:#334155;">${sheetTitle}…</body></html>`,
  )
  win.document.close()

  const acc = ACCENTS[opts.accent]
  const isDark = template === 'dark'
  const isMinimal = template === 'minimal'
  const title = memberCardTitle(purpose, opts.swim)
  const tagline = opts.tagline?.trim() || defaultTagline(purpose)
  const storeName = businessName.trim() || 'Loka Kasir'
  const initials = storeInitials(storeName)

  const logoHtml = showLogo
    ? logoUrl
      ? `<div class="logo-box"><img src="${escapeHtml(logoUrl)}" alt="" /></div>`
      : `<div class="logo-box mono" style="background:${isDark ? acc.hex : acc.soft};color:${isDark ? '#fff' : acc.hex}">${escapeHtml(initials)}</div>`
    : ''

  const rendered = await renderMemberCardItemsInChunks({
    cards,
    storeName,
    logoHtml,
    title,
    tagline,
    storeInfo,
    template,
    codeStyle,
    onProgress,
  })

  if (win.closed) return

  const pages: string[] = []
  for (let i = 0; i < rendered.length; i += 10) {
    pages.push(`<div class="page">${rendered.slice(i, i + 10).join('')}</div>`)
  }

  win.document.open()
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${sheetTitle}</title>
  <style>
    /* A4 297mm: 5×54mm + 4×2mm + 2×8mm = 294mm. Dulu 11mm + 3,5mm = 306mm → baris ke-5 tumpah ke lembar berikutnya. */
    @page { size: A4 portrait; margin: 8mm 14mm; }
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 0; background: #fff; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .page { display: grid; grid-template-columns: repeat(2, 85.6mm); grid-auto-rows: 54mm; column-gap: 10mm; row-gap: 2mm; page-break-after: always; justify-content: space-between; }
    .page:last-child { page-break-after: auto; }
    .card { width: 85.6mm; height: 54mm; border: 0.7pt solid ${isDark ? '#334155' : '#cbd5e1'}; background: ${isDark ? '#0f172a' : '#ffffff'}; border-radius: 3mm; overflow: hidden; display: flex; flex-direction: column; }
    .card-head { padding: 2.2mm 3.2mm; display: flex; align-items: center; gap: 2.4mm; background: ${isMinimal ? '#ffffff' : isDark ? '#1e293b' : acc.hex}; ${isMinimal ? `border-top: 1.2mm solid ${acc.hex}; border-bottom: 0.5pt solid #e2e8f0;` : isDark ? `border-bottom: 0.6mm solid ${acc.hex};` : ''} }
    .logo-box { width: 8.5mm; height: 8.5mm; border-radius: 1.8mm; overflow: hidden; background: #fff; border: 0.5pt solid ${isDark ? '#475569' : '#e2e8f0'}; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
    .logo-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .logo-box.mono { font-size: 7.5pt; font-weight: 800; }
    .head-left { min-width: 0; flex: 1; }
    .biz { color: ${isMinimal ? '#0f172a' : '#ffffff'}; font-weight: 700; font-size: 9.2pt; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .title { color: ${isMinimal ? acc.hex : isDark ? acc.soft : '#e2e8f0'}; font-weight: 700; font-size: 6.2pt; letter-spacing: 0.9pt; }
    .serial { padding: 0.7mm 2mm; border-radius: 1.4mm; font-weight: 800; font-size: 8.2pt; flex-shrink: 0; background: ${isDark ? acc.hex : acc.soft}; color: ${isDark ? '#ffffff' : acc.hex}; }
    .card-body { flex: 1; padding: 2mm 3.2mm 0.8mm; display: flex; align-items: center; justify-content: center; }
    .body-row { display: flex; align-items: center; gap: 2.8mm; width: 100%; }
    .qr-box { width: 20mm; height: 20mm; border: 0.5pt solid ${isDark ? '#334155' : '#e5e7eb'}; background: #fff; border-radius: 1.5mm; padding: 1mm; flex-shrink: 0; }
    .qr-box.qr-lg { width: 23mm; height: 23mm; }
    .qr-box img { width: 100%; height: 100%; display: block; }
    .bar-col { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; }
    .bar-col.left { align-items: flex-start; }
    .bar-only { width: 100%; display: flex; flex-direction: column; align-items: center; }
    .bar-box { width: 100%; height: 9.5mm; background: #fff; border-radius: 1mm; padding: 0.8mm 1.5mm; display: flex; align-items: center; justify-content: center; }
    .bar-box svg { width: 100%; height: 100%; }
    .code-label { font-size: 6pt; color: ${isDark ? '#94a3b8' : '#4b5563'}; letter-spacing: 0.6pt; }
    .code-text { font-size: 9pt; font-weight: 800; letter-spacing: 1pt; margin-top: 1mm; color: ${isDark ? '#ffffff' : '#111827'}; }
    .code-text.lg { font-size: 11.5pt; }
    .tagline { font-size: 5.9pt; color: ${isDark ? '#94a3b8' : '#4b5563'}; text-align: center; margin-top: 0.8mm; line-height: 1.25; }
    .tagline.left { text-align: left; }
    .card-foot { padding: 0 3.2mm 1.6mm; display: flex; align-items: center; justify-content: space-between; gap: 2mm; font-size: 5.4pt; color: ${isDark ? '#64748b' : '#94a3b8'}; }
    .store-info { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .powered { font-style: italic; flex-shrink: 0; display: inline-flex; align-items: center; gap: 2px; }
    .powered-logo { width: 2mm; height: 2mm; }
  </style>
</head>
<body>
  ${pages.join('')}
  <script>function triggerPrint(){ setTimeout(function(){ window.focus(); window.print(); }, 250); } if (document.readyState === 'complete') triggerPrint(); else window.addEventListener('load', triggerPrint);</script>
</body>
</html>`)
  win.document.close()
}
