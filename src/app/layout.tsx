import type { Metadata, Viewport } from 'next';
// Fonts are bundled from npm, so the build never depends on a font server.
import '@fontsource-variable/anek-latin/standard.css';
import '@fontsource-variable/anek-tamil';
import '@fontsource-variable/anek-devanagari';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kural Saatchi · குரல் சாட்சி — voice wage record',
  description: 'Daily-wage workers speak their work and advances in Tamil or Hindi, and keep their own proof of what is owed.',
  icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🎙️</text></svg>" },
};

export const viewport: Viewport = { themeColor: '#14532d' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
