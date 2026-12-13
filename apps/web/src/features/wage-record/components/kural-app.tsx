'use client';

import { useEffect } from 'react';
import { BottomNav } from '@/features/flow/app-nav';
import { useFlow } from '../use-flow';
import { AppHeader } from './app-header';
import { CountersignCard } from './countersign-card';
import { HomeScreen } from './home-screen';
import { LanguageScreen } from './language-screen';
import { OtpCard } from './otp-card';
import { StatementScreen } from './statement-screen';

export function KuralApp() {
  const { flow, state } = useFlow();
  const lang = state.data.lang || 'ta';
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return (
    <>
      <AppHeader lang={state.data.lang} onLang={flow.setLang} />
      {state.view === 'lang' && <LanguageScreen onLang={flow.setLang} />}
      {state.view === 'home' && <HomeScreen state={state} lang={lang} flow={flow} />}
      {state.otp && (
        <div className="mx-auto w-full max-w-xl px-3 pb-3">
          <OtpCard state={state} lang={lang} flow={flow} />
        </div>
      )}
      {state.countersign && (
        <div className="mx-auto w-full max-w-xl px-3 pb-3">
          <CountersignCard state={state} flow={flow} />
        </div>
      )}
      {state.view === 'statement' && <StatementScreen state={state} lang={lang} flow={flow} />}
      <BottomNav always />
    </>
  );
}
