// Compute the SHA-256 pin of the example agent card (packages/agent-card/card.json).
// Prints the pin + the canonical JSON length. The pin is what gets stored
// on-chain as metadata_hash when the agent is registered in CIS-8004.
// Usage: node scripts/pin.mjs [path-to-card.json]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { pinCardDetailed } from '../src/pin.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cardPath = resolve(process.argv[2] ?? `${here}/../card.json`);
const card = JSON.parse(readFileSync(cardPath, 'utf8'));
const { canonicalJson, canonicalBytes, sha256 } = pinCardDetailed(card);

console.log(`card:            ${cardPath}`);
console.log(`name:            ${card.name}`);
console.log(`version:         ${card.version}`);
console.log(`canonical bytes: ${canonicalBytes}`);
console.log(`sha256 pin:      ${sha256}`);
console.log();
console.log('Pin this hash on-chain as metadata_hash at CIS-8004 registration.');
console.log('Canonical JSON (first 400 chars):');
console.log(canonicalJson.slice(0, 400) + (canonicalJson.length > 400 ? '…' : ''));
