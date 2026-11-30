# GAIA Cryptographic Commitments

[SS][TDOC-META-WRAPPER-V8-§-GAIA-CRYPTO-COMMITMENTS]

Version: 1.0.0
Status: Proposed integration on `gaia-crypto-commitments/finale`

## Shared browser API

`src/services/gaiaCryptoCommitments.mjs` centralizes Web Crypto operations used by browser services:

- `sha256Bytes` / `sha256Hex`: exact-byte SHA-256 checksums.
- `doubleSha256Bytes` / `doubleSha256Hex`: Bitcoin-compatible SHA256(SHA256(data)).
- ``canonicalJSON`: deterministic JSON with Unicode code-point key ordering, NFC normalization, cycle rejection, finite-number checks and safe integer-valued number bounds.
- `domainHash` / `hashCanonical`: length-framed, purpose-specific commitments.
- `merkleRoot`, `merkleProof`, `verifyMerkleProof`: ordered inclusion commitments.
- `hmacSha256`, `verifyHmacSha256`: keyed receipt authentication using externally provisioned secrets.
- `verifyLeadingZeroWork`: bounded proof-of-work claim verification only; it does not mine.

The domain framing and SHA-256 test vector are shared with the Python Golden Atlas Forge implementation. This allows a browser-generated commitment to be verified by the Python toolchain.

## Integrated consumers

- `gaiaNeutronalityV15.mjs`: new events use domain-separated `gaia/neutronality/event/v16` commitments. Previously stored V15 SHA-256 records remain readable through legacy verification.
- `quineMeshService.mjs`: local inference transport payloads use the shared exact-byte SHA-256 verifier and fail closed when Web Crypto is unavailable.
- `public/gaia-absorption-quine.html`: retains raw SHA-256 checksums for exact archived bytes. The page explicitly states that a checksum is not a signature or external trust anchor.
- `bridge/gaia_scribe_worker.mjs`: continues to use Node's built-in SHA-256 for exact local file/content checksums. These are integrity identifiers, not identity attestations.

## Tree-sitter / miner receipt contract

A miner receipt should bind the exact source bytes, parser and grammar identities/versions, bounded parse metrics, normalized snapshot commitment, worker receipt commitment, evidence state and provenance-ledger record. Merkle inclusion proves only that a record belongs to a committed batch; it does not prove parser correctness, process isolation, license compliance or execution safety.

Golden Atlas currently validates Tree-sitter worker snapshots only. No native parser worker or grammar runtime is activated by this change. A trusted supervisor must verify worker identity, isolation, network policy, resource limits and any signature before evidence can be upgraded from UNKNOWN.

## Cryptographic boundaries

- SHA-256 and double-SHA256 are hashes, not encryption.
- HMAC proves possession of a shared secret; it is not a public-key signature.
- A browser-held key is not a trusted signing authority.
- Web Crypto ECDSA support does not provide Bitcoin secp256k1 compatibility. Do not substitute P-256.
- The supplied pure-Python secp256k1 sample is educational reference code, not production wallet or consensus software.
- No code here searches for private keys, unlocks wallets, signs transactions, broadcasts payments or mines spendable cryptocurrency.
- GitHub Pages is a public static frontend. Never embed private keys, API secrets or supervisor signing keys in it.

## Verification

Run:

```sh
npm run test:crypto
```

The test suite checks standard SHA-256/double-SHA256 vectors, cross-runtime domain framing, canonicalization, Merkle inclusion and tamper rejection, HMAC verification and bounded proof verification.

## SS footer

The Architect / Nexus / Cryptic News LLC / Project: The Nexus Generation: GaiaSSoul
SERIES: The Nexus of Gaia / ID: 137451921129154222|040592|433855274
