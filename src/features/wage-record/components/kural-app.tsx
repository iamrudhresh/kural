'use client';

import { useFlow } from '../use-flow';
import { AppHeader } from './app-header';
import { HomeScreen } from './home-screen';
import { LanguageScreen } from './language-screen';
import { StatementScreen } from './statement-screen';

export function KuralApp() {
  const { flow, state } = useFlow();
  const lang = state.data.lang || 'ta';
  return (
    <>
      <AppHeader lang={state.data.lang} onLang={flow.setLang} />
      {state.view === 'lang' && <LanguageScreen onLang={flow.setLang} />}
      {state.view === 'home' && <HomeScreen state={state} lang={lang} flow={flow} />}
      {state.view === 'statement' && <StatementScreen state={state} lang={lang} flow={flow} />}
    </>
  );
}
