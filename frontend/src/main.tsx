import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// First, so the install prompt is caught even if it fires before React mounts.
import './lib/install'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
