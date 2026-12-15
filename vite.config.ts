/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Göreli yollar: derlenen site GitHub Pages'in alt klasöründe de çalışır.
  base: './',
  test: {
    // fake-indexeddb, Node içinde gerçek IndexedDB API'sini taklit eder.
    setupFiles: ['fake-indexeddb/auto'],
  },
})
