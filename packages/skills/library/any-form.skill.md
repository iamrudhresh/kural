---
id: any-form
name: Fill this form
pack: Flow for Everyone
track: everyday
version: 0.4.0
author: Flow for Small Business
description: For any open form with no skill of its own - name each box as you speak, and it fills them after a read-back.
languages: [ta, hi, en]
triggers:
  phrases: [form, fill, application, details, "fill this", viNNappam, aavedan, படிவம், விண்ணப்பம், फॉर्म, आवेदन]
  urls: []
connectors: [fill-form]
permissions: [Fills fields on the page you are on, only after you say yes]
proof: confirm
engine: page
---

# Fill this form

The hackathon's Everyday access example, "hands-free apps for older users": no app at all.
The skill is built on the spot from the open form's own labels, so a pension form, a bank
form or a school admission form is fillable by voice without anyone writing a skill for it.

Speak the box names as you go: "name Kannan, phone 98412 34567, address 4 Gandhi Street".
Everything is read back, slowly, before a single box is filled, and you press submit yourself.
