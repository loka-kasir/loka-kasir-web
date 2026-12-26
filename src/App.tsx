import { Smartphone } from '@/components/icons/loka'
import { Suspense, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { lazyWithRetry as lazy } from '@/lib/lazyWithRetry'
import ProtectedRoute from '@/components/ProtectedRoute'
import SubscriptionGuard from '@/components/SubscriptionGuard'
import PublicQRAccess from '@/pages/public/PublicQRAccess'
import MainLayout from '@/components/layout/MainLayout'
import ErrorBoundary from '@/components/ui/ErrorBoundary'
import PlanGate from '@/components/ui/PlanGate'
import { PERMS, usePermissions } from '@/hooks/usePermissions'
import { useLandingPath } from '@/lib/landing'
import { useAuthStore } from '@/store/authStore'

// ─── Eagerly loaded (always needed on first paint) ───────────────────────────
import LoginPage from '@/pages/LoginPage'
import UnauthorizedPage from '@/pages/UnauthorizedPage'
import NotFoundPage from '@/pages/NotFoundPage'
import { t } from '@/lib/i18n'
import AccountingAddonGate from '@/components/finance/AccountingAddonGate'

// ─── Lazy-loaded pages (split into separate chunks) ──────────────────────────
// Pendaftaran hanya dibuka sekali per pemilik, jadi dimuat lazy — tidak perlu
// ikut menambah bundle halaman login yang dibuka setiap hari.
const RegisterPage         = lazy(() => import('@/pages/RegisterPage'))
const VerifyEmailPage      = lazy(() => import('@/pages/VerifyEmailPage'))
const PracticeSalePage = lazy(() => import('@/pages/PracticeSalePage'))
const GetStartedPage       = lazy(() => import('@/pages/GetStartedPage'))
const PublicMenuPage       = lazy(() => import('@/pages/public/PublicMenuPage'))
const OrderCheckPage       = lazy(() => import('@/pages/public/OrderCheckPage'))
const RentalBoardPage      = lazy(() => import('@/pages/public/RentalBoardPage'))
const PublicUnitBookingPage = lazy(() => import('@/pages/public/PublicUnitBookingPage'))
const UnitBookingManagePage = lazy(() => import('@/pages/public/UnitBookingManagePage'))
const BalanceCheckPage     = lazy(() => import('@/pages/public/BalanceCheckPage'))
const BalanceQrPage        = lazy(() => import('@/pages/public/BalanceQrPage'))
const SignupPage           = lazy(() => import('@/pages/public/SignupPage'))
const MemberCardPublicPage = lazy(() => import('@/pages/public/MemberCardPublicPage'))
const RatingPage           = lazy(() => import('@/pages/public/RatingPage'))
const PublicBookingPage    = lazy(() => import('@/pages/public/PublicBookingPage'))
const PublicBookingManagePage = lazy(() => import('@/pages/public/PublicBookingManagePage'))
const DashboardPage        = lazy(() => import('@/pages/DashboardPage'))
const MembershipPage       = lazy(() => import('@/pages/MembershipPage'))
const TransactionsPage     = lazy(() => import('@/pages/TransactionsPage'))
const ProductsPage         = lazy(() => import('@/pages/ProductsPage'))
const ProductVariantsPage  = lazy(() => import('@/pages/products/ProductVariantsPage'))
const EmployeesPage        = lazy(() => import('@/pages/EmployeesPage'))
const TeamPage             = lazy(() => import('@/pages/TeamPage'))
const ShiftsPage           = lazy(() => import('@/pages/ShiftsPage'))
const NotificationsPage    = lazy(() => import('@/pages/NotificationsPage'))
const PlatformPage         = lazy(() => import('@/pages/PlatformPage'))
const ProductAttributesPage = lazy(() => import('@/pages/ProductAttributesPage'))
const DiscountsPage        = lazy(() => import('@/pages/DiscountsPage'))
const BasePricesPage       = lazy(() => import('@/pages/products/BasePricesPage'))
const BundlesPage          = lazy(() => import('@/pages/products/BundlesPage'))
const OutletsPage          = lazy(() => import('@/pages/OutletsPage'))
const CustomersPage        = lazy(() => import('@/pages/CustomersPage'))
const ReportsPage          = lazy(() => import('@/pages/ReportsPage'))
const FinancialReportsPage = lazy(() => import('@/pages/FinancialReportsPage'))
const ReconciliationPage = lazy(() => import('@/pages/finance/ReconciliationPage'))
const CashAccountsPage     = lazy(() => import('@/pages/finance/CashAccountsPage'))
const AttendancePage       = lazy(() => import('@/pages/AttendancePage'))
const ProfilePage          = lazy(() => import('@/pages/ProfilePage'))
const PayrollPage          = lazy(() => import('@/pages/payroll/PayrollPage'))
const MyPayrollPage        = lazy(() => import('@/pages/payroll/MyPayrollPage'))

// Inventory
const StockCurrentPage    = lazy(() => import('@/pages/inventory/StockCurrentPage'))
const StockTransferPage   = lazy(() => import('@/pages/inventory/StockTransferPage'))
const StockMovementPage   = lazy(() => import('@/pages/inventory/StockMovementPage'))
const ExpiryPage          = lazy(() => import('@/pages/inventory/ExpiryPage'))
const CourtCalendarPage   = lazy(() => import('@/pages/booking/CourtCalendarPage'))
const CourtsPage          = lazy(() => import('@/pages/booking/CourtsPage'))
const CarUnitsPage        = lazy(() => import('@/pages/booking/CarUnitsPage'))
const GymMembersPage      = lazy(() => import('@/pages/gym/GymMembersPage'))
const GymMemberDetailPage = lazy(() => import('@/pages/gym/GymMemberDetailPage'))
const GymPlansPage        = lazy(() => import('@/pages/gym/GymPlansPage'))
const CreditPackagesPage  = lazy(() => import('@/pages/products/CreditPackagesPage'))
const SaleUnitsPage       = lazy(() => import('@/pages/products/SaleUnitsPage'))
const QuotationsPage      = lazy(() => import('@/pages/QuotationsPage'))
const KitchenPage         = lazy(() => import('@/pages/KitchenPage'))
const JobQueuePage        = lazy(() => import('@/pages/JobQueuePage'))
const TimersPage          = lazy(() => import('@/pages/TimersPage'))
const CarRentalBoardPage  = lazy(() => import('@/pages/booking/CarRentalBoardPage'))
const TablesOpenOrdersPage = lazy(() => import('@/pages/TablesOpenOrdersPage'))
const GymCoachesPage      = lazy(() => import('@/pages/gym/GymCoachesPage'))
const GymVisitsPage       = lazy(() => import('@/pages/gym/GymVisitsPage'))
const GymClassesPage      = lazy(() => import('@/pages/gym/GymClassesPage'))
const GymSignupSettingsPage = lazy(() => import('@/pages/gym/GymSignupSettingsPage'))
const CourtRatesPage      = lazy(() => import('@/pages/booking/CourtRatesPage'))
const RawMaterialsPage    = lazy(() => import('@/pages/inventory/RawMaterialsPage'))
const SuppliersPage       = lazy(() => import('@/pages/inventory/SuppliersPage'))
const PurchaseOrdersPage  = lazy(() => import('@/pages/inventory/PurchaseOrdersPage'))
const StockOpnamePage     = lazy(() => import('@/pages/inventory/StockOpnamePage'))
const ConsignmentPage     = lazy(() => import('@/pages/inventory/ConsignmentPage'))

// Master / settings
const TerminalsPage          = lazy(() => import('@/pages/master/TerminalsPage'))
const TablesPage             = lazy(() => import('@/pages/master/TablesPage'))
const SettingsHubPage        = lazy(() => import('@/pages/settings/SettingsHubPage'))
const RbacPage               = lazy(() => import('@/pages/settings/RbacPage'))
const PrivilegeListPage      = lazy(() => import('@/pages/settings/PrivilegeListPage'))
const AccountingConnectionPage = lazy(() => import('@/pages/settings/AccountingConnectionPage'))
const FinanceSettingsPage    = lazy(() => import('@/pages/settings/FinanceSettingsPage'))
const TaxSettingsPage      = lazy(() => import('@/pages/settings/TaxSettingsPage'))
const PharmacySettingsPage = lazy(() => import('@/pages/settings/PharmacySettingsPage'))
const PharmacyReportPage = lazy(() => import('@/pages/reports/PharmacyReportPage'))
const PaymentMethodsPage = lazy(() => import('@/pages/settings/PaymentMethodsPage'))
const LoyaltySettingsPage    = lazy(() => import('@/pages/settings/LoyaltySettingsPage'))

// HPP / pricing / reports
const PricingInsightsPage = lazy(() => import('@/pages/pricing/PricingInsightsPage'))
const ProfitabilityPage   = lazy(() => import('@/pages/reports/ProfitabilityPage'))
const CashDiscrepancyPage = lazy(() => import('@/pages/reports/CashDiscrepancyPage'))
const StaffCommissionPage = lazy(() => import('@/pages/reports/StaffCommissionPage'))
const StockShrinkagePage  = lazy(() => import('@/pages/reports/StockShrinkagePage'))
const ReceivableAgingPage = lazy(() => import('@/pages/reports/ReceivableAgingPage'))
const DepositReportPage   = lazy(() => import('@/pages/reports/DepositReportPage'))
const MasterExportPage    = lazy(() => import('@/pages/reports/MasterExportPage'))
const InventoryValuationPage = lazy(() => import('@/pages/reports/InventoryValuationPage'))
const DeadStockPage = lazy(() => import('@/pages/reports/DeadStockPage'))
const InvoiceSettingsPage = lazy(() => import('@/pages/settings/InvoiceSettingsPage'))
const SalesChannelsPage = lazy(() => import('@/pages/settings/SalesChannelsPage'))
const AttendanceSettingsPage = lazy(() => import('@/pages/settings/AttendanceSettingsPage'))
const ProductionPage = lazy(() => import('@/pages/inventory/ProductionPage'))
const ProductionReportPage = lazy(() => import('@/pages/reports/ProductionReportPage'))
const PurchaseReportPage = lazy(() => import('@/pages/reports/PurchaseReportPage'))
const SupplierPayablesPage = lazy(() => import('@/pages/reports/SupplierPayablesPage'))
const StockCardPage       = lazy(() => import('@/pages/reports/StockCardPage'))
const StoreReportPage     = lazy(() => import('@/pages/reports/StoreReportPage'))
const CashierReportPage   = lazy(() => import('@/pages/reports/CashierReportPage'))
const LeakRadarPage       = lazy(() => import('@/pages/reports/LeakRadarPage'))
const PriceLabPage        = lazy(() => import('@/pages/reports/PriceLabPage'))
const WinbackPage         = lazy(() => import('@/pages/reports/WinbackPage'))
const TaxCornerPage       = lazy(() => import('@/pages/reports/TaxCornerPage'))
const ReceiptProfitPage   = lazy(() => import('@/pages/reports/ReceiptProfitPage'))
const SalesSummaryPage    = lazy(() => import('@/pages/reports/SalesSummaryPage'))
// Akuntansi (pembukuan berpasangan): Daftar Perkiraan, Pemetaan, Data Jurnal,
// Buku Besar, Neraca Saldo, Laba Rugi, Neraca.
const ChartOfAccountsPage = lazy(() => import('@/pages/accounting/ChartOfAccountsPage'))
const AccountMappingPage  = lazy(() => import('@/pages/accounting/AccountMappingPage'))
const JournalPage         = lazy(() => import('@/pages/accounting/JournalPage'))
const GeneralLedgerPage   = lazy(() => import('@/pages/accounting/GeneralLedgerPage'))
const TrialBalancePage    = lazy(() => import('@/pages/accounting/TrialBalancePage'))
const ProfitLossPage      = lazy(() => import('@/pages/accounting/ProfitLossPage'))
const BalanceSheetPage    = lazy(() => import('@/pages/accounting/BalanceSheetPage'))

// Portal mitra sales (sesi terpisah dari dasbor pemilik)
const SalesLoginPage       = lazy(() => import('@/pages/mitra/SalesLoginPage'))
const SalesRegisterPage    = lazy(() => import('@/pages/mitra/SalesRegisterPage'))
const SalesLayout          = lazy(() => import('@/pages/mitra/SalesLayout'))
const SalesHomePage        = lazy(() => import('@/pages/mitra/SalesHomePage'))
const SalesProspectsPage = lazy(() => import('@/pages/mitra/SalesProspectsPage'))
const SalesCustomersPage   = lazy(() => import('@/pages/mitra/SalesCustomersPage'))
const SalesCommissionsPage = lazy(() => import('@/pages/mitra/SalesCommissionsPage'))
const SalesPayoutsPage     = lazy(() => import('@/pages/mitra/SalesPayoutsPage'))
const SalesAccountPage     = lazy(() => import('@/pages/mitra/SalesAccountPage'))
const SalesKitPage         = lazy(() => import('@/pages/mitra/SalesKitPage'))

// Kasbon & Audit Log
const KasbonPage    = lazy(() => import('@/pages/KasbonPage'))
const ItemLoansPage = lazy(() => import('@/pages/ItemLoansPage'))
const QrisMatchPage = lazy(() => import('@/pages/QrisMatchPage'))
const AuditLogPage  = lazy(() => import('@/pages/AuditLogPage'))

// ─── Page shell: Suspense + ErrorBoundary + optional permission guard ────────
function PageFallback() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="w-7 h-7 border-2 border-blue-200 dark:border-blue-500/20 border-t-blue-600 rounded-full animate-spin" />
    </div>
  )
}

