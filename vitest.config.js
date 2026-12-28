import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{js,jsx}'],
    setupFiles: ['tests/setup.js'],
    // Los comercios están en Argentina: los tests corren en esa zona en cualquier máquina.
    env: { TZ: 'America/Argentina/Buenos_Aires', VITE_API_URL: '' },
    restoreMocks: true,
    testTimeout: 20000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      reporter: ['text-summary', 'text'],
    },
  },
});
