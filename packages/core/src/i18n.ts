// Spoken replies and screen labels. Replies are in everyday spoken Tamil / Hindi.
// Screen labels show the chosen language with English underneath, so a labour
// officer or a judge can read the same screen.

import type { Lang, Warning } from './types.ts';

/** Rupees as people write them: 11,800 and 1,20,000. Spoken replies read the same. */
const n = (v: number | string) => (typeof v === 'number' ? v.toLocaleString('en-IN') : v);

type Parts = { overtime_hours?: number; advance?: number };

export interface Pack {
  speechLang: string;
  name: string;
  day: Record<number, string>;
  confirmJob: (j: { maistry: string | null; site: string | null; rate: number | null }) => string;
  savedJob: string;
  maistrySaved: string;
  /** A second phone signed the terms, or refused to. */
  signAgreed: string;
  cannotSeal: string;
  signRefused: string;
  maistryDiffers: string;
  maistryUnheard: string;
  entryParts: (e: Parts, dayText: string, today?: boolean) => string;
  confirmEntry: (text: string) => string;
  confirmPayment: (maistry: string, amount: number) => string;
  savedEntry: (maistry: string, due: number) => string;
  balance: (t: { days: number; earned: number; received: number; due: number }) => string;
  didYouMean: (maistry: string) => string;
  statement: string;
  undoConfirm: (description: string) => string;
  undone: string;
  notHeard: string;
  notUnderstood: string;
  repeat: string;
  isRight: string;
  useButtons: string;
  askDay: string;
  askToday: string;
  noJob: string;
  micDenied: string;
  check: string;
  warn: Partial<Record<Warning, string>>;
  examples: string[];
}

