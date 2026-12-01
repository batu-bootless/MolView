// MolView çizim tahtası: Ketcher'i internetsiz çalışan tek bir sayfa olarak ../vendor/ketcher/ içine derler.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // paper-full, PaperScript için acorn içerir ve new Function kullanır (CSP'ye takılır); Ketcher'e çekirdek yeter
    alias: [{ find: /^paper$/, replacement: 'paper/dist/paper-core.js' }],
  },
  base: './', // molview://app/vendor/ketcher/ altından göreli yollarla yüklenir
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    'process.env': '{}',
    global: 'globalThis',
  },
  worker: { format: 'es' },
  build: {
    outDir: '../vendor/ketcher',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 12000,
    assetsInlineLimit: 0, // wasm ve yazı tipleri ayrı dosya olarak kalsın
    target: 'es2022',
    // ketcher-core ESM dosyalarında kalan require("raphael") çağrıları da dönüştürülsün
    commonjsOptions: { transformMixedEsModules: true },
  },
});
