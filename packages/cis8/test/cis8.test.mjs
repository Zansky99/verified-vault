// Tests for packages/cis8 — canonical bytes, Ed25519 sign/verify roundtrip.
// All keys are generated ephemeral at runtime (generateKeyPairSync) and
// discarded after the run. No private key material is committed anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base58Decode,
  base58Encode,
  buildCanonicalBytes,
  createBinding,
  generateEphemeralKeypair,
  parseCanonicalBytes,
  publicKeyToBase58,
  publicKeyToHex,
  signBinding,
  verifyBinding,
  CAIP2_TESTNET,
  VAULT_AGENT,
} from '../src/cis8.mjs';

const CONCORDIUM_ACCOUNT = '4L8Lx9vXkQyQeQJvQYQYQYQYQYQYQYQYQYQYQYQYQYQYQYQYQYQYQ';
const OTHER_ACCOUNT = '3xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';

test('canonical bytes are deterministic and field-ordered', () => {
  const { publicKey } = generateEphemeralKeypair();
  const a = buildCanonicalBytes({ publicKey, concordiumAccount: CONCORDIUM_ACCOUNT });
  const b = buildCanonicalBytes({ publicKey, concordiumAccount: CONCORDIUM_ACCOUNT });
  assert.equal(a.toString('hex'), b.toString('hex'));
  assert.equal(
    a.toString('utf8'),
    [
      'CIS8-BINDING-V1',
      'namespace=near:testnet',
      'key_type=ed25519',
      `public_key=${publicKeyToBase58(publicKey)}`,
      `concordium_account=${CONCORDIUM_ACCOUNT}`,
      `chain=${CAIP2_TESTNET}`,
    ].join('\n'),
  );
});

test('canonical bytes change when any field changes', () => {
  const { publicKey } = generateEphemeralKeypair();
  const base = buildCanonicalBytes({ publicKey, concordiumAccount: CONCORDIUM_ACCOUNT });
  const otherAccount = buildCanonicalBytes({ publicKey, concordiumAccount: OTHER_ACCOUNT });
  assert.notEqual(base.toString('hex'), otherAccount.toString('hex'));
  const { publicKey: otherKey } = generateEphemeralKeypair();
  const otherKeyBytes = buildCanonicalBytes({ publicKey: otherKey, concordiumAccount: CONCORDIUM_ACCOUNT });
  assert.notEqual(base.toString('hex'), otherKeyBytes.toString('hex'));
  const otherChain = buildCanonicalBytes({ publicKey, concordiumAccount: CONCORDIUM_ACCOUNT, chain: 'ccd:9dd9ca4d19e9393877d2c44b70f89acb' });
  assert.notEqual(base.toString('hex'), otherChain.toString('hex'));
});

test('parseCanonicalBytes round-trips buildCanonicalBytes', () => {
  const { publicKey } = generateEphemeralKeypair();
  const bytes = buildCanonicalBytes({ publicKey, concordiumAccount: CONCORDIUM_ACCOUNT });
  const parsed = parseCanonicalBytes(bytes);
  assert.equal(parsed.namespace, 'near:testnet');
  assert.equal(parsed.keyType, 'ed25519');
  assert.equal(parsed.publicKeyBase58, publicKeyToBase58(publicKey));
  assert.equal(parsed.concordiumAccount, CONCORDIUM_ACCOUNT);
  assert.equal(parsed.chain, CAIP2_TESTNET);
  assert.throws(() => parseCanonicalBytes(Buffer.from('not a binding')), /CIS8-BINDING-V1/);
});

test('base58 codec round-trips and matches the vault agent key', () => {
  const raw = base58Decode(VAULT_AGENT.publicKeyBase58);
  assert.equal(raw.length, 32);
  assert.equal(base58Encode(raw), VAULT_AGENT.publicKeyBase58);
  assert.equal(publicKeyToHex(VAULT_AGENT.publicKeyBase58).length, 64);
  assert.throws(() => base58Decode('0OIl'), /invalid character/);
});

test('sign + verify roundtrip passes (KeyObject keys)', () => {
  const { publicKey, privateKey } = generateEphemeralKeypair();
  const bytes = buildCanonicalBytes({ publicKey, concordiumAccount: CONCORDIUM_ACCOUNT });
  const signatureHex = signBinding(privateKey, bytes);
  assert.equal(signatureHex.length, 128); // 64 bytes hex
  assert.equal(verifyBinding({ publicKey, canonicalBytes: bytes, signature: signatureHex }), true);
});

test('sign + verify roundtrip passes (base58 public key, seed private key)', () => {
  const { publicKey, privateKey } = generateEphemeralKeypair();
  const publicKeyBase58 = publicKeyToBase58(publicKey);
  const seed = Buffer.from(privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32));
  const bytes = buildCanonicalBytes({ publicKey: publicKeyBase58, concordiumAccount: CONCORDIUM_ACCOUNT });
  const signatureHex = signBinding(seed, bytes);
  assert.equal(verifyBinding({ publicKey: publicKeyBase58, canonicalBytes: bytes, signature: signatureHex }), true);
  // Hex public key also verifies the same signature.
  assert.equal(verifyBinding({ publicKey: publicKeyToHex(publicKey), canonicalBytes: bytes, signature: signatureHex }), true);
});

test('tampered bytes fail verification', () => {
  const { publicKey, privateKey } = generateEphemeralKeypair();
  const bytes = buildCanonicalBytes({ publicKey, concordiumAccount: CONCORDIUM_ACCOUNT });
  const signatureHex = signBinding(privateKey, bytes);
  const tampered = buildCanonicalBytes({ publicKey, concordiumAccount: OTHER_ACCOUNT });
  assert.equal(verifyBinding({ publicKey, canonicalBytes: tampered, signature: signatureHex }), false);
  // Single-byte flip in the signed message also fails.
  const flipped = Buffer.from(bytes);
  flipped[flipped.length - 1] ^= 1;
  assert.equal(verifyBinding({ publicKey, canonicalBytes: flipped, signature: signatureHex }), false);
});

test('tampered signature and wrong key fail verification', () => {
  const { publicKey, privateKey } = generateEphemeralKeypair();
  const bytes = buildCanonicalBytes({ publicKey, concordiumAccount: CONCORDIUM_ACCOUNT });
  const signatureHex = signBinding(privateKey, bytes);
  const badSig = signatureHex.slice(0, -2) + (signatureHex.endsWith('00') ? '01' : '00');
  assert.equal(verifyBinding({ publicKey, canonicalBytes: bytes, signature: badSig }), false);
  const { publicKey: otherKey } = generateEphemeralKeypair();
  assert.equal(verifyBinding({ publicKey: otherKey, canonicalBytes: bytes, signature: signatureHex }), false);
});

test('createBinding returns a complete, verifiable binding object', () => {
  const { publicKey, privateKey } = generateEphemeralKeypair();
  const binding = createBinding({ privateKey, publicKey, concordiumAccount: CONCORDIUM_ACCOUNT });
  assert.equal(binding.proofScheme, 'solana-ed25519');
  assert.equal(binding.namespace, 'near:testnet');
  assert.equal(binding.keyType, 'ed25519');
  assert.equal(
    verifyBinding({ publicKey, canonicalBytes: binding.canonicalBytes, signature: binding.signatureHex }),
    true,
  );
  assert.equal(parseCanonicalBytes(binding.canonicalBytes).concordiumAccount, CONCORDIUM_ACCOUNT);
});
