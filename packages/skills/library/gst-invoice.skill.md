---
id: gst-invoice
name: GST invoice
pack: Shop extras (optional)
track: small-business
version: 1.0.0
author: Kural Saatchi
description: Say the sale, the amount and the GST rate; hear the taxable value, CGST and SGST (or IGST) and the total before a numbered invoice is made.
languages: [ta, hi, en]
triggers:
  phrases: [gst, invoice, "tax invoice", "gst bill", "gst invoice", igst, cgst, sgst, percent, "plus gst", "gst extra", interstate, जीएसटी]
  strong: [gst, invoice, igst, cgst, sgst, जीएसटी]
  urls: []
connectors: [bill, whatsapp-share, upi, gmail, tally, google-sheets, csv-export]
permissions: [Saves invoices on this phone only, Opens WhatsApp with the invoice you have heard]
proof: confirm
engine: fields
---

# GST invoice

For the counter that charges GST. One sentence gives the items, the amount and the rate;
the tax is worked out by a fixed rule in paise, never by a model, and the whole split is
read back before anything is numbered.

- Price and supply words are read before the rate, so "plus GST 5%" is heard as
  both "GST on top" and "5 percent".
- **Rate**: 0, 3, 5, 18 or 40 percent, the slabs since 22 September 2025. If someone says
  12 or 28 percent (the old slabs), no rate is heard and the skill asks again.
- **Price**: an amount is taken as *including* GST, the way MRP is said at the counter.
  Say "plus GST" or "GST extra" when the tax goes on top.
- **Supply**: within the state by default (CGST + SGST, half each). Say "IGST" or
  "other state" for an interstate sale.
- **Numbering**: invoices run consecutively in each financial year (2026-27/0001), apart
  from quick bills. The shop's GSTIN comes from Instructions and is printed only if its
  check character is right; without it the text says it is not a tax invoice.
- Not yet: HSN codes, place of supply and the buyer's GSTIN. Add them before filing.

