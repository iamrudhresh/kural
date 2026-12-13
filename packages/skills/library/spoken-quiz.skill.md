---
id: spoken-quiz
name: Spoken quiz answer
pack: Education (coming)
track: education
version: 0.2.0
author: Kural Saatchi
description: A student answers a maths question aloud in their own language; the teacher's sheet gets the mark.
languages: [ta, hi, en]
triggers:
  phrases: [answer, quiz, vidai, badil, jawab, uttar, "my answer", விடை, जवाब, उत्तर]
  urls: []
connectors: [google-sheets, csv-export]
permissions: [Keeps marks on this device only]
proof: confirm
engine: fields
---

# Spoken quiz answer

The hackathon's Education example, "spoken quizzes in a student's own language". The
question and its key come from the teacher's quiz on screen; the skill only hears the
answer, in any of the three languages, and reads it back before it is marked.

```yaml fields
- key: student
  type: person
  label: {en: Student, ta: மாணவர், hi: छात्र}
- key: answer
  type: number
  required: true
  label: {en: Answer, ta: விடை, hi: जवाब}
  ask: {en: "What is your answer?", ta: "உன் விடை என்ன?", hi: "तुम्हारा जवाब क्या है?"}
```

```yaml readback
en: "[{student}, ]your answer is {answer}."
ta: "[{student}, ]உன் விடை {answer}."
ta_mix: "[{student}, ]un answer {answer}."
hi: "[{student}, ]तुम्हारा जवाब {answer} है।"
hi_mix: "[{student}, ]tumhara answer {answer} hai."
```

```yaml examples
- say: "Kavya, my answer is fifty six"
  expect: {student: Kavya, answer: 56}
- say: "vidai irupathu naalu"
  lang: ta
  expect: {answer: 24}
- say: "jawab teen sau"
  lang: hi
  expect: {answer: 300}
```
