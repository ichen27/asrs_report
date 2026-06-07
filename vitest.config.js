import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Resolve Velo's 'public/...' import alias for Node-side unit tests.
export default defineConfig({
  resolve: {
    alias: {
      public: path.resolve(__dirname, 'src/public'),
      backend: path.resolve(__dirname, 'src/backend'),
      'wix-data': path.resolve(__dirname, 'test/helpers/wix-data-module.js'),
      'wix-members-backend': path.resolve(__dirname, 'test/helpers/wix-members-backend-module.js'),
      'wix-secrets-backend': path.resolve(__dirname, 'test/helpers/wix-secrets-backend-module.js'),
    },
  },
  test: { globals: true, include: ['test/**/*.test.js'] },
});
