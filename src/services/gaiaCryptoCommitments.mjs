/** GAIA browser cryptographic commitments.
 * Web Crypto only; no private keys, custom curve arithmetic or network calls.
 * Hashes establish byte identity/inclusion, not source safety or consensus.
 */
export const GAIA_CRYPTO_SCHEMA = 'gaia-crypto-commitment/v1';
const encoder = new TextEncoder();
const MAX_TAG_BYTES = 128;
const MAX_MERKLE_LEAVES = 100000;

function compareCodePoints(a, b) {
  const aa = Array.from(a, ch => ch.codePointAt(0));
  const bb = Array.from(b, ch => ch.codePointAt(0));
  for (let i = 0; i < Math.min(aa.length, bb.length); i++) if (aa[i] !== bb[i]) return aa[i] - bb[i];
  return aa.length - bb.length;
}

export function canonicalJSON(value) {
  const active = new Set();
  function normalize(item) {
    if (item === null || typeof item === 'boolean') return item;
    if (typeof item === 'string') {
      const normalized = item.normalize('NFC');
      for (const ch of normalized) { const cp = ch.codePointAt(0); if (cp >= 0xd800 && cp <= 0xdfff) throw new TypeError('Unpaired Unicode surrogate'); }
      return normalized;
    }
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) throw new TypeError('Non-finite JSON number');
      if (Number.isInteger(item) && !Number.isSafeInteger(item)) throw new RangeError('Unsafe integer-valued number');
      return item;
    }
    if (Array.isArray(item)) {
      if (active.has(item)) throw new TypeError('Cyclic JSON value');
      active.add(item);
      const out = item.map(normalize);
      active.delete(item);
      return out;
    }
    if (typeof item === 'object' && Object.getPrototypeOf(item) === Object.prototype) {
      if (active.has(item)) throw new TypeError('Cyclic JSON value');
      active.add(item);
      const out = Object.create(null);
      for (const key of Object.keys(item)) {
        const normalizedKey = key.normalize('NFC');
        for (const ch of normalizedKey) { const cp = ch.codePointAt(0); if (cp >= 0xd800 && cp <= 0xdfff) throw new TypeError('Unpaired Unicode surrogate'); }
        if (Object.hasOwn(out, normalizedKey)) throw new TypeError('NFC key collision');
        out[normalizedKey] = normalize(item[key]);
      }
      active.delete(item);
      return Object.fromEntries(Object.entries(out).sort(([a], [b]) => compareCodePoints(a, b)));
    }
    throw new TypeError('Only JSON-compatible values are accepted');
  }
  return JSON.stringify(normalize(value));
}

export function toHex(bytes) {
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

export function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 || !/^[0-9a-f]*$/i.test(hex)) {
    throw new TypeError('Expected even-length hexadecimal');
  }
  return Uint8Array.from(hex.match(/.{2}/g) || [], pair => parseInt(pair, 16));
}

function requireSubtle() {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto is unavailable; use a secure context');
  return globalThis.crypto.subtle;
}

export async function sha256Bytes(input) {
  const bytes = typeof input === 'string' ? encoder.encode(input) : new Uint8Array(input);
  return new Uint8Array(await requireSubtle().digest('SHA-256', bytes));
}

export async function sha256Hex(input) {
  return toHex(await sha256Bytes(input));
}

export async function doubleSha256Bytes(input) {
  return sha256Bytes(await sha256Bytes(input));
}

export async function doubleSha256Hex(input) {
  return toHex(await doubleSha256Bytes(input));
}

export async function domainHash(tag, payload) {
  if (typeof tag !== 'string' || !tag) throw new TypeError('Domain tag required');
  const tagBytes = encoder.encode(tag);
  const data = typeof payload === 'string' ? encoder.encode(payload) : new Uint8Array(payload);
  if (tagBytes.length > MAX_TAG_BYTES) throw new RangeError('Domain tag too long');
  const framed = new Uint8Array(10 + tagBytes.length + data.length);
  const view = new DataView(framed.buffer);
  view.setUint16(0, tagBytes.length, false);
  framed.set(tagBytes, 2);
  view.setBigUint64(2 + tagBytes.length, BigInt(data.length), false);
  framed.set(data, 10 + tagBytes.length);
  return sha256Bytes(concat(encoder.encode('GAIA\0' + GAIA_CRYPTO_SCHEMA + '\0'), framed));
}

