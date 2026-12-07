// The public surface of @kural/evidence.
//
// Why this is a package and not a folder in the app: the identical code has to
// run on the worker's phone (where the record is sealed) and in a verifier
// (where it is checked). One implementation, two places, no drift.

export { canonicalise, type Canonical } from './canonical.ts';
export { GENESIS, sha256Bytes, sha256Record } from './hash.ts';
export {
  seal,
  verifyChain,
  type ChainVerdict,
  type Problem,
  type RecordVerdict,
  type Sealed,
  type SealedBody,
} from './chain.ts';
