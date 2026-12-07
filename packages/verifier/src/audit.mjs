// Append-only JSONL audit trail: one line per spend decision.
// Kept next to the NEAR tx hash in the demo so anyone can re-verify.
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');

export async function recordDecision(entry, { file = join(DATA_DIR, 'audit.jsonl') } = {}) {
  await mkdir(dirname(file), { recursive: true });
  const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n';
  await appendFile(file, line, 'utf8');
  return line;
}
