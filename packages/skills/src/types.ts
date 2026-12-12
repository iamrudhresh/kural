// The shapes of the Flow platform: channels, instructions, skills, connectors, proof.
//
// A skill file has two halves on purpose. The frontmatter (SkillMeta) is small and
// is always in memory, so the router can choose between hundreds of installed
// skills cheaply. The body (fields, read-back, examples) is parsed only when the
// skill is chosen. Same idea as progressive disclosure in agent skills.

export type Lang = 'ta' | 'hi' | 'en';

export type Track = 'small-business' | 'civic' | 'healthcare' | 'education' | 'everyday';

export const TRACKS: readonly Track[] = ['small-business', 'civic', 'healthcare', 'education', 'everyday'];

/** Text in each language a skill supports. English is required as the fallback. */
export type Localised = { en: string; ta?: string; hi?: string; ta_mix?: string; hi_mix?: string };

export type FieldType = 'person' | 'money' | 'quantity' | 'number' | 'choice' | 'date' | 'phone' | 'text';

export interface ChoiceOption {
  value: string;
  label: Localised;
  /** Spoken cue words in any script. Matched as whole words or word prefixes. */
  words: string[];
  /** A question rather than a record ("how much does he owe?"): answered, never saved. */
  query?: boolean;
}

export interface FieldSpec {
  key: string;
  type: FieldType;
  label: Localised;
  required: boolean;
  /** Question asked when a required field is missing. */
  ask?: Localised;
  options?: ChoiceOption[];
  default?: string | number;
  /** Skip this field (not required, not asked) when another field has this value. */
  skipIf?: Record<string, string>;
  /**
   * For text: 'sentence' keeps everything said; 'remainder' keeps what no other field used.
   * 'computed': never heard; worked out by `rule` once the heard fields are all present.
   */
  from?: 'sentence' | 'remainder' | 'computed';
  /** For computed fields: a code-reviewed rule and its output, e.g. "gst.total" (see gst.ts). */
  rule?: string;
  /** For number and quantity: the unit words that mark this number. */
  units?: string[];
  min?: number;
  max?: number;
  /** Words that are also spoken labels for this field ("name", "phone", "peyar"). */
  aliases?: string[];
}

export interface SkillMeta {
  id: string;
  name: string;
  pack: string;
  track: Track;
  version: string;
  author: string;
  description: string;
  languages: Lang[];
  triggers: { phrases: string[]; strong: string[]; urls: string[] };
  connectors: string[];
  permissions: string[];
  /** 'confirm' = spoken read-back and yes before any action. 'seal' = confirm, then sign into a hash chain. */
  proof: 'confirm' | 'seal';
  /** 'fields' = the generic extractor. 'kural' = Kural Saatchi's wage parser. 'page' = fields come from the open form. */
  engine: 'fields' | 'kural' | 'page';
  /** Built-in skills ship with the app; others are installed from the store. */
  builtin: boolean;
}

export interface SkillExample {
  say: string;
  lang?: Lang;
  expect: Record<string, string | number | null>;
}

export interface Skill {
  meta: SkillMeta;
  fields: FieldSpec[];
  /** Read-back templates. "{key}" fills a value; "[...]" is dropped when a value inside it is empty. */
  readback: Partial<Record<string, string>>;
  examples: SkillExample[];
  /** The Markdown prose: rules and vocabulary notes for the people who maintain the skill. */
  notes: string;
}

export type Value = string | number;

export interface Extraction {
  values: Record<string, Value>;
  /** How each value was found, shown in the trace so a reviewer can see why. */
  sources: Record<string, string>;
  missing: FieldSpec[];
}

/** The user's standing instructions. Always loaded; small on purpose. */
export interface Profile {
  name: string;
  place: string;
  business: string;
  readbackLang: Lang;
  /** 'respect' = neenga / aap. 'friendly' = nee / tum. */
  honorific: 'respect' | 'friendly';
  /** Mixed Tamil-English or Hindi-English read-back, the way people speak. */
  codeMix: boolean;
  /** 'short' drops optional parts of the read-back. */
  length: 'short' | 'full';
  /** Names this user often says, to spell them consistently. */
  names: string[];
  /** The shop's GSTIN, printed on GST invoices when it passes its check character. */
  gstin?: string;
}

export interface ConnectorMeta {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  status: 'built' | 'coming';
  /** 'built-in' is part of Flow and always on; 'app' is connected by the user on the Connectors page. */
  kind: 'built-in' | 'app';
  /** Who makes the product on the other end ("Meta", "Google", "NPCI"), or "Flow" for built-ins. */
  by: string;
  /** What the user must give to connect: a UPI ID, or the web-app URL of their own sheet. */
  setup?: 'upi' | 'sheet';
  /** On by default on a new phone (needs no account and sends nothing by itself). */
  defaultOn?: boolean;
}

export interface ChannelMeta {
  id: string;
  name: string;
  description: string;
  status: 'built' | 'coming';
}

export interface TraceStep {
  layer: 'channel' | 'instructions' | 'skill' | 'connector' | 'proof';
  title: string;
  detail: string;
}
