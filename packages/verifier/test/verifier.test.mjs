// Unit tests: badgeCheck normalisation + decideSpend rules (mock fetchImpl only).
// No network, no dependencies. Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeCheck, decideSpend } from '../src/verifier.mjs';

// --- Mock helpers -------------------------------------------------------------
function mockFetch({ status = 200, body = null, rawText = null } = {}) {
  return async (url) => ({
    ok: status >= 200 && status < 300,
    status,
    url,
    json: async () => {
      if (rawText !== null) throw new SyntaxError('Unexpected token in JSON');
      return body;
    },
  });
}

const VALID_BODY = {
  badge_valid: true,
  network: 'testnet',
  token_id: 1,
  on_chain: {
    owner_account: '3TestOwnerAccountAddressxxxxxxxxxxxxxxxxxx',
    status: 'Active',
    agent_uri: 'https://example.invalid/agent-card',
    metadata_hash_hex: 'aa'.repeat(32),
  },
  agent_uri: 'https://example.invalid/agent-card',
  card_sha256: 'aa'.repeat(32),
  checks: {
    on_chain_agent_found: true, status_active: true, has_agent_uri: true,
    card_fetched: true, hash_matches_on_chain: true,
  },
  issues: [],
};

const BADGE = 'JyP9V5dupAgxNyUmSS4CG'; // well-formed testnet token address (mocked here)
const ALLOWLIST = ['api-provider.testnet', 'agent2.agentvault-owner.testnet'];

// --- badgeCheck normalisation -------------------------------------------------
test('badgeCheck: 200 valid → badge_valid true, fields normalised', async () => {
  let seenUrl = null;
  const fetchImpl = async (url) => {
    seenUrl = url;
    return { ok: true, status: 200, json: async () => VALID_BODY };
  };
  const v = await badgeCheck(BADGE, { network: 'testnet', fetchImpl });
  assert.equal(v.badge_valid, true);
  assert.equal(v.http_status, 200);
  assert.equal(v.network, 'testnet');
  assert.equal(v.token_id, 1);
  assert.equal(v.status, 'Active');
  assert.equal(v.hash_matches, true);
  assert.equal(v.owner_account, '3TestOwnerAccountAddressxxxxxxxxxxxxxxxxxx');
  assert.equal(v.error, undefined);
  assert.ok(seenUrl.includes(encodeURIComponent(BADGE)), 'badge in URL');
  assert.ok(seenUrl.includes('network=testnet'), 'network param in URL');
});

test('badgeCheck: 404 → badge_valid false, http_status 404, error from body', async () => {
  const v = await badgeCheck(BADGE, {
    fetchImpl: mockFetch({ status: 404, body: { error: 'not_found', message: 'no CIS-8004 record found for this token' } }),
  });
  assert.equal(v.badge_valid, false);
  assert.equal(v.http_status, 404);
  assert.equal(v.error, 'no CIS-8004 record found for this token');
  assert.deepEqual(v.issues, []);
});

test('badgeCheck: 409 revoked → badge_valid false, http_status 409', async () => {
  const v = await badgeCheck(BADGE, {
    fetchImpl: mockFetch({ status: 409, body: { error: 'revoked', message: 'badge revoked' } }),
  });
  assert.equal(v.badge_valid, false);
  assert.equal(v.http_status, 409);
  assert.equal(v.error, 'badge revoked');
});

test('badgeCheck: 429 rate-limited → badge_valid false, http_status 429', async () => {
  const v = await badgeCheck(BADGE, {
    fetchImpl: mockFetch({ status: 429, body: { error: 'rate_limited', message: 'slow down' } }),
  });
  assert.equal(v.badge_valid, false);
  assert.equal(v.http_status, 429);
});

test('badgeCheck: transport error (fetch throws) → http_status 0, never throws', async () => {
  const v = await badgeCheck(BADGE, {
    fetchImpl: async () => { throw new Error('fetch failed'); },
  });
  assert.equal(v.badge_valid, false);
  assert.equal(v.http_status, 0);
  assert.ok(v.error.startsWith('transport: '));
});

test('badgeCheck: non-JSON body on error status → HTTP <status> as error', async () => {
  const v = await badgeCheck(BADGE, {
    fetchImpl: mockFetch({ status: 404, rawText: '<html>not json</html>' }),
  });
  assert.equal(v.badge_valid, false);
  assert.equal(v.http_status, 404);
  assert.equal(v.error, 'HTTP 404');
});

