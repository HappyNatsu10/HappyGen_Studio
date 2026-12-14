import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  base: './',
  optimizeDeps: {
    entries: ['index.html'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    host: true,
    watch: {
      ignored: [
        '**/android/**',
        '**/ios/**',
        '**/release/**',
        '**/landing-page/**',
        '**/server/**',
        '**/tutorial/**',
        '**/test_basicsr2/**',
        '**/dist/**',
        '**/.git/**',
      ],
    },
  }
});
