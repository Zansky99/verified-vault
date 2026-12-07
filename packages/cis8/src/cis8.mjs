// NEAR ↔ Concordium binding via CIS-8 (External Key Registry).
//
// The vault agent lives on NEAR (agent2.agentvault-owner.testnet, ed25519
// key ed25519:GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt). CIS-8 records a
// cryptographically proven binding between a Concordium account and an
// external public key. The Concordium Agent Registry MCP builder accepts
//   namespace: "near:testnet", key_type: "ed25519",
//   proof_scheme: "solana-ed25519"
// i.e. a raw Ed25519 signature over canonical bytes — exactly what a NEAR
// ed25519 key can produce.
//
// This module defines the canonical bytes format ("Verified Vault canonical
// format v1", documented below), signs it with node:crypto Ed25519, and
// verifies the proof. It does NOT talk to the chain: whether the deployed
// CIS-8 contract on testnet <12801,0> accepts this exact byte layout is
// STILL UNTESTED (it needs the owner's Concordium account + a signature
// from the NEAR agent key). See README.md and docs/CIS8-NEAR-BINDING.md.
//
// No private key material is ever stored here. Tests generate ephemeral
// keypairs at runtime and discard them.

import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';

// ---------------------------------------------------------------------------
// Constants (from README / ARCHITECTURE — testnet facts verified 19 Nov 2026)
// ---------------------------------------------------------------------------

export const CIS8_TESTNET = { index: 12801, subindex: 0 };
export const CIS8004_TESTNET = { index: 12802, subindex: 0 };
export const CAIP2_TESTNET = 'ccd:4221332d34e1694168c2a0c0b3fd0f27';
export const NEAR_TESTNET_NAMESPACE = 'near:testnet';
export const KEY_TYPE_ED25519 = 'ed25519';
export const PROOF_SCHEME_SOLANA_ED25519 = 'solana-ed25519';

/** The vault agent's NEAR identity (public information). */
export const VAULT_AGENT = {
  nearAccountId: 'agent2.agentvault-owner.testnet',
  /** Base58 ed25519 public key, NEAR style (no "ed25519:" prefix here). */
  publicKeyBase58: 'GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt',
};

// ---------------------------------------------------------------------------
// Base58 (Bitcoin alphabet) — NEAR ed25519 keys are base58-encoded.
// Small self-contained codec so this package has zero dependencies.
// ---------------------------------------------------------------------------

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Encode(bytes) {
  const input = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  let zeroes = 0;
  while (zeroes < input.length && input[zeroes] === 0) zeroes++;
  // BigInt conversion: simple and correct for 32-byte keys.
  let n = 0n;
  for (const b of input) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) {
    out = BASE58_ALPHABET[Number(n % 58n)] + out;
    n /= 58n;
  }
  return '1'.repeat(zeroes) + out;
}

export function base58Decode(str) {
  if (typeof str !== 'string' || str.length === 0) {
    throw new Error('base58Decode: expected a non-empty string');
  }
  let zeroes = 0;
  while (zeroes < str.length && str[zeroes] === '1') zeroes++;
  let n = 0n;
  for (const ch of str) {
    const digit = BASE58_ALPHABET.indexOf(ch);
    if (digit === -1) throw new Error(`base58Decode: invalid character ${JSON.stringify(ch)}`);
    n = n * 58n + BigInt(digit);
  }
  const bytes = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  return Buffer.concat([Buffer.alloc(zeroes), Buffer.from(bytes)]);
}

// ---------------------------------------------------------------------------
// Key handling
// ---------------------------------------------------------------------------

// PKCS#8 DER prefix for an Ed25519 private key (RFC 8410). Lets us build a
// KeyObject from a raw 32-byte seed without any dependency.
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

function toPrivateKeyObject(privateKey) {
  if (privateKey && typeof privateKey === 'object' && privateKey.type === 'private') return privateKey;
  const seed = toRawBytes(privateKey, 'private key');
  if (seed.length !== 32) throw new Error('private key seed must be 32 bytes');
  return createPrivateKey({ key: Buffer.concat([ED25519_PKCS8_PREFIX, seed]), format: 'der', type: 'pkcs8' });
}

function toRawBytes(key, label) {
  if (Buffer.isBuffer(key) || key instanceof Uint8Array) {
    const buf = Buffer.from(key);
    if (buf.length === 32) return buf;
    throw new Error(`${label}: raw bytes must be 32 bytes, got ${buf.length}`);
  }
  if (key && typeof key === 'object' && (key.type === 'public' || key.type === 'private')) {
    // SPKI DER for a public key ends with the 32 raw bytes; PKCS#8 DER for a
    // private key ends with the 32-byte seed.
    const der = key.export({ format: 'der', type: key.type === 'public' ? 'spki' : 'pkcs8' });
    return Buffer.from(der.subarray(der.length - 32));
  }
  if (typeof key === 'string') {
    const s = key.startsWith('ed25519:') ? key.slice('ed25519:'.length) : key;
    if (/^[0-9a-fA-F]{64}$/.test(s)) return Buffer.from(s, 'hex');
    return base58Decode(s);
  }
  throw new Error(`${label}: unsupported key format (expected KeyObject, 32-byte Buffer, hex, or base58)`);
}

/** Raw 32-byte public key → NEAR-style base58 string (no prefix). */
export function publicKeyToBase58(publicKey) {
  return base58Encode(toRawBytes(publicKey, 'public key'));
}

/** Raw 32-byte public key → lowercase hex string. */
export function publicKeyToHex(publicKey) {
  return toRawBytes(publicKey, 'public key').toString('hex');
}

