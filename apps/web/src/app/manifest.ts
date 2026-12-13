import type { MetadataRoute } from 'next';

// Installable from the browser on any phone: no Play Store, no login. It opens on today's wage.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Kural Saatchi · குரல் சாட்சி',
    short_name: 'Kural Saatchi',
    description: 'A spoken wage record the worker keeps. Said once, read back, sealed on the phone.',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'ta-IN',
    categories: ['business', 'finance', 'productivity'],
    background_color: '#f3f5f7',
    theme_color: '#0a6b5a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: "Today's wage · இன்றைய கூலி", short_name: 'Wage', url: '/?source=shortcut' },
      { name: 'Check a sealed record', short_name: 'Verify', url: '/verify' },
      { name: 'Skills (voice engine)', short_name: 'Skills', url: '/flow' },
    ],
  };
}
