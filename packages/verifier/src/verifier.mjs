// Off-chain badge verifier for Verified Vault.
// Checks a recipient's "Verified by Concordium" badge via the public
// Agent Registry REST endpoint (no auth, no SDK, no node):
//   GET https://agent-registry-mcp.concordium.com/v1/badge-check/{badge}
// A spend is allowed only when the recipient is allowlisted AND the badge
// verifies (on-chain agent found, status Active, card SHA-256 matches the
// on-chain metadata hash). Anything else is blocked BEFORE any NEAR moves.

export const REGISTRY_BASE = 'https://agent-registry-mcp.concordium.com';
export const CIS8004_TESTNET = { index: 12802, subindex: 0 };
export const CIS8004_MAINNET = { index: 10082, subindex: 0 };
export const CAIP2_TESTNET = 'ccd:4221332d34e1694168c2a0c0b3fd0f27';
export const CAIP2_MAINNET = 'ccd:9dd9ca4d19e9393877d2c44b70f89acb';

/**
 * Query the badge-check endpoint. Returns a normalised verdict.
 * Never throws for HTTP error statuses — those are verdicts too
 * (400 malformed badge, 404 no agent at that token address,
 *  409 revoked, 429 rate-limited).
 */
export async function badgeCheck(badge, { network, fetchImpl = fetch } = {}) {
  const url = new URL(`/v1/badge-check/${encodeURIComponent(badge)}`, REGISTRY_BASE);
  if (network) url.searchParams.set('network', network);
  let res;
  try {
    res = await fetchImpl(url.toString());
  } catch (err) {
    return { badge, badge_valid: false, http_status: 0, error: `transport: ${err.message}`, issues: [] };
  }
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON body */ }
  if (!res.ok) {
    return {
      badge,
      badge_valid: false,
      http_status: res.status,
      error: body?.message ?? body?.error ?? `HTTP ${res.status}`,
      issues: [],
    };
  }
  if (body === null || typeof body !== 'object') {
    // 200 with a non-JSON body: a verdict, not a crash.
    return { badge, badge_valid: false, http_status: res.status, error: 'non-JSON response', issues: [] };
  }
  return {
    badge,
    badge_valid: body.badge_valid === true,
    http_status: res.status,
    network: body.network,
    token_id: body.token_id,
    owner_account: body.on_chain?.owner_account ?? null,
    status: body.on_chain?.status ?? null,
    agent_uri: body.agent_uri ?? body.on_chain?.agent_uri ?? null,
    card_sha256: body.card_sha256 ?? null,
    metadata_hash_hex: body.on_chain?.metadata_hash_hex ?? null,
    hash_matches: body.checks?.hash_matches_on_chain ?? null,
    checks: body.checks ?? {},
    issues: body.issues ?? [],
  };
}

/**
 * Spend decision: allowlist AND badge verification.
 * `allowlist` is a Set/array of NEAR account ids the vault already trusts.
 * Returns { decision: 'ALLOW' | 'BLOCK', reasons[], verdict }.
 */
export async function decideSpend({ recipient, badge, allowlist = [], network, fetchImpl } = {}) {
  const reasons = [];
  const allowed = new Set(allowlist);
  const verdict = { recipient, badge: badge ?? null, allowlisted: allowed.has(recipient) };

  if (!allowed.has(recipient)) {
    reasons.push(`recipient ${recipient} is not on the vault allowlist`);
  }
  if (!badge) {
    reasons.push('recipient presents no Verified by Concordium badge');
    return { decision: 'BLOCK', reasons, verdict: { ...verdict, badge_valid: false } };
  }
  const check = await badgeCheck(badge, { network, fetchImpl });
  Object.assign(verdict, {
    badge_valid: check.badge_valid,
    http_status: check.http_status,
    owner_account: check.owner_account ?? null,
    status: check.status ?? null,
    hash_matches: check.hash_matches ?? null,
    issues: check.issues ?? [],
    error: check.error ?? null,
  });
  if (!check.badge_valid) {
    reasons.push(`badge check failed (HTTP ${check.http_status}): ${check.error ?? 'badge_valid=false'}`);
    if (check.status && check.status !== 'Active') reasons.push(`agent status is ${check.status}, not Active`);
    if (check.hash_matches === false) reasons.push('agent card SHA-256 does not match the on-chain metadata hash');
  }
  return { decision: reasons.length === 0 ? 'ALLOW' : 'BLOCK', reasons, verdict };
}
