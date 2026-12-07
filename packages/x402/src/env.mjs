// Minimal .env loader (no dependency): reads KEY=VALUE lines from a .env
// file in the package dir, if present, and sets them in process.env without
// overwriting variables already set in the real environment.
// Private keys are read from the environment ONLY — never commit a .env file.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function loadEnv() {
  const here = dirname(fileURLToPath(import.meta.url));
  const envPath = resolve(here, '..', '.env');
  if (!existsSync(envPath)) return { loaded: false, path: envPath };
  let loaded = 0;
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
      loaded++;
    }
  }
  return { loaded: true, path: envPath, keys: loaded };
}

/** Require an env var; throw a helpful error naming the var (never its value). */
export function requireEnv(name, hint = '') {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}. ${hint} (Set it in the shell or in packages/x402/.env — never commit secrets.)`);
  }
  return value;
}
