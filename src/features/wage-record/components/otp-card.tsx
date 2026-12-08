'use client';

import { Loader2, Phone, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { maskPhone } from '@kural/evidence';
import type { Lang } from '@kural/core';
import type { Flow, FlowState } from '../controller';
import { L } from './label';

/**
 * Tying the maistry's confirmation to a number he can be asked about later.
 *
 * Two deliberate pieces of copy here. The first says what the code proves —
 * possession of a phone, not who someone is — because a worker showing this to
 * a labour officer should not overstate it. The second appears only when there
 * is no SMS gateway: the code is shown on screen, and the panel says plainly
 * that nothing was sent, so a demo can never be mistaken for the real thing.
 */
export function OtpCard({ state, lang, flow }: { state: FlowState; lang: Lang; flow: Flow }) {
  const box = state.otp;
  const [code, setCode] = useState('');
  if (!box) return null;

  const job = state.data.jobs.find((j) => j.id === box.jobId);

  return (
    <Card id="otpBox">
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2">
          <Phone aria-hidden className="size-4" />
          <L k="bindPhone" lang={lang} className="text-lg font-bold" />
        </div>
        <p className="text-sm text-muted-foreground">
          {job?.maistry ? `${job.maistry} — ` : ''}
          A code goes to his phone and he reads it back. That ties this wage to a number he can be
          asked about. It does <b>not</b> prove who he is.
        </p>

        {box.step === 'phone' ? (
          <>
            <Input
              id="otpPhone"
              inputMode="tel"
              autoComplete="tel"
              placeholder="98765 43210"
              aria-label="Maistry's phone number"
              value={box.phone}
              disabled={box.busy}
              onChange={(e) => flow.editOtpPhone(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <Button id="otpSend" onClick={flow.sendOtp} disabled={box.busy || box.phone.length < 10} className="h-auto py-3 text-lg font-bold">
                {box.busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
                <L k="sendCode" lang={lang} />
              </Button>
              <Button variant="outline" onClick={flow.cancelOtp} disabled={box.busy} className="h-auto py-3 text-lg">
                <L k="skip" lang={lang} />
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm">
              {box.delivery === 'sms' ? (
                <>
                  <L k="codeSent" lang={lang} /> → <b>{maskPhone(box.phone)}</b>
                </>
              ) : (
                <span className="rounded-lg bg-marigold/20 px-2 py-1">
                  <L k="codeOnScreen" lang={lang} /> <b className="font-mono text-lg">{box.demoCode}</b>
                </span>
              )}
            </p>
            <Input
              id="otpCode"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="······"
              aria-label="The 6-digit code"
              value={code}
              disabled={box.busy}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            <div className="grid grid-cols-2 gap-3">
              <Button id="otpCheck" onClick={() => void flow.submitOtp(code)} disabled={box.busy || code.length !== 6} className="h-auto py-3 text-lg font-bold">
                {box.busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ShieldCheck aria-hidden />}
                <L k="checkCode" lang={lang} />
              </Button>
              <Button variant="outline" onClick={flow.cancelOtp} disabled={box.busy} className="h-auto py-3 text-lg">
                <L k="skip" lang={lang} />
              </Button>
            </div>
          </>
        )}

        {box.error && (
          <p role="alert" className="font-bold text-destructive">
            {box.error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
