import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@public': fileURLToPath(new URL('./public', import.meta.url)),
      '@images': fileURLToPath(new URL('./public/images', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['{src,node-functions,edge-functions}/**/*.test.{ts,tsx}'],
  },
});
