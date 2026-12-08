// Where the relay lives, and the secret key that gives this PC the same friend link every time.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';

// Filled in after the relay is deployed (see relay/README.md). SD_RELAY or a relay.txt next to the exe overrides it.
export const DEFAULT_RELAY = 'https://squad-defense-relay.christianallan-santos.workers.dev';

export function relayAddress() {
  if (process.env.SD_RELAY) return process.env.SD_RELAY.trim();
  try { const f = join(dirname(process.execPath), 'relay.txt'); if (existsSync(f)) { const t = readFileSync(f, 'utf8').trim(); if (t) return t; } } catch { /* no override */ }
  return DEFAULT_RELAY;
}

export function hostKey() {
  const dir = join(process.env.LOCALAPPDATA || process.env.HOME || '.', 'SquadDefense');
  const f = join(dir, 'host-key.txt');
  try { const k = readFileSync(f, 'utf8').trim(); if (k.length >= 16) return k; } catch { /* first run */ }
  const k = randomBytes(18).toString('hex');
  try { mkdirSync(dir, { recursive: true }); writeFileSync(f, k); } catch { /* link then changes each run */ }
  return k;
}
