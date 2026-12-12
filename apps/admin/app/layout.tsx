import '@fontsource-variable/dm-sans';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/dm-serif-display';
import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Flow for Business · Admin',
  description: 'Manage your team, skills, connectors and instructions for Flow for Business.',
  robots: { index: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
