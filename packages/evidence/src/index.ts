// The public surface of @kural/evidence.
//
// Why this is a package and not a folder in the app: the identical code has to
// run on the worker's phone (where the record is sealed and signed) and in a
// verifier (where it is checked). One implementation, two places, no drift.

export { canonicalise, type Canonical } from './canonical.ts';
export { GENESIS, sha256Bytes, sha256Record } from './hash.ts';
export {
  KEY_ALGORITHM,
  keyIdOf,
  publicKeyJwk,
  signDigest,
  verifyDigest,
  type PublicKeyJwk,
} from './sign.ts';
export {
  DeviceKeyNotPersisted,
  deviceKeySupported,
  getOrCreateDeviceKey,
  type DeviceKey,
} from './device-key.ts';
export {
  TIMESTAMP_QUERY_TYPE,
  TIMESTAMP_REPLY_TYPE,
  TimestampError,
  buildTimestampRequest,
  parseTimestampResponse,
  type Anchor,
  type TimestampRequest,
  type TimestampToken,
} from './timestamp.ts';
export {
  attestationDigest,
  bindDigest,
  isPhoneAttestation,
  maskPhone,
  signAttestation,
  verifyAttestation,
  type PhoneAttestation,
  type SignedAttestation,
} from './attest.ts';
export {
  seal,
  verifyChain,
  type ChainVerdict,
  type Problem,
  type RecordVerdict,
  type Sealed,
  type SealedBody,
  type Signer,
} from './chain.ts';
export {
  countersign,
  decodeAnswer,
  decodeRequest,
  encodeAnswer,
  encodeRequest,
  verifyCountersignature,
  type Countersignature,
  type SignRequest,
  type SignRole,
  type SignVerdict,
} from './countersign.ts';
