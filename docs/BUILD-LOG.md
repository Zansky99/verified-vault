# Verified Vault — build log

Testnet only. No mainnet funds. No secrets in the repo.

## 19 Nov 2026 — kickoff (existing work)

- Repo scaffold: `README.md`, `LICENSE` (MIT), `.gitignore`
  (`node_modules/`, `data/`, `.env`, `*.log`), root `package.json`
  (workspaces `packages/*`, scripts `demo:scenario-3`, `test`, `verifier`).
- `docs/ARCHITECTURE.md` — design, trust model, spend rules, CIS-8/x402
  fallback strategy.
- `packages/verifier/src/verifier.mjs` — `badgeCheck` + `decideSpend`
  against the public Agent Registry REST endpoint (no auth, no SDK).
- `packages/verifier/src/server.mjs` — `POST /v1/spend-decision`,
  `GET /health` (port 8787).
- `packages/verifier/src/audit.mjs` — append-only JSONL audit trail.
- Testnet facts verified via the Concordium Agent Registry MCP:
  CIS-8004 `<12802, 0>`, CIS-8 `<12801, 0>`,
  CAIP-2 `ccd:4221332d34e1694168c2a0c0b3fd0f27`.

## 21 Nov 2026 — checkpoint 1 submitted

## 7 Dec 2026 — final build (all code the user can do without)

Work done by two builders + coordinator verification. Everything below was
verified on this machine (Node v24.22.1) before being called done.

### Verifier demo + tests (builder A)

- `docs/DEMO-SCRIPT.md` (149 lines) — 6-step demo narrative, incl. an
  honest "what this demo does NOT prove" section.
- `packages/verifier/demo/scenario-3.mjs` (187 lines) — 6 steps:
  1. context; 2. allowlisted + verified → ALLOW **[SIMULATED]** (mock
  fetchImpl, clearly labelled — no real agent is registered yet);
  3. **main case: allowlisted-but-unverified → BLOCKED [LIVE]** — real
  call to the registry with badge `JyP9V5dupAgxNyUmSS4CG` (token 999999
  in `<12802,0>`, valid shape, no on-chain agent) → HTTP 200,
  `badge_valid: false`, issue "no CIS-8004 record found for this token";
  4. not-allowlisted → BLOCKED (mock valid badge); 5. transport error
  → BLOCKED (`http_status: 0`); 6. audit trail read back.
  Offline-safe: a dead endpoint yields a transport-error BLOCK, never a
  crash. Verified: `node packages/verifier/demo/scenario-3.mjs` →
  exit 0, "DEMO OK", 10/10 checks PASS (also via
  `npm run demo:scenario-3`).
- `packages/verifier/test/` (255 lines, 3 files) — `node:test`, zero
  dependencies: `decideSpend` allowlist logic, `badgeCheck`
  normalisation (200 valid, 404, 409, 429, transport error, non-JSON
  bodies), audit append, and a live REST test that auto-skips without
  network.
- **Bug fixed in `verifier.mjs`:** HTTP 200 with a non-JSON body used to
  crash with `TypeError` (`Cannot read properties of null (reading
  'badge_valid')`), violating the "never throws for HTTP responses"
  promise. Fixed with a guard → verdict
  `{badge_valid: false, error: 'non-JSON response'}`. Reproduced before
  the fix, covered by a new test after it. No other verifier logic
  changed.
- **Fact correction vs. the brief:** a valid-shaped badge with no agent
  returns **HTTP 200 + `badge_valid: false`, not 404** (404 never occurs
  for this case; a malformed badge string → HTTP 400). Both → BLOCK.
  Documented in `docs/DEMO-SCRIPT.md`.
- **Node quirk (v24.22.1 on this VM):** `node --test <directory>` fails
  (the directory is treated as a module: `Cannot find module .../test`).
  Glob form `node --test test/*.test.mjs` works. Root `test` script and
  README quick start now use the glob form.
