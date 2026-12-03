import { defineConfig } from 'vite'
// https://vite.dev/config/
export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
  },
  esbuild: {
    jsx: 'automatic',
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  base: './',
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    globals: true,
    css: true,
  },
})
