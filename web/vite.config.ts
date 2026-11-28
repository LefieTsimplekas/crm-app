import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Η κύρια έκδοση στο GitHub Pages.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/crm-app/',
  plugins: [react()],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
