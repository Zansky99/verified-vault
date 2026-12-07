# cis8 — NEAR ↔ Concordium binding via CIS-8

Helper for binding the vault agent's NEAR identity to a Concordium
account through the CIS-8 External Key Registry (testnet `<12801, 0>`).

The vault agent lives on NEAR (`agent2.agentvault-owner.testnet`, ed25519
key `ed25519:GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt`). The
Concordium Agent Registry MCP builder accepts a binding with:

| Field | Value |
|---|---|
| `namespace` | `near:testnet` |
| `key_type` | `ed25519` |
| `proof_scheme` | `solana-ed25519` |

`solana-ed25519` means: a raw Ed25519 signature over canonical bytes —
cryptographically the same thing a NEAR ed25519 key signs.

## What this package does (proven)

- `buildCanonicalBytes({ publicKey, concordiumAccount, ... })` — builds
  the deterministic canonical bytes for a binding ("Verified Vault
  canonical format v1", see `src/cis8.mjs` header for the exact layout:
  domain-separator line + one `key=value` line per field, LF-separated,
  fixed order).
- `signBinding(privateKey, canonicalBytes)` — Ed25519 sign via
  `node:crypto`, returns 64-byte signature as hex.
- `verifyBinding({ publicKey, canonicalBytes, signature })` — Ed25519
  verify; returns `false` (never throws) for a bad signature.
- `createBinding(...)` — build + sign in one call.
- Base58 codec for NEAR-style ed25519 keys, plus hex/base58/KeyObject
  key inputs. Zero dependencies.

Keys in tests are generated ephemeral at runtime
(`generateKeyPairSync('ed25519')`) and discarded. **No private key is
committed anywhere in this repo.** Never paste a real NEAR private key
into these helpers — the real signature must come from the agent key
holder (the user) at binding time.

## Usage

```js
import { buildCanonicalBytes, signBinding, verifyBinding } from './src/cis8.mjs';

const bytes = buildCanonicalBytes({
  publicKey: 'GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt', // NEAR base58
  concordiumAccount: '<owner Concordium account address>',
});
const signatureHex = signBinding(privateKey, bytes); // KeyObject or 32-byte seed
const ok = verifyBinding({ publicKey: 'GdvD...', canonicalBytes: bytes, signature: signatureHex });
```

## Tests

```bash
npm test   # from repo root — runs packages/cis8/test (9 tests, all green)
```

Covered: canonical bytes deterministic + change when any field changes,
parse round-trip, base58 round-trip (incl. the real vault agent key),
sign+verify round-trip (KeyObject keys and base58/seed keys), tampered
bytes fail, tampered signature fails, wrong key fails.

## Honest status: on-chain acceptance is STILL UNTESTED

What is proven: the byte format is deterministic, and the Ed25519
sign/verify round-trip works (see tests above).

What is **not** proven: that the deployed CIS-8 contract on testnet
`<12801, 0>` accepts this exact canonical byte layout and proof scheme.
That needs two things only the user can provide:

1. A Concordium testnet account (owner) with test CCD from the faucet.
2. A signature over the canonical bytes from the NEAR agent key
   (`ed25519:GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt`).

Until that on-chain attempt happens, do **not** claim the binding works.
Fallback if the contract rejects it: declarative link in the agent card
(`packages/agent-card/card.json`) + on-chain metadata — see
`docs/CIS8-NEAR-BINDING.md` for the full status, evidence, and the exact
steps that need the user.
