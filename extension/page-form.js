// Run inside the page by chrome.scripting.executeScript, so each function must be
// self-contained (no closures, no imports). Mirrors src/lib/flow/dom-form.ts in the app;
// change both together.

/* exported readPage, fillPage */

function readPage() {
  const SKIP = ['hidden', 'password', 'submit', 'button', 'reset', 'file', 'image', 'checkbox', 'radio'];
  // Boxes inside a <form> when the page has one: search bars and chat boxes are not the form.
  const sel = document.querySelector('form') ? 'form input, form select, form textarea' : 'input, select, textarea';
  const boxes = [...document.querySelectorAll(sel)].filter(
    (el) => !el.disabled && el.offsetParent !== null && !(el.tagName === 'INPUT' && SKIP.includes(el.type)),
  );
  return boxes.slice(0, 40).map((el, i) => {
    const byFor = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
    const label = (byFor?.textContent || el.closest('label')?.textContent || el.getAttribute('aria-label') || el.placeholder || el.name || '')
      .replace(/\s+/g, ' ').trim();
    const f = {
      ref: el.id || el.name || `box-${i}`,
      label,
      kind: el.tagName === 'SELECT' ? 'select' : el.tagName === 'TEXTAREA' ? 'textarea' : el.type || 'text',
    };
    if (el.tagName === 'SELECT') f.options = [...el.options].filter((o) => o.value).map((o) => o.text.trim());
    if (el.required) f.required = true;
    return f;
  });
}

function fillPage(values) {
  const SKIP = ['hidden', 'password', 'submit', 'button', 'reset', 'file', 'image', 'checkbox', 'radio'];
  // Boxes inside a <form> when the page has one: search bars and chat boxes are not the form.
  const sel = document.querySelector('form') ? 'form input, form select, form textarea' : 'input, select, textarea';
  const boxes = [...document.querySelectorAll(sel)].filter(
    (el) => !el.disabled && el.offsetParent !== null && !(el.tagName === 'INPUT' && SKIP.includes(el.type)),
  ).slice(0, 40);
  let n = 0;
  boxes.forEach((el, i) => {
    const v = values[`f${i}`];
    if (v === undefined) return;
    if (el.tagName === 'SELECT') {
      const want = String(v).toLowerCase();
      const opt = [...el.options].find((o) => o.text.trim().toLowerCase() === want || o.value.toLowerCase() === want);
      if (!opt) return;
      el.value = opt.value;
    } else {
      el.value = String(v);
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.style.outline = '3px solid #b07ad9';
    n++;
  });
  return n;
}
