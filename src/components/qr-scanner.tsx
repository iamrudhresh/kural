'use client';

// Reads a QR with the camera. The decoding engine is served from our own origin
// so it works with no CDN and, once cached, with no network.

import { useEffect, useRef, useState } from 'react';
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';

prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? '/zxing_reader.wasm' : prefix + path) },
});

export function QrScanner({ onText }: { onText: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const latest = useRef(onText);
  latest.current = onText;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let last = '';
    const detector = new BarcodeDetector({ formats: ['qr_code'] });

    const look = async () => {
      const el = video.current;
      if (el && el.readyState >= 2) {
        const [code] = await detector.detect(el).catch(() => []);
        // Report each code once, so a refused one does not fire several times a second.
        if (code && code.rawValue !== last && !stopped) latest.current((last = code.rawValue));
      }
      if (!stopped) timer = setTimeout(look, 250);
    };

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = stream;
        // A refused autoplay is not a refused camera: keep looking, the
        // autoPlay attribute starts the picture.
        await video.current!.play().catch(() => {});
        void look();
      } catch {
        setError('The camera could not be opened. Take a photo of the code, or paste it below.');
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const fromPhoto = async (file?: File) => {
    if (!file) return;
    const [code] = await detector(file).catch(() => []);
    if (code) latest.current(code.rawValue);
    else setError('No code found in that photo.');
  };

  return (
    <div className="space-y-2">
      <video ref={video} autoPlay muted playsInline className="mx-auto aspect-square w-full max-w-72 rounded-xl bg-black object-cover" />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <label className="block text-sm">
        Photo of the code
        <input type="file" accept="image/*" className="mt-1 block w-full text-sm" onChange={(e) => void fromPhoto(e.target.files?.[0])} />
      </label>
    </div>
  );
}

async function detector(file: File) {
  const bitmap = await createImageBitmap(file);
  return new BarcodeDetector({ formats: ['qr_code'] }).detect(bitmap).finally(() => bitmap.close());
}
