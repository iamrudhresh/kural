// The app's data shapes.
//
// `Sealed` and `PublicKeyJwk` come from @kural/evidence as types only, so this
// stays free of crypto at runtime - the import strips to nothing.
import type { Anchor, PublicKeyJwk, Sealed, SignedAttestation } from '@kural/evidence';

/** Interface language. */
export type Lang = 'ta' | 'hi' | 'en';

/** Recognition profile. Mixed profiles select Sarvam's code-mix mode. */
export type SpeechMode = 'ta' | 'ta-en' | 'hi' | 'hi-en' | 'en';

export type Intent =
  | 'new_job' | 'daily_entry' | 'payment' | 'balance' | 'statement' | 'undo' | 'yes' | 'no' | 'unknown';

export type Warning = 'rate_unusual' | 'rate_missing' | 'overtime_high' | 'advance_exceeds_due' | 'day_missing';

export interface ParseResult {
  intent: Intent;
  maistry: string | null;
  site: string | null;
  rate: number | null;
  day: number | null;
  /** 0 = today, -1 = the day before. Set when the worker says "yesterday". */
  day_offset: number;
  overtime_hours: number;
  advance: number;
  transcript: string;
}

export interface Understanding extends ParseResult {
  engine: 'rules' | 'ai';
  warnings: Warning[];
}

export interface Job {
  id: string;
  maistry: string | null;
  site: string | null;
  rate: number;
  createdAt: number;
  confirmed: boolean;
  confirmedAt?: number;
  confirmAudioId: string | null;
  transcript?: string;
  hasAudio?: boolean;  /** SHA-256 of the clip of the worker stating the job terms. */
  audioSha256?: string | null;
  /** SHA-256 of the maistry's spoken confirmation. */
  confirmAudioSha256?: string | null;
  /** Whether the words in that clip stated the rate. `confirmed` is true only
   *  for 'matches'; the clip is kept whatever the answer. */
  maistryRateCheck?: 'matches' | 'differs' | 'unheard';
  /** The maistry's number in E.164, once he has proved he holds it.
   *  Stored whole because an untraceable number is no evidence; shown masked. */
  maistryPhone?: string | null;
  /** The server's signed statement that he entered the code we sent, bound to
   *  these job terms. Weaker than the worker's own signature by nature: the key
   *  belongs to us, not to him. See @kural/evidence/attest. */
  maistryAttestation?: SignedAttestation | null;
  /** The server key the attestation was signed with, kept so the record can be
   *  checked offline. Not the root of trust — /api/otp/key is. */
  maistryKey?: PublicKeyJwk | null;
}

export interface Place {
  lat: string;
  lon: string;
}

export interface Entry {
  id: string;
  jobId: string;
  at: number;
  day: number | null;
  overtime_hours?: number;
  advance?: number;
  transcript?: string;
  status: 'confirmed' | 'to_check' | 'replaced';
  hasAudio?: boolean;
  place?: Place | null;
  /** SHA-256 of the voice clip, when one was kept. */
  audioSha256?: string | null;
  /** Position of this entry's record in the chain. Absent means unsealed —
   *  which happens when the phone could not hold a signing key. */
  seq?: number;
}

export interface AppData {
  lang: Lang | null;
  /** Persisted independently from the interface language. Older copies omit it. */
  speechMode?: SpeechMode;
  jobs: Job[];
  activeJobId: string | null;
  /** As typed, for the printout. Not sealed: it labels the record, nothing more. */
  workerName?: string;
  entries: Entry[];
  /** The signed records, in order. Entries point into this by `seq`. */
  chain?: Sealed[];
  /** keyId -> public key, for every device that has signed into this chain.
   *  Kept so a worker who changes phone can still verify their old records. */
  keys?: Record<string, PublicKeyJwk>;
  /** Third-party timestamps over chain heads. An anchor at seq N puts a
   *  ceiling on the age of records 0..N, because each hash commits to all
   *  the ones before it. */
  anchors?: Anchor[];
}
