import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Resolve Velo's 'public/...' import alias for Node-side unit tests.
export default defineConfig({
  resolve: { alias: { public: path.resolve(__dirname, 'src/public') } },
  test: { globals: true, include: ['test/**/*.test.js'] },
});
