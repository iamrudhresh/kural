---
id: khata
name: Khata
pack: Shop extras (optional)
track: small-business
version: 1.0.0
author: Kural Saatchi
description: Write credit and repayments into the shop's khata by voice, and ask who owes what.
languages: [ta, hi, en]
triggers:
  phrases: [khata, kadan, kadana, udhaar, udhar, credit, owe, owes, baaki, baki, paid, took, vaangitan, vaanginaan, vaangina, kuduthan, kuduthaan, koduthaan, koduthaanga, vaanginaanga, eduthaan, eduthaanga, tharuvaan, tharuvaanga, pays, dega, degi, kitna, evlo, "le gaya", liya, diya, chukaya, கடன், பாக்கி, வாங்கினான், வாங்கினார், கொடுத்தான், கொடுத்தார், எவ்வளவு, उधार, बाकी, लिया, दिया, कितना]
  strong: [khata, owe, owes, baaki, baki, kitna, evlo, "how much", பாக்கி, बाकी]
  urls: []
connectors: [ledger, whatsapp-share, upi, google-calendar, google-sheets, csv-export]
permissions: [Saves the khata on this phone only, Opens WhatsApp with a reminder you have heard]
proof: confirm
engine: fields
---

# Khata

The kirana's credit book. The shopkeeper says one sentence while serving: who, how much,
took or paid, and optionally what and by when. It is read back before it is written.
A question ("how much does Murugan owe?") is answered from the book and writes nothing.

Rules for maintainers:
- The amount comes only from the rule-based extractor. No model may set or change it.
- Entries are appended, never edited. A mistake is corrected by a new line.
- Names are matched by sound against names already in the book, so "Murukan" is "Murugan".

```yaml fields
- key: customer
  type: person
  label: {en: Customer, ta: வாடிக்கையாளர், hi: ग्राहक}
  required: true
  ask: {en: "Whose khata is this?", ta: "யாருடைய கணக்கு?", hi: "किसका खाता है?", ta_mix: "Yaaroda kanakku?", hi_mix: "Kiska khata hai?"}
- key: kind
  type: choice
  label: {en: Entry, ta: பதிவு, hi: एंट्री}
  default: credit
  options:
    - value: balance
      query: true
      label: {en: asked the balance, ta: பாக்கி கேட்டார், hi: बाकी पूछा}
      words: [owe, owes, balance, baaki, baki, pending, evlo, evvalavu, "how much", kitna, kitne, பாக்கி, எவ்வளவு, बाकी, कितना]
    - value: payment
      label: {en: paid back, ta: திருப்பிக் கொடுத்தார், hi: वापस दिए, ta_mix: "thirumba kuduthaar", hi_mix: "wapas diye"}
      words: [paid, pays back, gave, returned, repaid, kuduthan, kuduthaan, kuduthaar, koduthan, koduthaan, koduthaar, katti, kattinaan, jama, "de diya", diya, diye, chukaya, lautaya, கொடுத்தான், கொடுத்தார், கொடுத்தா, கட்டினார், கட்டினான், दिया, दिए, चुकाया, जमा]
    - value: credit
      label: {en: took on credit, ta: கடனாக வாங்கினார், hi: उधार लिए, ta_mix: "credit-la vaanginaar", hi_mix: "udhaar liye"}
      words: [took, taken, credit, kadan, kadana, udhaar, udhar, udhari, vaangitan, vaanginaan, vaanginaar, vaangina, vaangi, vangi, "le gaya", "le gayi", liya, li, liye, கடன், வாங்கினான், வாங்கினார், வாங்கின, उधार, लिया, ले]
- key: amount
  type: money
  label: {en: Amount, ta: தொகை, hi: रकम}
  required: true
  min: 1
  max: 1000000
  skip_if: {kind: balance}
  ask: {en: "How much?", ta: "எவ்வளவு ரூபாய்?", hi: "कितने रुपये?", ta_mix: "Evlo rupees?", hi_mix: "Kitne rupaye?"}
- key: items
  type: text
  from: remainder
  label: {en: Items, ta: பொருட்கள், hi: सामान}
  skip_if: {kind: balance}
- key: due
  type: date
  label: {en: Pays by, ta: தரும் நாள், hi: देने का दिन}
  skip_if: {kind: balance}
  aliases: [pays, pay, tharuvaan, tharuven, kudupaan, kuduppaan, dega, denge, தருவான், தருவார், देगा, देंगे]
```

```yaml readback
en: "{customer} {kind} {amount}[ for {items}][, to pay by {due}]."
ta: "{customer} {amount} {kind}[ — {items}][, {due} அன்று தருவார்]."
ta_mix: "{customer} {amount} {kind}[ — {items}][, {due} kuduppaar]."
hi: "{customer} ने {amount} {kind}[ — {items}][, {due} तक देंगे]।"
hi_mix: "{customer} ne {amount} {kind}[ — {items}][, {due} tak denge]."
```

```yaml examples
- say: "Murugan took 2 kg rice and oil, 340 rupees, pays Friday"
  expect: {customer: Murugan, kind: credit, amount: 340, items: "2 kg rice oil"}
- say: "Murugan 500 rupees kuduthaan"
  expect: {customer: Murugan, kind: payment, amount: 500}
- say: "How much does Murugan owe?"
  expect: {customer: Murugan, kind: balance, amount: null}
- say: "Lakshmi akka udhaar 1200 rupees, sugar and dal"
  expect: {customer: Lakshmi, kind: credit, amount: 1200}
- say: "Ramesh ne 450 rupaye ka saman udhaar liya"
  lang: hi
  expect: {customer: Ramesh, kind: credit, amount: 450}
- say: "முருகன் ஐநூறு ரூபாய் கொடுத்தார்"
  lang: ta
  expect: {customer: முருகன், kind: payment, amount: 500}
- say: "Selvi kadan munnooru rupees"
  expect: {customer: Selvi, kind: credit, amount: 300}
```
