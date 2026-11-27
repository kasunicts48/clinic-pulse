import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // Avoid jspdf → canvg → broken/partial core-js during Vite optimize.
      canvg: path.resolve(rootDir, 'src/shims/canvg-stub.ts'),
    },
  },
  optimizeDeps: {
    exclude: ['canvg', 'core-js'],
  },
})
