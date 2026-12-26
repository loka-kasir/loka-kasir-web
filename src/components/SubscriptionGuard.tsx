/** Rute tidak dikunci di sini: MainLayout yang memutuskan. Selama usaha baru
 * terkunci, halaman masih terbuka dengan banner dan paywall; begitu ditutup
 * (useIsClosed), isinya diganti ClosedLayout.
 */
export default function SubscriptionGuard({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
