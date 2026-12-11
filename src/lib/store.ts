// Storage on the worker's own phone. No login, no server copy.
// Jobs and entries live in localStorage; voice clips (the evidence) in IndexedDB.

import type { AppData } from '@kural/core';
import { sha256Bytes } from '@kural/evidence';

const KEY = 'kural-saatchi-v1';

export const emptyData = (): AppData => ({ lang: null, speechMode: 'ta', jobs: [], activeJobId: null, entries: [] });

let dbPromise: Promise<IDBDatabase> | null = null;

function db() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('no indexedDB'));
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('kural-saatchi-audio', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('clips');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export const browserStore = {
  load(): AppData {
    try {
      const data = { ...emptyData(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
      if (!['ta', 'ta-en', 'hi', 'hi-en', 'en'].includes(data.speechMode)) data.speechMode = data.lang === 'hi' ? 'hi' : data.lang === 'en' ? 'en' : 'ta';
      return data;
    } catch {
      return emptyData();
    }
  },

  save(data: AppData) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Could not save', e);
    }
  },

  /**
   * Save a clip and return its SHA-256, or null if it could not be saved.
   *
   * The digest is computed here, from the bytes actually being written, so the
   * value that goes into the signed record is the value of the stored file -
   * not of something we hoped was the same.
   */
  async putClip(id: string, blob: Blob): Promise<string | null> {
    try {
      const bytes = await blob.arrayBuffer();
      const digest = await sha256Bytes(bytes);
      const d = await db();
      await new Promise<void>((resolve, reject) => {
        const tx = d.transaction('clips', 'readwrite');
        tx.objectStore('clips').put(blob, id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return digest;
    } catch (e) {
      console.warn('Clip not saved', e);
      return null;
    }
  },

  /** The digest of a clip as it is stored right now, for verification. */
  async clipDigest(id: string): Promise<string | null> {
    const blob = await browserStore.getClip(id);
    if (!blob) return null;
    try {
      return await sha256Bytes(await blob.arrayBuffer());
    } catch {
      return null;
    }
  },

  async getClip(id: string): Promise<Blob | null> {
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
  },

  async clearClips() {
    try {
      const d = await db();
      d.transaction('clips', 'readwrite').objectStore('clips').clear();
    } catch {
      /* nothing to clear */
    }
  },

  id: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
};

export type Store = typeof browserStore;
