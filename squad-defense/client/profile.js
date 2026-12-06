// The player's saved profile and last loadout choices. Plain JSON in localStorage for now
// (a server later). Storage can be blocked (private mode), so every call is wrapped.

import { fixProfile, newProfile } from '../src/progression.js';

const PROFILE_KEY = 'squad-defense-profile';
const CHOICE_KEY = 'squad-defense-loadout-v2';

// Test mode: everything works as normal, but nothing is ever written to the real save.
export const testMode = { on: false };

export function loadProfile(storage = globalThis.localStorage) {
  try { return fixProfile(JSON.parse(storage.getItem(PROFILE_KEY) || 'null') || newProfile()); } catch { return newProfile(); }
}
export function saveProfile(profile, storage = globalThis.localStorage) {
  if (testMode.on) return;
  try { storage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch { /* storage may be blocked */ }
}
export function loadChoice(defaults, storage = globalThis.localStorage) {
  const choice = { ...defaults };
  try { Object.assign(choice, JSON.parse(storage.getItem(CHOICE_KEY) || '{}')); } catch { /* ignore */ }
  return choice;
}
export function saveChoice(choice, storage = globalThis.localStorage) {
  if (testMode.on) return;
  try { storage.setItem(CHOICE_KEY, JSON.stringify(choice)); } catch { /* storage may be blocked */ }
}
