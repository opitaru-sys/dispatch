import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Proxy LOC tile image requests to avoid any cross-origin issues in dev
      '/api/loc-img': {
        target: 'https://tile.loc.gov',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/loc-img/, ''),
        secure: true,
      },
      // Proxy LOC JSON API requests
      '/api/loc': {
        target: 'https://www.loc.gov',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/loc/, ''),
        secure: true,
      },
      // Proxy Chronicling America OCR text requests (legacy, kept for fallback)
      '/api/loc-ocr': {
        target: 'https://chroniclingamerica.loc.gov',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/loc-ocr/, ''),
        secure: true,
      },
      // Proxy tile.loc.gov word-coordinates service (CORS not open for text-services)
      '/api/loc-wc': {
        target: 'https://tile.loc.gov',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/loc-wc/, '/text-services/word-coordinates-service'),
        secure: true,
      },
    },
  },
})
