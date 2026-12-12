import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  turbopack: {
    // The monorepo root, so workspace packages and hoisted dependencies resolve.
    root: fileURLToPath(new URL('../..', import.meta.url)),
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
};

export default nextConfig;
