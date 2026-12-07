// Live REST test: real call to the Concordium Agent Registry badge-check.
// Skips automatically when there is no network, so `npm test` never fails
// because of connectivity. Only asserts on the normalised verdict, never on
// the raw body shape (the endpoint may add fields).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeCheck } from '../src/verifier.mjs';

// Well-formed testnet token address (token 999999 in registry <12802,0>)
// with no agent on chain: live response is HTTP 200 + badge_valid:false.
const BOGUS_TESTNET_BADGE = 'JyP9V5dupAgxNyUmSS4CG';

test('live: GET /v1/badge-check/{bogus testnet badge} → badge_valid false', async (t) => {
  const v = await badgeCheck(BOGUS_TESTNET_BADGE, { network: 'testnet' });
  if (v.http_status === 0) {
    t.skip(`no network / transport error (${v.error}) — live check skipped`);
    return;
  }
  assert.equal(v.badge, BOGUS_TESTNET_BADGE);
  assert.equal(v.badge_valid, false, 'no agent exists for this token, badge must not verify');
  if (v.http_status === 200) {
    assert.equal(v.network, 'testnet', 'badge resolves to the testnet registry');
    assert.equal(v.checks.on_chain_agent_found, false);
  }
});
