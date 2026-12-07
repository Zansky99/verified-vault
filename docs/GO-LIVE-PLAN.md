# Verified Vault — go-live plan (final submission)

Target: **Concordium Trusted Agents Hackathon (Encode Club) — final submission
due 9 Dec 2026 23:59 UTC = 10 Dec 2026 06:59 WIB.**

Testnet only. No mainnet funds. No secrets in the repo.

## Submission checklist

| # | Item | Status (7 Dec 2026) |
|---|---|---|
| 1 | Public git repo with full source | In progress — local repo, push pending (see below) |
| 2 | README accurate (no promises the code does not keep) | In progress — fixed during final build |
| 3 | `npm test` green (unit + live-skipped tests) | In progress — verifier + cis8 tests |
| 4 | Demo scenario 3 runs, verdicts correct | In progress — demo + DEMO-SCRIPT.md |
| 5 | Agent card template + SHA-256 pinning helper | In progress |
| 6 | CIS-8 NEAR binding helper (canonical bytes + proof) | In progress — on-chain acceptance UNTESTED (needs user) |
| 7 | x402 seller + buyer (self-facilitated, testnet) | In progress — live test needs user-funded testnet accounts |
| 8 | Docs: ARCHITECTURE, DEMO-SCRIPT, CIS8-NEAR-BINDING, X402-FACILITATOR, BUILD-LOG | In progress |
| 9 | CCDExplorer / CCDScan links for registrations | Blocked on user — no registrations exist yet |
| 10 | Demo video ≤ 3 minutes | Blocked on user — only the user can record it |
| 11 | Final submission to Encode Club | Blocked on user — submit after video + repo are ready |

## Repo

- New public repo: `verified-vault` (NOT the old NEAR repo
  `github.com/aselolee99/agent-vault`, last push 10 Nov 2026 — that one
  stays untouched).
- Push commands (run from `~/workspace/verified-vault/` after `git init`
  + first commit):

```bash
git init
git add -A
git commit -m "Verified Vault: verifier + agent card + CIS-8 binding + x402 (testnet)"
gh repo create verified-vault --public --source=. --remote=origin --push
```

## Demo video (≤ 3 min) — outline for the recording

1. (0:00–0:30) The problem: give an AI agent money without giving it the
   keys to everything; only pay agents a verified human stands behind.
2. (0:30–1:15) Run `node packages/verifier/demo/scenario-3.mjs`:
   allowlisted + verified → ALLOW; allowlisted-but-unverified → BLOCKED
   (the main case); not-allowlisted → BLOCKED. Show the audit trail.
3. (1:15–2:00) The badge: Concordium Agent Registry CIS-8004 testnet
   `<12802, 0>`, badge-check REST, card hash pinned on-chain.
4. (2:00–2:30) NEAR binding via CIS-8 + x402 sponsored payment (testnet).
5. (2:30–3:00) What is honest: on-chain CIS-8 acceptance and the live
   x402 payment are still untested — they need the owner's testnet account.
   Close with the repo link.

## Steps only the user can do (in order)

1. **Verify identity for the Verified badge** — in the Concordium Wallet
   (mock identity "Concordium testnet IP", no passport needed).
2. **Install Concordium Wallet for Web + create a testnet account**,
   switch to testnet, Request CCD in Activity (faucet).
3. **Sign the agent registration** in the wallet (gasless/sponsored, but
   the owner's signature is required) — this creates the CIS-8004 agent
   and the badge the demo checks.
4. **Sign the CIS-8 binding** (NEAR key ↔ Concordium account) — proves
   the NEAR agent identity on-chain. Fallback if the contract rejects it:
   declarative link in the agent card (see `docs/CIS8-NEAR-BINDING.md`).
5. **Fund the x402 facilitator + seller testnet accounts** with faucet CCD
   and paste the addresses into `packages/x402/.env` (see
   `docs/X402-FACILITATOR.md`).
6. **Record the demo video (≤ 3 min)** following the outline above.
7. **Submit the final entry to Encode Club** with: public repo link, video
   link, CCDExplorer links for the agent registration (and CIS-8 binding
   if accepted).

## Links (testnet)

- Agent Registry MCP / REST: https://agent-registry-mcp.concordium.com
- Badge check: `GET /v1/badge-check/{badge}`
- CIS-8004 registry: `<12802, 0>` · CIS-8 key registry: `<12801, 0>`
- Explorer: https://testnet.ccdscan.io · https://ccdexplorer.io/testnet/
- Old NEAR repo (reference only): https://github.com/aselolee99/agent-vault
