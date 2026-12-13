---
id: symptom-intake
name: Symptom intake
pack: Health (coming)
track: healthcare
version: 0.3.0
author: Kural Saatchi
description: The patient describes the problem in their own language; the doctor gets a short English intake card.
languages: [ta, hi, en]
triggers:
  phrases: [fever, cough, pain, vomiting, kaichal, kaaichal, jwaram, irumal, vali, bukhar, khansi, dard, saans, doctor, hospital, patient, காய்ச்சல், இருமல், வலி, बुखार, खांसी, दर्द]
  urls: []
connectors: [google-sheets, csv-export]
permissions: [Keeps the intake card on this device only]
proof: confirm
engine: fields
---

# Symptom intake

The hackathon's Healthcare example, "symptom intake in regional languages". The patient
speaks; the card is read back to them in their language and shown to the doctor in English.

This skill records what the patient says. It never suggests a diagnosis or a medicine,
and nothing is sent anywhere.

```yaml fields
- key: complaint
  type: choice
  required: true
  label: {en: Main problem, ta: முக்கிய பிரச்சினை, hi: मुख्य तकलीफ़}
  ask: {en: "What is troubling you most?", ta: "முக்கியமாக என்ன தொந்தரவு?", hi: "सबसे ज़्यादा क्या तकलीफ़ है?"}
  options:
    - value: fever
      label: {en: fever, ta: காய்ச்சல், hi: बुखार}
      words: [fever, kaichal, kaaichal, jwaram, bukhar, காய்ச்சல், बुखार]
    - value: cough
      label: {en: cough, ta: இருமல், hi: खांसी}
      words: [cough, irumal, khansi, khasi, இருமல், खांसी]
    - value: stomach
      label: {en: stomach upset, ta: வயிற்றுக் கோளாறு, hi: पेट की तकलीफ़}
      words: [stomach, vomiting, "loose motion", vayiru, vayitru, vaanthi, pet, ulti, dast, வயிறு, வாந்தி, पेट, उल्टी, दस्त]
    - value: breathing
      label: {en: breathing trouble, ta: மூச்சுத் திணறல், hi: सांस की तकलीफ़}
      words: [breath, breathing, moochu, saans, மூச்சு, सांस]
    - value: pain
      label: {en: pain, ta: வலி, hi: दर्द}
      words: [pain, vali, dard, வலி, दर्द]
- key: since_days
  type: number
  units: [days, day, naal, naala, naalaa, naalaa, din, நாளா, நாள், दिन]
  label: {en: Since (days), ta: எத்தனை நாளாக, hi: कितने दिन से}
- key: age
  type: number
  units: [years, year, age, vayasu, vayathu, saal, வயது, வயசு, साल, उम्र]
  min: 0
  max: 120
  label: {en: Age, ta: வயது, hi: उम्र}
- key: notes
  type: text
  from: sentence
  label: {en: In the patient's words, ta: நோயாளியின் வார்த்தைகளில், hi: मरीज़ के शब्दों में}
```

```yaml readback
en: "{complaint}[ for {since_days} days][, age {age}]."
ta: "{complaint}[, {since_days} நாளாக][, வயது {age}]."
ta_mix: "{complaint}[, {since_days} naala][, age {age}]."
hi: "{complaint}[, {since_days} दिन से][, उम्र {age}]।"
hi_mix: "{complaint}[, {since_days} din se][, umar {age}]."
```

```yaml examples
- say: "Moonu naala kaichal, age 62"
  expect: {complaint: fever, since_days: 3, age: 62}
- say: "2 din se pet mein dard aur ulti"
  lang: hi
  expect: {complaint: stomach, since_days: 2}
```
