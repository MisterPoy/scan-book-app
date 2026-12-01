import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/gloock'
import '@fontsource-variable/literata'
import '@fontsource-variable/literata/wght-italic.css'
import '@fontsource-variable/albert-sans'
import './index.css'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary.tsx'
import MentionsLegales from './pages/MentionsLegales.tsx'
import Confidentialite from './pages/Confidentialite.tsx'
import ConsentBanner from './components/ConsentBanner.tsx'
import ConsentAwareAnalytics from './components/ConsentAwareAnalytics.tsx'
import { ThemeProvider } from './theme/ThemeProvider.tsx'

const pathname = window.location.pathname.replace(/\/$/, '') || '/'
const currentPage = pathname === '/mentions-legales'
  ? <MentionsLegales />
  : pathname === '/confidentialite'
    ? <Confidentialite />
    : <App />

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ErrorBoundary>
        {currentPage}
        <ConsentAwareAnalytics />
        <ConsentBanner />
      </ErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
)