/**
 * Halaman depan, atau menu pertama yang memang terbuka untuk pengguna ini.
 *
 * Dasbor menuntut `reports.view`. Peran yang bekerja dengan barang — Gudang,
 * Staf Stok Masuk — tidak memilikinya, dan memagari rute ini dengan izin itu
 * saja membuat mereka dilempar ke "Akses Ditolak" setiap kali menekan logo
 * atau membuka bookmark lama. Yang benar bukan menolak mereka, melainkan
 * mengantar ke halaman yang memang jadi tempat kerjanya.
 */
function HomeOrLanding() {
  const { can } = usePermissions()
  const landingPath = useLandingPath()
  if (!can(PERMS.REPORTS_VIEW)) {
    return <Navigate to={landingPath} replace />
  }
  return <Page element={<DashboardPage />} permission={PERMS.REPORTS_VIEW} />
}

/** Halaman yang server-nya hanya membuka untuk pemilik usaha. */
function OwnerOnly({ children }: { children: React.ReactElement }) {
  const roleCode = useAuthStore(state => state.user?.role?.code)
  if ((roleCode ?? '').toUpperCase() !== 'OWNER') return <Navigate to="/unauthorized" replace />
  return children
}

function Page({
  element,
  permission,
  anyOf,
}: {
  element: React.ReactElement
  permission?: string
  /** Cukup salah satu izin ini — sama dengan RequireAnyPermission di server. */
  anyOf?: string[]
}) {
  return (
    <ProtectedRoute permission={permission} anyOf={anyOf}>
      <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
          {element}
        </Suspense>
      </ErrorBoundary>
    </ProtectedRoute>
  )
}

