// Storage on the worker's own phone. No login, no server copy.
// Jobs and entries live in localStorage; voice clips (the evidence) in IndexedDB.

const Store = (() => {
  const KEY = 'kural-saatchi-v1';

  const empty = () => ({ lang: null, jobs: [], activeJobId: null, entries: [] });

  function load() {
    try {
      return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    } catch {
      return empty();
    }
  }

  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Could not save', e); }
  }

  // ---- Voice clips ----
  let dbPromise = null;
  function db() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('no indexedDB'));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('kural-saatchi-audio', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('clips');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function putClip(id, blob) {
    try {
      const d = await db();
      await new Promise((resolve, reject) => {
        const tx = d.transaction('clips', 'readwrite');
        tx.objectStore('clips').put(blob, id);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch (e) {
      console.warn('Clip not saved', e);
      return false;
    }
  }

  async function getClip(id) {
    try {
      const d = await db();
      return await new Promise((resolve, reject) => {
        const req = d.transaction('clips').objectStore('clips').get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function clearClips() {
    try {
      const d = await db();
      d.transaction('clips', 'readwrite').objectStore('clips').clear();
    } catch { /* nothing to clear */ }
  }

  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  return { load, save, empty, putClip, getClip, clearClips, id };
})();
