# agent-card — ERC-8004 / A2A agent card + SHA-256 pinning

Template agent card for the Verified Vault agent, plus the pinning helper
the Concordium Agent Registry (CIS-8004) needs: the registry stores the
SHA-256 of the card on-chain as `metadata_hash`, and the badge verifier
re-checks the hash on every spend (see `packages/verifier`).

## Files

- `card.json` — the example card for the vault agent
  (`agent2.agentvault-owner.testnet`, NEAR ed25519 key
  `ed25519:GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt`).
- `src/pin.mjs` — `canonicalize()`, `canonicalJson()`, `pinCard()`
  (zero dependencies, `node:crypto` only).
- `scripts/pin.mjs` — prints the pin for a card file.

## Usage

```bash
cd packages/agent-card
node scripts/pin.mjs            # pin for card.json
node scripts/pin.mjs other.json # pin for another card file
```

```js
import { pinCard } from './src/pin.mjs';
const pin = pinCard(cardObject); // 64-char lowercase hex SHA-256
```

Canonicalization: object keys are sorted recursively (arrays keep their
order), then `JSON.stringify` with no whitespace. The pin is the SHA-256
of those UTF-8 bytes — so the same card always pins identically,
regardless of key order or formatting in the source file.

## Current pin (card with owner account, 7 Dec 2026)

```
e902f0f9c3fc3443192fbfb2dceb137d2d6d073dbc1dd3b53a2d754b872204d2
```

Owner account: `47HUuvyQYwjhVHtLE4bwtLu3FsdwETMMJft3Xv1zwJrVyUV3YE` (testnet).
Hosted at: `https://raw.githubusercontent.com/Zansky99/verified-vault/main/packages/agent-card/card.json`
(file bytes = canonical bytes, so the raw-URL SHA-256 equals this pin — verified after push).

**Honest status: registration is NOT complete.** The card's
`verification.concordiumBadge.status` is `pending` — registering in the
CIS-8004 registry on testnet `<12802, 0>` still needs the owner's
signature in the Concordium Wallet (gasless/sponsored, but the signature
cannot be delegated). No badge string exists yet. After registration, the
badge string and the on-chain `metadata_hash` go into this card and into
`docs/BUILD-LOG.md`, and the pin must be re-computed if the card changes
at all — any edit, even whitespace in a value, changes the hash.

The CIS-8 binding link in the card is declarative only for now: on-chain
acceptance by the CIS-8 contract `<12801, 0>` is still untested
(see `packages/cis8/README.md` and `docs/CIS8-NEAR-BINDING.md`).
