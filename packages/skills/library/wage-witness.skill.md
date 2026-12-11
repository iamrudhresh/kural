---
id: wage-witness
name: Wage witness (Kural Saatchi)
pack: Flow for Small Business
track: small-business
version: 2.0.0
author: Kural Saatchi
description: A daily-wage worker's day, advance and overtime, sealed as evidence the maistry cannot rewrite.
languages: [ta, hi, en]
triggers:
  phrases: [maistry, mestri, maestri, kooli, coolie, "full day", "half day", "muzhu naal", "arai naal", "poora din", "aadha din", advance, overtime, OT, mazdoori, dihadi, velai, மேஸ்திரி, கூலி, "முழு நாள்", "அரை நாள்", அட்வான்ஸ், मज़दूरी, ठेकेदार, "पूरा दिन", "आधा दिन"]
  strong: [maistry, mestri, kooli, "full day", "half day", "arai naal", "muzhu naal", "poora din", "aadha din", மேஸ்திரி, "அரை நாள்", "முழு நாள்", मज़दूरी]
  urls: []
connectors: [seal]
permissions: [Creates a signing key on this phone that cannot be exported, Time-stamps the record with a public time-stamp authority]
proof: seal
engine: kural
---

# Wage witness

The first Flow skill, and the hardest: Kural Saatchi. The sentence is understood by
Kural Saatchi's own rule-based wage parser (Tamil, Hindi and English mixed), then handed to
the Kural Saatchi record, which reads it back, saves on yes, signs it on the worker's phone
with a key that cannot be copied, chains it, and time-stamps it.

It is the only skill whose output is evidence. Everything said about the seal in the
Kural Saatchi README holds here: verifiable, not verified; a phone binding is not identity.

```yaml fields
- key: day
  type: choice
  required: true
  label: {en: Work, ta: வேலை, hi: काम}
  ask: {en: "Full day, half day, or no work today?", ta: "இன்று முழு நாளா, அரை நாளா, வேலை இல்லையா?", hi: "आज पूरा दिन, आधा दिन, या काम नहीं?", ta_mix: "Innaiku full day-aa, half day-aa?", hi_mix: "Aaj poora din ya aadha din?"}
  options:
    - value: full
      label: {en: full day, ta: முழு நாள், hi: पूरा दिन, ta_mix: full day, hi_mix: poora din}
      words: []
    - value: half
      label: {en: half day, ta: அரை நாள், hi: आधा दिन, ta_mix: half day, hi_mix: aadha din}
      words: []
    - value: none
      label: {en: no work, ta: வேலை இல்லை, hi: काम नहीं, ta_mix: velai illa, hi_mix: kaam nahi}
      words: []
- key: advance
  type: money
  label: {en: Advance, ta: முன்பணம், hi: एडवांस}
- key: overtime
  type: number
  label: {en: Overtime hours, ta: ஓவர்டைம் மணி, hi: ओवरटाइम घंटे}
- key: maistry
  type: person
  label: {en: Maistry, ta: மேஸ்திரி, hi: ठेकेदार}
- key: rate
  type: money
  label: {en: Daily rate, ta: தினக்கூலி, hi: रोज़ की मज़दूरी}
```

```yaml readback
en: "[New job with {maistry}. ][Rate {rate} a day. ][Today: {day}][, advance {advance}][, overtime {overtime} hours]."
ta: "[{maistry} மேஸ்திரியிடம் புது வேலை. ][தினக்கூலி {rate}. ][இன்று: {day}][, முன்பணம் {advance}][, ஓவர்டைம் {overtime} மணி]."
ta_mix: "[{maistry} maistry kitta pudhu velai. ][Rate {rate}. ][Innaiku {day}][, advance {advance}][, OT {overtime} hours]."
hi: "[{maistry} के साथ नया काम। ][रोज़ {rate}। ][आज: {day}][, एडवांस {advance}][, ओवरटाइम {overtime} घंटे]।"
hi_mix: "[{maistry} ke saath naya kaam. ][Rate {rate}. ][Aaj {day}][, advance {advance}][, OT {overtime} ghante]."
```

```yaml examples
- say: "full day, 200 advance"
  expect: {day: full, advance: 200}
- say: "இன்னைக்கு அரை நாள்"
  lang: ta
  expect: {day: half}
- say: "aaj poora din kaam kiya, 2 ghante overtime"
  lang: hi
  expect: {day: full, overtime: 2}
```
