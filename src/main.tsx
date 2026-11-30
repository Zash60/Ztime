import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fonts/fonts.css'
import './styles/tokens.css'
import './styles/rig.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)