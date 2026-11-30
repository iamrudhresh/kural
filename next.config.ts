import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // A self-contained server for the Docker image.
  output: 'standalone',
  // The earlier landing page address, still printed in some material.
  async redirects() {
    return [{ source: '/about.html', destination: '/about', permanent: false }];
  },
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
};

export default nextConfig;
