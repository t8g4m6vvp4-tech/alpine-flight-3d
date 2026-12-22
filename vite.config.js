import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { hmr: process.env.NO_HMR ? false : undefined },
  build: { target: 'safari16', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
});
