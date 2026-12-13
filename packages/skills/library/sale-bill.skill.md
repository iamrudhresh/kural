---
id: sale-bill
name: Quick bill
pack: Shop extras (optional)
track: small-business
version: 1.0.0
author: Kural Saatchi
description: Say what you sold and for how much; get a numbered bill to print or send on WhatsApp.
languages: [ta, hi, en]
triggers:
  phrases: [bill, receipt, sold, sale, vithen, vitten, vittom, vithom, becha, bechi, bika, "bill podu", "bill banao", பில், விற்றேன், வித்தேன், बेचा, बिल]
  strong: [bill, sold, becha, bechi, vithen, vitten, receipt, பில், விற்றேன், बेचा, बिल]
  urls: []
connectors: [bill, whatsapp-share, upi, gmail, tally, google-sheets, csv-export]
permissions: [Saves bills on this phone only, Opens WhatsApp with the bill you have heard]
proof: confirm
engine: fields
---

# Quick bill

For the counter: one sentence makes a bill. Items stay in the shopkeeper's own words;
the total and the payment mode are read back before the bill is numbered.
Sold on credit? Say so, and the bill tells you to add it to the khata too.

```yaml fields
- key: items
  type: text
  from: remainder
  required: true
  label: {en: Items, ta: பொருட்கள், hi: सामान}
  aliases: [sold, sale, bill, podu, receipt, becha, bechi, bika, banao, vithen, vitten, vittom, பில், விற்றேன், बेचा, बिल]
  ask: {en: "What did you sell?", ta: "என்ன விற்றீர்கள்?", hi: "क्या बेचा?", ta_mix: "Enna vitheenga?", hi_mix: "Kya becha?"}
- key: amount
  type: money
  required: true
  min: 1
  max: 1000000
  label: {en: Total, ta: மொத்தம், hi: कुल}
  ask: {en: "What is the total?", ta: "மொத்தம் எவ்வளவு?", hi: "कुल कितना?", ta_mix: "Total evlo?", hi_mix: "Total kitna?"}
- key: mode
  type: choice
  default: cash
  label: {en: Paid by, ta: செலுத்திய முறை, hi: भुगतान}
  options:
    - value: upi
      label: {en: UPI, ta: UPI, hi: UPI}
      words: [upi, gpay, "google pay", phonepe, paytm, scan, qr, online]
    - value: credit
      label: {en: on credit, ta: கடனில், hi: उधार पर, ta_mix: "credit-la", hi_mix: "udhaar pe"}
      words: [credit, udhaar, udhar, kadan, கடன், उधार]
    - value: cash
      label: {en: cash, ta: ரொக்கம், hi: नकद, ta_mix: cash, hi_mix: cash}
      words: [cash, kaasu, panam, nagad, naqad, காசு, ரொக்கம், नकद]
- key: customer
  type: person
  label: {en: Customer, ta: வாடிக்கையாளர், hi: ग्राहक}
```

```yaml readback
en: "Bill: {items}. Total {amount}, {mode}[, for {customer}]."
ta: "பில்: {items}. மொத்தம் {amount}, {mode}[, {customer}-க்கு]."
ta_mix: "Bill: {items}. Total {amount}, {mode}[, {customer}-ku]."
hi: "बिल: {items}। कुल {amount}, {mode}[, {customer} के लिए]।"
hi_mix: "Bill: {items}. Total {amount}, {mode}[, {customer} ke liye]."
```

```yaml examples
- say: "Sold 5 kg sugar and 2 packets tea, 380 rupees, GPay"
  expect: {items: "5 kg sugar 2 packets tea", amount: 380, mode: upi}
- say: "Bill podu, rice bag 1450 cash"
  expect: {amount: 1450, mode: cash}
- say: "Ek kilo dal aur tel becha, 260 rupaye, Suresh ko, udhaar"
  lang: hi
  expect: {amount: 260, mode: credit, customer: Suresh}
```
