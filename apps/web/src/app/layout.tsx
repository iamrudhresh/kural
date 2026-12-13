import type { Metadata, Viewport } from 'next';
// Fonts are bundled from npm, so the build never depends on a font server.
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/dm-serif-display';
import '@fontsource-variable/anek-tamil';
import '@fontsource-variable/anek-devanagari';
import './globals.css';
import { Offline } from '@/components/offline';

export const metadata: Metadata = {
  title: 'Kural Saatchi · குரல் சாட்சி — voice wage record',
  description: 'Daily-wage workers speak their work and advances in Tamil, Tanglish, Hindi, Hinglish or English, and keep their own record of what is owed.',
  icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect x='1' y='1' width='30' height='30' rx='8' fill='%23f0d7ff' stroke='%231a1a1a' stroke-width='2'/><path d='M8 13v6M12 9v14M16 12v8M20 7v18M24 13v6' stroke='%231a1a1a' stroke-width='2.4' stroke-linecap='round'/></svg>" },
};

export const viewport: Viewport = { themeColor: '#0a6b5a' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <Offline />
        {children}
      </body>
    </html>
  );
}
