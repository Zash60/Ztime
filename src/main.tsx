import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fonts/fonts.css'
import './styles/tokens.css'
import './styles/rig.css'
import App from './App.tsx'
import { Harness } from './ui/harness'

// Dev-only glue harness (see src/ui/harness.tsx) — never in a production build.
const useHarness = import.meta.env.DEV && new URLSearchParams(window.location.search).has('harness')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {useHarness ? <Harness /> : <App />}
  </StrictMode>,
)