export async function hashCanonical(tag, value) {
  return toHex(await domainHash(tag, canonicalJSON(value)));
}

function concat(...parts) {
  const length = parts.reduce((n, part) => n + part.length, 0);
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}

async function merkleLeaf(data) {
  return domainHash('merkle/leaf', data);
}
async function merkleNode(left, right) {
  if (left.length !== 32 || right.length !== 32) throw new TypeError('Merkle node must be 32 bytes');
  return domainHash('merkle/node', concat(left, right));
}

export async function merkleRoot(items) {
  if (!Array.isArray(items) || items.length > MAX_MERKLE_LEAVES) throw new RangeError('Invalid Merkle leaf set');
  if (!items.length) return domainHash('merkle/empty', new Uint8Array());
  let level = await Promise.all(items.map(merkleLeaf));
  while (level.length > 1) {
    if (level.length % 2) level.push(level[level.length - 1]);
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(await merkleNode(level[i], level[i + 1]));
    level = next;
  }
  return level[0];
}

export async function merkleProof(items, leafIndex) {
  if (!Array.isArray(items) || !items.length || items.length > MAX_MERKLE_LEAVES ||
      !Number.isSafeInteger(leafIndex) || leafIndex < 0 || leafIndex >= items.length) {
    throw new RangeError('Invalid Merkle proof request');
  }
  let level = await Promise.all(items.map(merkleLeaf));
  let index = leafIndex;
  const siblings = [];
  while (level.length > 1) {
    if (level.length % 2) level.push(level[level.length - 1]);
    siblings.push(level[index ^ 1]);
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(await merkleNode(level[i], level[i + 1]));
    level = next;
    index = Math.floor(index / 2);
  }
  return { schema: 'gaia-merkle-proof/v1', leafIndex, leafCount: items.length, siblings: siblings.map(toHex) };
}

export async function verifyMerkleProof(item, proof, expectedRoot) {
  if (!proof || proof.schema !== 'gaia-merkle-proof/v1' ||
      !Number.isSafeInteger(proof.leafCount) || proof.leafCount < 1 ||
      proof.leafCount > MAX_MERKLE_LEAVES ||
      !Number.isSafeInteger(proof.leafIndex) || proof.leafIndex < 0 ||
      proof.leafIndex >= proof.leafCount || !Array.isArray(proof.siblings)) return false;
  let width = proof.leafCount, index = proof.leafIndex, step = 0;
  let current = await merkleLeaf(item);
  while (width > 1) {
    if (step >= proof.siblings.length) return false;
    let sibling;
    try { sibling = fromHex(proof.siblings[step]); } catch { return false; }
    if (sibling.length !== 32) return false;
    if (index % 2) current = await merkleNode(sibling, current);
    else {
      if (index + 1 >= width && toHex(sibling) !== toHex(current)) return false;
      current = await merkleNode(current, sibling);
    }
    index = Math.floor(index / 2);
    width = Math.ceil(width / 2);
    step++;
  }
  return step === proof.siblings.length && toHex(current) === toHex(new Uint8Array(expectedRoot));
}

export function verifyLeadingZeroWork(digest, zeroBits) {
  const bytes = new Uint8Array(digest);
  if (bytes.length !== 32 || !Number.isSafeInteger(zeroBits) || zeroBits < 0 || zeroBits > 255) return false;
  const whole = Math.floor(zeroBits / 8), remainder = zeroBits % 8;
  for (let i = 0; i < whole; i++) if (bytes[i] !== 0) return false;
  return remainder === 0 || (bytes[whole] >>> (8 - remainder)) === 0;
}

export async function hmacSha256(keyBytes, message) {
  if (new Uint8Array(keyBytes).length < 32) throw new RangeError('HMAC key must be at least 32 bytes');
  const key = await requireSubtle().importKey('raw', new Uint8Array(keyBytes),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await requireSubtle().sign('HMAC', key,
    typeof message === 'string' ? encoder.encode(message) : new Uint8Array(message)));
}

export async function verifyHmacSha256(keyBytes, message, signatureBytes) {
  if (new Uint8Array(keyBytes).length < 32) return false;
  const key = await requireSubtle().importKey('raw', new Uint8Array(keyBytes),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return requireSubtle().verify('HMAC', key, new Uint8Array(signatureBytes),
    typeof message === 'string' ? encoder.encode(message) : new Uint8Array(message));
}
