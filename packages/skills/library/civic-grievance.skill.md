---
id: civic-grievance
name: Ward complaint
pack: Civic (coming)
track: civic
version: 0.3.0
author: Kural Saatchi
description: Report a water, road, garbage, streetlight or drainage problem in one sentence; it fills the complaint form.
languages: [ta, hi, en]
triggers:
  phrases: [complaint, grievance, pugaar, pugar, shikayat, problem, leak, pothole, kuppai, kachra, streetlight, saakkadai, naali, "no water", thanni, புகார், குப்பை, சாக்கடை, शिकायत, कचरा, नाली]
  urls: ["*/grievance*", "*/complaint*", "*pgportal*"]
connectors: [fill-form, google-sheets, csv-export]
permissions: [Fills fields on the complaint page you are on, only after you say yes]
proof: confirm
engine: fields
---

# Ward complaint

The hackathon's Civic example, "voice-based grievance filing", as a skill: the citizen
speaks the way they would to a ward councillor; the skill turns it into the fields a
complaint form asks for and fills them after a read-back.

It never submits a government form by itself. The citizen presses submit.

```yaml fields
- key: category
  type: choice
  required: true
  label: {en: Problem, ta: பிரச்சினை, hi: समस्या}
  ask: {en: "Is it water, road, garbage, streetlight or drainage?", ta: "தண்ணீரா, சாலையா, குப்பையா, விளக்கா, சாக்கடையா?", hi: "पानी, सड़क, कचरा, बत्ती या नाली?"}
  options:
    - value: water
      label: {en: water supply, ta: குடிநீர், hi: पानी}
      words: [water, thanni, tanni, paani, pani, pipe, leak, தண்ணீர், தண்ணி, குழாய், पानी]
    - value: road
      label: {en: road, ta: சாலை, hi: सड़क}
      words: [road, pothole, potholes, saalai, rasta, sadak, சாலை, ரோடு, குழி, सड़क, गड्ढा]
    - value: garbage
      label: {en: garbage, ta: குப்பை, hi: कचरा}
      words: [garbage, trash, kuppai, kachra, waste, குப்பை, कचरा]
    - value: streetlight
      label: {en: streetlight, ta: தெருவிளக்கு, hi: स्ट्रीट लाइट}
      words: [streetlight, "street light", light, vilakku, batti, விளக்கு, बत्ती]
    - value: drainage
      label: {en: drainage, ta: சாக்கடை, hi: नाली}
      words: [drainage, drain, sewage, saakkadai, naali, gutter, சாக்கடை, नाली]
- key: ward
  type: number
  units: [ward, வார்டு, वार्ड]
  label: {en: Ward, ta: வார்டு, hi: वार्ड}
- key: since_days
  type: number
  units: [days, day, naal, naala, naalaa, din, நாளா, நாள், दिन]
  label: {en: For how many days, ta: எத்தனை நாளாக, hi: कितने दिनों से}
- key: phone
  type: phone
  label: {en: Mobile, ta: கைபேசி, hi: मोबाइल}
- key: description
  type: text
  from: sentence
  required: true
  label: {en: What is wrong, ta: விவரம், hi: विवरण}
```

```yaml readback
en: "Complaint about {category}[ in ward {ward}][, for {since_days} days][, call {phone}]."
ta: "{category} பற்றிய புகார்[, வார்டு {ward}][, {since_days} நாளாக][, அழைக்க {phone}]."
ta_mix: "{category} complaint[, ward {ward}][, {since_days} naala][, phone {phone}]."
hi: "{category} की शिकायत[, वार्ड {ward}][, {since_days} दिनों से][, फ़ोन {phone}]।"
hi_mix: "{category} ki shikayat[, ward {ward}][, {since_days} din se][, phone {phone}]."
```

```yaml examples
- say: "No water in ward 12 for 3 days, pipe leaking near the temple"
  expect: {category: water, ward: 12, since_days: 3}
- say: "Kuppai eduthu 5 naala aagudhu, ward 7, my number 98412 34567"
  expect: {category: garbage, ward: 7, since_days: 5, phone: "9841234567"}
```
