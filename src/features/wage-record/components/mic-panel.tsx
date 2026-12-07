import { Mic } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Wave } from '@/components/wave';
import { cn } from '@/lib/utils';
import type { Lang } from '@kural/core';
import type { Flow, FlowState } from '../controller';
import { L } from './label';

/** The microphone, what was heard, the spoken reply and the read-back. */
export function MicPanel({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  const live = state.mode === 'listening';
  return (
    <>
      <div className="py-3 text-center">
        <div className="flex items-center justify-center gap-4">
          <Wave live={live} className="text-foreground" />
          <Button
            id="micBtn"
            aria-label="Tap to speak"
            variant="voice"
            onClick={flow.micTap}
            className={cn('size-36 shrink-0 rounded-full shadow-hard', live && 'bg-coral hover:bg-coral')}
          >
            <Mic className="size-16" aria-hidden />
          </Button>
          <Wave live={live} flip className="text-foreground" />
        </div>
        <L k={state.status === 'tap' ? 'tap' : state.status} lang={lang} className="mt-4 font-heading text-xl font-bold" />
        {state.heard && <p className="mt-2 text-muted-foreground">“{state.heard}”</p>}
      </div>

      <div aria-live="polite">
        {state.reply && (
          <Alert id="reply" className="rounded-3xl rounded-bl-md bg-lavender px-4 py-3">
            <AlertDescription lang={lang} className="text-xl text-foreground">{state.reply}</AlertDescription>
          </Alert>
        )}
      </div>

      {state.confirm && (
        <Card id="confirmBox" className="shadow-hard">
          <CardContent>
            <dl>
              {state.confirm.fields.map(([name, value]) => (
                <div key={name} className="flex items-center justify-between gap-3 border-b py-2">
                  <dt>{name}</dt>
                  <dd className="text-right font-heading text-2xl font-bold">{value}</dd>
                </div>
              ))}
            </dl>
            {state.confirm.warning && <p className="mt-2 font-bold text-destructive">⚠ {state.confirm.warning}</p>}
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Button id="yesBtn" onClick={flow.yes} className="h-auto bg-forest py-3 text-xl font-bold text-cream hover:bg-forest/90"><L k="yes" lang={lang} /></Button>
              <Button id="noBtn" variant="outline" onClick={flow.no} className="h-auto py-3 text-xl font-bold"><L k="no" lang={lang} /></Button>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
