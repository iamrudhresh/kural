// Kural Saatchi — main voice flow.
// Every spoken entry is read back and confirmed before it is saved.
// Nothing is ever erased: a corrected entry is marked "replaced" and kept as evidence.

(() => {
  let S = Store.load();
  let mode = 'idle';        // idle | listening | confirm | askDay | maistry
  let pending = null;       // { kind: 'job'|'entry'|'payment'|'undo', data, audio, transcript }
  let failCount = 0;        // unheard / not understood in a row
  let noCount = 0;          // "no" answers to the same read-back
  let lastHeard = null;     // last parsed values, used to pre-fill the buttons
  let otHours = 0;
  let fallbackDay = null;
  let typed = false;        // last input came from the keyboard, so don't auto-listen

  // After a question, listen straight away, but only if the worker is using voice.
  function autoListen() { if (Voice.canListen && !typed) micTap(); }

  const $ = (id) => document.getElementById(id);
  const LANG_INDEX = { ta: 0, hi: 1 };
  const T = () => I18N[S.lang || 'ta'];
  const rupees = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

  // ---------- Labels ----------
  function label(key) {
    const l = LABELS[key];
    if (!l) return key;
    return `${l[LANG_INDEX[S.lang || 'ta']]}<small>${l[2]}</small>`;
  }
  function plain(key) { return LABELS[key][LANG_INDEX[S.lang || 'ta']]; }
  function applyLabels() {
    document.querySelectorAll('[data-l]').forEach((el) => { el.innerHTML = label(el.dataset.l); });
    $('appName').textContent = T().name;
    document.documentElement.lang = S.lang || 'ta';
    document.querySelectorAll('.lang-btn').forEach((b) => b.classList.toggle('on', b.dataset.lang === S.lang));
    $('exampleList').innerHTML = T().examples.map((e) => `<li><button class="link" type="button">${e}</button></li>`).join('');
  }

  // ---------- Data helpers ----------
  const activeJob = () => S.jobs.find((j) => j.id === S.activeJobId) || null;
  const persist = () => Store.save(S);
  const totalsFor = (job) => Ledger.totals(job, S.entries);

  function describeEntry(e) {
    const t = T();
    if (e.day === null && !e.overtime_hours && e.advance) return `${rupees(e.advance)} ${plain('adv')}`;
    return t.entryParts(e, e.day === null ? '' : t.day[e.day], false) || '—';
  }

  // ---------- Rendering ----------
  function show(view) {
    ['viewLang', 'viewHome', 'viewStatement'].forEach((v) => $(v).classList.toggle('hidden', v !== view));
  }

  function render() {
    applyLabels();
    const job = activeJob();
    const jc = $('jobCard');
    if (!job) {
      jc.innerHTML = `<p class="muted">${label('noJobYet')}</p><button type="button" class="btn demo-start" data-demo>${label('demoStart')}</button>`;
      $('totals').innerHTML = '';
    } else {
      jc.innerHTML = `
        <div class="job-main">
          <div><div class="job-name">${escapeHtml(job.maistry || '?')}</div>
          <div class="muted">${escapeHtml(job.site || '')}</div></div>
          <div class="rate">${rupees(job.rate)}<span>${plain('perDay')}</span></div>
        </div>
        <div class="job-meta">
          <span class="chip ${job.confirmed ? 'ok' : 'warn'}">${job.confirmed ? plain('confirmed') : plain('notConfirmed')}</span>
          ${job.confirmAudioId ? `<button class="play" data-clip="${job.confirmAudioId}" title="Play maistry">▶</button>` : ''}
          ${S.jobs.length > 1 ? `<select id="jobSelect">${S.jobs.map((j) => `<option value="${j.id}" ${j.id === job.id ? 'selected' : ''}>${escapeHtml(j.maistry || '?')}</option>`).join('')}</select>` : ''}
        </div>`;
      const t = totalsFor(job);
      $('totals').innerHTML = [
        ['days', t.days], ['earned', rupees(t.earned)], ['received', rupees(t.received)], ['due', rupees(t.due)],
      ].map(([k, v]) => `<div class="total ${k === 'due' ? 'due' : ''}"><div class="num">${v}</div><div class="lbl">${label(k)}</div></div>`).join('');
    }

    $('todayBanner').classList.toggle('hidden', !job || Ledger.hasEntryOn(S.entries, job.id, Date.now()) || mode !== 'idle');

    const recent = S.entries.filter((e) => job && e.jobId === job.id).slice().sort((a, b) => b.at - a.at).slice(0, 8);
    $('recent').innerHTML = recent.map((e) => `
      <li class="${e.status}">
        <div><div class="when">${fmtDate(e.at)}</div><div>${escapeHtml(describeEntry(e))}</div></div>
        <div class="right">
          ${e.status === 'replaced' ? `<span class="chip">${plain('replaced')}</span>` : ''}
          ${e.status === 'to_check' ? `<span class="chip warn">${plain('toCheck')}</span>` : ''}
          ${e.hasAudio ? `<button class="play" data-clip="${e.id}" title="Play">▶</button>` : ''}
        </div>
      </li>`).join('') || '<li class="muted">—</li>';
  }

  function setStatus(key) {
    $('micStatus').innerHTML = key ? label(key) : '';
    $('micBtn').classList.toggle('live', key === 'listening');
  }

  // Shows the reply on screen and speaks it. Screen text is always shown,
  // so the app still works on phones with no Tamil/Hindi voice installed.
  async function say(text) {
    const box = $('reply');
    box.textContent = text;
    box.classList.remove('hidden');
    await Voice.speak(text, T().speechLang);
  }

  // ---------- Listening ----------
  async function micTap() {
    if (mode === 'listening' || mode === 'maistry') return;
    if (!Voice.canListen) {
      $('speechStatus').classList.remove('hidden');
      document.querySelector('.type-box').open = true;
      $('typeInput').focus();
      return;
    }
    typed = false;
    const before = mode;
    mode = 'listening';
    setStatus('listening');
    const r = await Voice.listen(T().speechLang);
    // The worker may have pressed Yes/No while we were listening.
    if (before === 'confirm' && !pending) { mode = 'idle'; setStatus('tap'); return; }
    mode = before === 'listening' ? 'idle' : before;
    setStatus('tap');
    if (r.error) return onNotHeard(r);
    $('heard').textContent = `“${r.transcript}”`;
    await handleText(r.transcript, r.audio);
  }

  async function onNotHeard(r) {
    if (r.error === 'not-allowed') {
      return say('Microphone permission is off. Allow the microphone, or type below.');
    }
    failCount++;
    keepUnclearAudio(r.audio);
    if (failCount >= 2) return openFallback(T().useButtons);
    await say(T().notHeard);
  }

  // Audio that could not be understood is still kept, marked "to be checked".
  async function keepUnclearAudio(audio) {
    const job = activeJob();
    if (!audio || !job) return;
    const e = { id: Store.id(), jobId: job.id, at: Date.now(), day: null, overtime_hours: 0, advance: 0, transcript: '', status: 'to_check', hasAudio: false };
    e.hasAudio = await Store.putClip(e.id, audio);
    S.entries.push(e); persist(); render();
  }

  async function understand(text) {
    const job = activeJob();
    const res = await fetch('/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text, lang: S.lang,
        maistries: S.jobs.map((j) => j.maistry).filter(Boolean),
        job: job ? { rate: job.rate } : null,
        due: job ? totalsFor(job).due : undefined,
      }),
    });
    if (!res.ok) throw new Error('parse failed');
    return res.json();
  }

  async function handleText(text, audio = null) {
    setStatus('thinking');
    let r;
    try { r = await understand(text); } catch { setStatus('tap'); return say(T().notUnderstood); }
    setStatus('tap');
    lastHeard = r;

    // Answering a read-back
    if (mode === 'confirm') {
      if (r.intent === 'yes') return commit();
      if (r.intent === 'no') return onNo();
      if (['new_job', 'daily_entry', 'payment'].includes(r.intent)) { mode = 'idle'; return handleText(text, audio); }
      await say(T().isRight);
      autoListen();
      return;
    }

    // Answering "Full day or half day?"
    if (mode === 'askDay' && pending) {
      if (r.day !== null && r.day !== undefined) {
        pending.data.day = r.day;
        return readBack();
      }
      return say(T().askDay);
    }

    switch (r.intent) {
      case 'new_job':
        failCount = 0;
        pending = { kind: 'job', data: r, audio, transcript: text };
        return readBack();
      case 'daily_entry':
      case 'payment': {
        failCount = 0;
        if (!activeJob()) return say(T().noJob);
        pending = { kind: r.intent === 'payment' ? 'payment' : 'entry', data: r, audio, transcript: text };
        if (r.intent === 'daily_entry' && r.day === null) {
          mode = 'askDay';
          await say(T().askDay);
          autoListen();
          return;
        }
        return readBack();
      }
      case 'balance': return answerBalance(r);
      case 'statement': return openStatement(true);
      case 'undo': return askUndo();
      case 'yes':
      case 'no':
        return say(T().notUnderstood);
      default:
        failCount++;
        keepUnclearAudio(audio);
        if (failCount >= 2) return openFallback(T().useButtons);
        return say(T().notUnderstood);
    }
  }

  // ---------- Read back, then confirm ----------
  async function readBack() {
    const t = T();
    const d = pending.data;
    let text;
    let fields;
    if (pending.kind === 'job') {
      text = t.confirmJob(d);
      fields = [[plain('maistryConfirm').split(' ')[0], d.maistry || '?'], ['Site', d.site || '—'], [plain('wage'), d.rate ? rupees(d.rate) : '?']];
    } else if (pending.kind === 'payment') {
      text = t.confirmPayment(activeJob().maistry, d.advance);
      fields = [[plain('adv'), rupees(d.advance)]];
    } else {
      text = t.confirmEntry(t.entryParts(d, d.day === null ? '' : t.day[d.day]));
      fields = [[plain('work'), t.day[d.day] ?? '—'], [plain('ot'), `${d.overtime_hours || 0}`], [plain('adv'), rupees(d.advance)]];
    }
    const warn = (d.warnings || []).map((w) => t.warn[w]).filter(Boolean);
    if (warn.length) text = t.check + warn.join(' ') + ' ' + text;

    $('confirmFields').innerHTML = fields.map(([k, v]) => `<div class="field-row"><span>${escapeHtml(k)}</span><b class="big">${escapeHtml(String(v))}</b></div>`).join('')
      + (warn.length ? `<p class="warn-text">⚠ ${escapeHtml(warn.join(' '))}</p>` : '');
    $('confirmBox').classList.remove('hidden');
    $('fallbackBox').classList.add('hidden');
    mode = 'confirm';
    render();
    await say(text);
    // Listen for the yes/no straight after the question.
    if (mode === 'confirm') autoListen();
  }

  async function onNo() {
    noCount++;
    $('confirmBox').classList.add('hidden');
    mode = 'idle';
    if (noCount >= 2) { noCount = 0; return openFallback(T().useButtons); }
    await say(T().repeat);
    autoListen();
  }

  async function commit() {
    const p = pending;
    pending = null; mode = 'idle'; noCount = 0; failCount = 0;
    $('confirmBox').classList.add('hidden');
    if (!p) return;
    const t = T();

    if (p.kind === 'job') {
      const job = { id: Store.id(), maistry: p.data.maistry, site: p.data.site, rate: p.data.rate || 0, createdAt: Date.now(), confirmed: false, confirmAudioId: null, transcript: p.transcript };
      if (p.audio) job.hasAudio = await Store.putClip(job.id, p.audio);
      S.jobs.push(job); S.activeJobId = job.id; persist(); render();
      await say(t.savedJob);
      openMaistryBox(job);
      return;
    }

    if (p.kind === 'undo') {
      const last = p.data;
      last.status = 'replaced';
      persist(); render();
      return say(t.undone);
    }

    const job = activeJob();
    const e = {
      id: Store.id(), jobId: job.id, at: Date.now(),
      day: p.kind === 'payment' ? null : p.data.day,
      overtime_hours: p.kind === 'payment' ? 0 : (p.data.overtime_hours || 0),
      advance: p.data.advance || 0,
      transcript: p.transcript || '', status: 'confirmed', hasAudio: false, place: null,
    };
    if (p.audio) e.hasAudio = await Store.putClip(e.id, p.audio);
    S.entries.push(e); persist(); render();
    await say(t.savedEntry(job.maistry, totalsFor(job).due));
    getPlace().then((place) => { if (place) { e.place = place; persist(); } });
  }

  // ---------- Balance, statement, undo ----------
  async function answerBalance(r) {
    let job = activeJob();
    if (!job) return say(T().noJob);
    let prefix = '';
    if (r.maistry) {
      const match = S.jobs.find((j) => j.maistry === r.maistry);
      if (match) { job = match; S.activeJobId = match.id; persist(); render(); }
      const spoken = (r.transcript || '').toLowerCase();
      if (!spoken.includes(String(r.maistry).toLowerCase())) prefix = T().didYouMean(r.maistry) + ' ';
    }
    return say(prefix + T().balance(totalsFor(job)));
  }

  async function askUndo() {
    const job = activeJob();
    const last = job && S.entries.filter((e) => e.jobId === job.id && e.status !== 'replaced').sort((a, b) => b.at - a.at)[0];
    if (!last) return say(T().notUnderstood);
    pending = { kind: 'undo', data: last };
    $('confirmFields').innerHTML = `<div class="field-row"><span>${fmtDate(last.at)}</span><b>${escapeHtml(describeEntry(last))}</b></div>`;
    $('confirmBox').classList.remove('hidden');
    mode = 'confirm';
    await say(T().undoConfirm(describeEntry(last)));
    if (mode === 'confirm') autoListen();
  }

  // ---------- Maistry confirmation ----------
  function openMaistryBox(job) {
    $('maistryHint').textContent = `“${job.maistry || ''}: ${S.lang === 'hi' ? 'हाँ, ' : 'ஆமா, '}${job.rate}”`;
    $('maistryBox').classList.remove('hidden');
    $('maistryBox').dataset.job = job.id;
  }

  async function recordMaistry() {
    const job = S.jobs.find((j) => j.id === $('maistryBox').dataset.job);
    if (!job) return;
    mode = 'maistry';
    let left = 6;
    $('maistryRec').disabled = true;
    const tick = setInterval(() => { $('maistryRec').innerHTML = `● ${left--}s`; }, 1000);
    const clip = await Voice.recordClip(6);
    clearInterval(tick);
    $('maistryRec').disabled = false;
    mode = 'idle';
    if (clip) {
      job.confirmAudioId = job.id + '-maistry';
      await Store.putClip(job.confirmAudioId, clip);
      job.confirmed = true;
      job.confirmedAt = Date.now();
      persist();
    }
    $('maistryBox').classList.add('hidden');
    render();
    if (clip) await say(T().maistrySaved);
  }

  // ---------- Fallback buttons after two failures ----------
  function openFallback(message) {
    failCount = 0;
    mode = 'idle';
    $('confirmBox').classList.add('hidden');
    $('fallbackBox').classList.remove('hidden');
    const h = lastHeard || {};
    fallbackDay = h.day ?? null;
    otHours = h.overtime_hours || 0;
    $('otOut').textContent = otHours;
    $('advInput').value = h.advance || 0;
    markDay();
    say(message);
  }

  function markDay() {
    document.querySelectorAll('[data-day]').forEach((b) => b.classList.toggle('on', Number(b.dataset.day) === fallbackDay));
  }

  async function saveFallback() {
    if (!activeJob()) return say(T().noJob);
    const advance = Number($('advInput').value) || 0;
    if (fallbackDay === null && !advance) return say(T().askDay);
    pending = {
      kind: fallbackDay === null ? 'payment' : 'entry',
      data: { day: fallbackDay, overtime_hours: otHours, advance },
      audio: null, transcript: '(buttons)',
    };
    $('fallbackBox').classList.add('hidden');
    await commit();
  }

  // ---------- Statement ----------
  function openStatement(speak) {
    const job = activeJob();
    if (!job) return say(T().noJob);
    const rows = Ledger.statementRows(job, S.entries);
    const t = totalsFor(job);
    // Always Tamil and English, whichever language the worker speaks.
    const ta = (k) => LABELS[k][0];
    const both = (k) => `${ta(k)} / ${LABELS[k][2]}`;
    $('statement').innerHTML = `
      <h1>${I18N.ta.name} · Wage statement</h1>
      <p class="muted">கூலி கணக்கு · Generated ${new Date().toLocaleString('en-IN')}</p>
      <table class="meta">
        <tr><th>Maistry / மேஸ்திரி</th><td>${escapeHtml(job.maistry || '?')}</td></tr>
        <tr><th>Site / சைட்</th><td>${escapeHtml(job.site || '—')}</td></tr>
        <tr><th>Agreed wage / ஒப்புக்கொண்ட சம்பளம்</th><td>${rupees(job.rate)} per day · from ${fmtDate(job.createdAt)}</td></tr>
        <tr><th>Maistry voice confirmation</th><td>${job.confirmed ? `Recorded ${job.confirmedAt ? fmtDate(job.confirmedAt) : ''} ${job.confirmAudioId ? `<button class="play no-print" data-clip="${job.confirmAudioId}">▶</button>` : ''}` : 'Not recorded'}</td></tr>
      </table>
      <div class="table-scroll"><table class="rows">
        <thead><tr><th>${both('date')}</th><th>${both('work')}</th><th>${both('ot')}</th><th>${both('wage')}</th><th>${both('adv')}</th><th>${both('running')}</th><th>${both('voice')}</th></tr></thead>
        <tbody>${rows.map((r) => `<tr class="${r.status}">
          <td class="nowrap">${fmtDay(r.date)}</td>
          <td>${r.day === null ? (r.status === 'to_check' ? both('toCheck') : both('adv')) : `${I18N.ta.day[r.day]} / ${({ 1: 'Full', 0.5: 'Half', 0: 'None' })[r.day]}`}</td>
          <td>${r.overtime || ''}</td><td>${r.earned ? rupees(r.earned) : ''}</td><td>${r.advance ? rupees(r.advance) : ''}</td>
          <td>${rupees(r.runningDue)}</td>
          <td>${r.hasAudio ? `<button class="play no-print" data-clip="${r.id}">▶</button><span class="print-only">✓</span>` : ''}${r.place ? ` <small>${r.place.lat},${r.place.lon}</small>` : ''}</td>
        </tr>`).join('')}</tbody>
        <tfoot><tr><td>Total</td><td>${t.days} days</td><td>${t.otHours} h</td><td>${rupees(t.earned)}</td><td>${rupees(t.received)}</td><td><b>${rupees(t.due)}</b></td><td></td></tr></tfoot>
      </table></div>
      <p class="due-line">${ta('due')} / Amount due: <b>${rupees(t.due)}</b></p>
      <p class="muted small">Spoken entries are read back to the worker before saving. Where a voice recording is marked, it is kept on the worker's phone with date and time. Corrected entries are never deleted.</p>`;
    show('viewStatement');
    if (speak) say(T().statement + ' ' + T().balance(t));
  }

  // ---------- Demo data ----------
  function loadDemo() {
    const job = { id: Store.id(), maistry: 'Murugan', site: 'Avinashi Road', rate: 800, createdAt: 0, confirmed: true, confirmedAt: 0, confirmAudioId: null };
    const entries = [];
    const day = new Date(); day.setHours(18, 30, 0, 0);
    let worked = 0;
    const advanceTimes = [];
    // 19 working days before today, skipping Sundays; an advance of ₹1,000 on every fifth one.
    // Counting working days (not weekdays) gives four advances whenever the demo is loaded.
    while (worked < 19) {
      day.setDate(day.getDate() - 1);
      if (day.getDay() === 0) continue;
      entries.push({ id: Store.id(), jobId: job.id, at: day.getTime(), day: 1, overtime_hours: 0, advance: 0, transcript: 'demo', status: 'confirmed', hasAudio: false });
      if (worked % 5 === 2) advanceTimes.push(day.getTime() + 60000);
      worked++;
    }
    job.createdAt = day.getTime() - 3600000;
    job.confirmedAt = job.createdAt;
    advanceTimes.forEach((at) => entries.push({ id: Store.id(), jobId: job.id, at, day: null, overtime_hours: 0, advance: 1000, transcript: 'demo', status: 'confirmed', hasAudio: false }));
    S.jobs = S.jobs.filter((j) => j.maistry !== 'Murugan').concat(job);
    S.entries = S.entries.filter((e) => S.jobs.some((j) => j.id === e.jobId)).concat(entries);
    S.activeJobId = job.id;
    persist(); render();
  }

  // ---------- Small helpers ----------
  function getPlace() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude.toFixed(4), lon: p.coords.longitude.toFixed(4) }),
        () => resolve(null),
        { timeout: 3000, maximumAge: 600000 },
      );
    });
  }
  function fmtDate(d) {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ' ' + new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
  function fmtDay(d) {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }
  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- Events ----------
  function setLang(lang) {
    S.lang = lang; persist();
    show('viewHome'); setStatus('tap'); render();
  }

  document.addEventListener('click', async (e) => {
    const langBtn = e.target.closest('[data-lang]');
    if (langBtn) return setLang(langBtn.dataset.lang);
    const play = e.target.closest('[data-clip]');
    if (play) return Voice.play(await Store.getClip(play.dataset.clip));
    const dayBtn = e.target.closest('[data-day]');
    if (dayBtn) { fallbackDay = Number(dayBtn.dataset.day); return markDay(); }
    const step = e.target.closest('[data-step]');
    if (step) { e.preventDefault(); otHours = Math.max(0, Math.min(12, otHours + Number(step.dataset.step))); $('otOut').textContent = otHours; return; }
    const key = e.target.closest('[data-key]');
    if (key) {
      const inp = $('advInput');
      if (key.dataset.key === 'C') inp.value = '0';
      else inp.value = String(Number((inp.value === '0' ? '' : inp.value) + key.dataset.key));
      return;
    }
    if (e.target.closest('[data-demo]')) return loadDemo();
    const ex = e.target.closest('#exampleList .link');
    if (ex) { $('typeInput').value = ex.textContent; return; }
  });

  document.addEventListener('change', (e) => {
    if (e.target.id === 'jobSelect') { S.activeJobId = e.target.value; persist(); render(); }
  });

  $('micBtn').addEventListener('click', micTap);
  $('yesBtn').addEventListener('click', commit);
  $('noBtn').addEventListener('click', onNo);
  $('maistryRec').addEventListener('click', recordMaistry);
  $('maistrySkip').addEventListener('click', () => { $('maistryBox').classList.add('hidden'); });
  $('fallbackSave').addEventListener('click', saveFallback);
  $('statementBtn').addEventListener('click', () => openStatement(false));
  $('backBtn').addEventListener('click', () => { show('viewHome'); render(); });
  $('printBtn').addEventListener('click', () => window.print());
  $('demoBtn').addEventListener('click', loadDemo);
  $('resetBtn').addEventListener('click', async () => {
    if (!confirm('Delete all jobs, entries and recordings on this phone?')) return;
    const lang = S.lang;
    S = { ...Store.empty(), lang }; persist(); await Store.clearClips(); render();
  });
  $('answerToday').addEventListener('click', async () => {
    $('todayBanner').classList.add('hidden');
    typed = false;
    await say(T().askToday);
    micTap();
  });
  $('typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('typeInput').value.trim();
    if (!text) return;
    $('heard').textContent = `“${text}”`;
    $('typeInput').value = '';
    typed = true;
    handleText(text);
  });

  $('numpad').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '00']
    .map((k) => `<button type="button" data-key="${k}">${k}</button>`).join('');

  // ---------- Start ----------
  fetch('/api/config').then((r) => r.json()).then((c) => {
    $('aiStatus').innerHTML = c.ai ? plain('aiOn') : plain('aiOff');
    $('aiStatus').dataset.ai = c.ai ? 'on' : 'off';
  }).catch(() => {});
  if (!Voice.canListen) { $('speechStatus').textContent = ''; $('speechStatus').innerHTML = label('noSpeech'); $('speechStatus').classList.remove('hidden'); }

  // "?demo=1" (from the landing page) opens with the example. It never touches saved work.
  const query = new URLSearchParams(location.search);
  if (query.get('demo') === '1' && !S.jobs.length) {
    setLang(query.get('lang') === 'hi' ? 'hi' : S.lang || 'ta');
    loadDemo();
  } else if (!S.lang) show('viewLang');
  else { show('viewHome'); setStatus('tap'); render(); }
})();