export const I18N: Record<Lang, Pack> = {
  ta: {
    speechLang: 'ta-IN',
    name: 'குரல் சாட்சி',
    day: { 1: 'ஃபுல் டே', 0.5: 'அரை நாள்', 0: 'வேலை இல்லை' },
    confirmJob: (j) => `மேஸ்திரி ${j.maistry || '?'}${j.site ? `, ${j.site} சைட்` : ''}, ஒரு நாளைக்கு ${j.rate == null ? '?' : n(j.rate)} ரூபாய். சரியா?`,
    savedJob: 'சேமிச்சாச்சு. இப்போ மேஸ்திரிகிட்ட போனை குடுங்க. அவர் சம்பளத்தை சொல்லி உறுதி செய்யட்டும்.',
    maistrySaved: 'மேஸ்திரி குரல் சேமிச்சாச்சு.',
    cannotSeal: 'இந்த போன்ல இப்போ சீல் போட முடியல. எதுவும் மாறல.',
    signAgreed: 'இன்னொரு போன்ல ஒப்புக்கொண்டு கையெழுத்து போட்டாச்சு.',
    signRefused: 'இன்னொரு போன்ல ஒப்புக்கலைன்னு பதிவாச்சு.',
    maistryDiffers: 'குரல் சேமிச்சாச்சு. ஆனா சொன்ன தொகை வேற. மறுபடி சரிபாருங்க.',
    maistryUnheard: 'குரல் சேமிச்சாச்சு. தொகை சரியா கேக்கல.',
    entryParts: (e, dayText, today = true) => [
      dayText ? (today ? `இன்னைக்கு ${dayText}` : dayText) : '',
      e.overtime_hours ? `${e.overtime_hours} மணி நேரம் ஓவர்டைம்` : '',
      e.advance ? `${n(e.advance)} ரூபாய் அட்வான்ஸ்` : '',
    ].filter(Boolean).join(', '),
    confirmEntry: (text) => `${text}. சரியா?`,
    confirmPayment: (m, amt) => `${m} கிட்ட இருந்து ${n(amt)} ரூபாய் வாங்கினீங்க. சரியா?`,
    savedEntry: (m, due) => `சேமிச்சாச்சு. ${m} உங்களுக்கு ${n(due)} ரூபாய் தரணும்.`,
    balance: (t) => `${t.days} நாள், ${n(t.earned)} சம்பாதிச்சது, ${n(t.received)} வாங்கினது, ${n(t.due)} ரூபாய் பாக்கி.`,
    didYouMean: (m) => `${m} தானே? அவர் கணக்கு:`,
    statement: 'உங்க கணக்கு திரையில இருக்கு.',
    undoConfirm: (d) => `கடைசி பதிவு: ${d}. இதை நீக்கவா?`,
    undone: 'நீக்கியாச்சு. பழைய பதிவு சாட்சிக்காக வெச்சிருக்கோம்.',
    notHeard: 'சரியா கேக்கலை. போனை வாய் பக்கத்துல வெச்சு திரும்ப சொல்லுங்க.',
    notUnderstood: 'புரியலை. திரும்ப சொல்லுங்க.',
    repeat: 'சரி, திரும்ப சொல்லுங்க.',
    isRight: 'சரியா? ஆமா, இல்லன்னு சொல்லுங்க.',
    useButtons: 'பரவாயில்லை. கீழே இருக்கிற பட்டனை தொடுங்க.',
    askDay: 'ஃபுல் டேயா, அரை நாளா?',
    askToday: 'இன்னைக்கு வேலை பாத்தீங்களா? ஃபுல் டேயா, அரை நாளா? ஓவர்டைம் இருந்துச்சா? அட்வான்ஸ் வாங்கினீங்களா?',
    noJob: 'முதல்ல புது வேலையை சொல்லுங்க. உதாரணம்: புது வேலை, மேஸ்திரி முருகன், ஒரு நாளைக்கு 800 ரூபாய்.',
    micDenied: 'மைக் அனுமதி இல்லை. மைக்கை அனுமதிங்க, இல்ல கீழே டைப் செய்யுங்க.',
    check: 'கவனிங்க: ',
    warn: {
      rate_unusual: 'இந்த சம்பளம் வழக்கத்துக்கு மாறா இருக்கு.',
      rate_missing: 'ஒரு நாள் சம்பளம் கேக்கலை.',
      overtime_high: 'ஓவர்டைம் ஆறு மணி நேரத்துக்கு மேல இருக்கு.',
      advance_exceeds_due: 'அட்வான்ஸ் பாக்கியை விட அதிகமா இருக்கு.',
    },
    examples: ['புது வேலை, மேஸ்திரி முருகன், அவிநாசி ரோடு சைட், ஒரு நாளைக்கு 800', 'இன்னைக்கு ஃபுல் டே, ரெண்டு மணி நேரம் ஓவர்டைம், 200 அட்வான்ஸ்', 'முருகன் எவ்வளவு பாக்கி?', 'என் கணக்கு குடு'],
  },
  hi: {
    speechLang: 'hi-IN',
    name: 'कुरल साक्षी',
    day: { 1: 'पूरा दिन', 0.5: 'आधा दिन', 0: 'काम नहीं' },
    confirmJob: (j) => `ठेकेदार ${j.maistry || '?'}${j.site ? `, ${j.site} साइट` : ''}, रोज ${j.rate == null ? '?' : n(j.rate)} रुपये। सही है?`,
    savedJob: 'सेव हो गया। अब फ़ोन ठेकेदार को दीजिए। वो मज़दूरी बोलकर पक्का करें।',
    maistrySaved: 'ठेकेदार की आवाज़ सेव हो गई।',
    cannotSeal: 'इस फ़ोन पर अभी सील नहीं लग सकती। कुछ नहीं बदला।',
    signAgreed: 'दूसरे फ़ोन पर सहमति के साथ साइन हो गया।',
    signRefused: 'दूसरे फ़ोन पर इनकार दर्ज हो गया।',
    maistryDiffers: 'आवाज़ सेव हो गई। पर बताई गई रकम अलग है। दोबारा जाँचें।',
    maistryUnheard: 'आवाज़ सेव हो गई। रकम साफ़ सुनाई नहीं दी।',
    entryParts: (e, dayText, today = true) => [
      dayText ? (today ? `आज ${dayText}` : dayText) : '',
      e.overtime_hours ? `${e.overtime_hours} घंटे ओवरटाइम` : '',
      e.advance ? `${n(e.advance)} रुपये एडवांस` : '',
    ].filter(Boolean).join(', '),
    confirmEntry: (text) => `${text}। सही है?`,
    confirmPayment: (m, amt) => `${m} से ${n(amt)} रुपये मिले। सही है?`,
    savedEntry: (m, due) => `सेव हो गया। ${m} पर आपके ${n(due)} रुपये बाकी हैं।`,
    balance: (t) => `${t.days} दिन, ${n(t.earned)} कमाए, ${n(t.received)} मिले, ${n(t.due)} रुपये बाकी।`,
    didYouMean: (m) => `${m}? उनका हिसाब यह है।`,
    statement: 'आपका हिसाब स्क्रीन पर है।',
    undoConfirm: (d) => `आखिरी एंट्री: ${d}। हटा दें?`,
    undone: 'हटा दिया। पुरानी एंट्री सबूत के लिए रखी है।',
    notHeard: 'आवाज़ साफ़ नहीं आई। फ़ोन मुँह के पास रखकर फिर से बोलिए।',
    notUnderstood: 'समझ नहीं आया। फिर से बोलिए।',
    repeat: 'ठीक है, फिर से बोलिए।',
    isRight: 'सही है? हाँ या नहीं बोलिए।',
    useButtons: 'कोई बात नहीं। नीचे बटन दबाइए।',
    askDay: 'पूरा दिन या आधा दिन?',
    askToday: 'आज काम किया? पूरा दिन या आधा दिन? ओवरटाइम था? एडवांस लिया?',
    noJob: 'पहले नया काम बताइए। जैसे: नया काम, ठेकेदार मुरुगन, रोज 800 रुपये।',
    micDenied: 'माइक की अनुमति नहीं है। माइक चालू कीजिए या नीचे टाइप कीजिए।',
    check: 'ध्यान दीजिए: ',
    warn: {
      rate_unusual: 'यह मज़दूरी आम से अलग है।',
      rate_missing: 'रोज की मज़दूरी सुनाई नहीं दी।',
      overtime_high: 'ओवरटाइम छह घंटे से ज़्यादा है।',
      advance_exceeds_due: 'एडवांस बाकी रकम से ज़्यादा है।',
    },
    examples: ['नया काम, ठेकेदार मुरुगन, अविनाशी रोड साइट, रोज 800 रुपये', 'आज पूरा दिन, दो घंटे ओवरटाइम, 200 एडवांस लिया', 'मुरुगन पर कितना बाकी है?', 'मेरा हिसाब दो'],
  },
  en: {
    speechLang: 'en-IN',
    name: 'Kural Saatchi',
    day: { 1: 'full day', 0.5: 'half day', 0: 'no work' },
    confirmJob: (j) => `Contractor ${j.maistry || '?'}${j.site ? `, ${j.site}` : ''}, ${j.rate == null ? '?' : n(j.rate)} rupees per day. Is that right?`,
    savedJob: 'Saved. Please give the phone to the contractor so they can confirm the rate in their own voice.',
    maistrySaved: 'The contractor’s voice was saved.',
    signAgreed: 'The other device signed these terms.',
    cannotSeal: 'This phone cannot create a device signature right now. Nothing was changed.',
    signRefused: 'The other device recorded a refusal.',
    maistryDiffers: 'The voice was saved, but the amount said was different. Please check again.',
    maistryUnheard: 'The voice was saved, but the amount could not be heard clearly.',
    entryParts: (e, dayText, today = true) => [
      dayText ? (today ? `today ${dayText}` : dayText) : '',
      e.overtime_hours ? `${e.overtime_hours} hours overtime` : '',
      e.advance ? `${n(e.advance)} rupees advance` : '',
    ].filter(Boolean).join(', '),
    confirmEntry: (text) => `${text}. Is that right?`,
    confirmPayment: (m, amount) => `You received ${n(amount)} rupees from ${m}. Is that right?`,
    savedEntry: (m, due) => `Saved. ${m} owes you ${n(due)} rupees.`,
    balance: (t) => `${t.days} days, ${n(t.earned)} earned, ${n(t.received)} received, ${n(t.due)} rupees still due.`,
    didYouMean: (m) => `You mean ${m}? Their account is:`,
    statement: 'Your statement is on the screen.',
    undoConfirm: (description) => `Last entry: ${description}. Remove it?`,
    undone: 'Removed. The previous entry is kept as part of the record.',
    notHeard: 'I could not hear clearly. Hold the phone closer and try again.',
    notUnderstood: 'I could not understand that. Please say it again.',
    repeat: 'Okay, please say it again.',
    isRight: 'Is that right? Say yes or no.',
    useButtons: 'I could not understand. Use the buttons below.',
    askDay: 'Was it a full day or a half day?',
    askToday: 'Did you work today? Full day or half day? Any overtime? Did you take an advance?',
    noJob: 'First tell me about the new job. For example: new job, contractor Murugan, Avinashi Road site, 800 rupees per day.',
    micDenied: 'Microphone permission is off. Allow the microphone or type below.',
    check: 'Please check: ',
    warn: {
      rate_unusual: 'This wage is unusual. Please check it.',
      rate_missing: 'I did not hear a daily wage.',
      overtime_high: 'This is more than six hours of overtime.',
      advance_exceeds_due: 'The advance is greater than the amount currently due.',
    },
    examples: [
      'New job, contractor Murugan, Avinashi Road site, 800 rupees per day',
      'Full day today, two hours overtime, 200 advance taken',
      'How much does Murugan still owe me?',
      'Show my statement',
    ],
  },
};

