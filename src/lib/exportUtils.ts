import { zipSync, strToU8 } from 'fflate'
import { t, activeLocale } from '@/lib/i18n'
import { todayISODate } from '@/lib/utils'

export type CsvCell = string | number | boolean | null | undefined
export type CsvRow = Record<string, CsvCell>
export type ExportFormat = 'csv' | 'xlsx' | 'pdf'

function escapeCell(value: CsvCell): string {
  if (value === null || value === undefined) return ''
  const str = String(value)
  // Wrap in quotes if contains comma, newline, or double-quote
  if (str.includes(',') || str.includes('\n') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Baris TOTAL untuk setiap kolom angka.
 *
 * Kolom dianggap angka bila SELURUH nilainya bertipe number (kolom kosong/null
 * diabaikan) — jadi kolom teks seperti "Kasir" atau tanggal tidak ikut dijumlah,
 * dan kolom seperti "Kode_Akun" yang berisi string tidak salah dijumlahkan.
 * Kolom pertama diisi label "TOTAL" agar barisnya jelas saat dibuka di Excel.
 */
function buildTotalRow(data: CsvRow[], headers: string[]): CsvRow | null {
  const totals: CsvRow = {}
  let hasNumeric = false

  headers.forEach((h) => {
    const values = data.map((row) => row[h]).filter((v) => v !== null && v !== undefined && v !== '')
    if (values.length && values.every((v) => typeof v === 'number')) {
      totals[h] = (values as number[]).reduce((a, b) => a + b, 0)
      hasNumeric = true
    } else {
      totals[h] = ''
    }
  })

  if (!hasNumeric) return null
  // Pakai kolom non-angka pertama sebagai tempat label; jika semua kolom angka,
  // labelnya tetap ditaruh di kolom pertama (nilainya tertimpa, tapi jelas).
  const labelCol = headers.find((h) => totals[h] === '') ?? headers[0]
  totals[labelCol] = t('exportTotalRow')
  return totals
}

export interface ExportOptions {
  /** Tambahkan baris TOTAL di akhir untuk semua kolom angka. Default: true. */
  withTotal?: boolean
}

/** Info kop untuk Excel (nama sheet) dan PDF (judul, periode, nama usaha). */
export interface ExportMeta extends ExportOptions {
  /** Judul laporan — kop PDF dan nama sheet Excel. Bawaan: nama berkas. */
  title?: string
  /** Baris kedua kop: periode, outlet, atau saringan yang aktif. */
  subtitle?: string
  /** Nama usaha di kop PDF. */
  businessName?: string
  /** Paksa orientasi PDF; bawaannya landscape bila kolom lebih dari 6. */
  orientation?: 'portrait' | 'landscape'
}

/** Header + isi (dengan baris TOTAL bila diminta) — sumber yang sama untuk ketiga format. */
function prepare(data: CsvRow[], withTotal: boolean) {
  const headers = Object.keys(data[0])
  const totalRow = withTotal ? buildTotalRow(data, headers) : null
  return { headers, body: data, totalRow }
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  // Firefox/Safari membatalkan unduhan bila URL dicabut di detik yang sama.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportToCSV(data: CsvRow[], filename: string, options: ExportOptions = {}): void {
  if (!data.length) return
  const { headers, body, totalRow } = prepare(data, options.withTotal ?? true)
  const all = totalRow ? [...body, totalRow] : body

  const rows = [
    headers.join(','),
    ...all.map(row => headers.map(h => escapeCell(row[h])).join(',')),
  ]

  const bom = '\uFEFF' // UTF-8 BOM — agar Excel bisa baca karakter Indonesia
  download(new Blob([bom + rows.join('\n')], { type: 'text/csv;charset=utf-8;' }), filename)
}

// ── Excel (.xlsx) ───────────────────────────────────────────────────────────
//
// Ditulis sendiri di atas `fflate` (sudah dipakai di proyek) alih-alih memasang
// pustaka spreadsheet: yang dibutuhkan hanya satu sheet berisi teks dan angka,
// header tebal, baris TOTAL, pemisah ribuan, dan header yang dibekukan.
// Angka disimpan sebagai angka — bisa langsung dijumlah/difilter di Excel,
// tidak seperti CSV yang sering terbaca sebagai teks pada locale Indonesia.

const xmlEscape = (s: string) => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  // Karakter kontrol selain tab/baris baru membuat Excel menolak berkasnya.
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')

function colName(index: number): string {
  let n = index + 1
  let name = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    name = String.fromCharCode(65 + rem) + name
    n = Math.floor((n - 1) / 26)
  }
  return name
}

/** Nama sheet: maks 31 karakter, tanpa : \ / ? * [ ]. */
function sheetName(title: string): string {
  const clean = title.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31)
  return clean || 'Data'
}

