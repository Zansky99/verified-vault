# x402 — self-facilitated seller + buyer on Concordium testnet

Demo step 5 of Verified Vault: the agent pays for APIs/data with x402
(`exact` scheme, CCD native) on Concordium testnet. A self-hosted
facilitator sponsors the CCD fee, so the buyer agent never needs to hold
CCD for gas.

## Stack

- `@x402/concordium` **v2.31.0** (exact scheme, CCD native) +
  `@x402/core` 2.31.0 + `@concordium/web-sdk` ^12 — installed and
  import-verified 7 Dec 2026 (see "Verification" below).
- `node:http` servers, zero extra dependencies. Node ≥ 20.

## Files

- `src/facilitator.mjs` — self-hosted facilitator: `GET /supported`,
  `POST /verify`, `POST /settle`, `GET /health`. Verifies the buyer's
  partially-signed V1 sponsored transaction, adds the sponsor signature,
  submits, waits for finalization.
- `src/seller.mjs` — paid resource: `GET /data` → 402 (0.001 CCD) or 200
  after verify+settle via the facilitator.
- `src/buyer.mjs` — buys `/data`: 402 → build + sign payload → retry
  with `X-Payment` → prints the settlement + explorer link.
- `src/env.mjs` — minimal `.env` loader (no dependency).
- `.env.example` — placeholders only, **no secrets**.

## Setup

```bash
npm install            # from repo root (workspaces) — installs @x402/concordium@2.31.0
cp .env.example .env   # fill in testnet addresses + keys (NEVER commit .env)
```

You need three Concordium **testnet** accounts (facilitator/sponsor,
seller, buyer) with test CCD from the faucet — see
`docs/X402-FACILITATOR.md` for the exact user steps. Private keys live in
the environment only, never in a file that gets committed, never in chat.

## Run (three terminals)

```bash
node src/facilitator.mjs   # :4021 — needs CCD_FACILITATOR_ADDRESS + CCD_FACILITATOR_PRIVATE_KEY
node src/seller.mjs        # :4020 — needs CCD_SELLER_ADDRESS (+ FACILITATOR_URL)
node src/buyer.mjs         # needs CCD_BUYER_ADDRESS + CCD_BUYER_PRIVATE_KEY
```

Or point the seller at the FIZZL fallback facilitator instead of the
self-hosted one: `FACILITATOR_URL=https://concordium-facilitator.onrender.com/`
(see `docs/X402-FACILITATOR.md` for the decision). The public x402.org
facilitator does **not** support Concordium — do not use it.

## Verification (7 Dec 2026)

- `npm install @x402/concordium@2.31.0` — **OK** (63 packages, registry 200).
- All SDK imports used here verified by direct import:
  `ExactConcordiumScheme` (client/server/facilitator subpaths),
  `x402Facilitator`, `HTTPFacilitatorClient`, `toConcordiumFacilitatorSigner`,
  `getConcordiumGrpcUrl`, `parseGrpcUrl`, `AccountAddress`,
  `buildBasicAccountSigner`; server `parsePrice({amount:'1000',asset:'CCD'})`
  returns `{"amount":"1000","asset":"CCD","extra":{}}`.
- Seller boot-tested live with a dummy payTo + unreachable facilitator:
  `GET /data` → **402** with correct accepts (`exact`,
  `ccd:4221332d34e1694168c2a0c0b3fd0f27`, `1000` microCCD, `CCD`);
  `GET /health` → 200. Facilitator-unreachable fallback works
  (`extra: {}`, buyer pays its own fee).
- **NOT live-tested end-to-end.** A real paid round-trip still needs
  funded testnet accounts (faucet CCD) for sponsor + seller + buyer.
  Until then, do not claim the full flow works — see
  `docs/X402-FACILITATOR.md`.
