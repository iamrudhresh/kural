import { renderSVG } from 'uqr';

/** Always black on white with a quiet margin, whatever the theme: cameras need it. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const svg = renderSVG(text, { ecc: 'M', border: 4, whiteColor: '#ffffff', blackColor: '#000000' });
  // eslint-disable-next-line @next/next/no-img-element -- an inline data URL, nothing for the optimiser to do
  return <img src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt={label} className="mx-auto w-full max-w-72 rounded-xl border bg-white print:max-w-40" />;
}
