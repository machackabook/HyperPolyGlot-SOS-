import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalJSON, domainHash, doubleSha256Hex, hashCanonical, merkleProof,
  merkleRoot, sha256Hex, toHex, verifyHmacSha256, hmacSha256,
  verifyLeadingZeroWork, verifyMerkleProof,
} from '../src/services/gaiaCryptoCommitments.mjs';

test('SHA-256 and Bitcoin double-SHA256 vectors', async () => {
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await doubleSha256Hex(''), '5df6e0e2761359d30a8275058e299fcc0381534545f55cf43e41983f5d4c9456');
});

test('domain hash matches the Python commitment implementation', async () => {
  assert.equal(toHex(await domainHash('test', 'payload')),
    '69b2c8442e64c4829e00298102a57e64e764c4ff716f02a388f237a296e93096');
});

test('canonical JSON sorts keys, normalizes NFC and rejects collisions', () => {
  assert.equal(canonicalJSON({z: 1, label: 'e\u0301'}), '{"label":"é","z":1}');
  assert.throws(() => canonicalJSON({'é': 1, 'e\u0301': 2}), /NFC/);
  assert.throws(() => canonicalJSON({value: Infinity}), /Non-finite/);
});

test('canonical JSON matches cross-runtime number and Unicode ordering', () => {
  assert.equal(canonicalJSON({a: 1.0, b: 1e-6, c: 1e-7, d: -2.5}), '{"a":1,"b":0.000001,"c":1e-7,"d":-2.5}');
  assert.throws(() => canonicalJSON({large: 1e20}), /Unsafe integer/);
  assert.equal(canonicalJSON({'𐀀': 1, '': 2}), '{"":2,"𐀀":1}');
  assert.throws(() => canonicalJSON('\ud800'), /surrogate/);
});

test('domain separation produces distinct commitments', async () => {
  assert.notEqual(await hashCanonical('artifact', {v: 1}), await hashCanonical('receipt', {v: 1}));
});

test('Merkle inclusion proofs verify across odd and even trees', async () => {
  for (const values of [['a'], ['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'c', 'd', 'e']]) {
    const root = await merkleRoot(values);
    for (let i = 0; i < values.length; i++) {
      const proof = await merkleProof(values, i);
      assert.equal(await verifyMerkleProof(values[i], proof, root), true);
    }
  }
  const root = await merkleRoot(['a', 'b', 'c']);
  assert.equal(await verifyMerkleProof('tampered', await merkleProof(['a', 'b', 'c'], 1), root), false);
});

test('HMAC receipt verification authenticates exact message bytes', async () => {
  await assert.rejects(() => hmacSha256(new Uint8Array(16), 'receipt'), /32 bytes/);
  const key = new Uint8Array(32).fill(7);
  const mac = await hmacSha256(key, 'receipt');
  assert.equal(await verifyHmacSha256(key, 'receipt', mac), true);
  assert.equal(await verifyHmacSha256(key, 'altered', mac), false);
});

test('proof-of-work verifier is bounded and performs no search', () => {
  assert.equal(verifyLeadingZeroWork(new Uint8Array(32), 255), true);
  assert.equal(verifyLeadingZeroWork(new Uint8Array(32), 256), false);
  assert.equal(verifyLeadingZeroWork(new Uint8Array([1, ...new Uint8Array(31)]), 8), false);
});
