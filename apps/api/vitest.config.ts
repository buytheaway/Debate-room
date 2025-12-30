import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node'
  },
  resolve: {
    alias: {
      '@debate-room/core': path.resolve(__dirname, '../../packages/core/src/index.ts'),
      '@debate-room/providers': path.resolve(__dirname, '../../packages/providers/src/index.ts')
    }
  }
});