// Gaya: 0 bawaan · 1 header tebal · 2 angka bulat · 3 angka desimal · 4 total tebal (angka) · 5 total tebal (teks)
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
</cellXfs>
</styleSheet>`

function cellXml(ref: string, value: CsvCell, kind: 'header' | 'body' | 'total'): string {
  if (value === null || value === undefined || value === '') {
    return kind === 'body' ? '' : `<c r="${ref}" s="${kind === 'header' ? 1 : 5}"/>`
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const s = kind === 'total' ? 4 : kind === 'header' ? 1 : Number.isInteger(value) ? 2 : 3
    return `<c r="${ref}" s="${s}"><v>${value}</v></c>`
  }
  const text = typeof value === 'boolean' ? (value ? t('exportYes') : t('exportNo')) : String(value)
  const s = kind === 'header' ? 1 : kind === 'total' ? 5 : 0
  return `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${xmlEscape(text)}</t></is></c>`
}

/** Bangun isi berkas .xlsx (diekspor untuk uji). */
export function buildXlsx(data: CsvRow[], meta: ExportMeta = {}): Uint8Array {
  const { headers, body, totalRow } = prepare(data, meta.withTotal ?? true)
  const rowsXml: string[] = []
  rowsXml.push(`<row r="1">${headers.map((h, i) => cellXml(`${colName(i)}1`, h, 'header')).join('')}</row>`)
  body.forEach((row, r) => {
    const n = r + 2
    rowsXml.push(`<row r="${n}">${headers.map((h, i) => cellXml(`${colName(i)}${n}`, row[h], 'body')).join('')}</row>`)
  })
  if (totalRow) {
    const n = body.length + 2
    rowsXml.push(`<row r="${n}">${headers.map((h, i) => cellXml(`${colName(i)}${n}`, totalRow[h], 'total')).join('')}</row>`)
  }

  // Lebar kolom: panjang teks terpanjang (dibatasi) — angka diberi ruang pemisah ribuan.
  const widths = headers.map(h => {
    let max = h.length
    for (const row of body) {
      const v = row[h]
      const len = typeof v === 'number' ? String(Math.round(v)).length * 1.35 + 2 : String(v ?? '').length
      if (len > max) max = len
    }
    return Math.min(60, Math.max(8, Math.ceil(max) + 2))
  })
  const lastRef = `${colName(headers.length - 1)}${body.length + (totalRow ? 2 : 1)}`

  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${lastRef}"/>
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rowsXml.join('')}</sheetData>
<autoFilter ref="A1:${colName(headers.length - 1)}${body.length + 1}"/>
</worksheet>`

  const name = xmlEscape(sheetName(meta.title ?? 'Data'))
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets>
<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${name.replace(/'/g, "''")}'!$A$1:$${colName(headers.length - 1)}$${body.length + 1}</definedName></definedNames>
</workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
    'xl/styles.xml': strToU8(STYLES_XML),
    'xl/worksheets/sheet1.xml': strToU8(sheet),
  }
  return zipSync(files, { level: 6 })
}

export function exportToXLSX(data: CsvRow[], filename: string, meta: ExportMeta = {}): void {
  if (!data.length) return
  const bytes = buildXlsx(data, meta)
  download(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename)
}

// ── PDF ─────────────────────────────────────────────────────────────────────
//
// jsPDF dimuat hanya saat tombol PDF diklik (dynamic import), jadi bundel awal
// dasbor tidak bertambah. Font bawaan jsPDF hanya mengenal Latin-1, jadi
// karakter di luar itu (emoji, ✓) diganti agar tidak tampil sebagai sampah.

const PDF_REPLACEMENTS: Record<string, string> = { '✓': 'v', '✔': 'v', '✗': 'x', '×': 'x', '…': '...', '·': '-', '→': '->', '←': '<-', '≥': '>=', '≤': '<=' }

