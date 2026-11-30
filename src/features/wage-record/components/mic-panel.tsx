import { Mic } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { Lang } from '@/lib/types';
import type { Flow, FlowState } from '../controller';
import { L } from './label';

/** The microphone, what was heard, the spoken reply and the read-back. */
export function MicPanel({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  const live = state.mode === 'listening';
  return (
    <>
      <div className="py-2 text-center">
        <Button
          id="micBtn"
          aria-label="Tap to speak"
          onClick={flow.micTap}
          className={cn(
            'size-36 rounded-full shadow-xl shadow-primary/30',
            live && 'bg-destructive motion-safe:animate-pulse hover:bg-destructive',
          )}
        >
          <Mic className="size-16" aria-hidden />
        </Button>
        <L k={state.status === 'tap' ? 'tap' : state.status} lang={lang} className="mt-3 text-lg font-bold" />
        {state.heard && <p className="mt-2 italic text-muted-foreground">“{state.heard}”</p>}
      </div>

      <div aria-live="polite">
        {state.reply && (
          <Alert id="reply" className="border-l-6 border-l-primary bg-secondary">
            <AlertDescription lang={lang} className="text-xl text-foreground">{state.reply}</AlertDescription>
          </Alert>
        )}
      </div>

      {state.confirm && (
        <Card id="confirmBox" className="ring-2 ring-primary">
          <CardContent>
            <dl>
              {state.confirm.fields.map(([name, value]) => (
                <div key={name} className="flex items-center justify-between gap-3 border-b border-dashed py-2">
                  <dt>{name}</dt>
                  <dd className="text-right text-2xl font-bold">{value}</dd>
                </div>
              ))}
            </dl>
            {state.confirm.warning && <p className="mt-2 font-bold text-destructive">⚠ {state.confirm.warning}</p>}
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Button id="yesBtn" onClick={flow.yes} className="h-auto py-3 text-xl font-bold"><L k="yes" lang={lang} /></Button>
              <Button id="noBtn" variant="secondary" onClick={flow.no} className="h-auto py-3 text-xl font-bold"><L k="no" lang={lang} /></Button>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