test('badgeCheck: non-JSON body on 200 → badge_valid false, no crash', async () => {
  const v = await badgeCheck(BADGE, {
    fetchImpl: mockFetch({ status: 200, rawText: '<html>not json</html>' }),
  });
  assert.equal(v.badge_valid, false);
  assert.equal(v.http_status, 200);
  assert.equal(v.error, 'non-JSON response');
});

test('badgeCheck: 200 with badge_valid false → false, checks preserved', async () => {
  const v = await badgeCheck(BADGE, {
    fetchImpl: mockFetch({ status: 200, body: { badge_valid: false, network: 'testnet', checks: { on_chain_agent_found: false }, issues: [{ severity: 'error', field: 'on_chain', message: 'no CIS-8004 record found for this token' }] } }),
  });
  assert.equal(v.badge_valid, false);
  assert.equal(v.http_status, 200);
  assert.equal(v.checks.on_chain_agent_found, false);
  assert.equal(v.issues.length, 1);
});

// --- decideSpend --------------------------------------------------------------
test('decideSpend: allowlisted + mock valid badge → ALLOW', async () => {
  const r = await decideSpend({
    recipient: 'api-provider.testnet', badge: BADGE, allowlist: ALLOWLIST,
    network: 'testnet', fetchImpl: mockFetch({ status: 200, body: VALID_BODY }),
  });
  assert.equal(r.decision, 'ALLOW');
  assert.deepEqual(r.reasons, []);
  assert.equal(r.verdict.allowlisted, true);
  assert.equal(r.verdict.badge_valid, true);
});

test('decideSpend: not allowlisted (even with valid badge) → BLOCK', async () => {
  const r = await decideSpend({
    recipient: 'stranger.testnet', badge: BADGE, allowlist: ALLOWLIST,
    network: 'testnet', fetchImpl: mockFetch({ status: 200, body: VALID_BODY }),
  });
  assert.equal(r.decision, 'BLOCK');
  assert.ok(r.reasons.some((x) => x.includes('not on the vault allowlist')));
  assert.equal(r.verdict.allowlisted, false);
});

test('decideSpend: no badge → BLOCK, badge-check never called', async () => {
  let called = false;
  const r = await decideSpend({
    recipient: 'api-provider.testnet', badge: null, allowlist: ALLOWLIST,
    fetchImpl: async () => { called = true; throw new Error('must not be called'); },
  });
  assert.equal(r.decision, 'BLOCK');
  assert.ok(r.reasons.some((x) => x.includes('presents no Verified by Concordium badge')));
  assert.equal(called, false);
  assert.equal(r.verdict.badge_valid, false);
});

test('decideSpend: badge invalid (404) → BLOCK', async () => {
  const r = await decideSpend({
    recipient: 'api-provider.testnet', badge: BADGE, allowlist: ALLOWLIST,
    fetchImpl: mockFetch({ status: 404, body: { message: 'no CIS-8004 record found for this token' } }),
  });
  assert.equal(r.decision, 'BLOCK');
  assert.equal(r.verdict.badge_valid, false);
  assert.equal(r.verdict.http_status, 404);
  assert.ok(r.reasons.some((x) => x.includes('badge check failed')));
});

test('decideSpend: transport error → BLOCK with http_status 0', async () => {
  const r = await decideSpend({
    recipient: 'api-provider.testnet', badge: BADGE, allowlist: ALLOWLIST,
    fetchImpl: async () => { throw new Error('fetch failed'); },
  });
  assert.equal(r.decision, 'BLOCK');
  assert.equal(r.verdict.http_status, 0);
});

test('decideSpend: badge valid but agent status not Active → BLOCK', async () => {
  const body = {
    ...VALID_BODY,
    badge_valid: false,
    on_chain: { ...VALID_BODY.on_chain, status: 'Revoked' },
    checks: { ...VALID_BODY.checks, status_active: false },
  };
  const r = await decideSpend({
    recipient: 'api-provider.testnet', badge: BADGE, allowlist: ALLOWLIST,
    fetchImpl: mockFetch({ status: 200, body }),
  });
  assert.equal(r.decision, 'BLOCK');
  assert.ok(r.reasons.some((x) => x.includes('Revoked')));
});
