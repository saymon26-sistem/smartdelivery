import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Se publica en https://saymon26-sistem.github.io/smartdelivery/, así que la base es la subruta del repositorio.
export default defineConfig({
  base: '/smartdelivery/',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1200 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
