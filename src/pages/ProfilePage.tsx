import Form from '@/components/ui/Form'
import { useState, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Camera, Save, Eye, EyeOff, Mail, Store as Building2, User, Shield, Crown, X, CheckCircle, Chat as MessageCircle } from '@/components/icons/loka'
import Header from '@/components/layout/Header'
import ImageCropModal from '@/components/ui/ImageCropModal'
import PasswordStrengthBar from '@/components/ui/PasswordStrengthBar'
import { useAuthStore } from '@/store/authStore'
import { useOutletStore } from '@/store/outletStore'
import { getUserProfile, updateBusinessInfo } from '@/api/business'
import { getMyOutlets, getOutletConfig, updateOutletLogo, removeOutletLogo } from '@/api/outlets'
import { changePassword, changeEmail, sendEmailVerification, updateWhatsApp, verifyEmailOtp } from '@/api/auth'
import { getErrorMessage, toTitleCase } from '@/lib/utils'
import { t } from '@/lib/i18n'
import { deriveStatus } from '@/store/subscriptionStore'

// ─── Email OTP Verify Modal ───────────────────────────────────────────────────

function EmailOtpModal({ email, onClose, onVerified }: { email: string; onClose: () => void; onVerified: () => void }) {
  const [otp, setOtp] = useState('')
  const qc = useQueryClient()
  const { setAuth, user, token } = useAuthStore()

  const mutation = useMutation({
    mutationFn: () => verifyEmailOtp(email, otp),
    onSuccess: (res) => {
      const updatedUser = res.data?.data
      if (updatedUser && user && token) {
        setAuth({ ...user, is_email_verified: updatedUser.is_email_verified }, token)
      }
      qc.invalidateQueries({ queryKey: ['user-profile'] })
      toast.success(t('profileEmailVerified'))
      onVerified()
      onClose()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-foreground">{t('profileVerifyEmail')}</h2>
          <button onClick={onClose} aria-label={t('actionClose')} className="p-1.5 text-muted-foreground hover:text-muted-foreground hover:bg-muted rounded-lg transition">
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{t('profileOtpSentToEmail', { email })}</p>
          <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 rounded-lg">{t('profileCheckSpam')}</p>
          <input
            type="text"
            inputMode="numeric"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="w-full px-4 py-2.5 border border-border rounded-xl text-sm text-center tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || otp.length < 6}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-xl transition disabled:opacity-60 text-sm"
          >
            {mutation.isPending ? t('actionVerifying') : t('actionVerify')}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Change Email Modal (2-step: password+email → OTP) ───────────────────────

function ChangeEmailModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<'form' | 'otp'>('form')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [otp, setOtp] = useState('')
  const qc = useQueryClient()
  const { setAuth, user, token } = useAuthStore()

  const sendMutation = useMutation({
    mutationFn: () => changeEmail(email.toLowerCase().trim(), password),
    onSuccess: () => { toast.success(t('profileOtpSentToNew')); setStep('otp') },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const verifyMutation = useMutation({
    mutationFn: () => verifyEmailOtp(email.toLowerCase().trim(), otp),
    onSuccess: (res) => {
      const updated = res.data?.data
      if (updated && user && token) setAuth({ ...user, email: email.toLowerCase().trim(), is_email_verified: updated.is_email_verified }, token)
      qc.invalidateQueries({ queryKey: ['user-profile'] })
      toast.success(t('profileEmailUpdated'))
      onClose()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{t('profileChangeEmailTitle')}</h2>
            {step === 'otp' && <p className="text-xs text-muted-foreground mt-0.5">{t('profileStep2Otp')}</p>}
          </div>
          <button onClick={onClose} aria-label={t('actionClose')} className="p-1.5 text-muted-foreground hover:text-muted-foreground hover:bg-muted rounded-lg transition"><X size={18} /></button>
        </div>
        {step === 'form' ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="profile-current-password" className="block text-sm font-medium text-foreground mb-1.5">{t('profileCurrentPassword')}</label>
              <div className="relative">
                <input id="profile-current-password" type={showPass ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('profileEnterPassword')} className="w-full px-4 py-2.5 border border-border rounded-xl text-sm pr-10 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <button type="button" onClick={() => setShowPass(!showPass)} aria-label={showPass ? t('loginHidePassword') : t('loginShowPassword')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="profile-new-email" className="block text-sm font-medium text-foreground mb-1.5">{t('profileNewEmail')}</label>
              <input id="profile-new-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('profileBusinessEmailPlaceholder')}
                className="w-full px-4 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <p className="text-xs text-muted-foreground mt-1.5">{t('profileEmailChangeHint')}</p>
            </div>
            <button onClick={() => sendMutation.mutate()} disabled={sendMutation.isPending || !email || !password}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-xl transition disabled:opacity-60 text-sm">
              {sendMutation.isPending ? 'Mengirim...' : t('profileSendOtpCode')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('profileOtpSentToEmail', { email })}</p>
            <input type="text" inputMode="numeric" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000" className="w-full px-4 py-2.5 border border-border rounded-xl text-sm text-center tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500" />
            <div className="flex gap-2">
              <button onClick={() => setStep('form')} className="flex-1 border border-border text-muted-foreground font-semibold py-2.5 rounded-xl text-sm hover:bg-muted transition">{t('actionBack')}</button>
              <button onClick={() => verifyMutation.mutate()} disabled={verifyMutation.isPending || otp.length < 6}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-xl transition disabled:opacity-60 text-sm">
                {verifyMutation.isPending ? t('actionVerifying') : t('actionVerify')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── WhatsApp Modal (tanpa password — nomor WA hanya kontak, bukan login) ────

function ChangeWhatsAppModal({ current, onClose }: { current?: string; onClose: () => void }) {
  const [number, setNumber] = useState(current ? `+${current}` : '')
  const qc = useQueryClient()
  const saveMutation = useMutation({
    mutationFn: () => updateWhatsApp(number.trim()),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['user-profile'] })
      toast.success(t('profileWhatsappUpdated'))
      onClose()
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-foreground">{t('profileChangeWhatsappTitle')}</h2>
          <button onClick={onClose} aria-label={t('actionClose')} className="p-1.5 text-muted-foreground hover:bg-muted rounded-lg transition"><X size={18} /></button>
        </div>
        <Form onSubmit={(e) => { e.preventDefault(); if (number.trim()) saveMutation.mutate() }} className="space-y-4">
          <div>
            <input type="tel" value={number} onChange={(e) => setNumber(e.target.value.replace(/[^0-9+\-\s]/g, ''))} placeholder={t('regWhatsappPlaceholder')} required autoFocus
              aria-label={t('profileWhatsapp')}
              className="w-full px-4 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            <p className="text-xs text-muted-foreground mt-1.5">{t('profileWhatsappHint')}</p>
          </div>
          <button type="submit" disabled={saveMutation.isPending || !number.trim()}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-xl transition disabled:opacity-60 text-sm">
            {saveMutation.isPending ? t('saving') : t('actionSave')}
          </button>
        </Form>
      </div>
    </div>
  )
}


// ─── Change Password Modal ────────────────────────────────────────────────────

function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [showOld, setShowOld] = useState(false)
  const [showNew, setShowNew] = useState(false)

  const mutation = useMutation({
    mutationFn: () => changePassword({ old_password: oldPassword, new_password: newPassword }),
    onSuccess: () => { toast.success(t('pwChanged')); onClose() },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 6) { toast.error(t('pwMinLength')); return }
    if (newPassword !== confirmPass) { toast.error(t('pwMismatch')); return }
    mutation.mutate()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-card rounded-2xl shadow-xl w-full max-w-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-foreground">{t('accountChangePassword')}</h2>
          <button onClick={onClose} aria-label={t('actionClose')} className="p-1.5 text-muted-foreground hover:text-muted-foreground hover:bg-muted rounded-lg transition">
            <X size={18} />
          </button>
        </div>
        <Form onSubmit={handleSubmit} className="space-y-4">
          {[
            { id: 'profile-old-password', label: t('profileOldPassword'), value: oldPassword, onChange: setOldPassword, show: showOld, toggle: () => setShowOld(!showOld) },
            { id: 'profile-new-password', label: t('profileNewPassword'), value: newPassword, onChange: setNewPassword, show: showNew, toggle: () => setShowNew(!showNew), showStrength: true },
          ].map(({ id, label, value, onChange, show, toggle, showStrength }) => (
            <div key={label}>
              <label htmlFor={id} className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
              <div className="relative">
                <input
                  id={id}
                  type={show ? 'text' : 'password'}
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  required
                  className="w-full px-4 py-2.5 border border-border rounded-xl text-sm pr-10 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button type="button" onClick={toggle} aria-label={show ? t('loginHidePassword') : t('loginShowPassword')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {showStrength && <PasswordStrengthBar password={value} />}
            </div>
          ))}
          <div>
            <label htmlFor="profile-confirm-password" className="block text-sm font-medium text-foreground mb-1.5">{t('profileConfirmPassword')}</label>
            <input id="profile-confirm-password"
              type="password"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              required
              className="w-full px-4 py-2.5 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-xl transition disabled:opacity-60 text-sm"
          >
            {mutation.isPending ? t('saving') : t('profileSavePassword')}
          </button>
        </Form>
      </div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const queryClient = useQueryClient()
  const { user, setAuth, token } = useAuthStore()
  const { selected: selectedOutlet } = useOutletStore()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [cropSrc, setCropSrc] = useState<string | null>(null)
  const [showChangeEmail, setShowChangeEmail] = useState(false)
  const [showChangePassword, setShowChangePassword] = useState(false)
  const [showEmailOtp, setShowEmailOtp] = useState(false)
  const [showChangeWhatsApp, setShowChangeWhatsApp] = useState(false)

  // ── Profile query ───────────────────────────────────────────────────────────
  const { data: profileData } = useQuery({
    queryKey: ['user-profile'],
    queryFn: () => getUserProfile(),
  })
  const profile = profileData?.data?.data

  // Editable fields — initialized from server data when available, else from auth store
  const serverBusinessName = profile?.business?.business_name ?? user?.business?.business_name ?? ''
  const serverOwnerName    = profile?.business?.owner_name    ?? user?.business?.owner_name    ?? ''

  const [businessNameOverride, setBusinessName] = useState<string | null>(null)
  const [ownerNameOverride, setOwnerName]       = useState<string | null>(null)
  const businessName = businessNameOverride ?? serverBusinessName
  const ownerName    = ownerNameOverride    ?? serverOwnerName

  // ── All outlets (for applying logo to all) ─────────────────────────────────
  const { data: myOutletsData } = useQuery({
    queryKey: ['my-outlets'],
    queryFn: getMyOutlets,
  })
  const allOutlets = myOutletsData?.data?.data ?? []

  // ── Outlet config (logo preview — use selected outlet) ──────────────────────
  const outletId = selectedOutlet?.id
  const { data: configData } = useQuery({
    queryKey: ['outlet-config', outletId],
    queryFn: () => getOutletConfig(outletId!),
    enabled: !!outletId,
  })
  const currentLogo = configData?.data?.data?.logo_url ?? null

  // ── Send email verification ─────────────────────────────────────────────────
  const sendVerifMutation = useMutation({
    mutationFn: () => sendEmailVerification(),
    onSuccess: () => {
      toast.success(t('profileOtpSentCheckInbox'))
      setShowEmailOtp(true)
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  // ── Logo mutations — apply to ALL outlets ──────────────────────────────────
  const logoMutation = useMutation({
    mutationFn: async (base64: string) => {
      const targets = allOutlets.length > 0 ? allOutlets : outletId ? [{ id: outletId }] : []
      await Promise.all(targets.map((o) => updateOutletLogo(o.id, base64)))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['outlet-config'] })
      toast.success(
        allOutlets.length > 1
          ? t('profileLogoUpdatedAll', { count: allOutlets.length })
          : t('profileLogoUpdatedOne'),
      )
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const removeLogoMutation = useMutation({
    mutationFn: async () => {
      const targets = allOutlets.length > 0 ? allOutlets : outletId ? [{ id: outletId }] : []
      await Promise.all(targets.map((o) => removeOutletLogo(o.id)))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['outlet-config'] })
      toast.success(t('profileLogoRemoved'))
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setCropSrc(reader.result as string)
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  // ── Business info update ────────────────────────────────────────────────────
  const infoMutation = useMutation({
    mutationFn: () => updateBusinessInfo({ business_name: businessName, owner_name: ownerName }),
    onSuccess: (res) => {
      const updated = res.data.data
      // Dulu di sini ada `membership: updated.membership ?? user.business?.membership`,
      // penambal untuk server yang selalu mengirim `membership: null` karena
      // relasinya tidak pernah dimuat di jalur ini. Sejak loadRelations di
      // backend ikut memuatnya, nilai dari server sudah benar — dan cadangan itu
      // berubah dari penambal menjadi bug: ia akan menahan langganan lama di
      // layar tepat pada saat langganannya benar-benar habis.
      if (user && token) setAuth({
        ...user,
        business: { ...user.business, ...updated },
      }, token)
      queryClient.invalidateQueries({ queryKey: ['user-profile'] })
      toast.success(t('profileBusinessUpdated'))
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const membership = profile?.business?.membership ?? user?.business?.membership
  const subscription = deriveStatus(membership)
  const tierLabel  = subscription === 'ACTIVE' ? 'Pro'
    : subscription === 'TRIAL' ? t('statusTrial')
    : t('planBadgeExpired')

  return (
    <div className="flex flex-col h-full">
      <Header title={t('navProfile')} subtitle={t('profilePageSubtitle')} />

      <div className="page-content flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6">
        {/* Empat kartu ini dulu berbaris satu kolom sempit di tengah, menyisakan
            dua pertiga layar kosong pada monitor lebar. Identitas usaha berdiri
            sendiri di kiri karena logonya paling besar; email, keamanan, dan
            paket berlangganan menumpuk di kanan sebagai daftar rujukan singkat. */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">

          {/* ── Logo & Business Name ──────────────────────────────────────────── */}
          <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
            <h2 className="text-sm font-semibold text-foreground mb-5 flex items-center gap-2">
              <Building2 size={15} className="text-blue-600 dark:text-blue-400" />
              {t('profileBusinessInfo')}
            </h2>
            <div className="flex items-start gap-5">
              {/* Logo */}
              <div className="relative shrink-0">
                <div className="w-20 h-20 rounded-2xl border-2 border-border overflow-hidden bg-muted flex items-center justify-center">
                  {currentLogo ? (
                    <img src={currentLogo} alt={t('labelLogo')} className="w-full h-full object-cover" />
                  ) : (
                    <Building2 size={32} className="text-muted-foreground" />
                  )}
                </div>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={logoMutation.isPending || allOutlets.length === 0}
                  className="absolute -bottom-1.5 -right-1.5 h-7 min-h-0 w-7 min-w-0 after:absolute after:-inset-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center justify-center shadow transition disabled:opacity-60"
                  title={t('profileUploadLogo')}
                  aria-label={t('profileUploadLogo')}
                >
                  <Camera size={13} />
                </button>
                <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
              </div>

              {/* Business name & owner */}
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <label htmlFor="profile-business-name" className="block text-xs font-semibold text-muted-foreground mb-1">{t('profileBusinessName')}</label>
                  <input id="profile-business-name"
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="profile-owner-name" className="block text-xs font-semibold text-muted-foreground mb-1">{t('profileOwnerName')}</label>
                  <input id="profile-owner-name"
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => infoMutation.mutate()}
                    disabled={infoMutation.isPending || !businessName || !ownerName}
                    className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition disabled:opacity-60"
                  >
                    <Save size={14} />
                    {infoMutation.isPending ? t('saving') : t('actionSave')}
                  </button>
                  {currentLogo && (
                    <button
                      onClick={() => removeLogoMutation.mutate()}
                      disabled={removeLogoMutation.isPending}
                      className="flex items-center gap-1.5 px-3 py-2 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 text-sm rounded-xl transition border border-red-100 dark:border-red-500/30"
                    >
                      {t('profileRemoveLogo')}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Outlet label */}
            <p className="text-xs text-muted-foreground mt-4">
              {allOutlets.length > 1
                ? t('profileLogoAllOutlets', { count: allOutlets.length })
                : allOutlets.length === 1
                  ? t('profileLogoOneOutlet', { name: toTitleCase(allOutlets[0].name) })
                  : t('profileNoOutletRegistered')}
            </p>
          </div>

          <div className="space-y-6">
            {/* ── Account Info ──────────────────────────────────────────────────── */}
            <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
              <h2 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <User size={15} className="text-blue-600 dark:text-blue-400" />
                {t('profileAccountInfo')}
              </h2>
              <div className="space-y-1">
                {/* Email */}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 border-b border-border">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="w-9 h-9 shrink-0 rounded-xl bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center">
                      <Mail size={15} className="text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="min-w-0 break-words">
                      <p className="text-xs text-muted-foreground font-medium">{t('labelEmail')}</p>
                      {/* Dinormalkan ke huruf kecil: alamat email tidak peka
                          huruf besar-kecil di bagian domainnya, dan pemilik yang
                          mendaftar dengan "Odhi@Gmail.com" tetap harus mengenali
                          alamatnya sendiri saat dibaca kembali di sini. */}
                      <p className="text-sm font-medium text-foreground">
                        {(profile?.email ?? user?.email)
                          ? (profile?.email ?? user?.email)!.toLowerCase()
                          : <span className="text-muted-foreground">{t('profileNotSet')}</span>}
                      </p>
                    </div>
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    {(profile?.email ?? user?.email) ? (
                      (profile?.is_email_verified ?? user?.is_email_verified) ? (
                        <span className="flex items-center gap-1 text-xs text-green-700 dark:text-green-400 font-medium bg-green-50 dark:bg-green-500/10 px-2 py-0.5 rounded-lg">
                          <CheckCircle size={11} />
                          {t('statusVerified')}
                        </span>
                      ) : (
                        <button
                          onClick={() => sendVerifMutation.mutate()}
                          disabled={sendVerifMutation.isPending}
                          className="flex items-center gap-1 text-xs text-yellow-700 dark:text-yellow-400 font-medium bg-yellow-50 dark:bg-yellow-500/10 px-2 py-0.5 rounded-lg hover:bg-yellow-100 dark:hover:bg-yellow-500/15 transition disabled:opacity-60"
                        >
                          {sendVerifMutation.isPending ? 'Mengirim...' : t('profileUnverifiedSendOtp')}
                        </button>
                      )
                    ) : (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground font-medium bg-muted px-2 py-0.5 rounded-lg">
                        {t('notSetYet')}
                      </span>
                    )}
                    <button
                      onClick={() => setShowChangeEmail(true)}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-400 font-semibold"
                    >
                      {profile?.email ?? user?.email ? t('actionEdit') : t('actionAdd')}
                    </button>
                  </div>
                </div>

                {/* Satu nomor kontak: Nomor WhatsApp (nomor HP akun lama ikut tampil di
                    sini sampai diganti). Bukan identitas login, jadi tanpa password. */}
                <div className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center">
                      <MessageCircle size={15} className="text-emerald-700 dark:text-emerald-400" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground font-medium">{t('profileWhatsapp')}</p>
                      <p className="text-sm font-medium text-foreground">
                        {profile ? (profile.whatsapp_number ? `+${profile.whatsapp_number}` : t('notSetYet')) : '—'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowChangeWhatsApp(true)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-400 font-semibold"
                  >
                    {profile?.whatsapp_number ? t('actionEdit') : t('actionAdd')}
                  </button>
                </div>
              </div>
            </div>

            {/* ── Security ─────────────────────────────────────────────────────── */}
            <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
              <h2 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <Shield size={15} className="text-blue-600 dark:text-blue-400" />
                {t('labelSecurity')}
              </h2>
              <button
                onClick={() => setShowChangePassword(true)}
                className="w-full flex items-center justify-between px-4 py-3 border border-border rounded-xl hover:border-blue-200 dark:hover:border-blue-500/20 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-muted group-hover:bg-blue-100 dark:group-hover:bg-blue-500/15 flex items-center justify-center transition">
                    <Shield size={15} className="text-muted-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 transition" />
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-semibold text-foreground">{t('accountChangePassword')}</p>
                    <p className="text-xs text-muted-foreground">{t('profileUpdatePassword')}</p>
                  </div>
                </div>
                <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold">{t('actionEdit')}</span>
              </button>
            </div>

            {/* ── Membership ───────────────────────────────────────────────────── */}
            {membership && (
              <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
                <h2 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                  <Crown size={15} className="text-blue-600 dark:text-blue-400" />
                  {t('profileSubscription')}
                </h2>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Paket {tierLabel}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {membership.is_active
                        ? `${t('statusActive')} · ${t('trialDaysLeft', { days: membership.days_remaining })}`
                        : t('profileInactive')}
                    </p>
                  </div>
                  <a href="/membership" className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline">
                    {membership.tier !== 'pro' ? t('actionUpgrade') : t('labelDetail')}
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Modals ────────────────────────────────────────────────────────────── */}
      {cropSrc && (
        <ImageCropModal
          src={cropSrc}
          onClose={() => setCropSrc(null)}
          onSave={(base64) => { setCropSrc(null); logoMutation.mutate(base64) }}
        />
      )}
      {showChangeEmail && (
        <ChangeEmailModal onClose={() => setShowChangeEmail(false)} />
      )}
      {showEmailOtp && (profile?.email ?? user?.email) && (
        <EmailOtpModal
          email={(profile?.email ?? user?.email)!.toLowerCase()}
          onClose={() => setShowEmailOtp(false)}
          onVerified={() => queryClient.invalidateQueries({ queryKey: ['user-profile'] })}
        />
      )}
            {showChangeWhatsApp && (
        <ChangeWhatsAppModal current={profile?.whatsapp_number} onClose={() => setShowChangeWhatsApp(false)} />
      )}
      {showChangePassword && (
        <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
      )}
    </div>
  )
}
