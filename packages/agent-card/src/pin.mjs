// Agent card pinning helper for Verified Vault.
//
// An ERC-8004 / A2A agent card is a JSON document describing the agent.
// The Concordium Agent Registry (CIS-8004) stores the SHA-256 of the card
// on-chain as `metadata_hash`, so anyone can re-fetch the card and check
// the hash matches — that is the trustless part of the badge check
// (see packages/verifier/src/verifier.mjs).
//
// Canonicalization: recursively sort object keys (arrays keep their order),
// then JSON.stringify with no whitespace. The hash is SHA-256 over the
// UTF-8 bytes of that canonical string. Same card → same bytes → same pin,
// regardless of key order or formatting in the source file.
// Uses only node:crypto — zero dependencies.

import { createHash } from 'node:crypto';

/** Recursively sort object keys; arrays keep order, primitives pass through. */
export function canonicalize(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = canonicalize(value[key]);
  return out;
}

/** Canonical JSON string for a card (sorted keys, no whitespace). */
export function canonicalJson(card) {
  return JSON.stringify(canonicalize(card));
}

/** SHA-256 hex of the canonical JSON of a card. This is the on-chain pin. */
export function pinCard(card) {
  return createHash('sha256').update(canonicalJson(card), 'utf8').digest('hex');
}

/** Convenience: pin + canonical bytes for a card object. */
export function pinCardDetailed(card) {
  const canonical = canonicalJson(card);
  return {
    canonicalJson: canonical,
    canonicalBytes: canonical.length,
    sha256: createHash('sha256').update(canonical, 'utf8').digest('hex'),
  };
}