- Server smoke-tested by the coordinator: `GET /health` → `{"ok": true}`;
  `POST /v1/spend-decision` (live badge) → BLOCK with the correct
  verdict, recorded in `data/audit.jsonl`.

### Agent card (builder B)

- `packages/agent-card/card.json` — ERC-8004/A2A template for
  `agent2.agentvault-owner.testnet` (ed25519
  `ed25519:GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt`).
  Badge status honestly `pending` — registration awaits the user's
  signature.
- `packages/agent-card/src/pin.mjs` (44 lines) — canonical JSON
  (recursive key sort) + SHA-256 via `node:crypto`.
- `packages/agent-card/scripts/pin.mjs` — prints the pin for the
  example card. Verified: pin
  `8d67b6cd7d227127a92bc4e96c17e01cc0eb36c9750d8e1f532ca9e1c2caf307`
  (canonical 3650 bytes); shuffling card key order gives the identical
  pin. The pin changes if the card is edited after registration.

### CIS-8 NEAR binding (builder B)

- `packages/cis8/src/cis8.mjs` (262 lines, zero dependencies) —
  canonical bytes builder (format v1: domain separator
  `CIS8-BINDING-V1` + 5 `key=value` fields), Ed25519 sign/verify
  (`solana-ed25519` scheme) via `node:crypto`, base58 codec for NEAR
  keys, `createBinding` helper.
