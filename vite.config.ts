import { defineConfig } from 'vite';

// base = nazwa repo na GitHub Pages (https://<user>.github.io/krakow-map/)
export default defineConfig({
  base: '/krakow-map/',
  server: {
    port: 5173,
    strictPort: true,
  },
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
});
