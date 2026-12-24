import { parseNumericInput, validNumericInput } from '@/lib/materialUnits'
import NumericInput from '@/components/ui/NumericInput'
import { useState, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Gift, Coins, SwapH as ArrowRightLeft, Wallet } from '@/components/icons/loka'
import Switch from '@/components/ui/Switch'
import toast from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { getLoyaltyConfig, upsertLoyaltyConfig } from '@/api/loyalty'
import { formatCurrency, getErrorMessage } from '@/lib/utils'
import type { LoyaltyConfig } from '@/types'
import { t } from '@/lib/i18n'
import { confirmDialog } from '@/lib/confirm'
import { earnedPoints, MAX_EARN_STEP, simulatedSpend } from '@/lib/loyaltyRates'
import LoyaltyMechanics from '@/components/loyalty/LoyaltyMechanics'

function LoyaltyForm({ initial }: { initial?: LoyaltyConfig }) {
  const fieldId = useId()
  const qc = useQueryClient()
  const [earnStep, setEarnStep] = useState(String(initial?.earn_step_idr ?? 1000))
  const [ptsPerThousand, setPtsPerThousand] = useState(String(initial?.points_per_thousand_idr ?? 1))
  const [minRedeem, setMinRedeem] = useState(String(initial?.min_redeem_points ?? 100))
  const [pointValue, setPointValue] = useState(String(initial?.point_value_idr ?? 100))

  const saveMut = useMutation({
    mutationFn: () =>
      upsertLoyaltyConfig({
        points_per_thousand_idr: parseNumericInput(ptsPerThousand),
        earn_step_idr: parseNumericInput(earnStep),
        min_redeem_points: parseNumericInput(minRedeem),
        point_value_idr: parseNumericInput(pointValue),
      }),
    onSuccess: () => {
      toast.success(t('loyaltySaved'))
      qc.invalidateQueries({ queryKey: ['loyalty-config'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  // Isian kosong memberi NaN — pratinjau jangan sampai menampilkan "NaN".
  const pts = parseNumericInput(ptsPerThousand) || 0
  const rawStep = parseNumericInput(earnStep) || 0
  const step = rawStep >= 1 ? rawStep : 1000
  const simSpend = simulatedSpend(step)
  const val = parseNumericInput(pointValue) || 0
  const min = parseNumericInput(minRedeem) || 0

  return (
    <div className="bg-card rounded-2xl border border-border p-6 space-y-6">
      <div className="space-y-5">
        <div>
          <label htmlFor={`${fieldId}-1`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <Wallet size={14} className="text-muted-foreground" />
              {t('loyaltyEarnStep')}
            </span>
          </label>
          <NumericInput id={`${fieldId}-1`}
            type="number"
            min="1"
            max={String(MAX_EARN_STEP)}
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            value={earnStep}
            onChange={(e) => setEarnStep(e.target.value)}
          />
          <p className="text-xs text-muted-foreground mt-1">{t('loyaltyEarnStepHint')}</p>
        </div>

        <div>
          <label htmlFor={`${fieldId}-2`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <Coins size={14} className="text-muted-foreground" />
              {t('loyaltyPointsPerAmount', { amount: formatCurrency(step) })}
            </span>
          </label>
          <NumericInput id={`${fieldId}-2`}
            type="number"
            min="1"
            max="100"
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            value={ptsPerThousand}
            onChange={(e) => setPtsPerThousand(e.target.value)}
          />
          <p className="text-xs text-muted-foreground mt-1">
            {t('loyaltyEarnHint', { points: pts, amount: formatCurrency(step) })}
          </p>
        </div>

        <div>
          <label htmlFor={`${fieldId}-3`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <ArrowRightLeft size={14} className="text-muted-foreground" />
              {t('loyaltyValueLabel')}
            </span>
          </label>
          <NumericInput id={`${fieldId}-3`}
            type="number"
            min="1"
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            value={pointValue}
            onChange={(e) => setPointValue(e.target.value)}
          />
          <p className="text-xs text-muted-foreground mt-1">
            {t('loyaltyValueHint', { amount: formatCurrency(val) })}
          </p>
        </div>

        <div>
          <label htmlFor={`${fieldId}-4`} className="block text-sm font-medium text-foreground mb-1">
            <span className="flex items-center gap-1.5">
              <Gift size={14} className="text-muted-foreground" />
              {t('loyaltyMinRedeem')}
            </span>
          </label>
          <NumericInput id={`${fieldId}-4`}
            type="number"
            min="1"
            className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            value={minRedeem}
            onChange={(e) => setMinRedeem(e.target.value)}
          />
          <p className="text-xs text-muted-foreground mt-1">
            {t('loyaltyMinRedeemHint', { points: min })}
          </p>
        </div>
      </div>

      {/* Preview */}
      <div className="bg-teal-50 rounded-xl p-4 space-y-2 text-sm">
        <p className="font-semibold text-teal-800">{t('loyaltySimulation')}</p>
        <p className="text-teal-700">
          {t('loyaltySimSpend', {
            amount: formatCurrency(simSpend),
            points: earnedPoints(simSpend, step, pts),
          })}
        </p>
        <p className="text-teal-700">
          {t('loyaltySimRedeem', {
            points: min,
            amount: formatCurrency(min * val),
          })}
        </p>
      </div>

      <button
        onClick={() => saveMut.mutate()}
        disabled={saveMut.isPending || !([earnStep, ptsPerThousand, minRedeem, pointValue].every(value => validNumericInput(value, 0, true) && Number.isInteger(parseNumericInput(value)))) || Number(ptsPerThousand) > 100 || parseNumericInput(earnStep) > MAX_EARN_STEP}
        className="w-full bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold py-2.5 rounded-xl transition disabled:opacity-60"
      >
        {saveMut.isPending ? t('saving') : t('financeSaveSettings')}
      </button>
    </div>
  )
}

export default function LoyaltySettingsPage() {
  const qc = useQueryClient()
  const { data: config, isLoading } = useQuery({
    queryKey: ['loyalty-config'],
    queryFn: getLoyaltyConfig,
    select: (res) => res.data.data as LoyaltyConfig | undefined,
  })

  // Saklar mengirim ulang tarif yang sedang berlaku bersama is_active: server
  // memvalidasi ketiganya sebagai wajib, dan mengirim nol akan menghapus aturan
  // penukaran yang masih dibutuhkan poin lama.
  const toggleMut = useMutation({
    mutationFn: (nextActive: boolean) =>
      upsertLoyaltyConfig({
        points_per_thousand_idr: config?.points_per_thousand_idr ?? 1,
        earn_step_idr: config?.earn_step_idr,
        min_redeem_points: config?.min_redeem_points ?? 100,
        point_value_idr: config?.point_value_idr ?? 100,
        is_active: nextActive,
      }),
    onSuccess: (_, nextActive) => {
      toast.success(nextActive ? t('loyaltyTurnedOn') : t('loyaltyTurnedOff'))
      qc.invalidateQueries({ queryKey: ['loyalty-config'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const handleToggle = async () => {
    if (!config) return
    // Mematikan program adalah keputusan yang dirasakan pembeli di depan kasir,
    // bukan preferensi tampilan — jadi ia dikonfirmasi, dan konfirmasinya
    // menyebutkan apa yang TIDAK ikut hilang.
    if (config.is_active && !await confirmDialog(t('loyaltyTurnOffConfirm'), { confirmLabel: t('actionDeactivate'), danger: true })) return
    toggleMut.mutate(!config.is_active)
  }

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
      <Header title={t('navLoyaltySettings')} subtitle={t('loyaltyPageSubtitle')} />
      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto">

      {/* Di layar lebar tarif poin dan mekanikanya berdiri berdampingan: angka
          poin di kiri adalah takaran yang dipakai tingkat, hadiah, dan stempel
          di kanan, dan pemilik yang sedang menyusunnya perlu melihat keduanya
          sekaligus — bukan menggulir bolak-balik di satu kolom sempit.

          Sebelum tarifnya pernah disimpan, kolom kanan belum punya isi: di sana
          halaman tetap satu kolom supaya formnya tidak terlihat terlempar ke
          tepi dengan separuh layar kosong di sebelahnya. */}
      <div
        className={
          config
            ? 'p-4 md:p-6 space-y-6 xl:grid xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] xl:gap-6 xl:space-y-0 xl:items-start'
            : 'p-6 max-w-3xl space-y-6'
        }
      >
        <div className="space-y-6">
        <div className="flex items-center gap-3 bg-card border border-border rounded-2xl px-5 py-4">
          <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center">
            <Gift size={18} className="text-teal-600" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">{t('navLoyaltySettings')}</p>
            <p className="text-xs text-muted-foreground">
              {config
                ? (config.is_active ? t('loyaltyStatusOn') : t('loyaltyStatusOff'))
                : t('loyaltySectionDesc')}
            </p>
          </div>
          <Switch
            className="ml-auto"
            tone="success"
            checked={!!config?.is_active}
            disabled={!config || toggleMut.isPending}
            label={config?.is_active ? t('loyaltyTurnOff') : t('loyaltyTurnOn')}
            onChange={() => handleToggle()}
          />
        </div>

        {config && !config.is_active && (
          <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-2xl px-5 py-4">
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">{t('loyaltyInactiveTitle')}</p>
            <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">{t('loyaltyInactiveBody')}</p>
          </div>
        )}

        {!isLoading && !config && (
          <div className="bg-teal-50 border border-teal-100 rounded-2xl px-5 py-4">
            <p className="text-sm font-semibold text-teal-800">{t('loyaltyNeverConfigured')}</p>
            <p className="text-xs text-teal-600 mt-1">
              {t('loyaltyNotConfiguredBody')}
            </p>
          </div>
        )}

          {isLoading ? (
            <div className="bg-card rounded-2xl border border-border p-6 animate-pulse space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="space-y-2">
                  <div className="h-3 bg-muted rounded w-40" />
                  <div className="h-9 bg-muted rounded" />
                </div>
              ))}
            </div>
          ) : (
            <LoyaltyForm key={config?.id ?? 'new'} initial={config} />
          )}
        </div>

        {/* Mekanika lain hanya berguna setelah tarif poinnya ada: tingkat,
            hadiah, dan stempel semuanya menerbitkan atau memakan poin. */}
        {config && <LoyaltyMechanics />}
      </div>
      </div>
    </div>
  )
}
