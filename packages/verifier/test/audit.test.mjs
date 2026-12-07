// Unit test: audit trail appends one valid JSON line per decision.
// Writes to a temp file only — never touches data/audit.jsonl.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recordDecision } from '../src/audit.mjs';

test('recordDecision: appends one valid JSON line containing ts', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'verified-vault-audit-'));
  const file = join(dir, 'audit.jsonl');
  const line = await recordDecision(
    { recipient: 'api-provider.testnet', badge: 'JyP9V5dupAgxNyUmSS4CG', decision: 'BLOCK', badge_valid: false },
    { file },
  );
  const onDisk = await readFile(file, 'utf8');
  assert.equal(onDisk, line, 'returned line is exactly what was written');
  assert.ok(onDisk.endsWith('\n'), 'line ends with newline');
  const parsed = JSON.parse(onDisk.trim());
  assert.equal(parsed.recipient, 'api-provider.testnet');
  assert.equal(parsed.decision, 'BLOCK');
  assert.equal(parsed.badge_valid, false);
  assert.equal(typeof parsed.ts, 'string');
  assert.ok(!Number.isNaN(Date.parse(parsed.ts)), 'ts parses as a date');
});

test('recordDecision: two calls append two lines, first line intact', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'verified-vault-audit-'));
  const file = join(dir, 'audit.jsonl');
  await recordDecision({ decision: 'ALLOW', recipient: 'a.testnet' }, { file });
  await recordDecision({ decision: 'BLOCK', recipient: 'b.testnet' }, { file });
  const lines = (await readFile(file, 'utf8')).trim().split('\n');
  assert.equal(lines.length, 2);
  assert.equal(JSON.parse(lines[0]).decision, 'ALLOW');
  assert.equal(JSON.parse(lines[1]).decision, 'BLOCK');
});
