// Landing page: draws the example register and runs the "try a sentence" box.
(() => {
  // 19 days, with an advance on every fifth one (the same pattern as the app's demo).
  const muster = document.getElementById('muster');
  for (let i = 0; i < 19; i++) {
    const day = document.createElement('li');
    if (i % 5 === 2) day.className = 'adv';
    day.style.setProperty('--i', i);
    for (let b = 0; b < 5; b++) {
      const bar = document.createElement('i');
      bar.style.height = `${25 + ((i * 37 + b * 53) % 70)}%`;
      day.appendChild(bar);
    }
    muster.appendChild(day);
  }

  const input = document.getElementById('sentence');
  const box = document.getElementById('result');
  const DAY = { 1: 'Full day', 0.5: 'Half day', 0: 'No work' };
  const INTENT = {
    new_job: 'New job', daily_entry: "Day's work", payment: 'Payment', balance: 'Balance question',
    statement: 'Statement request', undo: 'Delete last entry', yes: 'Yes', no: 'No', unknown: 'Not understood',
  };

  function fields(r) {
    const list = [['Meaning', INTENT[r.intent] || r.intent]];
    if (r.day !== null && r.day !== undefined) list.push(['Day', DAY[r.day]]);
    if (r.overtime_hours) list.push(['Overtime', `${r.overtime_hours} h`]);
    if (r.advance) list.push(['Money received', `₹${r.advance.toLocaleString('en-IN')}`]);
    if (r.maistry) list.push(['Maistry', r.maistry]);
    if (r.site) list.push(['Site', r.site]);
    if (r.rate) list.push(['Daily wage', `₹${r.rate.toLocaleString('en-IN')}`]);
    return list;
  }

  function show(nodes) { box.replaceChildren(...nodes); }
  function line(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }

  let latest = 0;
  async function read(text) {
    const request = ++latest;
    show([line('p', 'Reading…')]);
    try {
      const res = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, maistries: ['Murugan'] }),
      });
      if (!res.ok) throw new Error(res.status);
      const r = await res.json();
      if (request !== latest) return;
      const cards = fields(r).map(([name, value]) => {
        const card = document.createElement('div');
        card.append(line('span', name), line('b', value));
        return card;
      });
      if (r.intent === 'unknown') cards.push(line('p', 'In the app, a second miss opens large buttons instead.'));
      show(cards);
    } catch {
      if (request === latest) show([line('p', 'The parser could not be reached. Check your connection and press Read it again.')]);
    }
  }

  document.getElementById('samples').addEventListener('click', (e) => {
    const sample = e.target.closest('button');
    if (!sample) return;
    input.value = sample.textContent;
    read(input.value);
  });
  document.getElementById('tryForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (input.value.trim()) read(input.value.trim());
  });

  // Show one worked result so the section is never empty.
  input.value = document.querySelector('#samples button').textContent;
  read(input.value);
})();
