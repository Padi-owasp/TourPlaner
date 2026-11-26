import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    // MapLibre alone is about 1 MB.
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.ts'],
  },
});
