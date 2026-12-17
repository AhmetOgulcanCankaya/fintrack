/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

const { version } = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string }

// CSP: sayfa yalnızca kendi dosyalarını yükler ve yalnızca kur servisine bağlanır. Her değişiklik PR notunda yazılır.
// Yalnızca derlemede eklenir; geliştirme sunucusu satır içi betik kullandığı için orada kapalı.
export const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:", "font-src 'self'",
  "connect-src 'self' https://api.frankfurter.dev", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ')
const csp = (): Plugin => ({
  name: 'csp', apply: 'build',
  transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), csp()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Göreli yollar: derlenen site GitHub Pages'in alt klasöründe de çalışır.
  base: './',
  test: {
    // fake-indexeddb, Node içinde gerçek IndexedDB API'sini taklit eder.
    setupFiles: ['fake-indexeddb/auto'],
  },
})