/**
 * Layar Kasir (POS) tidak lagi tersedia di Web Admin — transaksi kini dilayani
 * lewat aplikasi Loka Kasir di Play Store. Bookmark lama ke /pos diarahkan ke
 * Dashboard dengan pemberitahuan singkat, bukan halaman 404.
 */
function PosRemovedRedirect() {
  useEffect(() => {
    toast(t('posMovedToApp'), {
      icon: <Smartphone size={18} aria-hidden="true" />,
      duration: 6000,
    })
  }, [])
  return <Navigate to="/" replace />
}

export default function App() {
  return (
    <Routes>
      {/* Kasir (POS) dipindah sepenuhnya ke aplikasi Android */}
      <Route path="/pos"            element={<PosRemovedRedirect />} />

      {/* Public */}
      <Route path="/login"          element={<LoginPage />} />
      <Route
        path="/register"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <RegisterPage />
            </Suspense>
          </ErrorBoundary>
        }
      />
      {/* Akun baru aktif setelah OTP dari email dimasukkan — dibuka dari
          /register dan dari /login (AUTH_NOT_VERIFIED). Publik: belum ada JWT. */}
      <Route
        path="/verifikasi-email"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <VerifyEmailPage />
            </Suspense>
          </ErrorBoundary>
        }
      />
      {/* Langkah kedua pendaftaran. Sengaja DI LUAR MainLayout: pemilik baru
          yang belum bisa berjualan tidak dibantu oleh sidebar berisi dua puluh
          tujuan lain. Tetap dijaga ProtectedRoute karena hanya masuk akal
          untuk akun yang barusan jadi. */}
      <Route
        path="/mulai"
        element={
          <ProtectedRoute>
            <ErrorBoundary>
              <Suspense fallback={<PageFallback />}>
                <GetStartedPage />
              </Suspense>
            </ErrorBoundary>
          </ProtectedRoute>
        }
      />
      <Route path="/latihan-kasir" element={
        <ProtectedRoute><ErrorBoundary><Suspense fallback={<PageFallback />}><PracticeSalePage /></Suspense></ErrorBoundary></ProtectedRoute>
      } />
      <Route path="/unauthorized"   element={<UnauthorizedPage />} />

      {/* Public QR Scan-to-Order menu — no auth, no layout (customer-facing) */}
      <Route element={<PublicQRAccess />}>
      <Route
        path="/menu/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <PublicMenuPage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* Pesan online per outlet (ambil sendiri, bayar di kasir) — no auth */}
      <Route
        path="/o/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <PublicMenuPage mode="pickup" />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* Booking online lapangan/stylist oleh pelanggan — no auth */}
      <Route
        path="/booking/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <PublicBookingPage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* Kelola satu booking (lihat, hubungi toko, ubah jadwal) — no auth */}
      <Route
        path="/booking/kelola/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <PublicBookingManagePage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* QR "Cek Pesanan": pembeli melihat pesanan berjalan outlet — no auth */}
      <Route path="/cek/:token/tambah/:bill" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><PublicMenuPage mode="addition" /></Suspense></ErrorBoundary>} />
          <Route
        path="/cek/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <OrderCheckPage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* QR "Unit Kosong": pembeli melihat unit sewa (PS, biliar) yang kosong — no auth */}
      <Route
        path="/unit/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <RentalBoardPage />
            </Suspense>
          </ErrorBoundary>
        }
      />
      {/* Booking unit online dari QR Unit Kosong — no auth */}
      <Route path="/unit/:token/booking" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><PublicUnitBookingPage /></Suspense></ErrorBoundary>} />
      <Route path="/unit-booking/:token" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><UnitBookingManagePage /></Suspense></ErrorBoundary>} />

      {/* Penilaian dari QR di bawah struk — no auth */}
      <Route
        path="/nilai/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <RatingPage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* QR kartu member cetak: saldo & poin pemegang kartu — no auth */}
      <Route
        path="/k/:business/:code"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <MemberCardPublicPage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* Tautan cek saldo pelanggan, dikirim kasir lewat WhatsApp — no auth */}
      <Route
        path="/saldo/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <BalanceCheckPage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* Daftar & info harga (token QR toko yang sama dengan cek saldo) — no auth */}
      <Route
        path="/daftar/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <SignupPage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* QR cek saldo toko: nomor HP + kode cek saldo pelanggan — no auth */}
      <Route
        path="/cek-saldo/:token"
        element={
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <BalanceQrPage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      </Route>

      {/* Portal mitra sales — dijaga token sales sendiri (SalesLayout), bukan ProtectedRoute */}
      <Route path="/mitra/login" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><SalesLoginPage /></Suspense></ErrorBoundary>} />
      <Route path="/mitra/daftar" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><SalesRegisterPage /></Suspense></ErrorBoundary>} />
      <Route path="/mitra" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><SalesLayout /></Suspense></ErrorBoundary>}>
        <Route index element={<Suspense fallback={<PageFallback />}><SalesHomePage /></Suspense>} />
        <Route path="bahan" element={<Suspense fallback={<PageFallback />}><SalesKitPage /></Suspense>} />
        <Route path="prospek" element={<Suspense fallback={<PageFallback />}><SalesProspectsPage /></Suspense>} />
        <Route path="pelanggan" element={<Suspense fallback={<PageFallback />}><SalesCustomersPage /></Suspense>} />
        <Route path="komisi" element={<Suspense fallback={<PageFallback />}><SalesCommissionsPage /></Suspense>} />
        <Route path="pencairan" element={<Suspense fallback={<PageFallback />}><SalesPayoutsPage /></Suspense>} />
        <Route path="akun" element={<Suspense fallback={<PageFallback />}><SalesAccountPage /></Suspense>} />
      </Route>

      {/* All authenticated routes live under MainLayout */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <SubscriptionGuard>
              <MainLayout />
            </SubscriptionGuard>
          </ProtectedRoute>
        }
      >
        {/* Ringkasan */}
        <Route index element={<HomeOrLanding />} />

        {/* POS Operations */}
        <Route path="transactions" element={<Page element={<TransactionsPage />} permission={PERMS.POS_CREATE_ORDER} />} />
        <Route path="kasbon"       element={<Page element={<KasbonPage />}       permission={PERMS.POS_CREATE_ORDER} />} />
        <Route path="item-loans"   element={<Page element={<ItemLoansPage />}    permission={PERMS.POS_CREATE_ORDER} />} />
        <Route path="qris-match"   element={<Page element={<QrisMatchPage />}    anyOf={[PERMS.POS_CREATE_ORDER, PERMS.POS_DO_PAYMENT, PERMS.REPORTS_VIEW, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="customers"    element={<Page element={<PlanGate feature="Pelanggan"><CustomersPage /></PlanGate>} permission={PERMS.POS_CREATE_ORDER} />} />
        <Route path="shifts"       element={<Page element={<ShiftsPage />}       permission={PERMS.POS_OPEN_SHIFT} />} />

        {/* Catalog */}
        <Route path="products" element={<Page element={<ProductsPage />} permission={PERMS.INVENTORY_VIEW} />} />
        <Route path="products/:productId/variants" element={<Page element={<ProductVariantsPage />} permission={PERMS.INVENTORY_EDIT} />} />
        {/* Paket — server membukanya hanya untuk plan berbayar (RequirePaidPlan). */}
        <Route path="products/bundles" element={<Page element={<PlanGate require="pro" feature="Paket"><BundlesPage /></PlanGate>} permission={PERMS.INVENTORY_VIEW} />} />
        <Route path="catalog/attributes" element={<Page element={<ProductAttributesPage />} permission={PERMS.INVENTORY_VIEW} />} />
        <Route path="discounts"          element={<Page element={<DiscountsPage />}         permission={PERMS.INVENTORY_VIEW} />} />
        {/* Harga modal massal. Tidak di balik PlanGate: base_price juga ada di
            form produk paket gratis; halaman ini hanya cara mengisinya sekaligus. */}
        <Route path="products/base-prices" element={<Page element={<BasePricesPage />} permission={PERMS.INVENTORY_VIEW} />} />
        {/* Tautan lama ke "Library" — pemilik yang menyimpannya di bookmark
            tidak boleh mendarat di halaman 404 karena kita mengganti nama. */}
        <Route path="library" element={<Navigate to="/catalog/attributes" replace />} />

        {/* Inventory */}
        <Route path="inventory/current-stock"   element={<Page element={<StockCurrentPage />}   permission={PERMS.INVENTORY_VIEW} />} />
        {/* Papan kedaluwarsa obat. Tidak di balik PlanGate: obat lewat tanggal
            adalah persoalan keselamatan, bukan fitur premium. */}
        {/* Penyewaan lapangan. Kalender tidak di balik PlanGate: ia bukan
            fitur tambahan di atas kasir yang sudah utuh, melainkan
            satu-satunya layar yang membuat aplikasi ini bisa dipakai tempat
            padel sama sekali. */}
        <Route path="booking/calendar"          element={<Page element={<CourtCalendarPage />}   permission={PERMS.POS_CREATE_ORDER} />} />
        <Route path="booking/courts"            element={<Page element={<CourtsPage />}          permission={PERMS.SETTINGS_EDIT} />} />
        <Route path="booking/car-units"         element={<Page element={<CarUnitsPage />}        permission={PERMS.SETTINGS_EDIT} />} />
        <Route path="gym/members"               element={<Page element={<GymMembersPage />}      anyOf={[PERMS.MEMBER_MANAGE, PERMS.MEMBER_CHECKIN, PERMS.CUSTOMER_MANAGE]} />} />
        <Route path="gym/members/:id"           element={<Page element={<GymMemberDetailPage />} anyOf={[PERMS.MEMBER_MANAGE, PERMS.MEMBER_CHECKIN, PERMS.CUSTOMER_MANAGE]} />} />
        <Route path="booking/car-board"         element={<Page element={<CarRentalBoardPage />}  permission={PERMS.POS_CREATE_ORDER} />} />
        <Route path="tables-board"              element={<Page element={<TablesOpenOrdersPage />} permission={PERMS.POS_VIEW_TABLES} />} />
        <Route path="timers"                    element={<Page element={<TimersPage />}          permission={PERMS.POS_CREATE_ORDER} />} />
        <Route path="job-queue"                 element={<Page element={<JobQueuePage />}        permission={PERMS.POS_CREATE_ORDER} />} />
        <Route path="kitchen"                   element={<Page element={<KitchenPage />}         anyOf={[PERMS.POS_VIEW_KDS, PERMS.POS_UPDATE_KDS]} />} />
        <Route path="quotations"                element={<Page element={<QuotationsPage />}      anyOf={[PERMS.POS_CREATE_ORDER, PERMS.REPORTS_VIEW]} />} />
        <Route path="products/sale-units"       element={<Page element={<SaleUnitsPage />}       permission={PERMS.INVENTORY_EDIT} />} />
        <Route path="products/session-packages" element={<Page element={<CreditPackagesPage kind="session" />} permission={PERMS.INVENTORY_EDIT} />} />
        <Route path="products/time-packages"    element={<Page element={<CreditPackagesPage kind="time" />}    permission={PERMS.INVENTORY_EDIT} />} />
        <Route path="gym/plans"                 element={<Page element={<GymPlansPage />}        anyOf={[PERMS.MEMBER_MANAGE, PERMS.INVENTORY_EDIT]} />} />
        <Route path="gym/classes"               element={<Page element={<GymClassesPage />}      anyOf={[PERMS.MEMBER_MANAGE, PERMS.MEMBER_CHECKIN, PERMS.CUSTOMER_MANAGE]} />} />
        <Route path="gym/coaches"               element={<Page element={<GymCoachesPage />}      anyOf={[PERMS.MEMBER_MANAGE, PERMS.REPORTS_VIEW]} />} />
        <Route path="gym/visits"                element={<Page element={<GymVisitsPage />}       anyOf={[PERMS.MEMBER_MANAGE, PERMS.REPORTS_VIEW]} />} />
        <Route path="settings/sales-channels"   element={<Page element={<SalesChannelsPage />} permission={PERMS.SETTINGS_EDIT} />} />
        <Route path="settings/invoice"          element={<Page element={<InvoiceSettingsPage />} permission={PERMS.SETTINGS_EDIT} />} />
        <Route path="settings/attendance"       element={<Page element={<AttendanceSettingsPage />} />} />
        <Route path="gym/signup-settings"       element={<Page element={<GymSignupSettingsPage />} permission={PERMS.MEMBER_MANAGE} />} />
        <Route path="booking/rates"             element={<Page element={<CourtRatesPage />}      permission={PERMS.SETTINGS_EDIT} />} />
        <Route path="inventory/expiry"          element={<Page element={<ExpiryPage />}          permission={PERMS.INVENTORY_VIEW} />} />
        <Route path="reports/pharmacy"          element={<Page element={<PharmacyReportPage />}  permission={PERMS.REPORTS_VIEW} />} />
        <Route path="inventory/transfers"       element={<Page element={<PlanGate require="pro" feature="Transfer Stok"><StockTransferPage /></PlanGate>}  permission={PERMS.INVENTORY_TRANSFER} />} />
        <Route path="inventory/stock-opname"    element={<Page element={<PlanGate require="pro" feature="Stok Opname"><StockOpnamePage /></PlanGate>}   permission={PERMS.INVENTORY_VIEW} />} />
        <Route path="inventory/movements"       element={<Page element={<PlanGate require="pro" feature="Keluar-Masuk Stok"><StockMovementPage /></PlanGate>}  permission={PERMS.INVENTORY_VIEW} />} />
        {/* Produksi: server menerima inventory.hpp ATAU inventory.edit; laporannya juga reports.financial. */}
        <Route path="inventory/production" element={<Page element={<PlanGate require="pro" feature="Produksi"><ProductionPage /></PlanGate>} anyOf={[PERMS.INVENTORY_HPP, PERMS.INVENTORY_EDIT]} />} />
        <Route path="reports/production" element={<Page element={<PlanGate require="pro" feature="Laporan Perakitan"><ProductionReportPage /></PlanGate>} anyOf={[PERMS.INVENTORY_HPP, PERMS.INVENTORY_EDIT, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="inventory/raw-materials"   element={<Page element={<PlanGate require="pro" feature="Bahan Baku"><RawMaterialsPage /></PlanGate>}   permission={PERMS.INVENTORY_VIEW} />} />
        <Route path="inventory/suppliers"       element={<Page element={<PlanGate require="pro" feature="Supplier"><SuppliersPage /></PlanGate>}       permission={PERMS.INVENTORY_VIEW} />} />
        <Route path="inventory/purchase-orders" element={<Page element={<PlanGate require="pro" feature="Pesanan ke Supplier"><PurchaseOrdersPage /></PlanGate>}  permission={PERMS.INVENTORY_VIEW} />} />
        <Route path="inventory/consignment"     element={<Page element={<PlanGate require="pro" feature="Penitip Barang"><ConsignmentPage /></PlanGate>}         permission={PERMS.INVENTORY_VIEW} />} />

        {/* Management */}
        <Route path="attendance"       element={<Page element={<PlanGate require="pro" feature="Absensi Karyawan"><AttendancePage /></PlanGate>} permission={PERMS.EMPLOYEE_VIEW} />} />
        <Route path="outlets"          element={<Page element={<OutletsPage />}   permission={PERMS.SETTINGS_VIEW} />} />
        <Route path="employees"        element={<Page element={<EmployeesPage />} permission={PERMS.EMPLOYEE_VIEW} />} />
        {/* Tim — shell bertab untuk Karyawan · Kehadiran · Shift Kasir.
            Rute ketiganya sengaja DIPERTAHANKAN: tautan lama, bookmark, dan
            Command Palette masih menunjuk ke sana, dan halaman yang hilang
            lebih buruk daripada dua pintu ke isi yang sama. */}
        <Route path="team"             element={<Page element={<TeamPage />} permission={PERMS.EMPLOYEE_VIEW} />} />
        {/* Penggajian: server memagari /payroll dengan AuthorizeOwner (bukan
            izin), jadi di sini pun dipagari peran. Karyawan membuka slipnya
            sendiri lewat /payroll/me. */}
        <Route path="payroll"          element={<Page element={<OwnerOnly><PlanGate require="pro" feature="Gaji Karyawan"><PayrollPage /></PlanGate></OwnerOnly>} permission={PERMS.EMPLOYEE_VIEW} />} />
        <Route path="payroll/me"       element={<Page element={<PlanGate require="pro" feature="Gaji Saya"><MyPayrollPage /></PlanGate>} />} />
        <Route path="master/terminals" element={<Page element={<TerminalsPage />} permission={PERMS.SETTINGS_VIEW} />} />
        <Route path="master/tables"    element={<Page element={<PlanGate feature="Meja"><TablesPage /></PlanGate>} permission={PERMS.SETTINGS_VIEW} />} />
        <Route path="membership"       element={<Page element={<MembershipPage />} permission={PERMS.SETTINGS_VIEW} />} />
        {/* Saldo QRIS: dana pembayaran yang masih ditampung Loka Kasir + pencairannya. */}

        {/* Reports */}
        <Route path="reports"               element={<Page element={<PlanGate require="pro" feature="Laporan Penjualan"><ReportsPage /></PlanGate>} permission={PERMS.REPORTS_VIEW} />} />
        <Route path="reports/financial"     element={<Page element={<PlanGate feature="Laporan Keuangan"><FinancialReportsPage /></PlanGate>}  permission={PERMS.REPORTS_FINANCIAL} />} />
        {/* Kas & Rekening: akun kas/bank milik usaha + buku mutasinya. */}
        <Route path="finance/reconciliation" element={<Page element={<OwnerOnly><PlanGate require="pro" feature="Rekonsiliasi non-tunai"><ReconciliationPage /></PlanGate></OwnerOnly>} permission={PERMS.FINANCE_CASH_BOOK} />} />
        <Route path="finance/accounts"      element={<Page element={<PlanGate require="pro" feature="Kas & Rekening"><CashAccountsPage /></PlanGate>} permission={PERMS.FINANCE_CASH_BOOK} />} />
        <Route path="reports/profitability" element={<Page element={<PlanGate require="pro" feature="Untung per Produk"><ProfitabilityPage /></PlanGate>}     permission={PERMS.REPORTS_PROFITABILITY} />} />
        {/* Laba per Nota memperlihatkan modal per nota: izinnya laporan
            keuangan, sama dengan ringkasan laba di Riwayat Transaksi. */}
        <Route path="reports/receipt-profit" element={<Page element={<PlanGate require="pro" feature="Laba per Nota"><ReceiptProfitPage /></PlanGate>} permission={PERMS.REPORTS_FINANCIAL} />} />
        <Route path="reports/sales-summary"  element={<Page element={<PlanGate require="pro" feature="Ringkasan Penjualan"><SalesSummaryPage /></PlanGate>} permission={PERMS.REPORTS_VIEW} />} />
        {/* Selisih kas per kasir. Izinnya REPORTS_FINANCIAL, bukan izin shift:
            peran Kasir memegang izin shift agar bisa melihat ringkasannya
            sendiri, sedangkan halaman ini memuat akumulasi kekurangan seluruh
            kasir dengan nama. */}
        <Route path="reports/cash-discrepancy" element={<Page element={<CashDiscrepancyPage />} permission={PERMS.REPORTS_FINANCIAL} />} />
        {/* Penyusutan stok: sama seperti di atas, izinnya REPORTS_FINANCIAL dan
            bukan INVENTORY_VIEW — peran Gudang memegang izin inventaris dan
            termasuk pihak yang diawasi laporan ini. */}
        <Route path="reports/shrinkage" element={<Page element={<PlanGate require="pro" feature="Penyusutan Stok"><StockShrinkagePage /></PlanGate>} permission={PERMS.REPORTS_FINANCIAL} />} />
        {/* Uang pelanggan: piutang kasbon menurut umur & saldo deposit — angka
            uang usaha, jadi laporan keuangan (server: Pro + reports.financial). */}
        <Route path="reports/receivable-aging" element={<Page element={<PlanGate require="pro" feature="Umur Piutang"><ReceivableAgingPage /></PlanGate>} permission={PERMS.REPORTS_FINANCIAL} />} />
        <Route path="reports/deposits" element={<Page element={<PlanGate require="pro" feature="Saldo Deposit"><DepositReportPage /></PlanGate>} permission={PERMS.REPORTS_FINANCIAL} />} />
        {/* Ekspor Data Master: halamannya menyaring tiap ekspor menurut izin
            dan paketnya sendiri (produk & stok terbuka di semua paket). */}
        <Route path="reports/master-export" element={<Page element={<MasterExportPage />} anyOf={[PERMS.INVENTORY_VIEW, PERMS.CUSTOMER_MANAGE, PERMS.INVENTORY_SUPPLIER, PERMS.EMPLOYEE_VIEW, PERMS.REPORTS_FINANCIAL]} />} />
        {/* Nilai Persediaan: HPP × stok — reports.financial ATAU inventory.hpp. */}
        <Route path="reports/inventory-valuation" element={<Page element={<PlanGate require="pro" feature="Nilai Persediaan"><InventoryValuationPage /></PlanGate>} anyOf={[PERMS.REPORTS_FINANCIAL, PERMS.INVENTORY_HPP]} />} />
        <Route path="reports/dead-stock" element={<Page element={<PlanGate require="pro" feature="Barang Tidak Laku"><DeadStockPage /></PlanGate>} anyOf={[PERMS.REPORTS_FINANCIAL, PERMS.INVENTORY_HPP]} />} />
        {/* Pembelian & hutang supplier: PO berpaket Pro; server menerima
            inventory.purchase_order ATAU reports.financial. */}
        <Route path="reports/purchases" element={<Page element={<PlanGate require="pro" feature="Laporan Pembelian"><PurchaseReportPage /></PlanGate>} anyOf={[PERMS.INVENTORY_PURCHASE_ORDER, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="reports/supplier-payables" element={<Page element={<PlanGate require="pro" feature="Hutang Supplier"><SupplierPayablesPage /></PlanGate>} anyOf={[PERMS.INVENTORY_PURCHASE_ORDER, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="reports/stock-card" element={<Page element={<PlanGate require="pro" feature="Kartu Stok"><StockCardPage /></PlanGate>} permission={PERMS.INVENTORY_VIEW} />} />
        {/* Wawasan pemilik. Pojok Pajak dijaga AuthorizeOwner di server. */}
        <Route path="reports/store-card"   element={<Page element={<PlanGate require="pro" feature="Rapor Toko"><StoreReportPage /></PlanGate>} permission={PERMS.REPORTS_FINANCIAL} />} />
        <Route path="reports/cashier-card" element={<Page element={<PlanGate require="pro" feature="Rapor Kasir"><CashierReportPage /></PlanGate>} permission={PERMS.REPORTS_FINANCIAL} />} />
        {/* Komisi karyawan memuat nominal per nama, jadi izinnya sama dengan
            laporan keuangan lain, bukan izin karyawan. */}
        <Route path="reports/staff-commission" element={<Page element={<PlanGate require="pro" feature="Komisi Karyawan"><StaffCommissionPage /></PlanGate>} permission={PERMS.REPORTS_FINANCIAL} />} />
        <Route path="reports/leak-radar" element={<Page element={<PlanGate require="pro" feature="Radar Kebocoran"><LeakRadarPage /></PlanGate>} permission={PERMS.REPORTS_FINANCIAL} />} />
        <Route path="reports/price-lab"  element={<Page element={<PlanGate require="pro" feature="Lab Harga"><PriceLabPage /></PlanGate>} permission={PERMS.REPORTS_PROFITABILITY} />} />
        <Route path="reports/winback"    element={<Page element={<PlanGate require="pro" feature="Panggil Balik"><WinbackPage /></PlanGate>} permission={PERMS.CUSTOMER_MANAGE} />} />
        <Route path="reports/tax"        element={<Page element={<OwnerOnly><PlanGate require="pro" feature="Pojok Pajak"><TaxCornerPage /></PlanGate></OwnerOnly>} />} />

        {/* Akuntansi: server = Pro + (finance.accounting ATAU reports.financial)
            untuk membaca. Tombol tulis (perkiraan, pemetaan, jurnal umum)
            dipagari finance.accounting di dalam halamannya. */}
        <Route path="accounting/accounts"      element={<Page element={<PlanGate require="pro" feature="Daftar Perkiraan"><AccountingAddonGate><ChartOfAccountsPage /></AccountingAddonGate></PlanGate>} anyOf={[PERMS.FINANCE_ACCOUNTING, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="accounting/mappings"      element={<Page element={<PlanGate require="pro" feature="Pemetaan Akun"><AccountingAddonGate><AccountMappingPage /></AccountingAddonGate></PlanGate>} anyOf={[PERMS.FINANCE_ACCOUNTING, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="accounting/journal"       element={<Page element={<PlanGate require="pro" feature="Data Jurnal"><AccountingAddonGate><JournalPage /></AccountingAddonGate></PlanGate>} anyOf={[PERMS.FINANCE_ACCOUNTING, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="accounting/ledger"        element={<Page element={<PlanGate require="pro" feature="Buku Besar"><AccountingAddonGate><GeneralLedgerPage /></AccountingAddonGate></PlanGate>} anyOf={[PERMS.FINANCE_ACCOUNTING, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="accounting/trial-balance" element={<Page element={<PlanGate require="pro" feature="Neraca Saldo"><AccountingAddonGate><TrialBalancePage /></AccountingAddonGate></PlanGate>} anyOf={[PERMS.FINANCE_ACCOUNTING, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="accounting/profit-loss"   element={<Page element={<PlanGate require="pro" feature="Laba Rugi"><AccountingAddonGate><ProfitLossPage /></AccountingAddonGate></PlanGate>} anyOf={[PERMS.FINANCE_ACCOUNTING, PERMS.REPORTS_FINANCIAL]} />} />
        <Route path="accounting/balance-sheet" element={<Page element={<PlanGate require="pro" feature="Neraca"><AccountingAddonGate><BalanceSheetPage /></AccountingAddonGate></PlanGate>} anyOf={[PERMS.FINANCE_ACCOUNTING, PERMS.REPORTS_FINANCIAL]} />} />

        {/* Settings / Admin */}
        <Route path="settings"                element={<Page element={<SettingsHubPage />} />} />
        <Route path="audit-log"              element={<Page element={<AuditLogPage />}        permission={PERMS.SETTINGS_VIEW} />} />
        <Route path="settings/privilege-list" element={<Page element={<PrivilegeListPage />}  permission={PERMS.RBAC_MANAGE} />} />
        <Route path="settings/rbac"           element={<Page element={<RbacPage />}           permission={PERMS.RBAC_MANAGE} />} />
        <Route path="settings/tax"            element={<Page element={<TaxSettingsPage />} permission={PERMS.SETTINGS_VIEW} />} />
        <Route path="settings/payment-methods" element={<Page element={<PaymentMethodsPage />} permission={PERMS.SETTINGS_VIEW} />} />
        <Route path="settings/pharmacy"       element={<Page element={<PharmacySettingsPage />} permission={PERMS.SETTINGS_VIEW} />} />
        <Route path="settings/accounting-connection" element={<Page element={<AccountingConnectionPage />} />} />
        <Route path="settings/finance"        element={<Page element={<PlanGate require="pro" feature="Pengaturan Keuangan"><FinanceSettingsPage /></PlanGate>} permission={PERMS.SETTINGS_VIEW} />} />
        <Route path="settings/loyalty"        element={<Page element={<PlanGate require="pro" feature="Poin Pelanggan"><LoyaltySettingsPage /></PlanGate>} permission={PERMS.SETTINGS_VIEW} />} />
        <Route path="pricing/insights"        element={<Page element={<PlanGate require="pro" feature="Saran Harga"><PricingInsightsPage /></PlanGate>} permission={PERMS.INVENTORY_VIEW} />} />

        {/* Platform — owner-level */}
        <Route path="platform" element={<Page element={<PlatformPage />} permission={PERMS.SETTINGS_EDIT} />} />

        {/* Available to all authenticated users */}
        <Route path="notifications" element={<Page element={<NotificationsPage />} />} />
        <Route path="profile"       element={<Page element={<ProfilePage />} />} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
