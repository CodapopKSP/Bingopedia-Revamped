import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // The API runs separately in dev (`npm run dev:server` at the repo root).
    proxy: { '/api': { target: 'http://localhost:3001', changeOrigin: true } },
  },
})