/** Generate an ephemeral Ed25519 keypair (for tests / local trials only). */
export function generateEphemeralKeypair() {
  return generateKeyPairSync('ed25519');
}

// ---------------------------------------------------------------------------
// Canonical bytes — "Verified Vault canonical format v1"
//
// Line-based, fixed field order, LF separators, no trailing newline:
//
//   CIS8-BINDING-V1
//   namespace=<namespace>
//   key_type=<key_type>
//   public_key=<base58 ed25519 public key, NEAR style>
//   concordium_account=<base58check Concordium account address>
//   chain=<CAIP-2 chain id, e.g. ccd:4221332d34e1694168c2a0c0b3fd0f27>
//
// The domain separator line ("CIS8-BINDING-V1") stops this signature being
// replayed as a signature over some other message. Every field is
// length-implicit (one line each) so there is exactly one byte string per
// binding. The proof is a raw Ed25519 signature over these exact bytes —
// the "solana-ed25519" scheme: sign the message bytes directly, no prefix.
// ---------------------------------------------------------------------------

export const CANONICAL_FORMAT_VERSION = 'CIS8-BINDING-V1';

export function buildCanonicalBytes({
  namespace = NEAR_TESTNET_NAMESPACE,
  keyType = KEY_TYPE_ED25519,
  publicKey,
  concordiumAccount,
  chain = CAIP2_TESTNET,
} = {}) {
  if (!publicKey) throw new Error('buildCanonicalBytes: publicKey is required');
  if (!concordiumAccount) throw new Error('buildCanonicalBytes: concordiumAccount is required');
  const publicKeyBase58 = publicKeyToBase58(publicKey);
  const lines = [
    CANONICAL_FORMAT_VERSION,
    `namespace=${namespace}`,
    `key_type=${keyType}`,
    `public_key=${publicKeyBase58}`,
    `concordium_account=${concordiumAccount}`,
    `chain=${chain}`,
  ];
  return Buffer.from(lines.join('\n'), 'utf8');
}

/** Parse canonical bytes back into their fields (throws on bad format). */
export function parseCanonicalBytes(bytes) {
  const text = Buffer.isBuffer(bytes) ? bytes.toString('utf8') : String(bytes);
  const lines = text.split('\n');
  if (lines.length !== 6 || lines[0] !== CANONICAL_FORMAT_VERSION) {
    throw new Error('parseCanonicalBytes: not CIS8-BINDING-V1 canonical bytes');
  }
  const fields = {};
  for (const line of lines.slice(1)) {
    const eq = line.indexOf('=');
    if (eq === -1) throw new Error(`parseCanonicalBytes: malformed line ${JSON.stringify(line)}`);
    fields[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return {
    namespace: fields.namespace,
    keyType: fields.key_type,
    publicKeyBase58: fields.public_key,
    concordiumAccount: fields.concordium_account,
    chain: fields.chain,
  };
}

// ---------------------------------------------------------------------------
// Sign / verify (proof_scheme: solana-ed25519)
// ---------------------------------------------------------------------------

/**
 * Sign canonical bytes with an Ed25519 private key.
 * `privateKey` may be a KeyObject, a 32-byte seed (Buffer/hex), or a
 * base58 seed. Returns the raw 64-byte signature as a lowercase hex string.
 */
export function signBinding(privateKey, canonicalBytes) {
  const keyObject = toPrivateKeyObject(privateKey);
  const data = Buffer.isBuffer(canonicalBytes) ? canonicalBytes : Buffer.from(canonicalBytes);
  return sign(null, data, keyObject).toString('hex');
}

/**
 * Verify an Ed25519 proof over canonical bytes.
 * `publicKey` may be a KeyObject, 32 raw bytes, hex, or base58.
 * `signature` may be a hex string or Buffer. Returns true/false, never throws
 * for a bad signature — only for malformed inputs.
 */
export function verifyBinding({ publicKey, canonicalBytes, signature }) {
  const raw = toRawBytes(publicKey, 'public key');
  const keyObject = createPublicKey({
    key: Buffer.concat([
      // SPKI DER prefix for an Ed25519 public key (RFC 8410).
      Buffer.from('302a300506032b6570032100', 'hex'),
      raw,
    ]),
    format: 'der',
    type: 'spki',
  });
  const data = Buffer.isBuffer(canonicalBytes) ? canonicalBytes : Buffer.from(canonicalBytes);
  const sig = typeof signature === 'string' ? Buffer.from(signature, 'hex') : Buffer.from(signature);
  if (sig.length !== 64) return false;
  try {
    return verify(null, data, keyObject, sig);
  } catch {
    return false;
  }
}

/**
 * Convenience: build the canonical bytes for a binding and sign them.
 * Returns { canonicalBytes, canonicalBytesHex, publicKeyBase58, signatureHex }.
 */
export function createBinding({ privateKey, publicKey, ...binding }) {
  const canonicalBytes = buildCanonicalBytes({ publicKey, ...binding });
  const signatureHex = signBinding(privateKey, canonicalBytes);
  return {
    canonicalBytes,
    canonicalBytesHex: canonicalBytes.toString('hex'),
    canonicalBytesUtf8: canonicalBytes.toString('utf8'),
    publicKeyBase58: publicKeyToBase58(publicKey),
    signatureHex,
    namespace: binding.namespace ?? NEAR_TESTNET_NAMESPACE,
    keyType: binding.keyType ?? KEY_TYPE_ED25519,
    proofScheme: PROOF_SCHEME_SOLANA_ED25519,
  };
}

/** SHA-256 hex of a Buffer — handy for pinning a proof alongside a card. */
export function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}
