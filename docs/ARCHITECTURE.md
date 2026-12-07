# Verified Vault — architecture

## The idea in one paragraph

Agent Vault (NEAR) already answers "is this agent allowed to spend?".
Verified Vault adds the Concordium answer: "is there a verified human
accountable for the agent being paid, and is that agent's badge still valid?"
The vault only executes a payment when **both** answers are yes.

## Components

```
                        ┌────────────────────────────┐
                        │  Concordium testnet        │
                        │  CIS-8004 <12802,0>       │
                        │  CIS-8    <12801,0>       │
                        │  (agent registry + keys)   │
                        └──────────────┬─────────────┘
                                       │ badge-check REST (public, no auth)
                                       ▼
┌──────────────┐   request_spend   ┌──────────────┐  allow?  ┌──────────────┐
│  Agent       │ ────────────────▶ │  Verifier    │ ───────▶ │  NEAR vault  │
│  (NEAR key)  │                   │  (off-chain) │  audit   │  vault2.…    │
└──────────────┘                   └──────────────┘          └──────────────┘
                                       │ 402? pay via x402
                                       ▼
                                  ┌──────────────┐
                                  │  x402 seller │
                                  │  + self      │
                                  │  facilitator │
                                  └──────────────┘
```

## Why the verifier is off-chain (deliberate)

The NEAR contract cannot read the Concordium registry natively. A mirror
contract on Concordium was considered and rejected for the demo: it adds a
whole second trust surface for no demo benefit. The verifier calls the public
badge-check REST endpoint **before** `request_spend` is submitted, and the
verdict (badge string, owner account, status, card-hash match) is written to
the audit trail next to the NEAR transaction hash. The NEAR contract keeps
enforcing its own policy (allowlist, daily limit, approval threshold) on-chain
— the badge check is an additional gate, not a replacement.

This matches the existing Agent Vault design: policy is checked before the
transaction, and the check result is part of the record.

## Trust model

- **Badge = accountability, not endorsement.** A valid badge proves a
  verified human/business stands behind the agent. Concordium does not audit
  agent code or behaviour, and CIS-8004 itself is not third-party audited
  (per Concordium's own article). The demo says this out loud.
- **Verification is trustless.** Anyone can re-run the check from the badge
  string alone: parse the CIS-2 token address → `agent_of(token_id)` →
  status must be `Active` → fetch the agent card → SHA-256 must equal the
  on-chain `metadata_hash`. The REST endpoint is a shortcut for the same
  steps, not a trusted oracle.
- **Badge lifetime.** A badge stays valid until the agent is revoked, its key
  binding is revoked, or the NFT is transferred. The verifier checks status
  on every spend — a badge that was valid yesterday is not assumed valid
  today.

## Spend decision rules

A spend is allowed only if **all** hold:

1. Recipient is on the NEAR vault allowlist.
2. Recipient presents a badge (CIS-2 token address string).
3. Badge-check returns `badge_valid: true` — on-chain agent found, status
   `Active`, card fetched, card SHA-256 matches the on-chain hash.
4. The vault's own on-chain policy also passes (daily limit, threshold) —
   enforced by the NEAR contract at `request_spend` time.

Any failure → spend is **blocked before any NEAR moves**, and the reason is
logged. See `packages/verifier/src/verifier.mjs`.

## NEAR ↔ Concordium binding (CIS-8)

The vault agent lives on NEAR (`agent2.agentvault-owner.testnet`, ed25519
key `ed25519:GdvD32WBPbjFw1nf2ouvpw9RR3yVTn62C5V5Vq82jTMt`). CIS-8 records a
cryptographically proven binding between a Concordium account and an external
public key. The MCP builder accepts `namespace: near:testnet`,
`key_type: ed25519`, `proof_scheme: solana-ed25519` (Ed25519 signature over
the canonical bytes — cryptographically identical to what a NEAR key can
sign). On-chain acceptance by the deployed CIS-8 contract is still
**untested** — it needs the owner's Concordium account + a signature from the
NEAR agent key. Fallback if the contract rejects it: declarative link in the
agent card + on-chain metadata (see `docs/CIS8-NEAR-BINDING.md`).

## x402 (demo step 5)

Self-facilitated via `@x402/concordium` v2.31.0 (`exact` scheme, CCD native).
The facilitator verifies the partially-signed V1 sponsored transaction, adds
its sponsor signature, submits, and waits for finalization — the buyer agent
never holds CCD for fees. Fallback: the FIZZL x402 Doctor facilitator on
Concordium testnet (`https://concordium-facilitator.onrender.com/`). The
public x402.org facilitator does **not** support Concordium. See
`docs/X402-FACILITATOR.md`.

## Audit trail

Every decision is appended as one JSON line to `packages/verifier/data/audit.jsonl`:
`{ts, recipient, badge, allowlisted, badge_valid, checks, decision, reasons}`.
The demo script prints the same verdicts to stdout. For the final demo, the
audit log is shown alongside NEAR explorer links and CCDScan/CCDExplorer
links for the registrations.
