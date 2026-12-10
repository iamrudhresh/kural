import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Kural Saatchi · குரல் சாட்சி',
    short_name: 'Kural Saatchi',
    description: 'A voice wage record the worker keeps.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffeb',
    theme_color: '#ffffeb',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
