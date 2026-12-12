// Getting the device's key, and saying plainly when there isn't one.
//
// A worker whose browser will not hold a key must still be able to record their
// wage. Losing the day's record is a far worse outcome than losing the seal, so
// failure here returns null rather than throwing, and the record is saved
// unsealed. `seq` being absent on an entry is how the rest of the app knows.

import {
  DeviceKeyNotPersisted,
  deviceKeySupported,
  getOrCreateDeviceKey,
  type PublicKeyJwk,
  type Signer,
} from '@kural/evidence';

export interface Sealer extends Signer {
  publicKey: PublicKeyJwk;
  /** True when the key survives a reload. False means this session only. */
  persistent: boolean;
}

let cached: Promise<Sealer | null> | null = null;

/** The device's sealer, or null if this browser cannot sign. Cached per page. */
export function deviceSealer(): Promise<Sealer | null> {
  cached ??= (async () => {
    if (!deviceKeySupported()) return null;
    try {
      const key = await getOrCreateDeviceKey();
      return { ...key, persistent: true };
    } catch (e) {
      if (e instanceof DeviceKeyNotPersisted) {
        // Usable now, gone on reload. Worth signing with and worth warning about.
        console.warn(e.message);
        return { ...e.key, persistent: false };
      }
      console.warn('No signing key on this device', e);
      return null;
    }
  })();
  return cached;
}