- `packages/cis8/test/cis8.test.mjs` (126 lines, 9 tests) — canonical
  bytes deterministic + change when a field changes, parse round-trip,
  base58 round-trip (matches the vault agent's real key), sign+verify
  round-trip, tampered bytes/signature/wrong key fail verify. All keys
  ephemeral in tests; no key committed.
- `docs/CIS8-NEAR-BINDING.md` (99 lines) — honest status: format +
  proof proven locally; **on-chain acceptance by CIS-8 testnet
  `<12801, 0>` still UNTESTED** (needs the owner's Concordium account +
  a signature from the NEAR agent key). Fallback: declarative link in
  the agent card + on-chain metadata.

### x402 (builder B)

- `packages/x402/` — `src/facilitator.mjs` (102 lines: `GET /supported`,
  `POST /verify`, `POST /settle`, `GET /health`),
  `src/seller.mjs` (153 lines: `GET /data` → 402 at 0.001 CCD, exact,
  CCD native, or 200 after verify+settle), `src/buyer.mjs` (90 lines:
  402 → build+sign payload → retry with `X-Payment` → settlement +
  explorer link), `src/env.mjs` (39 lines, minimal `.env` loader),
  `.env.example` (30 lines, placeholder addresses only, no secrets),
  `package.json` with `@x402/concordium` 2.31.0.
- `npm install @x402/concordium@2.31.0` succeeded (registry 200, 63
  packages); all imports verified directly (`ExactConcordiumScheme`,
  `x402Facilitator`, `HTTPFacilitatorClient` — from `@x402/core/server`,
  not the `@x402/core` root — `toConcordiumFacilitatorSigner`,
  `getConcordiumGrpcUrl`, `parsePrice`). `parsePrice({amount:'1000',
  asset:'CCD'})` → `{"amount":"1000","asset":"CCD","extra":{}}`.
- Seller boot-tested without funds: `GET /data` → 402 with correct
  accepts (`exact`, `ccd:4221332d34e1694168c2a0c0b3fd0f27`, `1000`
  microCCD, `CCD`); `GET /health` → 200. Facilitator-unreachable
  fallback works.
- `docs/X402-FACILITATOR.md` (96 lines) — self-hosted facilitator is
  the plan, FIZZL (`https://concordium-facilitator.onrender.com/`) is
  the fallback; x402.org does NOT support Concordium.
- **Not done:** the live pay → settle round-trip is **untested** — it
  needs faucet-funded testnet sponsor + seller + buyer accounts
  (user steps). No mainnet transaction was run; testnet only.

### Repo + docs (coordinator)

- `docs/GO-LIVE-PLAN.md` — submission checklist, video outline (≤ 3
  min), user-only steps in order, testnet links.
- `README.md` fixed: intro no longer claims the agent "is registered"
  (it is not yet); status line records the 7 Dec build completion;
  quick start uses root npm scripts; "What still needs the user" is now
  the accurate 7-step list.
- `git init` + first commit + public repo `verified-vault` (see below).

## Verification summary (7 Dec 2026, coordinator-run)

| Check | Result |
|---|---|
| `npm test` (root) | **26/26 pass, 0 fail** (17 verifier + 9 cis8, incl. 1 live badge-check) |
| `npm run demo:scenario-3` | exit 0, "DEMO OK", 10/10 checks, step 3 LIVE |
| Server `GET /health` + `POST /v1/spend-decision` | ok:true; live BLOCK verdict, audited |
| `node packages/agent-card/scripts/pin.mjs` | pin `8d67b6cd…` (3650 canonical bytes) |
| x402 SDK install + imports | OK (2.31.0); seller boot-test 402 correct |
| Secret scan (`grep` for private keys / tokens) | clean — only env-var *names*, no values |

## What still needs the user (7 Dec 2026)

1. Verify identity for the Verified badge (mock identity, no passport).
2. Install Concordium Wallet for Web + create a testnet account + faucet CCD.
3. Sign the agent registration (CIS-8004) in the wallet.
4. Sign the CIS-8 binding (NEAR key ↔ Concordium account).
5. Fund x402 facilitator + seller testnet accounts, fill
   `packages/x402/.env`, run the live pay → settle round-trip.
6. Record the demo video (≤ 3 min).
7. Submit the final entry to Encode Club.

Full detail: `docs/GO-LIVE-PLAN.md`.

## Links (testnet)

- Agent Registry MCP / REST: https://agent-registry-mcp.concordium.com
- Badge check: `GET /v1/badge-check/{badge}`
- CIS-8004 registry: `<12802, 0>` · CIS-8 key registry: `<12801, 0>`
- Explorer: https://testnet.ccdscan.io · https://ccdexplorer.io/testnet/
- CCDExplorer agent registry (testnet):
  https://ccdexplorer.io/testnet/contract/12802
- CCDExplorer key registry (testnet):
  https://ccdexplorer.io/testnet/contract/12801
- Old NEAR repo (reference only, do NOT push here):
  https://github.com/aselolee99/agent-vault
- This repo: https://github.com/Zansky99/verified-vault

## 7 Dec 2026 ~16:30 WIB — MCP register payload + wallet sign page (near:testnet)
- Dashboard web TIDAK menyediakan `near:testnet` (hanya `near:mainnet`, di tab Web maupun MCP) — registrasi cross-chain NEAR testnet lewat jalur MCP resmi.
- `build_register` via MCP server (testnet): sender `47HUuvy...`, agent_uri raw GitHub card, metadata_hash `e902f0f9...` → sign-ready payload `CIS-8004.register`, kontrak `<12802,0>`, suggested energy 30000, parameter_hex `015c00...0000`. Belum ada yang di-submit on-chain (butuh sign owner).
- Saldo akun owner terverifikasi on-chain via node gRPC: **20.000 CCD** (faucet sudah diklaim), nonce 1.
- Schema modul CIS-8004 diambil dari chain (module `0e574737...`, 11.501 byte, schema v3) → serialisasi lokal (SDK) atas parameter_json **cocok persis** dengan parameter_hex MCP (MATCH) — payload terverifikasi dua jalur independen.
- Halaman sign: `docs/sign-register.html` (commit `8802fc5`), GitHub Pages aktif (main + /docs) → https://zansky99.github.io/verified-vault/sign-register.html — connect wallet → cek akun → sign & kirim. Menunggu tx hash dari user.

## 2026-12-07 ~17:05 WIB — Agent REGISTERED (token 1945)
- Tx `f725b6dbadf512a02d5319b7fa800c77c8cd4cd9102aa80b135f3e303bb137ae` (CIS-8004.register, signed in Kiwi via docs/sign-register.html) finalised.
- Verified via Agent Registry MCP `agents_by_owner` + `check_badge`: token_id **1945**, owner `47HUuvyQYwjhVHtLE4bwtLu3FsdwETMMJft3Xv1zwJrVyUV3YE`, agent_uri = card URL, metadata_hash `e902f0f9...`, status **Active**, registered_at 2026-12-07T10:05:05Z, block 51789366.
- Badge token address: `JyP9WmtcEYg1AaTK8QZYL` → badge id `ccd:4221332d34e1694168c2a0c0b3fd0f27/cis-2:JyP9WmtcEYg1AaTK8QZYL`.
- Gap found by badge-check: card had no Concordium badge extension → `badge_valid: false`. Fixed with MCP `build_agent_badge` (token 1945): card now carries the A2A extension + registrations entry; stale "pending" texts updated. New pin `77c3191d3eb879d4af2fbc34b30d08f35dcbc4c95c16ccfd6dc014cd57b5de78`, card live at raw URL (hash verified).
- Next: `CIS-8004.setAgentURI` (token 1945, metadata_hash = new pin, URI unchanged) to pin the badged card on-chain — payload built via MCP, sign page v4 live. Then re-run badge-check (expect badge_valid: true) and make the demo ALLOW path live.
- Lesson: the sign page's external JS dep (esm.sh SDK) never loaded on the user's slow connection; page rewritten dependency-free (plain values: type 2, amount {microCcdAmount: 0n}, energy 30000n). Also the user's browser cached v1 — cache-buster `?v=N` needed per version.

## 2026-12-07 ~17:12 WIB — Badge VALID, demo ALLOW path LIVE
- Tx setAgentURI `62e9363f76d6c806e8bc580e8832cfd51155e2836ecba6d0da04742cb18b9a7a` finalised: on-chain metadata_hash now `77c3191d...` (agent_of token 1945 confirms).
- Badge-check initially still read the cached old card (e902...) — cache refreshed after ~3 min. Re-check 17:12 WIB: **badge_valid: true**, all 15 checks pass (on-chain found, Active, URI, card fetched, hash match, badge present + well-formed, token/owner/contracts match, verify URL present), issues: [].
- Badge string for verifier/demo: `JyP9WmtcEYg1AaTK8QZYL` (bare token address — the REST endpoint rejects the `ccd:`-prefixed and `4221332d.../cis-2:` forms with 400).
- Live end-to-end test via packages/verifier `decideSpend` (recipient api-provider.testnet, allowlisted): **decision ALLOW**, badge_valid true, owner 47HUuvy..., status Active, hash_matches true. Demo step 3's live path now works with the real badge.
- Remaining: CIS-8 NEAR binding (or documented fallback), x402 facilitator/seller live round-trip, demo video ≤3 min, final Encode Club submission (dl 10 Des 06:59 WIB).

## 2026-12-07 ~17:20 WIB — x402 live round-trip: BLOCKED (no testnet accounts; no settlement tx)
- Attempted full self-hosted round-trip (facilitator 4021 + seller 4020 + buyer).
- Generated 3 fresh ed25519 keypairs locally (facilitator/sponsor, seller, buyer);
  private keys in `packages/x402/.env` (gitignored, mode 600). SDK sanity check passed:
  `buildBasicAccountSigner` builds for all three, ed25519 sign/verify round-trip OK.
  Public keys (for credential deployment later):
  - facilitator: `ba95f46fae60443ef04f7bc45545c033684738bde28ba36b3e5aeecc6cdede31`
  - seller:      `d07e2e9a67f654fe2f90c8f7248942d7169843c9962775df94a1d7ab9916dc69`
  - buyer:       `ef0a1e7dfe88cc8d1c13214df64850571199ed8d441ec8357b3b8a3d86b72589`
- Blocker 1 — no accounts exist to fund. A Concordium account address is
  SHA256(credId); credId only exists after identity issuance + credential
  deployment. Identity issuance via the mock testnet IP is an interactive
  OAuth-style browser flow (wallet opens the IP page, user completes it,
  result returns via redirect fragment) — it cannot be done headlessly from
  this VM, and the chain's own IP record carries an empty URL. No bare-keypair
  account creation exists on Concordium by design.
- Blocker 2 — faucet API confirmed to exist (`PUT
  https://wallet-proxy.testnet.concordium.com/v0/testnetGTUDrop/<address>`,
  20,000 CCD, once per account, only before any incoming tx), but it needs an
  existing account address; a malformed-address probe returned HTTP 400
  `Malformed account address`. Nothing to claim against yet.
- Blocker 3 — FIZZL fallback facilitator is NOT serving: the documented URL
  `https://concordium-facilitator.onrender.com/` returns Express-style 404
  on `/`, `/supported`, `/verify`, `/v1/supported`, `/api/supported`
  (checked 7 Dec 2026 ~17:18 WIB; FIZZL's own site still links that URL).
  Even if it worked, the buyer would still need a funded account.
- Node connectivity note: the public testnet node IS reachable from this VM
  (gRPC-web works once the client is built with an `https://` base URL —
  `ConcordiumGRPCWebClient('https://grpc.testnet.concordium.com', 20000)`;
  without the scheme the SDK defaults to plain http and fetch fails).
  Identity providers fetched OK: testnet IP is id 0, "Concordium testnet IP".
- Amounts needed once accounts exist: buyer 0.001 CCD (price) + small margin
  (~0.01 CCD is ample); sponsor/facilitator ~1 CCD covers many demo fees
  (faucet grants 20,000 CCD per account, so funding is trivial after creation);
  seller needs only to exist (0 balance is fine).
- Unblock options: (a) user creates 3 testnet accounts in the Concordium
  Wallet (mock IP identity already exists on their wallet) + Request CCD for
  each, then shares the 3 addresses (+ facilitator & buyer private keys via a
  safe channel, never chat); (b) complete the identity issuance flow for the
  3 generated keypairs and deploy credentials with the web-sdk.
  No settlement tx hash exists — do NOT claim the x402 demo works live yet.

## 2026-12-07 ~17:26 WIB — x402 payment SETTLED on-chain (wallet flow)
- Seller live at localhost:4020: `GET /data` → 402, accepts exact/1000 microCCD/CCD, payTo seller `4qhY8EnmgYdW5czGB6pQd7kpnTKvPBSPw5rnXzAFGJWqwAjDw5`, extra {} (self-hosted facilitator unreachable → documented fallback).
- Seller account verified on-chain before payment: exists, 20,000 CCD (faucet), nonce 1. Buyer `47HUuvy...` 19,952.045434 CCD, nonce 3.
- Payment tx `1954526213b693ba0d0e7102ec7c47f0984dd8f14f9f2a0a7edab34cdbb91bf6` — **finalized** (block 3f46dd6f...): transfer, sender buyer, to seller, **amount 1000 microCCD = 0.001 CCD — exactly the 402's accepts**. Fee 5,322,686 microCCD (~5.32 CCD).
- Note: buyer nonce went 3 → 6 and seller received +3,000 microCCD total — user sent the 0.001 CCD payment 3x (likely repeated taps). One payment already settles the 402; the extra 2x are overpayment, harmless on testnet. Buyer balance now ~19,936.07 CCD.
- Honest scope: payment settled + verified against the 402 off-chain via node (amount/recipient/finalization). NOT exercised: data delivery via signed X-PAYMENT header (needs buyer private key in SDK buyer), facilitator-sponsored fees (needs sponsor private key; self-hosted facilitator never booted; FIZZL public facilitator checked dead 7 Des ~17:18 WIB, 404 all paths).
- CCDScan: https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=1954526213b693ba0d0e7102ec7c47f0984dd8f14f9f2a0a7edab34cdbb91bf6
