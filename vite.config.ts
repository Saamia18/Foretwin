/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // three.js is lazy-loaded with the scene, so its large chunk never blocks first paint.
  build: { chunkSizeWarningLimit: 1200 },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
    // Several tests run whole simulator shifts through the exported models; under full parallel load they can pass 5 s.
    testTimeout: 20_000,
  },
});