// Bilingual screen labels: [Tamil, Hindi, English]
const labels = {
  tap: ['பேச தொடுங்க', 'बोलने के लिए दबाएँ', 'Tap to speak'],
  listening: ['கேக்குது… பேசுங்க', 'सुन रहा है… बोलिए', 'Listening…'],
  thinking: ['புரிஞ்சுக்குது…', 'समझ रहा है…', 'Understanding…'],
  days: ['நாள்', 'दिन', 'Days'],
  earned: ['சம்பாதிச்சது', 'कमाए', 'Earned'],
  received: ['வாங்கினது', 'मिले', 'Received'],
  due: ['பாக்கி', 'बाकी', 'Due'],
  yes: ['ஆமா', 'हाँ', 'Yes'],
  no: ['இல்ல', 'नहीं', 'No'],
  recent: ['சமீபத்திய பதிவுகள்', 'हाल की एंट्री', 'Recent entries'],
  statement: ['கணக்கு', 'हिसाब', 'Statement'],
  demo: ['டெமோ', 'डेमो', 'Load demo'],
  demoStart: ['உதாரணம் பாருங்க', 'उदाहरण देखें', 'See a 19-day example'],
  reset: ['அழி', 'मिटाएँ', 'Reset'],
  typeInstead: ['டைப் செய்ய', 'टाइप करें', 'Type instead'],
  send: ['அனுப்பு', 'भेजें', 'Send'],
  fullDay: ['ஃபுல் டே', 'पूरा दिन', 'Full day'],
  halfDay: ['அரை நாள்', 'आधा दिन', 'Half day'],
  noWork: ['வேலை இல்லை', 'काम नहीं', 'No work'],
  overtime: ['ஓவர்டைம் (மணி)', 'ओवरटाइम (घंटे)', 'Overtime (hours)'],
  advance: ['அட்வான்ஸ் ₹', 'एडवांस ₹', 'Advance ₹'],
  save: ['சேமி', 'सेव करें', 'Save'],
  maistryConfirm: ['மேஸ்திரி உறுதி', 'ठेकेदार की पुष्टि', 'Maistry confirmation'],
  recordMaistry: ['மேஸ்திரி பேச தொடுங்க', 'ठेकेदार बोलें', 'Maistry speaks'],
  skip: ['பிறகு', 'बाद में', 'Skip'],
  bindPhone: ['மேஸ்திரி நம்பர் சேர்க்க', 'ठेकेदार का नंबर जोड़ें', 'Add the maistry’s number'],
  maistryNumber: ['மேஸ்திரி ஃபோன் நம்பர்', 'ठेकेदार का फ़ोन नंबर', 'Maistry’s phone number'],
  sendCode: ['கோடு அனுப்பு', 'कोड भेजें', 'Send code'],
  enterCode: ['வந்த 6 இலக்க கோடு', 'आया हुआ 6 अंकों का कोड', 'The 6-digit code'],
  checkCode: ['சரிபார்', 'जाँचें', 'Check'],
  codeOnScreen: [
    'SMS அனுப்ப முடியல. டெமோ கோடு:',
    'SMS नहीं भेजा जा सका। डेमो कोड:',
    'No SMS gateway configured. Demo code:',
  ],
  codeSent: ['கோடு அனுப்பிட்டோம்', 'कोड भेज दिया', 'Code sent'],
  phoneBound: ['நம்பர் உறுதி ✓', 'नंबर पक्का ✓', 'Number confirmed ✓'],
  confirmed: ['உறுதி ✓', 'पक्का ✓', 'Confirmed ✓'],
  notConfirmed: ['உறுதி இல்லை', 'पक्का नहीं', 'Not confirmed'],
  perDay: ['/நாள்', '/दिन', '/day'],
  noJobYet: ['இன்னும் வேலை இல்லை. "புது வேலை…" என்று சொல்லுங்க', 'अभी कोई काम नहीं। "नया काम…" बोलिए', 'No job yet. Say "New work…"'],
  todayPrompt: ['இன்னைக்கு பதிவு இல்லை', 'आज की एंट्री नहीं हुई', 'No entry for today'],
  answer: ['பதில் சொல்லுங்க', 'जवाब दीजिए', 'Answer'],
  back: ['பின்னே', 'वापस', 'Back'],
  print: ['பிரிண்ட் / PDF', 'प्रिंट / PDF', 'Print / PDF'],
  date: ['தேதி', 'तारीख', 'Date'],
  work: ['வேலை', 'काम', 'Work'],
  ot: ['ஓவர்டைம்', 'ओवरटाइम', 'Overtime'],
  adv: ['அட்வான்ஸ்', 'एडवांस', 'Advance / paid'],
  wage: ['சம்பளம்', 'मज़दूरी', 'Wage'],
  running: ['பாக்கி வரை', 'बाकी तक', 'Running due'],
  voice: ['குரல்', 'आवाज़', 'Voice'],
  noRec: ['பதிவு இல்லை', 'रिकॉर्डिंग नहीं', 'No recording'],
  toCheck: ['சரிபார்க்க', 'जाँचें', 'To check'],
  replaced: ['நீக்கப்பட்டது', 'हटाया', 'Replaced'],
  examples: ['இப்படி சொல்லலாம்', 'ऐसे बोल सकते हैं', 'Try saying'],
  noSpeech: ['இந்த பிரவுசரில் குரல் இல்லை. Chrome பயன்படுத்துங்க அல்லது டைப் செய்யுங்க.', 'इस ब्राउज़र में आवाज़ नहीं है। Chrome इस्तेमाल करें या टाइप करें।', 'Voice input needs Chrome. You can type instead.'],
  aiOff: ['AI key இல்லை · உள்ளமைந்த பார்சர்', 'AI key नहीं · बिल्ट-इन पार्सर', 'AI key not set · built-in parser'],
  aiOn: ['AI உதவி ஆன்', 'AI मदद चालू', 'AI fallback on'],
  resetAsk: ['எல்லா பதிவுகளையும் அழிக்கவா?', 'सारी एंट्री मिटाएँ?', 'Delete everything on this phone?'],
  resetInfo: ['வேலை, பதிவுகள், குரல் பதிவுகள் அழியும்', 'काम, एंट्री और आवाज़ें मिट जाएँगी', 'Jobs, entries and recordings will be removed.'],
  keep: ['வேண்டாம்', 'रहने दें', 'Keep them'],
  site: ['சைட்', 'साइट', 'Site'],
} satisfies Record<string, [string, string, string]>;

export type LabelKey = keyof typeof labels;
export const LABELS: Record<LabelKey, [string, string, string]> = labels;
