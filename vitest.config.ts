import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';

// Load .env file
config();

export default defineConfig({
  test: {
    testTimeout: 30000, // 30 seconds for API calls
    hookTimeout: 30000,
    include: ['src/**/*.test.ts'], // Only test source files, not dist
    exclude: ['dist/**', 'node_modules/**'],
  },
});
