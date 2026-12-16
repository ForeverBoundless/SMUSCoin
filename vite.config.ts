import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// GitHub Pages serves the site from /SMUSCoin/. Vercel sets VERCEL=1 during its
// builds and serves the same build from the domain root.
const base = process.env.VERCEL ? '/' : '/SMUSCoin/';

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // The brand image is kept byte-for-byte, so it stays a separate file.
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 700,
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
