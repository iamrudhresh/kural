import type { Metadata } from 'next';
import { FlowShell } from '@/features/flow/shell';

export const metadata: Metadata = {
  title: 'Kural Saatchi: a spoken wage record the worker keeps',
  description: 'Speak once in Tamil, Hindi or English. A skill fills the khata, the bill or the form, reads it back, and saves only after you say yes.',
};

export default function FlowLayout({ children }: { children: React.ReactNode }) {
  return <FlowShell>{children}</FlowShell>;
}
