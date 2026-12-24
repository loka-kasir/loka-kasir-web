import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import './index.css'
import LocalizedApp from './LocalizedApp.tsx'
import ErrorBoundary from './components/ui/ErrorBoundary'
import ConfirmHost from './components/ui/ConfirmHost'
import { queryClient } from './lib/queryClient'
import { applyTheme } from './store/themeStore'
import { reloadForStaleChunk } from './lib/lazyWithRetry'
import { loadLocale } from './lib/i18n'
import { useLocaleStore } from './store/localeStore'

// Vite fires this when a preloaded chunk fails to load (typically a stale
// index.html after a new deploy). Force one hard reload to fetch fresh assets.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  reloadForStaleChunk()
})

// Apply saved theme immediately to prevent flash of unstyled content
try {
  const saved = localStorage.getItem('loka-theme')
  if (saved) {
    const { state } = JSON.parse(saved)
    applyTheme(state?.theme ?? 'light')
  }
} catch { /* ignore */ }

// Bahasa Indonesia langsung digambar. Bahasa lain menunggu katalognya supaya
// layar tidak sempat tampil dalam bahasa yang salah; bila gagal, teksnya jatuh
// ke bahasa Indonesia.
const render = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        {/* Root safety net: a crash anywhere shows a recoverable error card
            instead of a blank black screen, and auto-reloads on stale chunks. */}
        <ErrorBoundary>
          <LocalizedApp />
        </ErrorBoundary>
        <ConfirmHost />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3000,
            style: { borderRadius: '12px', fontSize: '14px' },
          }}
        />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)

const locale = useLocaleStore.getState().locale
if (locale === 'id') render()
else loadLocale(locale).catch(() => {}).then(render)
