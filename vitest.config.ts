import { defineConfig } from 'vitest/config';

// API tests only; the frontend has its own config in app/.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
