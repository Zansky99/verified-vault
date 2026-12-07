# CIS-8 NEAR binding — status (7 Dec 2026)

Binding the vault agent's NEAR identity to a Concordium account via the
CIS-8 External Key Registry, so a Concordium verifier can see that the
agent is backed by the same key the NEAR vault trusts.

## Identities

| Item | Value |
|---|---|
| NEAR account | `agent2.agentvault-owner.testnet` |
| NEAR public key | `ed25519:GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt` |
| CIS-8 External Key Registry (testnet) | `<12801, 0>` — module `3236c12fade1b559935906df2e0e43a372234eac5d40599d6e6cb12cdd6b9afd` |
| CIS-8004 Agent Registry (testnet) | `<12802, 0>` — module `0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb` |
| CAIP-2 testnet | `ccd:4221332d34e1694168c2a0c0b3fd0f27` |
| Registry MCP / REST | `https://agent-registry-mcp.concordium.com` |

## What the MCP builder accepts (evidence)

The Concordium Agent Registry MCP builder accepts a binding with:

- `namespace: near:testnet`
- `key_type: ed25519`
- `proof_scheme: solana-ed25519`

`solana-ed25519` = a raw Ed25519 signature over canonical bytes — the same
operation a NEAR ed25519 key performs. No new keypair is needed: the
agent's existing NEAR key can produce the proof.

## What is proven (7 Dec 2026)

Implemented in `packages/cis8/` (zero dependencies, `node:crypto` only),
verified by `npm test` — 9/9 tests green (26/26 with the verifier suite):

- **Canonical bytes are deterministic.** "Verified Vault canonical format
  v1" (documented in `packages/cis8/src/cis8.mjs`): a domain-separator line
  (`CIS8-BINDING-V1`) + one `key=value` line per field in fixed order
  (`namespace`, `key_type`, `public_key` (NEAR base58), `concordium_account`,
  `chain` (CAIP-2)). Same binding → same bytes; any field change → different
  bytes; parse round-trips.
- **Sign + verify round-trip works.** Ed25519 sign over the canonical bytes
  verifies with the matching public key (KeyObject keys and base58/seed
  keys both tested). Tampered bytes, tampered signature, and wrong key all
  fail verification.
- **Base58 codec** round-trips and matches the real vault agent public key
  (`GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt` → 32 bytes → same string).

## What is NOT proven — on-chain acceptance is still untested

Nothing in this repo has submitted a binding to the CIS-8 contract on
testnet `<12801, 0>`, and nothing here claims otherwise. Open questions:

1. Does the deployed contract accept this exact canonical byte layout, or
   does it expect a different message format (e.g. a contract-defined
   domain separator / different field set)?
2. Does the contract's `solana-ed25519` verification path accept a proof
   produced by the NEAR key as-is?
3. What does the registration call itself look like (entrypoint name,
   parameters, cost) — the MCP builder flow vs. a direct contract call?

These can only be settled with a live on-chain attempt.

## Fallback (if the contract rejects the binding)

- **Declarative link in the agent card** (`packages/agent-card/card.json`,
  `identities.concordium.externalKeyRegistry.binding.status: pending`) —
  the NEAR account + public key are published in the card, whose SHA-256
  is pinned on-chain at CIS-8004 registration. Anyone can check the link
  and re-verify a proof offline with `packages/cis8/`.
- **On-chain metadata** — the same link recorded in the registry
  registration metadata alongside the card pin.
- The badge check itself does not depend on CIS-8: it verifies the CIS-8004
  agent (found, `Active`, card hash matches). The CIS-8 binding is extra
  assurance tying the agent to its NEAR key, not a gate for the demo.

## Steps that need the user

1. **Concordium testnet wallet + mock identity** — Concordium Wallet for
   Web, testnet, "Concordium testnet IP" (mock identity, no passport),
   create an account, Request CCD in Activity.
2. **Owner account address** — paste it as `concordiumAccount` when
   building the canonical bytes (it is the account the binding ties the
   NEAR key to).
3. **Signature from the NEAR agent key** — sign the canonical bytes with
   the key `ed25519:GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt`. This
   must come from the key holder; the assistant never asks for, stores,
   or handles the private key. (Locally: `packages/cis8/src/cis8.mjs`
   `createBinding()` shows the exact bytes + proof shape.)
4. **Submit the binding** (via the MCP builder flow or a direct contract
   call from the owner's Concordium account) and record the transaction
   hash + result here and in `docs/BUILD-LOG.md`.

## Relevant links

- Registry MCP: https://agent-registry-mcp.concordium.com
- Testnet explorer: https://testnet.ccdscan.io · https://ccdexplorer.io/testnet/
- CIS-8 contract on CCDScan (testnet `<12801, 0>`):
  https://testnet.ccdscan.io/?dcount=1&dentity=contract&dmodule=3236c12fade1b559935906df2e0e43a372234eac5d40599d6e6cb12cdd6b9afd
- Code: `packages/cis8/` · Card: `packages/agent-card/card.json`
