import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Editor app. base './' => works on GitHub Pages sub-path and locally.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
})