function pdfText(value: CsvCell): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? t('exportYes') : t('exportNo')
  if (typeof value === 'number') {
    return new Intl.NumberFormat(activeLocale(), { maximumFractionDigits: 2 }).format(value)
  }
  return String(value)
    .replace(/[✓✔✗×…·→←≥≤]/g, ch => PDF_REPLACEMENTS[ch] ?? '')
    // Sisakan Latin-1 + tanda baca WinAnsi (– — ‘ ’ “ ” • €) yang didukung font bawaan.
    // eslint-disable-next-line no-control-regex
    .replace(/[^\u0009\u000A\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u20AC]/g, '')
}

/** Bangun dokumen PDF (diekspor untuk uji); `exportToPDF` menyimpannya. */
export async function buildPdf(data: CsvRow[], meta: ExportMeta & { fallbackTitle?: string } = {}) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const { headers, body, totalRow } = prepare(data, meta.withTotal ?? true)
  const orientation = meta.orientation ?? (headers.length > 6 ? 'landscape' : 'portrait')
  const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 36

  const numericCols = new Set(headers.filter(h => body.some(r => typeof r[h] === 'number') && body.every(r => r[h] == null || r[h] === '' || typeof r[h] === 'number')))
  const columnStyles = Object.fromEntries(headers.map((h, i) => [i, numericCols.has(h) ? { halign: 'right' as const } : {}]))

  let y = margin
  if (meta.businessName) {
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(100)
    doc.text(pdfText(meta.businessName), margin, y)
    y += 16
  }
  doc.setFont('helvetica', 'bold').setFontSize(14).setTextColor(20)
  doc.text(pdfText(meta.title ?? meta.fallbackTitle ?? ''), margin, y)
  y += 16
  if (meta.subtitle) {
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90)
    const lines = doc.splitTextToSize(pdfText(meta.subtitle), pageWidth - margin * 2) as string[]
    doc.text(lines, margin, y)
    y += lines.length * 11
  }

  const printedAt = new Intl.DateTimeFormat(activeLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date())
  autoTable(doc, {
    startY: y + 6,
    margin: { left: margin, right: margin, bottom: margin + 10 },
    head: [headers.map(pdfText)],
    body: body.map(row => headers.map(h => pdfText(row[h]))),
    foot: totalRow ? [headers.map(h => pdfText(totalRow[h]))] : undefined,
    showFoot: 'lastPage',
    theme: 'striped',
    styles: { font: 'helvetica', fontSize: headers.length > 10 ? 7 : 8, cellPadding: 4, overflow: 'linebreak', textColor: 30 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: 20, fontStyle: 'bold' },
    columnStyles,
    didParseCell: (hook) => {
      if ((hook.section === 'head' || hook.section === 'foot') && numericCols.has(headers[hook.column.index])) hook.cell.styles.halign = 'right'
    },
    didDrawPage: () => {
      doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(120)
      doc.text(pdfText(t('exportPrintedAt', { date: printedAt })), margin, pageHeight - margin / 2)
      const label = t('exportPageOf', { page: doc.getNumberOfPages() })
      doc.text(pdfText(label), pageWidth - margin, pageHeight - margin / 2, { align: 'right' })
    },
  })
  return doc
}

export async function exportToPDF(data: CsvRow[], filename: string, meta: ExportMeta = {}): Promise<void> {
  if (!data.length) return
  const doc = await buildPdf(data, { ...meta, fallbackTitle: filename.replace(/\.pdf$/, '') })
  doc.save(filename)
}

// ── Satu pintu ─────────────────────────────────────────────────────────────

export function exportFilename(prefix: string, format: ExportFormat): string {
  // Tanggal lokal, bukan UTC: berkas yang diunduh pukul 01.00 WIB harus
  // bertanggal hari ini menurut orang yang mengunduhnya.
  return `${prefix}-${todayISODate()}.${format}`
}

export function csvFilename(prefix: string): string {
  return exportFilename(prefix, 'csv')
}

/**
 * Ekspor ke format pilihan. `prefix` adalah nama berkas tanpa tanggal/ekstensi
 * (mis. 'barang-tidak-laku'); tanggal hari ini dan ekstensi ditambahkan di sini.
 */
export async function exportData(format: ExportFormat, data: CsvRow[], prefix: string, meta: ExportMeta = {}): Promise<void> {
  const filename = exportFilename(prefix, format)
  if (format === 'csv') return exportToCSV(data, filename, meta)
  if (format === 'xlsx') return exportToXLSX(data, filename, meta)
  return exportToPDF(data, filename, meta)
}
