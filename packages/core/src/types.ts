export type Lang = 'ta' | 'hi';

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
  hasAudio?: boolean;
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
}

export interface AppData {
  lang: Lang | null;
  jobs: Job[];
  activeJobId: string | null;
  entries: Entry[];
}
