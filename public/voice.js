// Voice in and out.
// Listening: the browser's speech recognition (Chrome supports ta-IN and hi-IN, no key needed),
// while the same microphone is recorded so the worker's own voice is kept as evidence.
// Speaking: the browser's text-to-speech; if no Tamil/Hindi voice is installed, text only.

const Voice = (() => {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canListen = Boolean(Recognition);
  const canRecord = Boolean(navigator.mediaDevices && window.MediaRecorder);

  /**
   * Listen once. Resolves with { transcript, alternatives, audio (Blob|null), error }.
   * error is one of: 'no-speech', 'not-allowed', 'unsupported', 'network', or null.
   */
  function listen(lang, { onStart } = {}) {
    return new Promise(async (resolve) => {
      let stream = null;
      let recorder = null;
      const chunks = [];

      if (canRecord) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          recorder = new MediaRecorder(stream);
          recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
          recorder.start();
        } catch (e) {
          if (e.name === 'NotAllowedError') return resolve({ error: 'not-allowed' });
        }
      }

      const finish = (result) => {
        const done = () => {
          if (stream) stream.getTracks().forEach((t) => t.stop());
          const audio = chunks.length ? new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }) : null;
          resolve({ ...result, audio });
        };
        if (recorder && recorder.state !== 'inactive') { recorder.onstop = done; recorder.stop(); } else done();
      };

      if (!canListen) {
        // No recognition: record 5 seconds of audio so a maistry clip can still be kept.
        onStart && onStart();
        setTimeout(() => finish({ error: 'unsupported' }), 5000);
        return;
      }

      const rec = new Recognition();
      rec.lang = lang;
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      rec.continuous = false; // stops by itself after a pause in speech
      let got = null;
      let err = null;
      rec.onstart = () => onStart && onStart();
      rec.onresult = (e) => {
        const res = e.results[0];
        got = {
          transcript: res[0].transcript,
          confidence: res[0].confidence,
          alternatives: Array.from(res).map((a) => a.transcript),
        };
      };
      rec.onerror = (e) => { err = e.error; };
      rec.onend = () => finish(got ? { ...got, error: null } : { error: err || 'no-speech' });
      try { rec.start(); } catch { finish({ error: 'no-speech' }); }
    });
  }

  // Record without recognition, for the maistry's confirmation (any language).
  function recordClip(seconds = 6) {
    return new Promise(async (resolve) => {
      if (!canRecord) return resolve(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        const chunks = [];
        recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          resolve(chunks.length ? new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }) : null);
        };
        recorder.start();
        setTimeout(() => recorder.state !== 'inactive' && recorder.stop(), seconds * 1000);
      } catch {
        resolve(null);
      }
    });
  }

  let voices = [];
  function loadVoices() { voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; }
  if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

  function hasVoice(lang) {
    return voices.some((v) => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
  }

  // Speak a reply. Resolves when finished (or immediately if no voice is available).
  function speak(text, lang) {
    return new Promise((resolve) => {
      if (!window.speechSynthesis || !hasVoice(lang)) return resolve(false);
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      const v = voices.find((x) => x.lang === lang) || voices.find((x) => x.lang.startsWith(lang.slice(0, 2)));
      if (v) u.voice = v;
      u.rate = 0.95;
      u.onend = () => resolve(true);
      u.onerror = () => resolve(false);
      speechSynthesis.speak(u);
      setTimeout(() => resolve(true), 15000); // never hang the flow
    });
  }

  function play(blob) {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    a.onended = () => URL.revokeObjectURL(url);
    a.play();
  }

  return { listen, recordClip, speak, play, canListen, canRecord, hasVoice };
})();