```yaml fields
- key: items
  type: text
  from: remainder
  required: true
  label: {en: Items, ta: பொருட்கள், hi: सामान}
  aliases: [gst, invoice, bill, tax, sold, sale, podu, banao, becha, vithen, igst, cgst, sgst, percent, including, inclusive, extra, plus, பில், बिल, जीएसटी]
  ask: {en: "What was sold?", ta: "என்ன விற்றீர்கள்?", hi: "क्या बेचा?", ta_mix: "Enna vitheenga?", hi_mix: "Kya becha?"}
- key: amount
  type: money
  required: true
  min: 1
  max: 10000000
  label: {en: Amount, ta: தொகை, hi: रकम}
  ask: {en: "What is the amount?", ta: "தொகை எவ்வளவு?", hi: "रकम कितनी है?", ta_mix: "Amount evlo?", hi_mix: "Amount kitna?"}
- key: basis
  type: choice
  default: inclusive
  label: {en: Price, ta: விலை, hi: दाम}
  options:
    - value: exclusive
      label: {en: plus GST, ta: GST தனியாக, hi: GST अलग से, ta_mix: GST thaniya, hi_mix: GST alag se}
      words: ["plus gst", "gst extra", "extra gst", "excluding gst", "exclusive", "before gst", "gst thaniya", "gst alag", "alag se", "gst separate"]
    - value: inclusive
      label: {en: including GST, ta: GST சேர்த்து, hi: GST मिलाकर, ta_mix: GST serthu, hi_mix: GST milake}
      words: ["including gst", "inclusive", "gst included", "gst serthu", "gst milake", "gst milakar"]
- key: supply
  type: choice
  default: intra
  label: {en: Supply, ta: விற்பனை, hi: बिक्री}
  options:
    - value: inter
      label: {en: IGST, ta: IGST, hi: IGST}
      words: [igst, interstate, "inter state", "other state", "outside state", "vera state", "doosre state", "dusre rajya", "வேற மாநிலம்", "दूसरे राज्य"]
    - value: intra
      label: {en: CGST + SGST, ta: CGST + SGST, hi: CGST + SGST}
      words: [cgst, sgst, "same state", "local"]
- key: rate
  type: choice
  required: true
  label: {en: GST rate, ta: GST விகிதம், hi: GST दर}
  ask: {en: "Which GST rate: 5, 18 or 40 percent?", ta: "GST எத்தனை சதவீதம்: 5, 18, இல்லை 40?", hi: "GST कितना: 5, 18 या 40 प्रतिशत?", ta_mix: "GST evlo percent: 5, 18, illa 40?", hi_mix: "GST kitna percent: 5, 18 ya 40?"}
  options:
    - value: "18"
      label: {en: "18%", ta: "18%", hi: "18%"}
      words: ["18 percent", "gst 18", "18 gst", "eighteen percent", "pathinettu percent", "atharah percent", "athara percent", "பதினெட்டு சதவீதம்", "अठारह प्रतिशत", "18 pratishat", "18 प्रतिशत"]
    - value: "5"
      label: {en: "5%", ta: "5%", hi: "5%"}
      words: ["5 percent", "gst 5", "5 gst", "five percent", "anju percent", "paanch percent", "panch percent", "ஐந்து சதவீதம்", "पांच प्रतिशत", "5 pratishat", "5 प्रतिशत"]
    - value: "40"
      label: {en: "40%", ta: "40%", hi: "40%"}
      words: ["40 percent", "gst 40", "40 gst", "forty percent", "naarpathu percent", "chalees percent", "நாற்பது சதவீதம்", "चालीस प्रतिशत", "40 प्रतिशत"]
    - value: "3"
      label: {en: "3%", ta: "3%", hi: "3%"}
      words: ["3 percent", "gst 3", "3 gst", "three percent", "moonu percent", "teen percent", "மூன்று சதவீதம்", "तीन प्रतिशत", "3 प्रतिशत"]
    - value: "0"
      label: {en: "nil", ta: "வரி இல்லை", hi: "शून्य", ta_mix: "nil", hi_mix: "nil"}
      words: ["0 percent", "zero percent", "nil rated", "gst exempt", "exempt", "no gst", "without gst"]
- key: mode
  type: choice
  default: cash
  label: {en: Paid by, ta: செலுத்திய முறை, hi: भुगतान}
  options:
    - value: upi
      label: {en: UPI, ta: UPI, hi: UPI}
      words: [upi, gpay, "google pay", phonepe, paytm, scan, qr, online, neft, rtgs]
    - value: credit
      label: {en: on credit, ta: கடனில், hi: उधार पर, ta_mix: "credit-la", hi_mix: "udhaar pe"}
      words: [credit, udhaar, udhar, kadan, கடன், उधार]
    - value: cash
      label: {en: cash, ta: ரொக்கம், hi: नकद, ta_mix: cash, hi_mix: cash}
      words: [cash, kaasu, nagad, naqad, காசு, ரொக்கம், नकद]
- key: customer
  type: person
  label: {en: Customer, ta: வாடிக்கையாளர், hi: ग्राहक}
- key: taxable
  type: money
  from: computed
  rule: gst.taxable
  label: {en: Taxable value, ta: வரிக்கு முன், hi: कर योग्य}
- key: tax
  type: money
  from: computed
  rule: gst.tax
  label: {en: GST, ta: GST, hi: GST}
- key: cgst
  type: money
  from: computed
  rule: gst.cgst
  label: {en: CGST, ta: CGST, hi: CGST}
- key: sgst
  type: money
  from: computed
  rule: gst.sgst
  label: {en: SGST, ta: SGST, hi: SGST}
- key: igst
  type: money
  from: computed
  rule: gst.igst
  label: {en: IGST, ta: IGST, hi: IGST}
- key: total
  type: money
  from: computed
  rule: gst.total
  label: {en: Total, ta: மொத்தம், hi: कुल}
```

```yaml readback
en: "GST invoice: {items}. Taxable {taxable}, GST {rate} {tax} as {supply}, total {total}, {mode}[, for {customer}]."
ta: "GST பில்: {items}. வரிக்கு முன் {taxable}, GST {rate} {tax} ({supply}), மொத்தம் {total}, {mode}[, {customer}-க்கு]."
ta_mix: "GST bill: {items}. Taxable {taxable}, GST {rate} {tax} ({supply}), total {total}, {mode}[, {customer}-ku]."
hi: "GST बिल: {items}। टैक्स से पहले {taxable}, GST {rate} {tax} ({supply}), कुल {total}, {mode}[, {customer} के लिए]।"
hi_mix: "GST bill: {items}. Taxable {taxable}, GST {rate} {tax} ({supply}), total {total}, {mode}[, {customer} ke liye]."
```

```yaml examples
- say: "GST bill for Selvi, 10 bags cement, 11,800 rupees, 18 percent"
  expect: {customer: Selvi, amount: 11800, rate: "18", basis: inclusive, supply: intra, taxable: 10000, cgst: 900, sgst: 900, total: 11800}
- say: "Invoice 50 kg rice 2000 rupees plus GST 5% Kannan, GPay"
  expect: {amount: 2000, rate: "5", basis: exclusive, taxable: 2000, tax: 100, total: 2100, mode: upi, customer: Kannan}
- say: "Interstate GST invoice, 4 fans, 18% IGST, 1,18,000 rupees"
  expect: {amount: 118000, supply: inter, igst: 18000, cgst: null, total: 118000}
- say: "GST bill Ramesh ko 12 percent 5600 rupaye"
  lang: hi
  expect: {customer: Ramesh, amount: 5600, rate: null, total: null}
```
