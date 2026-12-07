// Demo scenario 3 — "allowlisted-but-unverified → BLOCKED" (kasus utama).
// Narasi lengkap 6 langkah ada di docs/DEMO-SCRIPT.md.
//
// Aturan demo:
// - Langkah 2 SIMULASI (mock fetchImpl) dan DILABELI JELAS — belum ada agen
//   sungguhan yang terdaftar, jadi hasil mock TIDAK PERNAH disajikan sebagai live.
// - Langkah 3 LIVE ke endpoint registry asli dengan badge testnet yang
//   bentuknya valid tapi tidak ada agennya (token 999999 di <12802,0>).
//   Kalau network mati, verdict transport-error tetap BLOCK, bukan crash.
// - Setiap keputusan dicatat via recordDecision ke data/audit.jsonl.
// - Exit code 0 bila semua verdict sesuai harapan, 1 bila ada yang meleset.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decideSpend, REGISTRY_BASE, CIS8004_TESTNET } from '../src/verifier.mjs';
import { recordDecision } from '../src/audit.mjs';

const DATA_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'audit.jsonl');

// --- Konteks demo (testnet only) -------------------------------------------
const VAULT_AGENT = 'agent2.agentvault-owner.testnet'; // agen vault di NEAR
const RECIPIENT = 'api-provider.testnet';              // penerima demo, allowlisted
const STRANGER = 'stranger.testnet';                   // bukan allowlist
const ALLOWLIST = [RECIPIENT, VAULT_AGENT];
// Badge testnet bentuk valid (base58 CIS-2 token address, token 999999 di
// registry <12802,0>) tapi TIDAK ADA agennya on-chain — live check mengembalikan
// HTTP 200 + badge_valid:false, "no CIS-8004 record found for this token".
const BOGUS_TESTNET_BADGE = 'JyP9V5dupAgxNyUmSS4CG';
// BUKAN badge sungguhan — hanya penanda untuk mock langkah 2.
const SIMULATED_BADGE = 'SIMULATED-VALID-BADGE (mock only)';

const RUN_ID = `scenario-3-${new Date().toISOString().replace(/[:.]/g, '-')}`;
const failures = [];

function header(n, title) {
  console.log(`\n=== Langkah ${n}: ${title} ===`);
}
function verdictLine(result) {
  const v = result.verdict;
  console.log(`  decision: ${result.decision}`);
  console.log(`  recipient: ${v.recipient} (allowlisted: ${v.allowlisted})`);
  console.log(`  badge: ${v.badge}`);
  console.log(`  badge_valid: ${v.badge_valid} (HTTP ${v.http_status ?? 'n/a'})`);
  if (v.error) console.log(`  error: ${v.error}`);
  if (v.status) console.log(`  agent status: ${v.status}`);
  if (result.reasons.length) console.log(`  reasons: ${result.reasons.join(' | ')}`);
}
async function record(step, result, extra = {}) {
  await recordDecision({
    run_id: RUN_ID, demo: 'scenario-3', step, ...extra,
    recipient: result.verdict.recipient,
    badge: result.verdict.badge,
    allowlisted: result.verdict.allowlisted,
    badge_valid: result.verdict.badge_valid,
    http_status: result.verdict.http_status ?? null,
    decision: result.decision,
    reasons: result.reasons,
  });
}
function expect(step, cond, label) {
  console.log(`  [${cond ? 'PASS' : 'FAIL'}] ${label}`);
  if (!cond) failures.push(`langkah ${step}: ${label}`);
}

// Mock: badge-check "valid" — dipakai langkah 2 & 4 (SIMULASI SAJA).
function mockValidBadgeFetch() {
  return async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      badge_valid: true,
      network: 'testnet',
      token_id: 1,
      on_chain: {
        owner_account: '3SimulatedOwnerAccountAddressxxxxxxxxxxxxxx',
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
    }),
  });
}
// Mock: transport mati — dipakai langkah 5.
async function mockThrowingFetch() {
  throw new Error('fetch failed (simulated offline)');
}

// --- Langkah 1: konteks ------------------------------------------------------
header(1, 'Konteks — vault agent NEAR, allowlist demo, badge registry CIS-8004 testnet');
console.log(`  vault agent (NEAR testnet): ${VAULT_AGENT}`);
console.log(`  allowlist demo: ${ALLOWLIST.join(', ')}`);
console.log(`  registry CIS-8004 (testnet): <${CIS8004_TESTNET.index},${CIS8004_TESTNET.subindex}>`);
console.log(`  badge-check endpoint: ${REGISTRY_BASE}/v1/badge-check/{badge} (publik, tanpa auth)`);
console.log('  Aturan spend: ALLOW hanya jika recipient allowlisted DAN badge_valid=true.');
console.log('  Badge = akuntabilitas (ada manusia terverifikasi di belakang agen),');
console.log('  BUKAN endorsement — Concordium tidak mengaudit kode/perilaku agen.');

