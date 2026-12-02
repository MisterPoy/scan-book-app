import './hooks/usePWA' // capte la proposition d'installation avant tout rendu
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/gloock'
import '@fontsource-variable/literata'
import '@fontsource-variable/literata/wght-italic.css'
import '@fontsource-variable/albert-sans'
import './index.css'
import AppRoutes from './AppRoutes.tsx'
import ErrorBoundary from './components/ErrorBoundary.tsx'
import ConsentBanner from './components/ConsentBanner.tsx'
import ConsentAwareAnalytics from './components/ConsentAwareAnalytics.tsx'
import { ThemeProvider } from './theme/ThemeProvider.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ErrorBoundary>
        <AppRoutes />
        <ConsentAwareAnalytics />
        <ConsentBanner />
      </ErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
)
