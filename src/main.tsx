import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
// Yazı tipi siteyle birlikte sunulur; Google Fonts'a istek gitmez (ziyaretçinin IP'si paylaşılmaz).
import '@fontsource-variable/schibsted-grotesk'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
