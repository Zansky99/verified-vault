# x402 facilitator — decision + setup (7 Dec 2026)

How the demo's x402 payments get their CCD fees sponsored on Concordium
testnet, so the buyer agent never needs to hold CCD.

## Decision: self-hosted first, FIZZL as fallback

| Option | Status |
|---|---|
| **Self-hosted facilitator** (`packages/x402/src/facilitator.mjs`) | **Primary.** `x402Facilitator` + `ExactConcordiumScheme` from `@x402/concordium` v2.31.0, sponsor key in env. Full control, no third party, works offline from the demo laptop. Costs one funded testnet sponsor account. |
| **FIZZL x402 Doctor** (`https://concordium-facilitator.onrender.com/`) | **Fallback.** Public facilitator for Concordium testnet. Use by setting `FACILITATOR_URL` to it in `packages/x402/.env`. No sponsor account needed, but depends on a third-party service staying up (and it is a free Render instance — it can sleep/cold-start). |
| **x402.org public facilitator** | **Not usable.** Does not support Concordium. Do not point anything at it. |

The seller reads the fee payer from the facilitator's `/supported`
response and puts it in the 402 (`extra.feePayer`). If the facilitator is
unreachable when the 402 is built, the seller still serves the 402 with
`extra: {}` — the buyer then pays its own fee (documented fallback, not
an error).

## Setup

```bash
npm install            # from repo root — installs @x402/concordium@2.31.0
cp packages/x402/.env.example packages/x402/.env   # fill in, NEVER commit
```

`.env` is gitignored (root `.gitignore` lists `.env`). Private keys are
read from the environment only — never from a committed file, never from
chat.

| Variable | Meaning |
|---|---|
| `CCD_FACILITATOR_ADDRESS` / `CCD_FACILITATOR_PRIVATE_KEY` | Sponsor account (self-hosted facilitator only) |
| `FACILITATOR_PORT` | Default `4021` |
| `CCD_SELLER_ADDRESS` | Seller `payTo` address |
| `SELLER_PORT` / `SELLER_PRICE_MICRO_CCD` | Defaults `4020` / `1000` (= 0.001 CCD) |
| `FACILITATOR_URL` | Default `http://localhost:4021`; fallback `https://concordium-facilitator.onrender.com/` |
| `CCD_BUYER_ADDRESS` / `CCD_BUYER_PRIVATE_KEY` | Buyer account |
| `SELLER_URL` | Default `http://localhost:4020/data` |

## Run

```bash
# terminal 1 — facilitator (self-hosted)
node packages/x402/src/facilitator.mjs
# terminal 2 — seller
node packages/x402/src/seller.mjs
# terminal 3 — buyer
node packages/x402/src/buyer.mjs
```

Smoke check without any keys: `node packages/x402/src/seller.mjs` with
only `CCD_SELLER_ADDRESS` set serves `GET /data` → 402 and
`GET /health` → 200 (verified 7 Dec 2026, see below).

## Steps that need the user (faucet CCD)

1. **Concordium testnet wallet + mock identity** — Concordium Wallet for
   Web, testnet, "Concordium testnet IP" (mock identity, no passport).
2. **Three testnet accounts** (facilitator/sponsor, seller, buyer — or
   fewer if roles are shared, but separate accounts keep the demo honest).
3. **Fund each from the faucet** (Request CCD in Activity). The sponsor
   needs enough CCD to cover fees for the demo payments; the buyer needs
   0.001 CCD per purchase + a small margin; the seller needs nothing
   beyond a dust balance to exist.
4. **Paste the addresses** into `packages/x402/.env`, and export the
   facilitator + buyer private keys into the environment (never into a
   committed file, never into chat).
5. **Run the three processes** and record the settlement transaction hash
   + CCDScan link in `docs/BUILD-LOG.md`.

## Test status — honest

- `npm install @x402/concordium@2.31.0` — **OK** (registry 200, 63 packages).
- SDK imports verified by direct import (7 Dec 2026):
  `ExactConcordiumScheme` (client/server/facilitator subpaths),
  `x402Facilitator`, `HTTPFacilitatorClient`,
  `toConcordiumFacilitatorSigner`, `getConcordiumGrpcUrl`,
  `parseGrpcUrl`, `AccountAddress`, `buildBasicAccountSigner`;
  server `parsePrice({amount:'1000',asset:'CCD'})` →
  `{"amount":"1000","asset":"CCD","extra":{}}`.
- Seller boot-tested live with a dummy `payTo` + unreachable facilitator:
  `GET /data` → **402** with correct accepts (`exact`,
  `ccd:4221332d34e1694168c2a0c0b3fd0f27`, `1000` microCCD, `CCD`);
  `GET /health` → 200. Facilitator-unreachable fallback works.
- **NOT live-tested end-to-end.** No funded testnet accounts exist yet,
  so no real payment has been verified or settled through either the
  self-hosted facilitator or FIZZL. The full paid round-trip is the next
  step once the user funds the three accounts above. Do not claim it
  works until a settlement transaction hash exists on testnet.

## Relevant links

- FIZZL facilitator: https://concordium-facilitator.onrender.com/
- Testnet explorer: https://testnet.ccdscan.io · https://ccdexplorer.io/testnet/
- Code: `packages/x402/` · Setup: `packages/x402/README.md`
