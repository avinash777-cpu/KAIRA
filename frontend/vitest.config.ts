import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(here, 'src') } },
  test: {
    root: path.resolve(here, '..'),
    environment: 'jsdom',
    globals: true,
    setupFiles: [path.resolve(here, 'src/vitest.d.ts')],
    include: ['frontend/src/**/*.test.{ts,tsx}', 'backend/**/*.test.ts'],
  },
});
