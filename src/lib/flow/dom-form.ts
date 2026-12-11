// Reading an open form and filling it. Used by the in-app demo form and, as a copy,
// by the Chrome side panel's content script (extension/content.js). Plain DOM only.

import type { PageField, Value } from '@kural/skills';

type Box = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const SKIP = new Set(['hidden', 'password', 'submit', 'button', 'reset', 'file', 'image', 'checkbox', 'radio']);

function labelFor(el: Box, root: ParentNode): string {
  const byFor = el.id ? root.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
  const text = byFor?.textContent || el.closest('label')?.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.name || '';
  return text.replace(/\s+/g, ' ').trim();
}

/** The fillable boxes of a form, in page order. Passwords and files are never read. */
export function readFormFields(root: ParentNode): { fields: PageField[]; boxes: Box[] } {
  const boxes = [...root.querySelectorAll<Box>('input, select, textarea')].filter(
    (el) => !el.disabled && !(el instanceof HTMLInputElement && SKIP.has(el.type)),
  );
  const fields = boxes.map((el, i): PageField => {
    const f: PageField = {
      ref: el.id || el.name || `box-${i}`,
      label: labelFor(el, root),
      kind: el instanceof HTMLSelectElement ? 'select' : el instanceof HTMLTextAreaElement ? 'textarea' : el.type || 'text',
    };
    if (el instanceof HTMLSelectElement) f.options = [...el.options].filter((o) => o.value).map((o) => o.text.trim());
    if (el.required) f.required = true;
    return f;
  });
  return { fields, boxes };
}

/**
 * Puts confirmed values into the boxes. Values are keyed f0, f1… in the order
 * readFormFields returned. Fires input/change so the page's own scripts notice.
 * Returns how many boxes were filled. Nothing is submitted: the person presses Submit.
 */
export function fillForm(boxes: Box[], values: Record<string, Value>): number {
  let n = 0;
  boxes.forEach((el, i) => {
    const v = values[`f${i}`];
    if (v === undefined) return;
    if (el instanceof HTMLSelectElement) {
      const want = String(v).toLowerCase();
      const opt = [...el.options].find((o) => o.text.trim().toLowerCase() === want || o.value.toLowerCase() === want);
      if (!opt) return;
      el.value = opt.value;
    } else {
      el.value = String(v);
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    n++;
  });
  return n;
}
