import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

// The monorepo root: workspace packages and hoisted dependencies live there.
const root = fileURLToPath(new URL('../..', import.meta.url));

const nextConfig: NextConfig = {
  // A self-contained server for the Docker image.
  output: 'standalone',
  outputFileTracingRoot: root,
  typescript: { tsconfigPath: 'tsconfig.build.json' },
  // The earlier landing page address, still printed in some material.
  async redirects() {
    return [{ source: '/about.html', destination: '/about', permanent: false }];
  },
  turbopack: {
    root,
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
};

export default nextConfig;
