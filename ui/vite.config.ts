import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// changeOrigin sends the Host of the target. Devour answers only to localhost.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': { target: process.env.DEVOUR_API ?? 'http://127.0.0.1:4319', changeOrigin: true } } },
})
