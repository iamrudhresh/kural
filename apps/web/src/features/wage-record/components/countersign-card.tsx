'use client';

import { useEffect, useState } from 'react';
import { PenLine, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { QrCode } from '@/components/qr-code';
import { QrScanner } from '@/components/qr-scanner';
import { encodeRequest } from '@kural/evidence';
import type { Flow, FlowState } from '../controller';

/** Worker's side: show the terms as a QR, then read back the signed answer. */
export function CountersignCard({ state, flow }: { state: FlowState; flow: Flow }) {
  const box = state.countersign;
  const job = box && state.data.jobs.find((j) => j.id === box.jobId);
  const [origin, setOrigin] = useState('');
  const [scanning, setScanning] = useState(false);
  const [pasted, setPasted] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  if (!box || !job) return null;

  const url = `${origin}/sign#${encodeRequest({ jobId: job.id, maistry: job.maistry, site: job.site, rate: job.rate, role: box.role })}`;
  const who = box.role === 'witness' ? 'a co-worker / சாட்சி' : job.maistry || 'the maistry / மேஸ்திரி';

  return (
    <Card id="countersignBox">
      <CardContent className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold"><PenLine aria-hidden className="size-4" />Sign on their phone / அவங்க போன்ல கையெழுத்து</h2>
        {box.done ? (
          <p className={box.done === 'agree' ? 'font-bold text-forest' : 'font-bold text-destructive'}>
            {box.done === 'agree' ? 'Their phone signed: yes / அந்த போன்: ஒப்புதல்' : 'Their phone signed: no, recorded / அந்த போன்: மறுப்பு, பதிவாச்சு'}
          </p>
        ) : scanning ? (
          <>
            <p className="text-sm">Point this phone at the code on their screen.</p>
            <QrScanner onText={(text) => void flow.acceptCountersign(text)} />
            <div className="flex gap-2">
              <Input aria-label="Paste their code" placeholder="or paste their code (KS1.…)" value={pasted} onChange={(e) => setPasted(e.target.value)} />
              <Button variant="outline" onClick={() => void flow.acceptCountersign(pasted)}>Check</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm">1. Ask {who} to scan this with their phone camera. They see the wage and choose yes or no.</p>
            {origin && (
              <div id="signLink" data-url={url} className="space-y-1 text-center">
                <QrCode text={url} label="Code that opens the signing page on their phone" />
                <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard.writeText(url)}>Copy the link instead</Button>
              </div>
            )}
            <p className="text-sm">2. Then scan the code their phone shows.</p>
            <Button id="scanAnswer" className="h-auto w-full py-3 text-lg font-bold" onClick={() => setScanning(true)}>
              <ScanLine aria-hidden />Scan their answer
            </Button>
          </>
        )}
        {box.error && <p role="alert" className="text-sm text-destructive">{box.error}</p>}
        <Button variant="outline" className="w-full" onClick={() => { setScanning(false); setPasted(''); flow.closeCountersign(); }}>
          {box.done ? 'Done' : 'Cancel'}
        </Button>
      </CardContent>
    </Card>
  );
}
