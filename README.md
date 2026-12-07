# Verified Vault — Concordium Trusted Agents Hackathon

> **Give AI money without giving it the keys to everything — and only pay
> agents a verified human stands behind.**

Verified Vault extends [Agent Vault](https://github.com/aselolee99/agent-vault)
(NEAR Hackathon 2026, submitted 10 Nov 2026) with Concordium identity:

1. **Verified by Concordium badge** — the vault only pays recipients whose
   agent is registered in the Concordium Agent Registry (CIS-8004) and whose
   badge verifies: owner accountable, status `Active`, agent card hash pinned
   on-chain.
2. **Agent Registry + ERC-8004 agent card** — the vault agent is *to be*
   registered (owner signature needed), its card anchored on-chain, and its
   NEAR identity linked via CIS-8 (External Key Registry) where the contract
   accepts it. The card template + SHA-256 pinning helper are ready
   (`packages/agent-card/`, current pin `8d67b6cd…`); on-chain CIS-8
   acceptance is still untested — see `docs/CIS8-NEAR-BINDING.md`.
3. **x402 payments with sponsored fees** — the agent pays for APIs/data with
   x402 on Concordium testnet; a self-hosted facilitator sponsors the CCD
   fee, so the agent never needs to hold CCD. Seller + buyer code is ready
   (`packages/x402/`); the live pay → settle round-trip is still untested
   — it needs faucet-funded testnet accounts (see
   `docs/X402-FACILITATOR.md`).
4. **Audit trail** — every spend decision records the badge-check verdict
   next to the NEAR transaction (EU AI Act-style record keeping).

**Status:** build kickoff 19 Nov 2026. Testnet only; no mainnet funds.
Checkpoint 1: 22 Nov 2026. Final submission: 9 Dec 2026 23:59 UTC.
**Build complete 7 Dec 2026** (code + tests + demo verified — see
`docs/BUILD-LOG.md`): `npm test` 26/26 green, demo scenario 3 runs with
correct verdicts, server answers `POST /v1/spend-decision`. What is NOT
done yet is all on-chain/user steps: agent registration, CIS-8 binding,
live x402 payment, video, final submission.

## Layout

```
packages/
  verifier/    Off-chain badge verifier + spend-decision API + demo scenario 3
  agent-card/  ERC-8004 / A2A agent card template + SHA-256 pinning helper
  cis8/        NEAR ↔ Concordium binding via CIS-8 (canonical bytes, proof)
  x402/        Self-facilitated x402 seller + buyer on Concordium testnet
docs/
  ARCHITECTURE.md        How the pieces fit
  DEMO-SCRIPT.md         The 6-step demo narrative
  CIS8-NEAR-BINDING.md   NEAR binding: status, evidence, fallback
  X402-FACILITATOR.md    Facilitator decision + setup
  BUILD-LOG.md           Dated build log with links
  GO-LIVE-PLAN.md        Final submission checklist + user steps
```

## Quick start (from the repo root)

```bash
npm test                    # 26 unit + live-skipped tests (verifier + cis8)
npm run demo:scenario-3     # 6-step demo: ALLOW / BLOCKED / audit trail
npm run verifier            # POST /v1/spend-decision on http://127.0.0.1:8787
node packages/agent-card/scripts/pin.mjs   # SHA-256 pin of the agent card
```

No secrets needed for the verifier or the demo — badge-check is a public
REST call. The x402 seller/buyer/facilitator need testnet accounts in
`packages/x402/.env` (see `packages/x402/.env.example` — never commit
a real `.env`).

## Testnet facts (verified 19 Nov 2026, via Concordium Agent Registry MCP)

| Item | Value |
|---|---|
| CIS-8004 Agent Registry (testnet) | `<12802, 0>` — module `0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb` |
| CIS-8 External Key Registry (testnet) | `<12801, 0>` — module `3236c12fade1b559935906df2e0e43a372234eac5d40599d6e6cb12cdd6b9afd` |
| CAIP-2 testnet | `ccd:4221332d34e1694168c2a0c0b3fd0f27` (confirmed via CIS-8 genesis hash) |
| Registry MCP / REST | `https://agent-registry-mcp.concordium.com` |
| Badge check | `GET /v1/badge-check/{badge}` (no auth) |
| Explorer | `https://testnet.ccdscan.io` · `https://ccdexplorer.io/testnet/` |
| x402 SDK | `@x402/concordium` v2.31.0 (`exact` scheme, CCD native) |

## What still needs the user (human steps, in order)

1. **Verify identity for the Verified badge** — in the Concordium Wallet,
   pick the mock identity "Concordium testnet IP" (no passport needed).
   This is what makes the badge issuable at all.
2. **Concordium testnet wallet + account** — install the Concordium
   Wallet for Web, switch to testnet, create an account, Request CCD
   in Activity (faucet).
3. **Sign the agent registration** in the wallet (gasless/sponsored, but
   the owner's signature is required). This creates the CIS-8004 agent
   and the badge the demo checks — until then, demo step 2 stays
   simulated and step 3 is the live proof that an unregistered badge
   is blocked.
4. **Sign the CIS-8 binding** (NEAR key ↔ Concordium account). On-chain
   acceptance by the CIS-8 contract `<12801, 0>` is still untested;
   fallback if the contract rejects it: declarative link in the agent
   card + on-chain metadata (see `docs/CIS8-NEAR-BINDING.md`).
5. **Fund the x402 facilitator + seller testnet accounts** (test CCD from
   the faucet) and paste the addresses into `packages/x402/.env`, then
   run the live pay → settle round-trip (see
   `docs/X402-FACILITATOR.md`).
6. **Record the demo video (≤ 3 min)** — outline in
   `docs/GO-LIVE-PLAN.md`.
7. **Final submission to Encode Club** — repo link + video + CCDExplorer
   links for the registration (and CIS-8 binding if accepted).

See `docs/BUILD-LOG.md` for the full status and links, and
`docs/GO-LIVE-PLAN.md` for the submission checklist.
