// The worker's key, held by the worker's phone and nowhere else.
//
// This is the whole architectural claim, so it is worth being precise about what
// it does and does not give you.
//
// The private key is generated with extractable: false, which means the browser
// will refuse to export it — to us, to script injected into our page, to anyone.
// It is stored as a live CryptoKey in IndexedDB (structured clone keeps the
// handle, not the bytes), so it survives a reload without ever existing as
// material we could read, log, back up or be compelled to hand over.
//
// What follows from that: we cannot forge a record. Not "we promise not to" —
// we are not able to. An operator who can rewrite the database still cannot
// produce a signature for the row they rewrote, and verification will say so.
//
// What does NOT follow:
//   - It does not prove the worker told the truth. It proves this device, and
//     only this device, sealed that record. The maistry's countersignature is
//     what addresses truth, and that is a separate piece of work.
//   - It does not survive a lost phone. There is no key escrow by design, so a
//     new phone means a new keyId, and old records stay verifiable only while
//     their public key is still known. Hence publishing the public key in the
//     statement, and keyId per record rather than one key for the chain.
//   - It does not establish WHEN anything happened. The clock is still ours.
//     That needs the RFC 3161 anchor.

import { KEY_ALGORITHM, keyIdOf, publicKeyJwk, type PublicKeyJwk } from './sign.ts';

const DB_NAME = 'kural-saatchi';
const DB_VERSION = 1;
const STORE = 'device-key';
const RECORD_KEY = 'signing';

export interface DeviceKey {
  /** Non-extractable. Pass it to signDigest; it cannot be read. */
  privateKey: CryptoKey;
  /** Publishable, and printed in the statement so anyone can check a record. */
  publicKey: PublicKeyJwk;
  /** Short name for this key, stored on every record it signs. */
  keyId: string;
}

interface StoredKey {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
}

/** IndexedDB is callback-based; everything below wants promises. */
function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, DB_VERSION);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(STORE)) open.result.createObjectStore(STORE);
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab'));
  });
}

async function read(db: IDBDatabase): Promise<StoredKey | undefined> {
  const tx = db.transaction(STORE, 'readonly');
  return await request<StoredKey | undefined>(tx.objectStore(STORE).get(RECORD_KEY));
}

async function write(db: IDBDatabase, value: StoredKey): Promise<void> {
  const tx = db.transaction(STORE, 'readwrite');
  await request(tx.objectStore(STORE).put(value, RECORD_KEY));
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function describe(stored: StoredKey): Promise<DeviceKey> {
  const publicKey = publicKeyJwk(await crypto.subtle.exportKey('jwk', stored.publicKey));
  return { privateKey: stored.privateKey, publicKey, keyId: await keyIdOf(publicKey) };
}

/**
 * The device's signing key, generated on first use and reused after that.
 *
 * Safe to call on every save: the generate path runs once per device.
 */
export async function getOrCreateDeviceKey(): Promise<DeviceKey> {
  const db = await openDb();
  try {
    const existing = await read(db);
    if (existing) return await describe(existing);

    // extractable: false is the load-bearing argument in this file.
    const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, false, ['sign', 'verify']);
    const stored: StoredKey = { privateKey: pair.privateKey, publicKey: pair.publicKey };

    try {
      await write(db, stored);
    } catch (cause) {
      // Private browsing and some embedded webviews refuse to persist a
      // CryptoKey. Signing still works for this session; the caller is told
      // the truth rather than being handed a key that quietly vanishes.
      throw new DeviceKeyNotPersisted(await describe(stored), cause);
    }

    return await describe(stored);
  } finally {
    db.close();
  }
}

/**
 * Thrown when a key was created but could not be saved.
 *
 * The usable key is attached, so a caller may choose to carry on for one
 * session — but records signed with it become unverifiable as soon as the tab
 * closes, so the worker has to be told.
 */
export class DeviceKeyNotPersisted extends Error {
  /** The usable key, so a caller may carry on for this session if it chooses. */
  key: DeviceKey;

  constructor(key: DeviceKey, cause: unknown) {
    super(
      'this device would not store the signing key, so records signed now cannot be re-checked later',
      { cause },
    );
    this.name = 'DeviceKeyNotPersisted';
    this.key = key;
  }
}

/** Whether this browser can hold a device key at all. */
export function deviceKeySupported(): boolean {
  return (
    typeof indexedDB !== 'undefined' &&
    typeof crypto !== 'undefined' &&
    typeof crypto.subtle !== 'undefined'
  );
}