// --- Langkah 2: allowlisted + verified → ALLOW (SIMULASI) -------------------
header(2, 'Allowlisted + verified → ALLOW  [SIMULATED — bukan hasil live]');
console.log('  (Belum ada agen sungguhan yang terdaftar, jadi badge valid disimulasikan');
console.log('   lewat mock fetchImpl. JANGAN baca langkah ini sebagai bukti live.)');
const r2 = await decideSpend({
  recipient: RECIPIENT, badge: SIMULATED_BADGE, allowlist: ALLOWLIST,
  network: 'testnet', fetchImpl: mockValidBadgeFetch(),
});
verdictLine(r2);
await record(2, r2, { simulated: true, live: false });
expect(2, r2.decision === 'ALLOW', 'allowlisted + badge valid (mock) → ALLOW');

// --- Langkah 3 (KASUS UTAMA): allowlisted-but-unverified → BLOCKED (LIVE) ---
header(3, 'KASUS UTAMA: allowlisted-but-unverified → BLOCKED  [LIVE]');
console.log(`  Live call ke registry asli, badge testnet ${BOGUS_TESTNET_BADGE}`);
console.log('  (token 999999 di <12802,0> — bentuk valid, tidak ada agennya on-chain).');
let r3;
try {
  r3 = await decideSpend({
    recipient: RECIPIENT, badge: BOGUS_TESTNET_BADGE, allowlist: ALLOWLIST, network: 'testnet',
  });
} catch (err) {
  // decideSpend/badgeCheck tidak seharusnya throw; ini jaring pengaman terakhir.
  console.log(`  (unexpected throw, diperlakukan sebagai BLOCK: ${err.message})`);
  r3 = { decision: 'BLOCK', reasons: [`demo safety net: ${err.message}`], verdict: { recipient: RECIPIENT, badge: BOGUS_TESTNET_BADGE, allowlisted: true, badge_valid: false, http_status: 0 } };
}
verdictLine(r3);
const live = r3.verdict.http_status !== 0 && r3.verdict.http_status !== undefined;
console.log(live
  ? '  [LIVE] endpoint merespons — verdict di atas adalah hasil live.'
  : '  [OFFLINE] endpoint tidak terjangkau (transport error) — tetap BLOCK, bukan crash.');
await record(3, r3, { simulated: false, live });
expect(3, r3.decision === 'BLOCK', 'allowlisted + badge tidak ada (live/transport-error) → BLOCK');
expect(3, r3.verdict.badge_valid === false, 'badge_valid false');

// --- Langkah 4: tidak-allowlisted → BLOCKED ---------------------------------
header(4, 'Tidak-allowlisted → BLOCKED  [SIMULATED badge valid]');
console.log('  Bahkan dengan badge valid (mock), recipient di luar allowlist tetap BLOCK.');
const r4 = await decideSpend({
  recipient: STRANGER, badge: SIMULATED_BADGE, allowlist: ALLOWLIST,
  network: 'testnet', fetchImpl: mockValidBadgeFetch(),
});
verdictLine(r4);
await record(4, r4, { simulated: true, live: false });
expect(4, r4.decision === 'BLOCK', 'recipient di luar allowlist → BLOCK');
expect(4, r4.reasons.some((x) => x.includes('not on the vault allowlist')), 'alasan menyebut allowlist');

// --- Langkah 5: transport error / offline → BLOCKED -------------------------
header(5, 'Transport error / offline → BLOCKED  [SIMULATED fetch throw]');
const r5 = await decideSpend({
  recipient: RECIPIENT, badge: BOGUS_TESTNET_BADGE, allowlist: ALLOWLIST,
  network: 'testnet', fetchImpl: mockThrowingFetch,
});
verdictLine(r5);
await record(5, r5, { simulated: true, live: false });
expect(5, r5.decision === 'BLOCK', 'fetch throw → BLOCK');
expect(5, r5.verdict.http_status === 0, 'http_status 0 (transport error)');

// --- Langkah 6: audit trail --------------------------------------------------
header(6, 'Audit trail — baca kembali data/audit.jsonl');
const raw = await readFile(DATA_FILE, 'utf8');
const mine = raw.trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.run_id === RUN_ID);
console.log(`  ${mine.length} baris ditulis demo ini (run_id ${RUN_ID}):`);
for (const e of mine) {
  console.log(`   - langkah ${e.step}: ${e.recipient} → ${e.decision} (badge_valid=${e.badge_valid}, HTTP ${e.http_status ?? 'n/a'}${e.simulated ? ', SIMULATED' : ', LIVE'})`);
}
expect(6, mine.length === 4, '4 keputusan (langkah 2–5) tercatat di audit trail');
expect(6, mine.every((e) => typeof e.ts === 'string' && e.ts.length > 0), 'setiap baris punya ts');

// --- Ringkasan ----------------------------------------------------------------
console.log('\n=== Ringkasan demo ===');
console.log(`  run_id: ${RUN_ID}`);
console.log('  Langkah 2 (SIMULATED): ALLOW  — allowlisted + badge valid');
console.log('  Langkah 3 (LIVE):      BLOCK  — allowlisted, badge tidak ada di registry');
console.log('  Langkah 4 (SIMULATED): BLOCK  — recipient di luar allowlist');
console.log('  Langkah 5 (SIMULATED): BLOCK  — transport error / offline');
console.log('  Langkah 6: audit trail terbaca kembali, 4 baris.');
if (failures.length) {
  console.log(`\nDEMO GAGAL (${failures.length}):`);
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
console.log('\nDEMO OK — semua verdict sesuai harapan.');
