// Decisions: the player's only lever. A countdown runs to the next big decision; small decisions pop
// up when something happens (a find, a bite, a sickness); some decisions belong to multi-stage stories
// that come back days later, and progression (new places, buildings, research) is unlocked through
// them. Everything is drawn from the seeded RNG, so each run's deck is different but replayable.
//
// A pending decision is plain data (title, text, options with pros and cons) so it saves with the
// game; choosing calls the card's apply function by card id and option index. While a decision is
// pending the simulation does not advance.

import { HOUR, STRUCTS, PLACES, RESEARCH, RECIPES, PARTS, GEAR, TRAITS, ILLS, RES, KEEPSAKES, ACTS } from './config.js';
import { rand, randInt, randPick, randRange } from './rng.js';
import { hourOf, dayOf, isNight, log, structAt } from './core.js';
import { makeColonist, giveGear, spawnZero } from './colonist.js';
import { spawnZombie } from './zombies.js';
import { nearestWalkable } from './map.js';
import { applyCommand, canPlace, propAt, unlocked } from './sim.js';
import { CAST, castColonist, randomPast, bondOf, shiftBond, bondLabel, closest, worstPair, bestPair, write, grieve, lastWords, updateBonds } from './cast.js';

export const DECISION_EVERY_HOURS = 3.5;
export const START_PLACES = ['house', 'gas', 'farm', 'pharmacy', 'police'];

export function setupDecisions(state) {
  state.dec = { next: 2, pending: null, queue: [], raised: [], stories: {}, flags: {}, unlocks: [], seen: {}, count: 0, lastMinor: -99999, history: [] };
  state.policy = { nightRadius: 7.5, rations: 1 };
  // what you woke up holding opens doors from the start
  const has = (k) => state.story && state.story.items.includes(k);
  if (has('frequency')) state.dec.stories.varga = { stage: 'known', at: 0 };
  if (has('file')) { state.dec.unlocks.push('place:hospital', 'place:checkpoint', 'serum'); state.dec.flags.kesselKnown = true; if (state.story.memories && state.story.memories.includes('kessel_road')) state.dec.unlocks.push('place:quarantine'); }
  if (has('sample')) state.dec.unlocks.push('cure');
}

// Something from a later act, in your hand when you wake at an earlier checkpoint
export function grantKeepsakes(state, ks) {
  for (const k of ks) {
    if (hasItem(state, k)) continue;
    state.story.items.push(k);
    const u = (x) => { if (!state.dec.unlocks.includes(x)) state.dec.unlocks.push(x); };
    if (k === 'frequency' && !state.dec.stories.varga) state.dec.stories.varga = { stage: 'known', at: state.tick };
    if (k === 'file') { u('place:hospital'); u('place:checkpoint'); u('serum'); state.dec.flags.kesselKnown = true; if (remembers(state, 'kessel_road')) u('place:quarantine'); }
    if (k === 'sample') u('cure');
  }
}

// ---- the main story ----------------------------------------------------------------------------
export function hasItem(state, k) { return !!(state.story && state.story.items.includes(k)); }
function giveItem(state, k) {
  if (hasItem(state, k)) return;
  state.story.items.push(k); state.story.found.push(k);
  log(state, `Keepsake: ${KEEPSAKES[k].name}. ${KEEPSAKES[k].desc}`, 'good', null);
  state.events.push({ type: 'keepsake', id: k });
}
export function actOf(state) {
  if (hasItem(state, 'sample')) return 3;
  if (hasItem(state, 'file')) return 2;
  if (state.dec && state.dec.unlocks.includes('place:hospital')) return 1;
  return 0;
}
export function objective(state) {
  const a = actOf(state), A = ACTS[a];
  let goal = A.goal;
  if (a === 0 && hasItem(state, 'frequency')) goal = "You woke up knowing Varga's frequency. Get to a radio and call her.";
  if (a === 2 && !placeOpen(state, 'quarantine')) goal = 'Find a way to Kessel station. Not every road still goes there.';
  else if (a === 2 && !hasItem(state, 'keycard')) goal = 'Reach patient zero at Kessel station. An army keycard from the checkpoint opens the lab.';
  if (a === 2 && hasItem(state, 'keycard')) goal = 'You have the keycard. Reach patient zero at Kessel station and draw his blood.';
  if (a === 3 && state.research.current === 'cure') goal = `Researching the cure: ${Math.round((state.research.progress / RESEARCH.cure.work) * 100)}%. Keep everyone alive.`;
  return { act: A.n, name: A.name, goal };
}

// ---- memories: what only you carry between loops ----------------------------------------------
// remembers: carried over from an earlier loop (what you woke up knowing), not learned this loop
export function remembers(state, k) { const st = state.story; if (!st) return false; return !!(st.carried || []).includes(k); }
export function remember(state, k) { if ((state.story.memories || []).includes(k)) return; state.story.memories.push(k); state.events.push({ type: 'memory', id: k }); }

// a false ending: the run ends here, and the loop takes you back
export const ENDINGS = {
  cure: { name: 'The Cure', text: 'The loop is broken.' },
  shore: { name: 'The Shore', text: 'You gave up on the cure and took Rey\'s road to the coast.\n\nIt takes four days on foot. The Fog doesn\'t thin the way Rey promised. It gets thicker the closer you get to the sea, until the fishing town is just roofs sticking out of white. Rey finds his motorbike behind his uncle\'s shop, rusted solid, the tyres gone flat. He laughs at it for a long time.\n\nThat night you all sit on the beach because there is nowhere else to go. The Fog comes in off the water, and it brings the dead with it, walking up out of the waves. Nobody runs. Somebody starts singing, badly, and the others join in.\n\nYou die on the sand with the people you came with.', learn: 'You will remember the coast. The Fog is worse there, not better.' },
  mall: { name: 'The Mall', text: 'You took Mother Agnes\'s offer and moved everyone into the old mall on the bypass.\n\nAt the door her men take your weapons, "for everyone\'s safety." The first two days are almost good: hot water, a real doctor, forty people eating stew in the food court. There is always meat in the stew. Nobody at the mall ever goes out hunting.\n\nOn the third night you go looking for whoever is youngest of you, who went to help in the kitchen hours ago and never came back. Behind the cinema there is a cold room. You find their jacket on a hook, next to a row of others.\n\nAgnes finds you there. She is very gentle about it. Forty people have to eat, she says, and the dead aren\'t food. You fight. Without your weapons it doesn\'t last long.', learn: 'You will remember what the Kin eat.' },
  alone: { name: 'The Last Fire', text: 'Everyone else is dead.\n\nYou keep the campfire going for three nights. You talk to them while you feed it, out loud, about anything. Joel\'s stupid rules. Rey\'s jokes. What Ines would say if she saw how little you\'re eating.\n\nOn the fourth night you stop putting wood on it and let it go out.', learn: 'You will remember how they died.' },
};
function ending(s, id) { if (id === 'mall') remember(s, 'kin_mall'); if (id === 'shore') remember(s, 'shore'); s.over = 'ending'; s.endingId = id; s.events.push({ type: 'ending', id }); }
function nm(s, id) { const c = s.colonists.find((q) => q.id === id); return c ? first(c) : 'Someone'; }
function bury(s, p) {
  const camp = s.maps.camp, f = fire(s);
  for (let k = 0; k < 40; k++) {
    const a = rand(s.rng) * Math.PI * 2, dist = 3 + rand(s.rng) * 2.5, x = Math.round(f.tx + Math.cos(a) * dist), y = Math.round(f.ty + Math.sin(a) * dist);
    if (x < 1 || y < 1 || x >= camp.w - 1 || y >= camp.h - 1 || structAt(camp, x, y) || camp.nodes.some((n) => n.tx === x && n.ty === y)) continue;
    camp.nodes.push({ id: camp.nextId++, kind: 'grave', tx: x, ty: y, x: x + 0.5, y: y + 0.5, name: `${p.name}'s grave`, searched: true, loot: [] });
    break;
  }
  log(s, `They buried ${p.name} by the fire.`, 'info', 'camp');
}

// ---- helpers ---------------------------------------------------------------------------------
const first = (c) => c.name.split(' ')[0];
const alive = (state) => state.colonists.filter((c) => !c.dead);
const atCamp = (state) => alive(state).filter((c) => c.map === 'camp' && !c.patient && !(c.order && c.order.type === 'trip'));
const fire = (state) => state.maps.camp.structs.find((s) => s.kind === 'campfire');
const count = (state, kind) => state.maps.camp.structs.filter((s) => s.kind === kind).length;
const food = (state) => state.stock.cans + state.stock.meal + state.stock.veg;
export function placeOpen(state, id) { return START_PLACES.includes(id) || state.dec.unlocks.includes('place:' + id); }
function unlock(state, key, text) { if (!state.dec.unlocks.includes(key)) { state.dec.unlocks.push(key); if (text) log(state, text, 'good', null); } }
function costText(cost) { return Object.entries(cost).map(([k, v]) => `${v} ${RES[k].name.toLowerCase()}`).join(', '); }

// camp planning: walls in a ring around the fire with doors north and south, and spots inside it
function ringTiles(state, R) {
  const f = fire(state); if (!f) return { walls: [], doors: [] };
  const walls = [], doors = [];
  for (let y = f.ty - R; y <= f.ty + R; y++) for (let x = f.tx - R; x <= f.tx + R; x++) {
    if (Math.max(Math.abs(x - f.tx), Math.abs(y - f.ty)) !== R) continue;
    if (x === f.tx) doors.push([x, y]); else walls.push([x, y]);
  }
  return { walls, doors };
}
function planRing(state, R, kind = 'wall') {
  const { walls, doors } = ringTiles(state, R);
  applyCommand(state, { type: 'build', kind: 'door', tiles: doors });
  applyCommand(state, { type: 'build', kind, tiles: walls });
}
function ringCost(state, R) { const { walls, doors } = ringTiles(state, R); return walls.filter(([x, y]) => canPlace(state, 'wall', x, y)).length * 2 + doors.length * 3; }
function spotsNear(state, kind, n, maxR = 4) {
  const f = fire(state); if (!f) return [];
  const out = [];
  for (let r = 2; r <= maxR && out.length < n; r++) for (let y = f.ty - r; y <= f.ty + r && out.length < n; y++) for (let x = f.tx - r; x <= f.tx + r && out.length < n; x++) {
    if (Math.max(Math.abs(x - f.tx), Math.abs(y - f.ty)) !== r || x === f.tx) continue;
    if ((x + y) % 2 && kind !== 'trap') continue; // leave walking room
    if (canPlace(state, kind, x, y) && !propAt(state.maps.camp, x, y)) out.push([x, y]); // beds and benches go around the camp's things, not on them
  }
  return out;
}
function planBuild(state, kind, n, maxR) { const t = spotsNear(state, kind, n, maxR); applyCommand(state, { type: 'build', kind, tiles: t }); return t.length; }
function multCost(cost, n) { const o = {}; for (const [k, v] of Object.entries(cost)) o[k] = v * n; return o; }

// ---- build projects: a pool the build card draws two or three from -------------------------------
const PROJECTS = [
  { id: 'ring', ok: (s) => count(s, 'wall') + count(s, 'rwall') < 12, label: 'Wall in the fire', uses: (s) => ({ wood: ringCost(s, 5) }), pros: () => ['A ring of walls and two doors before the dead come', 'Survivors can fight over the wall'], cons: () => ['Takes a day or two of everyone\'s time'], apply: (s) => planRing(s, 5), ai: (s) => (s.nightsSurvived < 3 ? 9 : 5) },
  { id: 'beds', ok: (s) => count(s, 'bed') < alive(s).length, label: 'Beds for everyone', uses: (s) => multCost(STRUCTS.bed.cost, alive(s).length - count(s, 'bed')), pros: () => ['Better sleep and faster healing', 'Fights off sickness in bed'], cons: () => ['Scrap is hard to come by'], apply: (s) => planBuild(s, 'bed', alive(s).length - count(s, 'bed'), 4), ai: () => 6 },
  { id: 'workbench', ok: (s) => !count(s, 'workbench'), label: 'A workbench', uses: () => STRUCTS.workbench.cost, pros: () => ['Craft weapons, armor and bandages', 'Opens research, and the cure'], cons: () => ['Scrap is hard to come by'], apply: (s) => planBuild(s, 'workbench', 1, 4), ai: () => 7 },
  { id: 'salvage', ok: (s) => !count(s, 'salvage'), label: 'A salvage bench', uses: () => STRUCTS.salvage.cost, pros: () => ['Turns scavenged junk into wood, scrap and cloth'], cons: () => ['Useless until scavengers bring junk home'], apply: (s) => planBuild(s, 'salvage', 1, 4), ai: (s) => (s.stock.gadgets + s.stock.oldclothes + s.stock.carparts + s.stock.furniture > 2 ? 7 : 3) },
  { id: 'torches', ok: (s) => count(s, 'torch') < 4, label: 'Torch posts', uses: () => ({ wood: 4 }), pros: () => ['Two more pools of light against the Fog', 'Survivors see the dead coming'], cons: () => ['Light draws attention'], apply: (s) => planBuild(s, 'torch', 2, 5), ai: () => 4 },
  { id: 'traps', ok: (s) => unlocked(s, 'trap') && count(s, 'trap') < 8, label: 'Spike traps', uses: () => multCost(STRUCTS.trap.cost, 4), pros: () => ['Hurt the dead before they reach the wall'], cons: () => ['Break after a few uses'], apply: (s) => { const { walls } = ringTiles(s, 7); const t = walls.filter(([x, y]) => canPlace(s, 'trap', x, y)).filter((_, i) => i % 6 === 0).slice(0, 4); applyCommand(s, { type: 'build', kind: 'trap', tiles: t }); }, ai: () => 5 },
  { id: 'coolbox', ok: (s) => unlocked(s, 'coolbox') && !count(s, 'coolbox'), label: 'A cool box', uses: () => STRUCTS.coolbox.cost, pros: () => ['Food spoils much slower'], cons: () => ['Scrap you might need elsewhere'], apply: (s) => planBuild(s, 'coolbox', 1, 4), ai: () => 5 },
  { id: 'strong', ok: (s) => unlocked(s, 'rwall') && count(s, 'rwall') < 10 && count(s, 'wall') >= 12, label: 'An outer strong wall', uses: (s) => ({ wood: ringCost(s, 7), scrap: ringCost(s, 7) }), pros: () => ['A second ring braced with scrap', 'Twice as tough as wood'], cons: () => ['A long job'], apply: (s) => planRing(s, 7, 'rwall'), ai: () => 6 },
  { id: 'garden', ok: (s) => unlocked(s, 'garden') && count(s, 'garden') < 3, label: 'Garden plots', uses: () => ({ wood: 6 }), pros: () => ['Vegetables grow on their own every day'], cons: () => ['Fresh food still spoils'], apply: (s) => planBuild(s, 'garden', 2, 5), ai: () => 6 },
  { id: 'tower', ok: (s) => unlocked(s, 'tower') && !count(s, 'tower'), label: 'A watchtower', uses: () => STRUCTS.tower.cost, pros: () => ['Sees far into the Fog', 'Light at the edge of camp'], cons: () => ['A long job'], apply: (s) => planBuild(s, 'tower', 1, 6), ai: () => 5 },
];

// ---- cards -----------------------------------------------------------------------------------
// weight(state) > 0 makes a card eligible; make(state) returns params or null; options and skip
// produce the text shown and the effect.
export const CARDS = {
  firstday: {
    kind: 'major', weight: (s) => (s.dec.count === 0 ? 1000 : 0),
    title: () => 'The first morning',
    text: (s) => (s.story.loop
      ? `Same fire, nearly out. Joel coughing into his sleeve. Rey pats his pockets. "Anyone got a lighter? No? Okay." Same shrug. Ines kneels and peels back your bandage, frowning at it like she's never seen it. She tapes it down and pats your knee twice. She did that last time.`
      : `Ines pushes a cup of boiled water into your hands. "Drink. All of it." Joel is already pacing off a line in the dirt with his boot. "Walls. Today. Before it gets dark, we—" "Before we what, starve behind them?" Rey jerks a thumb up the road. "There's a house. Two hundred metres." "You don't know what's in it." "Neither do you, boss." They both turn to you. Ines too, over her cup.`),
    options: [
      { label: () => 'Walls, like Joel says', uses: (s) => ({ wood: ringCost(s, 5) }), pros: () => ['Something between you and the dark', 'Everyone stays close'], cons: () => ['Not nearly enough wood. Most of today is the axe'], apply: (s) => planRing(s, 5), ai: 9 },
      { label: () => 'Beds and a workbench', uses: () => ({ wood: 17, scrap: 7 }), pros: () => ['Real sleep, and somewhere to make things'], cons: () => ['Nothing standing around the fire tonight'], apply: (s) => { planBuild(s, 'bed', 3, 3); planBuild(s, 'workbench', 1, 4); }, ai: 4 },
      { label: () => 'Send Rey and Joel to the house', cost: { cans: 2 }, pros: () => ['Whatever is in there', 'The two of them alone, for once'], cons: () => ['They can barely stand each other', 'Two fewer at camp'], apply: (s) => { const r = castOf(s, 'rey'), j = castOf(s, 'joel'); if (r && j) applyCommand(s, { type: 'send', ids: [r.id, j.id], dest: 'house' }); }, ai: 3 },
    ],
    skip: { label: 'Let them sort it out', text: 'Joel goes for the axe. Rey goes for the other axe, mostly to annoy him.' },
  },

  build: {
    kind: 'major', weight: (s) => (PROJECTS.some((p) => p.ok(s)) ? 6 : 0),
    make: (s) => { const pool = PROJECTS.filter((p) => p.ok(s)); const pick = []; while (pick.length < Math.min(3, pool.length)) { const p = randPick(s.rng, pool.filter((q) => !pick.includes(q.id)).map((q) => q.id)); pick.push(p); } return { pick }; },
    title: () => 'What goes up next?',
    text: (s) => `The pile: ${s.stock.wood} wood, ${s.stock.scrap} scrap. Whatever you pick, they fit it in around everything else.`,
    dyn: (s, p) => p.pick.map((id) => { const P = PROJECTS.find((q) => q.id === id); return { label: P.label, pros: P.pros(s), cons: P.cons(s), uses: P.uses(s), ai: P.ai(s) }; }),
    applyDyn: (s, p, i) => PROJECTS.find((q) => q.id === p.pick[i]).apply(s),
    skip: { label: 'Nothing new', text: 'They finish what is already half up.' },
  },

  scavenge: {
    kind: 'major', weight: (s) => (hourOf(s) >= 6 && hourOf(s) < 14 && pickParty(s) ? (s.dec.seen.scavDay !== dayOf(s) ? 500 : 7) : 0), // a run is on the table every morning
    make: (s) => {
      const places = Object.keys(PLACES).filter((id) => placeOpen(s, id) && placeWorth(s, id) > 0);
      if (!places.length) return null;
      const party = pickParty(s); if (!party) return null;
      const pick = [];
      while (pick.length < Math.min(3, places.length)) pick.push(randPick(s.rng, places.filter((q) => !pick.includes(q))));
      return { ids: party.ids, why: party.why, pick };
    },
    title: (s, p) => `${names(s, p.ids)}: a supply run?`,
    text: (s, p) => `${p.why} ${atCamp(s).length - p.ids.length} stay back with the fire. They'll turn around if someone gets hurt, the bags fill up, or the light starts to go.`,
    dyn: (s, p) => p.pick.map((id) => { const P = PLACES[id]; const n = p.ids.length; return { label: `Go to ${P.at}`, cost: { cans: n }, pros: [P.loot, s.maps[id] ? `${placeWorth(s, id)} spots left to search` : 'Nobody has been there yet'], cons: [['Quiet', 'Some danger', 'Dangerous', 'Very dangerous', 'Deadly'][Math.min(4, P.danger - 1)], `${P.hours} h on the road each way`, `${n} away from camp`], ai: 6 - P.danger + (s.maps[id] ? 0 : 1) + (['hospital', 'quarantine', 'checkpoint'].includes(id) ? 6 : 0) }; }),
    applyDyn: (s, p, i) => { s.dec.seen.scavDay = dayOf(s); applyCommand(s, { type: 'send', ids: p.ids.filter((id) => alive(s).some((c) => c.id === id)), dest: p.pick[i] }); },
    skip: { label: 'Stay home', text: 'Nobody goes out this morning.', apply: (s) => { s.dec.seen.scavDay = dayOf(s); } },
  },

  research: {
    kind: 'major', weight: (s) => (count(s, 'workbench') && s.maps.camp.structs.some((q) => q.kind === 'workbench' && q.built) && !s.research.current && researchOpen(s).length ? 8 : 0),
    make: (s) => { const open = researchOpen(s); const pick = []; while (pick.length < Math.min(3, open.length)) pick.push(randPick(s.rng, open.filter((q) => !pick.includes(q)))); return { pick }; },
    title: () => 'Something to figure out',
    text: () => 'Whoever has the best head for it tinkers at the workbench when there is a spare hour.',
    dyn: (s, p) => p.pick.map((id) => ({ label: RESEARCH[id].name, cost: RESEARCH[id].cost, pros: [RESEARCH[id].desc], cons: ['Takes someone away from other work'], ai: id === 'serum' ? 9 : 5 })),
    applyDyn: (s, p, i) => applyCommand(s, { type: 'research', id: p.pick[i], paid: true }),
    skip: { label: 'Not now', text: 'The notes stay in the drawer.' },
  },

  craft: {
    kind: 'major', weight: (s) => (s.maps.camp.structs.some((q) => q.kind === 'workbench' && q.built) ? 4 : 0),
    make: (s) => { const pool = ['arms', 'med', 'armor', 'bolts'].filter((k) => craftOk(s, k)); if (pool.length < 2) return null; const pick = []; while (pick.length < Math.min(3, pool.length)) pick.push(randPick(s.rng, pool.filter((q) => !pick.includes(q)))); return { pick }; },
    title: () => 'What does the bench make?',
    text: () => 'They keep that much made, and make more when it runs low.',
    dyn: (s, p) => p.pick.map((k) => CRAFT[k](s)),
    applyDyn: (s, p, i) => CRAFT[p.pick[i]](s).apply(s),
    skip: { label: 'Leave it', text: 'The bench sits.' },
  },

  night: {
    kind: 'major', weight: (s) => (hourOf(s) >= 16 && hourOf(s) < 19.5 && s.dec.seen.nightDay !== dayOf(s) ? 30 : 0),
    title: (s) => `Night ${s.nightsSurvived + 1}`,
    text: (s) => `The light's going. Around eight the Fog comes up out of the ground. ${s.stock.wood} wood on the pile.`,
    options: [
      { label: () => 'Everyone by the fire', cost: { wood: 3 }, pros: () => ['Close to the light', 'Fire built up high'], cons: () => ['Nothing else gets done'], apply: (s) => { s.dec.seen.nightDay = dayOf(s); s.policy.nightRadius = 4; const f = fire(s); if (f) f.fuel = 1; }, ai: 7 },
      { label: () => 'Work by firelight', pros: () => ['Chores near the fire carry on'], cons: () => ['Some of them will be at the edge of the light'], apply: (s) => { s.dec.seen.nightDay = dayOf(s); s.policy.nightRadius = 7.5; }, ai: 5 },
      { label: () => 'Work through the night', pros: () => ['Most of the work carries on'], cons: () => ['Out in the Fog, in the dark', 'Wrecked tomorrow'], apply: (s) => { s.dec.seen.nightDay = dayOf(s); s.policy.nightRadius = 12; }, ai: 1 },
    ],
    skip: { label: 'As usual', text: 'They stay near the fire, mostly.', apply: (s) => { s.dec.seen.nightDay = dayOf(s); } },
  },

  rations: {
    kind: 'major', weight: (s) => (food(s) < alive(s).length * 2.5 && s.policy.rations === 1 ? 12 : food(s) > alive(s).length * 6 && s.policy.rations < 1 ? 8 : 0),
    title: (s) => (s.policy.rations < 1 ? 'Food is holding up' : 'Food is running low'),
    text: (s) => `${food(s)} portions left. ${alive(s).length} mouths.`,
    dyn: (s) => (s.policy.rations < 1
      ? [{ label: 'Back to full meals', pros: ['Full bellies'], cons: ['It goes faster'], ai: 6 }]
      : [{ label: 'Half rations', pros: ['Stretches it'], cons: ['Hungry people get short with each other', 'Wounds heal slower'], ai: 6 },
        { label: 'Pick through the bushes and gardens', pros: ['Berries, maybe more'], cons: ['Less wood and scrap', 'Not everything out there is safe to eat'], ai: 4 }]),
    applyDyn: (s, p, i) => { if (s.policy.rations < 1) s.policy.rations = 1; else if (i === 0) s.policy.rations = 0.6; else s.policy.forage = s.tick + HOUR * 24; },
    skip: { label: 'Carry on', text: 'Same bowls as always.' },
  },

  stranger: {
    kind: 'major', story: 'stranger', weight: (s) => (dayOf(s) >= 2 && !s.dec.stories.stranger && alive(s).length < 12 && hourOf(s) > 7 && hourOf(s) < 17 ? 5 : 0),
    make: (s) => (!s.dec.flags.piaMet
      ? { name: 'Pia', cast: 'pia', trait: 'nightowl', bitten: true }
      : { name: randPick(s.rng, ['Marco', 'Jun', 'Bea', 'Cruz', 'Liza', 'Ash', 'Dina', 'Gabe'].filter((n) => !s.colonists.some((c) => first(c) === n))) || 'Sam', trait: randPick(s.rng, Object.keys(TRAITS)), bitten: rand(s.rng) < 0.25 }),
    title: (s, p) => (p.cast === 'pia' ? 'A girl at the edge of camp' : 'A stranger at the edge of camp'),
    text: (s, p) => (p.cast === 'pia'
      ? `A girl at the tree line. Sixteen, maybe. School hoodie, a pharmacy bag with nothing in it. She doesn't come any closer. "I'm Pia. I can, um. I can carry stuff. I don't eat much. Please." Ines is up before anyone else moves. Pia tugs her sleeves down over her hands.${remembers(s, 'pia_bite') ? ' The left one. You know.' : ''}`
      : `Someone walks out of the trees, hands up and empty. "I'm ${p.name}. I can work. Please." They look ${TRAITS[p.trait].name.toLowerCase()}. Sleeves down, even in this heat.`),
    options: [
      { memory: 'pia_bite', label: () => 'Ask to see her left arm', pros: () => ['You know what you saw', 'There might still be time'], cons: () => ['She will hate you for it'], apply: (s, p) => { s.dec.flags.piaMet = true; const c = recruit(s, { ...p, bitten: false }); c.infected = { part: 'larm', at: s.tick, turnAt: s.tick + HOUR * 14 }; write(s, c, 'How did they know. I was gonna say. I was. Tomorrow, maybe.'); s.dec.queue.unshift({ id: 'bitten', p: { cid: c.id, name: 'Pia', where: 'left arm', limb: true } }); s.dec.stories.stranger = { stage: 'joined', at: s.tick, name: 'Pia', cast: 'pia' }; }, ai: 10 },
      { label: (s, p) => `Take ${p.name} in`, pros: (s, p) => (p.cast === 'pia' ? ['Ines would have someone to look after', 'Quick, and up all night anyway'] : ['Another pair of hands', 'Maybe a fighter']), cons: () => ['Another mouth', 'You know nothing about them'], apply: (s, p) => { if (p.cast) s.dec.flags.piaMet = true; recruit(s, p); s.dec.stories.stranger = { stage: 'joined', at: s.tick, name: p.name, cast: p.cast }; const ines = castOf(s, 'ines'); if (p.cast === 'pia' && ines) write(s, ines, 'Girl came today. Pia. All bones. Jumps if you put a pot down too loud. Gave her my blanket, I will take Rey\'s jacket, he won\'t notice.'); }, ai: 7 },
      { label: () => 'Give food and send them on', cost: { cans: 2 }, pros: () => ['Nobody new inside the camp', 'People remember a kindness'], cons: (s, p) => (p.cast === 'pia' ? ['Food you might need', 'Ines won\'t like it'] : ['Food you might need']), apply: (s, p) => { if (p.cast) s.dec.flags.piaMet = true; s.dec.stories.stranger = { stage: 'kind', at: s.tick, name: p.name, cast: p.cast }; }, ai: 4 },
      { label: () => 'Turn them away', pros: () => ['Nothing spent'], cons: () => ['Back into the Fog', 'Some of them won\'t sleep well'], apply: (s, p) => { if (p.cast) s.dec.flags.piaMet = true; s.dec.stories.stranger = { stage: 'cold', at: s.tick, name: p.name, cast: p.cast }; for (const c of alive(s)) if (c.stats.care >= 6) addMood(s, c, 'turnedAway', -6, 24, 'We turned someone away'); }, ai: 2 },
    ],
    skip: { label: 'Say nothing', text: 'They wait by the trees a while. Then they are gone.', apply: (s, p) => { if (p.cast) s.dec.flags.piaMet = true; s.dec.stories.stranger = { stage: 'cold', at: s.tick, name: p.name, cast: p.cast }; } },
  },
  strangerReturns: {
    kind: 'major', story: 'stranger', weight: (s) => { const st = s.dec.stories.stranger; return st && st.stage === 'kind' && !st.cast && s.tick - st.at > HOUR * 30 && !isNight(s) ? 15 : 0; },
    title: (s) => `${s.dec.stories.stranger.name} came back`,
    text: (s) => `${s.dec.stories.stranger.name} comes back up the road with a full pack, grinning. "You fed me. Nobody else did." The pack drops at your feet. "Army checkpoint up north. Empty. They just left everything. I drew you a map, look."`,
    options: [
      { label: () => 'Ask them to stay', gain: { medicine: 2, scrap: 6 }, pros: () => ['They would join you', 'They know the roads'], cons: () => ['Another mouth'], apply: (s) => { const st = s.dec.stories.stranger; recruit(s, { name: st.name, trait: 'brave', bitten: false }); s.stock.medicine += 2; s.stock.scrap += 6; unlock(s, 'place:checkpoint', 'The army checkpoint is now on the world map.'); st.stage = 'done'; }, ai: 8 },
      { label: () => 'Take the gifts and the map', gain: { medicine: 2, scrap: 6 }, pros: () => ['The map'], cons: () => ['They head off alone'], apply: (s) => { s.stock.medicine += 2; s.stock.scrap += 6; unlock(s, 'place:checkpoint', 'The army checkpoint is now on the world map.'); s.dec.stories.stranger.stage = 'done'; }, ai: 6 },
    ],
  },
  strangerTurns: {
    kind: 'minor', story: 'stranger', weight: () => 0, // raised when a recruit hiding a bite starts to turn
    title: (s, p) => `${p.name} was hiding a bite`,
    text: (s, p) => (p.name === 'Pia'
      ? `Pia is shaking under two blankets, hot to the touch. Someone pushes her sleeve up and stops. Old, black at the edges, the skin around it gone grey. "I was gonna tell you," Pia says. "I was. I just. I wanted someone to be nice to me first. For a bit."`
      : `${p.name} is burning up. Someone rolls the sleeve back. An old bite, black at the edges, the skin around it grey.`),
    make: undefined,
    options: [
      { label: () => 'Walk them out into the Fog', pros: () => ['Nobody else gets hurt'], cons: () => ['Everyone has to watch'], apply: (s, p) => { if (p.name === 'Pia') s.events.push({ type: 'scene', id: 'pia', stays: false }); exile(s, p.cid); }, ai: 7 },
      { label: () => 'Let them stay to the end', pros: () => ['Not alone'], cons: () => ['When it happens, someone has to be there'], apply: (s, p) => { if (p.name === 'Pia') s.events.push({ type: 'scene', id: 'pia', stays: true }); }, ai: 2 },
    ],
  },

  // ---- the people: grief, tension, love ---------------------------------------------------------
  lastWords: {
    kind: 'minor', story: 'heart',
    title: (s, p) => (p.how === 'turned' ? `${p.name} turned` : p.how ? `${p.name} is gone` : `${p.name} is dead`),
    text: (s, p) => {
      const c = s.colonists.find((q) => q.id === p.cid), m = p.mourner && s.colonists.find((q) => q.id === p.mourner);
      const past = c && c.past ? ` ${c.past.carries}` : '';
      if (p.how === 'turned') return `Fast. ${p.name} sat up wrong, and someone had to.${m ? ` ${first(m)} won't let anyone else near the body.` : ''}${past ? ' In a pocket:' + past : ''}`;
      if (p.how) return `${p.name} walked past the last of the light and kept going.${m ? ` ${first(m)} stays at the edge till morning. Calls out, sometimes.` : ''}`;
      return `${p.words || ''}${m ? ` ${first(m)} holds on to ${c && c.pro ? c.pro.him : 'them'} till it's over.` : ''}${past ? ' In a pocket:' + past : ''}`;
    },
    options: [
      { label: (s, p) => (p.how === 'walked out into the Fog' ? `Put up a marker for ${p.name}` : `Bury ${p.name} by the fire`), cost: { wood: 2 }, pros: () => ['Somewhere to go and sit', 'It might ease things'], cons: () => ['Half a day of work'], apply: (s, p) => { bury(s, p); for (const o of alive(s)) { const t = o.thoughts.find((q) => q.key === 'griefOf' + p.cid); if (t) t.until -= HOUR * 12; if (o.grief && o.grief.of === p.cid) o.grief.until -= HOUR * 12; } }, ai: 7 },
      { label: (s, p) => (p.mourner ? `Let ${first(s.colonists.find((q) => q.id === p.mourner))} keep what ${p.name} carried` : `Keep what ${p.name} carried`), lock: (s, p) => (p.how === 'walked out into the Fog' ? 'They took everything with them' : null), pros: () => ['Something to hold'], cons: () => ['Hard to look at, some days'], apply: (s, p) => { const m = s.colonists.find((q) => q.id === p.mourner) || alive(s)[0]; if (m) { addMood(s, m, 'keeps' + p.cid, 4, 24 * 12, `Keeps ${p.name}'s things`); write(s, m, `${p.name}'s bag is under my bed. Haven't opened it. Not yet.`); } }, ai: 5 },
    ],
    skip: { label: 'No time', text: 'Back to work. Nobody says the name for the rest of the day.', apply: (s, p) => { for (const o of alive(s)) if (o.stats.care >= 6) addMood(s, o, 'noFuneral', -6, 48, `We didn't even bury ${p.name}`); } },
  },
  breaking: {
    kind: 'minor', story: 'heart',
    title: (s, p) => `${p.name} isn't eating`,
    text: (s, p) => { const c = s.colonists.find((q) => q.id === p.cid); const him = c && c.pro ? c.pro.him : 'them'; return `${p.name} hasn't touched food since ${p.of}. Tonight they find ${him} at the edge of the light, facing out. "Shh. Shh, listen. That's ${p.of}." There's nothing out there but Fog.`; },
    dyn: (s, p) => { const c = s.colonists.find((q) => q.id === p.cid); const f = c && closest(s, c, 0); return [
      ...(f ? [{ label: `Ask ${first(f)} to sit with ${p.name}`, pros: [`${first(f)} might get through`, 'Could bring them closer'], cons: [`${first(f)} loses a night and a day`], ai: 8 }] : []),
      { label: `Take ${c && c.pro ? c.pro.his : 'their'} weapon. Keep watch`, pros: ['Keeps them here, probably'], cons: ['They won\'t thank you', 'Someone loses sleep'], ai: 5 },
      { label: 'Let them go to it', pros: ['Their choice'], cons: ['You may not see them again'], ai: 0 },
    ]; },
    applyDyn: (s, p, i) => { const c = s.colonists.find((q) => q.id === p.cid); if (!c || c.dead) return; const f = closest(s, c, 0); const opts = f ? ['sit', 'watch', 'go'] : ['watch', 'go']; const o = opts[i];
      if (o === 'sit') { shiftBond(s, c, f, 25, `${first(f)} sat with ${first(c)} the night ${p.of}'s grief broke ${c.pro ? c.pro.him : 'them'}`); f.restUntil = s.tick + HOUR * 10; c.restUntil = s.tick + HOUR * 10; if (c.grief) c.grief.until = s.tick + HOUR * 12; addMood(s, c, 'notAlone', 10, 48, `${first(f)} stayed up with me`); write(s, c, `${first(f)} sat with me all night. Barely talked. Gave me half a cracker at like four.`); write(s, f, `Sat with ${first(c)} till sunup. Thought I was gonna lose ${c.pro ? c.pro.him : 'them'} too.`); }
      if (o === 'watch') { addMood(s, c, 'watched', -6, 48, 'Treated like a prisoner'); c.restUntil = s.tick + HOUR * 8; write(s, c, 'They took my knife. Someone is always awake when I am. I hate it. I hate them.'); }
      if (o === 'go') exile(s, c.id); },
    skip: { label: 'Leave them be', text: 'You leave them standing at the edge of the light.', apply: (s, p) => { const c = s.colonists.find((q) => q.id === p.cid); if (c && !c.dead && rand(s.rng) < 0.4) exile(s, c.id); } },
  },
  joelDoubt: {
    kind: 'major', story: 'heart', weight: (s) => (dayOf(s) >= 2 && castOf(s, 'joel') && s.colonists.some((c) => c.player && !c.dead && c.map === 'camp') && !s.dec.flags.joelDoubt && !isNight(s) ? 12 : 0),
    focus: (s) => [castOf(s, 'joel'), s.colonists.find((c) => c.player)].filter(Boolean).map((c) => c.id),
    title: () => 'Joel corners you',
    text: (s) => `Joel catches your wrist and turns it over. His thumb rubs the hospital band. "St. Bram's." Tap, tap. "That's where it started, you know that? And you just walk out. Don't remember a thing." He doesn't let go. Over at the woodpile, Rey has stopped chopping.${remembers(s, 'joel_secret') ? ' You know about the gym.' : ''}`,
    options: [
      { label: () => 'Let him look', pros: () => ['Nothing to hide'], cons: () => ['He keeps looking'], apply: (s) => { s.dec.flags.joelDoubt = true; const j = castOf(s, 'joel'), me = s.colonists.find((c) => c.player); if (j && me) { shiftBond(s, j, me, 15, 'You let Joel look at the band. He didn\'t find anything. He stopped looking so hard.'); write(s, j, 'Kid let me look. Name scratched off the band. Don\'t like it. Kid didn\'t flinch, though.'); } }, ai: 7 },
      { label: () => 'Tell him you have lived this day before', pros: () => ['Someone else would know'], cons: () => ['Say it out loud and listen to it'], apply: (s) => { s.dec.flags.joelDoubt = true; const j = castOf(s, 'joel'), me = s.colonists.find((c) => c.player); if (j && me) { shiftBond(s, j, me, -10, 'You told Joel you have lived this before. He told Ines to keep the knives away from you.'); write(s, j, 'Says they\'ve died. Says they\'ve watched US die. Then they said what I was gonna say. Word for word. Told Ines hide the knives anyway.'); } }, ai: 3 },
      { memory: 'joel_secret', label: () => '"We\'ve both got a door, Joel"', pros: () => ['He will know what you mean'], cons: () => ['He won\'t like that you know'], apply: (s) => { s.dec.flags.joelDoubt = true; const j = castOf(s, 'joel'), me = s.colonists.find((c) => c.player); if (j && me) { shiftBond(s, j, me, -5, 'You said the word "door," and Joel let go of your wrist like it burned.'); addMood(s, j, 'afraid', -8, 48, 'They know. How do they know?'); write(s, j, 'They know about the gym. How. Nobody was there. Nobody still walking.'); } }, ai: 4 },
    ],
  },

  quarrel: {
    kind: 'major', story: 'heart', weight: (s) => (worstPair(s) && !isNight(s) && s.tick - (s.dec.flags.lastQuarrel ?? -1e9) > HOUR * 30 ? 6 : 0),
    make: (s) => { const pr = worstPair(s); if (!pr) return null; const [a, b] = pr; const bd = bondOf(s, a, b); const why = bd.sore || randPick(s.rng, [`${first(a)} says ${first(b)} eats more than ${b.pro ? b.pro.his : 'their'} share`, `${first(b)} left a door open last night`, `${first(a)} called ${first(b)} useless in front of everyone`]); s.dec.flags.lastQuarrel = s.tick; return { a: a.id, b: b.id, why }; },
    title: (s, p) => `${nm(s, p.a)} and ${nm(s, p.b)} are shouting`,
    text: (s, p) => `${p.why} Then it's about everything else. Voices up. A bucket gets kicked over. Everyone else has stopped to watch.`,
    dyn: (s, p) => [
      { label: `Side with ${nm(s, p.a)}`, pros: [`${nm(s, p.a)} will remember it`], cons: [`${nm(s, p.b)} will remember it too`], ai: 3 },
      { label: `Side with ${nm(s, p.b)}`, pros: [`${nm(s, p.b)} will remember it`], cons: [`${nm(s, p.a)} will remember it too`], ai: 3 },
      { label: 'Make them work it out', pros: ['Might settle it'], cons: ['Might not'], ai: 6 },
    ],
    applyDyn: (s, p, i) => { const a = s.colonists.find((q) => q.id === p.a), b = s.colonists.find((q) => q.id === p.b); if (!a || !b || a.dead || b.dead) return;
      if (i < 2) { const w = i === 0 ? a : b, l = i === 0 ? b : a; addMood(s, w, 'sidedWith', 6, 24, 'Someone took my side'); addMood(s, l, 'sidedAgainst', -10, 48, `Everyone took ${first(w)}'s side`); shiftBond(s, a, b, -10); write(s, l, `Nobody listens to me here. I walk into the Fog, they split my rations, done.`); }
      else if (rand(s.rng) < 0.5 + (a.stats.care + b.stats.care) * 0.02) { shiftBond(s, a, b, 35, `They had it out by the woodpile, and something broke open. ${first(a)} and ${first(b)} talk now.`); write(s, a, `${first(b)} told me about ${b.past ? b.past.lost.toLowerCase() : 'what they lost'} I didn't know. I didn't KNOW.`); write(s, b, `Had it out with ${first(a)}. Ended up sitting on the woodpile till dark. Huh.`); log(s, `${first(a)} and ${first(b)} talked it out. Something changed between them.`, 'good', 'camp'); }
      else { shiftBond(s, a, b, -15); const hurt = rand(s.rng) < 0.5 ? a : b; hurt.hp -= 12; hurt.parts.head = (hurt.parts.head || 0) + 6; log(s, `${first(a)} and ${first(b)} came to blows. ${first(hurt)} has a split lip and won't talk to anyone.`, 'bad', 'camp'); } },
    skip: { label: 'Let it burn out', text: 'They run out of shouting. Nothing gets settled.', apply: (s, p) => { const a = s.colonists.find((q) => q.id === p.a), b = s.colonists.find((q) => q.id === p.b); if (a && b) shiftBond(s, a, b, -5); } },
  },
  closer: {
    kind: 'major', story: 'heart', weight: (s) => (bestPair(s, 45, true) && hourOf(s) >= 17 ? 7 : 0),
    make: (s) => { const pr = bestPair(s, 45, true); return pr ? { a: pr[0].id, b: pr[1].id } : null; },
    title: (s, p) => `${nm(s, p.a)} and ${nm(s, p.b)}`,
    text: (s, p) => `Last two up. One blanket, heads close, talking low. ${nm(s, p.a)} laughs at something and then stops, like the sound caught them both off guard.`,
    options: [
      { label: () => 'Leave them be', pros: () => ['Something good, for once'], cons: () => ['More to lose'], apply: (s, p) => { const a = s.colonists.find((q) => q.id === p.a), b = s.colonists.find((q) => q.id === p.b); if (!a || !b) return; const bd = shiftBond(s, a, b, 20); bd.rel = 'Together'; write(s, a, `${first(b)}. Don't know what this is. Don't want it to stop.`); write(s, b, `Stupid, starting something now. World ended. Whatever.`); }, ai: 7 },
      { label: () => 'Remind them about the watch', pros: () => ['Eyes on the dark'], cons: () => ['Kills the moment'], apply: (s, p) => { const a = s.colonists.find((q) => q.id === p.a), b = s.colonists.find((q) => q.id === p.b); if (a && b) shiftBond(s, a, b, 5); }, ai: 3 },
    ],
  },
  birthday: {
    focus: (s) => ['rey', 'ines'].map((k) => castOf(s, k)).filter(Boolean).map((c) => c.id),
    kind: 'major', story: 'heart', weight: (s) => (dayOf(s) >= 3 && castOf(s, 'rey') && !s.dec.flags.birthday && hourOf(s) >= 15 ? 25 : 0),
    title: () => 'Rey turns twenty-seven',
    text: (s) => (castOf(s, 'ines') ? `Ines has had a can of peaches hidden in her pack for a week. She keeps catching your eye, then looking at Rey, then grinning. "Twenty-seven," she mouths. Rey is whittling a stick and acting like it's any other day.` : `Rey mentions, once, to nobody, that he's twenty-seven today. Then he goes back to whittling.`),
    options: [
      { label: () => 'A little party', cost: { cans: 2 }, pros: () => ['One good night', 'Everyone, together'], cons: () => ['Food you will miss'], apply: (s) => { s.dec.flags.birthday = true; const al = alive(s); for (const c of al) addMood(s, c, 'party', 10, 36, 'Rey\'s birthday'); for (let i = 0; i < al.length; i++) for (let j = i + 1; j < al.length; j++) shiftBond(s, al[i], al[j], 6); const r = castOf(s, 'rey'); if (r) write(s, r, castOf(s, 'ines') ? 'Ate sang. So bad. And she LAUGHED, like old Ate laughing. Best birthday, swear to God.' : 'They sang. Horrible. Had to go stand in the dark a minute.'); }, ai: 7 },
      { label: () => 'Just the peaches', pros: () => ['The two of them, by the fire'], cons: () => [], apply: (s) => { s.dec.flags.birthday = true; const r = castOf(s, 'rey'), i = castOf(s, 'ines'); if (r) addMood(s, r, 'party', 6, 24, 'Peaches on my birthday'); if (r && i) shiftBond(s, r, i, 4); }, ai: 4 },
    ],
    skip: { label: 'No time for it', text: '"It\'s fine. Doesn\'t matter." He says it twice.', apply: (s) => { s.dec.flags.birthday = true; const r = castOf(s, 'rey'); if (r) { addMood(s, r, 'forgot', -6, 24, 'Nobody cared about my birthday'); write(s, r, 'Twenty-seven. Whatever.'); } } },
  },
  // Joel's secret: he locked the shelter gym with people still outside. One of them was Paolo.
  joelDream: {
    focus: (s) => ['joel', 'ines'].map((k) => castOf(s, k)).filter(Boolean).map((c) => c.id),
    kind: 'major', story: 'joel', weight: (s) => (dayOf(s) >= 2 && castOf(s, 'joel') && castOf(s, 'ines') && !s.dec.stories.joel && hourOf(s) < 9 ? 40 : 0),
    title: () => 'A name in the dark',
    text: (s) => `Before light. Joel jerks up out of sleep, shouting. "Paolo! Get back from the door! Paolo, BACK—" Then he sees where he is. Across the fire, Ines is sitting up with her blanket still around her. Paolo is her son, the seven-year-old she lost at the St. Ana's school shelter. She has said his name maybe twice since you met her. Never in front of Joel. "How do you know my son's name."${remembers(s, 'joel_secret') ? ' You know how. You heard all of it, last time.' : ''}`,
    options: [
      { memory: 'joel_secret', label: () => 'Get Joel alone first', pros: () => ['He gets to say it himself'], cons: () => ['There is no gentle version'], apply: (s) => { const j = castOf(s, 'joel'), i = castOf(s, 'ines'), r = castOf(s, 'rey'); s.dec.stories.joel = { stage: 'confessed', at: s.tick }; s.events.push({ type: 'scene', id: 'joel', gentle: true }); if (j && i) { shiftBond(s, j, i, -30, 'Joel told her himself, about the gym door. She is still deciding what that means.').deep = true; addMood(s, i, 'paolo', -15, 72, 'Paolo was at the door'); write(s, i, 'He told me himself. Crying. Big man like that. I keep picking things up and putting them down.'); write(s, j, 'Told her. Should\'ve done it day one.'); } if (r && j) shiftBond(s, r, j, -10); }, ai: 9 },
      { label: () => 'Let Joel explain', pros: () => ['No more guessing'], cons: () => ['Ines is right there'], apply: (s) => { const j = castOf(s, 'joel'), i = castOf(s, 'ines'), r = castOf(s, 'rey'); remember(s, 'joel_secret'); s.dec.stories.joel = { stage: 'told', at: s.tick }; s.events.push({ type: 'scene', id: 'joel' }); walkAway(s, castOf(s, 'ines'), 10); if (j && i) { shiftBond(s, j, i, -75, 'At St. Ana\'s, Joel locked the gym door with people still outside. Paolo was one of them.').deep = true; addMood(s, i, 'paolo', -25, 96, 'Joel locked the door on Paolo'); write(s, i, 'He locked the door. He LOCKED it and my anak was on the other side. He sleeps ten feet from me. Ten feet.'); write(s, j, 'She knows. The way she looked at me. Yeah.'); addMood(s, j, 'guilt', -15, 96, 'She knows'); } if (r && j) shiftBond(s, r, j, -40, 'Joel locked the door on his nephew.'); }, ai: 4 },
      { label: () => 'Cover for him: "He heard it from me"', pros: () => ['Quiet, for now'], cons: () => ['Joel has to live with it', 'Ines will have questions'], apply: (s) => { const j = castOf(s, 'joel'); s.dec.stories.joel = { stage: 'lied', at: s.tick }; if (j) { addMood(s, j, 'guilt', -10, 120, 'Living a lie'); write(s, j, 'They lied for me. Didn\'t ask them to. Didn\'t stop them either.'); } }, ai: 5 },
    ],
  },
  joelTruth: {
    focus: (s) => ['ines', 'joel'].map((k) => castOf(s, k)).filter(Boolean).map((c) => c.id),
    kind: 'major', story: 'joel', weight: (s) => { const st = s.dec.stories.joel; return st && st.stage === 'lied' && s.tick - st.at > HOUR * 30 && castOf(s, 'joel') && castOf(s, 'ines') ? 20 : 0; },
    title: () => 'Ines found the keys',
    text: () => `Ines has Joel's key ring. One tag, marker on masking tape: ST. ANA'S GYM. That's the school shelter Joel ran in the first week, where Paolo was sent. You told her Joel heard the name from you. She's standing over him with it in her fist. She doesn't even look at you. "What does this open, Joel."`,
    options: [
      { label: () => 'Let him answer', pros: () => ['Out in the open'], cons: () => ['All of it'], apply: (s) => { const j = castOf(s, 'joel'), i = castOf(s, 'ines'), r = castOf(s, 'rey'); remember(s, 'joel_secret'); s.dec.stories.joel = { stage: 'told', at: s.tick }; s.events.push({ type: 'scene', id: 'joel' }); walkAway(s, castOf(s, 'ines'), 10); if (j && i) { shiftBond(s, j, i, -80, 'Joel locked the gym door with Paolo outside. Then they lied about it.').deep = true; addMood(s, i, 'paolo', -30, 96, 'Everyone lied to me about Paolo'); write(s, i, 'They knew. All of them. Let me sit next to him and eat.'); } if (r && j) shiftBond(s, r, j, -40); }, ai: 6 },
    ],
  },
  joelAfter: {
    focus: (s) => ['ines', 'joel'].map((k) => castOf(s, k)).filter(Boolean).map((c) => c.id),
    kind: 'major', story: 'joel', weight: (s) => { const st = s.dec.stories.joel; return st && (st.stage === 'told' || st.stage === 'confessed') && s.tick - st.at > HOUR * 20 && castOf(s, 'joel') && castOf(s, 'ines') ? 18 : 0; },
    title: () => 'Ines and Joel',
    text: (s) => (s.dec.stories.joel.stage === 'confessed'
      ? `A day now and Ines hasn't said a word to Joel. Tonight she ladles out two bowls and stands there holding the second one. Then she looks at you.`
      : `Ines eats on the far side of the fire now. Rey sleeps with the bat across his knees. Joel takes the worst watch every night and nobody asked him to.`),
    options: [
      { label: () => 'Ask Joel to leave', pros: () => ['Ines won\'t have to look at him'], cons: () => ['One less fighter', 'Alone, out there'], apply: (s) => { const j = castOf(s, 'joel'); s.dec.stories.joel.stage = 'gone'; if (j) exile(s, j.id); const i = castOf(s, 'ines'); if (i) write(s, i, 'He\'s gone. Rey asked if I\'m okay. Told him I\'m tired. I\'m tired.'); }, ai: 3 },
      { label: () => 'Ask Ines to try', lock: (s) => (s.dec.stories.joel.stage === 'told' && bondOf(s, castOf(s, 'joel'), castOf(s, 'ines')).v < -60 ? 'She can\'t. Not yet' : null), pros: () => ['Maybe a way back'], cons: () => ['Maybe not'], apply: (s) => { const j = castOf(s, 'joel'), i = castOf(s, 'ines'); s.dec.stories.joel.stage = 'forgiving'; if (j && i) { bondOf(s, j, i).deep = false; bondOf(s, j, i).sore = null; shiftBond(s, j, i, 40, 'She brought him a bowl of soup and sat down. Neither of them said anything. It was a start.'); write(s, i, 'Sat with him. He didn\'t say sorry. Good. I would have thrown the soup.'); write(s, j, 'She sat down. Next to me. Didn\'t say anything. Neither did I.'); addMood(s, j, 'forgiven', 12, 96, 'Ines sat with me'); } }, ai: 7 },
      { label: () => 'Keep them apart', pros: () => ['Nobody gets hurt tonight'], cons: () => ['Nothing gets settled'], apply: (s) => { s.dec.stories.joel.stage = 'apart'; }, ai: 4 },
    ],
  },
  piaLost: {
    focus: (s) => ['rey'].map((k) => castOf(s, k)).filter(Boolean).map((c) => c.id),
    kind: 'major', story: 'stranger', weight: (s) => { const st = s.dec.stories.stranger; return st && st.cast === 'pia' && (st.stage === 'kind' || st.stage === 'cold') && s.tick - st.at > HOUR * 30 && !isNight(s) ? 30 : 0; },
    title: () => 'A school hoodie on the road',
    text: () => `On the way back Rey stops in the road. One of the dead is standing in the ditch. Small. School hoodie. An empty pharmacy bag still looped round its wrist. Rey does it quick, with the bat, then crouches and unhooks the lanyard. PIA OKAFOR. He stays crouched there a while.`,
    options: [
      { label: () => 'Tell Ines', pros: () => ['No secrets'], cons: () => ['Ines has to hear it'], apply: (s) => { remember(s, 'pia_bite'); s.dec.stories.stranger.stage = 'lost'; const i = castOf(s, 'ines'); if (i) { addMood(s, i, 'pia', -14, 72, 'We sent Pia away'); write(s, i, 'She was bitten. Bitten and scared and we gave her two cans and pointed at the road. I pointed.'); } }, ai: 6 },
      { label: () => 'Keep it from her', pros: () => ['Ines doesn\'t have to know'], cons: () => ['Rey would know'], apply: (s) => { remember(s, 'pia_bite'); s.dec.stories.stranger.stage = 'lost'; const r = castOf(s, 'rey'); if (r) { addMood(s, r, 'pia', -10, 72, 'Pia\'s ID in my pocket'); write(s, r, 'Pia\'s ID is in my pocket. Ate thinks she made it somewhere. Let her.'); } }, ai: 4 },
    ],
  },
  dejavu: {
    focus: (s) => ['rey'].map((k) => castOf(s, k)).filter(Boolean).map((c) => c.id),
    kind: 'minor', story: 'heart',
    title: () => 'Rey squints at you',
    text: () => `"Weird," Rey says, poking the fire with a stick. "You ever get that thing? Like you've done all this already. Like a dream, but." He laughs. You don't, and he notices.`,
    options: [
      { label: () => 'Tell him the truth', pros: () => ['Someone to share it with'], cons: () => ['He might think you\'ve lost it'], apply: (s) => { const r = castOf(s, 'rey'); if (!r) return; if (rand(s.rng) < 0.6) { addMood(s, r, 'believes', 4, 24 * 10, 'Believes the loop'); write(s, r, 'They say we\'ve died before. That they remember. Should be funny. Tried to laugh.'); s.dec.flags.reyKnows = true; } else { addMood(s, r, 'creeped', -4, 24, 'Somebody here is losing it'); write(s, r, 'Crazy stuff about time loops. Ate says leave them be. Okay. Okay, Ate.'); } }, ai: 5 },
      { label: () => 'Laugh it off', pros: () => ['He lets it go'], cons: () => ['Still just you'], apply: () => {}, ai: 5 },
    ],
  },

  // ---- branches that look open, and dead ends that loop back to the one road -----------------
  kesselRoute: {
    kind: 'major', story: 'main', weight: (s) => (s.dec.flags.kesselKnown && !placeOpen(s, 'quarantine') && !(s.dec.stories.route && s.dec.stories.route.stage !== 'back') ? 60 : 0),
    title: () => 'Three roads to Kessel',
    text: () => `Patient zero's file said the army moved him to the Kessel quarantine station, two valleys east. Joel spreads the map on a crate and pins the corners with rocks. Rey's finger lands on the highway. "Bridge. We're there by lunch." Ines touches the blue line of the river. "I grew up on that. Boats don't get bitten." Joel just taps the army road, the long way, through the checkpoint. Taps it again.`,
    options: [
      { label: () => 'The highway bridge', lock: (s) => (s.dec.flags.bridgeOut ? 'The bridge is gone' : remembers(s, 'bridge_out') ? 'You remember: the bridge is gone' : null), pros: () => ['Fastest', 'Rey knows it from deliveries'], cons: () => ['Open ground', 'A day there and back'], cost: { cans: 2 }, apply: (s) => { s.dec.stories.route = { stage: 'bridge', at: s.tick }; }, ai: 5 },
      { label: () => 'The river, by boat', lock: (s) => (s.dec.flags.riverLost ? 'Not again' : remembers(s, 'river_drown') ? 'You remember the river. You remember who went under' : null), pros: () => ['Quiet water', 'Ines knows the river'], cons: () => ['The boat is old', 'Rain all week'], apply: (s) => { s.dec.stories.route = { stage: 'river', at: s.tick }; }, ai: 5 },
      { label: () => 'The army road, through the checkpoint', pros: () => ['Joel seems sure', 'Soldiers leave things behind'], cons: () => ['The checkpoints were bad, at the end'], apply: (s) => { s.dec.stories.route = { stage: 'army', at: s.tick }; unlock(s, 'place:quarantine', 'The army road to Kessel station is on the map.'); remember(s, 'kessel_road'); const j = castOf(s, 'joel'); if (j) write(s, j, 'They took my road. Huh.'); }, ai: 4 },
    ],
  },
  routeBack: {
    kind: 'major', story: 'main', weight: (s) => { const r = s.dec.stories.route; return r && (r.stage === 'bridge' || r.stage === 'river') && s.tick - r.at > HOUR * 9 ? 80 : 0; },
    focus: (s) => alive(s).filter((c) => !c.player).slice(0, 2).map((c) => c.id),
    title: (s) => (s.dec.stories.route.stage === 'bridge' ? 'The bridge is gone' : 'The river'),
    text: (s) => {
      if (s.dec.stories.route.stage === 'bridge') return `They come back after dark, limping. "It's gone. The bridge is just, it's in the river." The far bank was full of the dead, standing in the water up to their knees, all facing this way. Rey sits down by the fire and picks at his boot and doesn't look up.`;
      const v = s.dec.stories.route.victim && s.colonists.find((c) => c.id === s.dec.stories.route.victim);
      return v ? `The boat went over at the second bend. ${first(v)} went under and didn't come up. They walked the bank calling till the Fog came in. They bring back ${v.pro ? v.pro.his : 'their'} jacket, wrung out.` : `The boat went over at the second bend. They dragged each other out on the far bank and walked home soaked. Nobody wants to talk about the river.`;
    },
    make: (s) => { const r = s.dec.stories.route; if (r.stage === 'river' && r.victim === undefined) { const pool = alive(s).filter((c) => !c.player); const v = pool.length > 1 ? randPick(s.rng, pool) : null; r.victim = v ? v.id : null; } return {}; },
    options: [
      { label: () => 'Back to the map', pros: () => ['The army road is still there'], cons: () => [], apply: (s) => { const r = s.dec.stories.route; if (r.stage === 'bridge') { s.dec.flags.bridgeOut = true; remember(s, 'bridge_out'); for (const c of alive(s)) addMood(s, c, 'bridge', -5, 24, 'A day wasted on the bridge'); } else { s.dec.flags.riverLost = true; remember(s, 'river_drown'); const v = r.victim && s.colonists.find((c) => c.id === r.victim); if (v && !v.dead) { v.dead = true; v.hp = 0; v.fate = `drowned in the river on day ${dayOf(s)}`; v.drowned = true; log(s, `${v.name} drowned in the river.`, 'dead', null); } } r.stage = 'back'; }, ai: 5 },
    ],
  },
  vargaTower: {
    kind: 'major', story: 'main', weight: (s) => { const v = s.dec.stories.varga; return v && (v.stage === 'heard' || v.stage === 'talked') && s.tick - v.at > HOUR * 30 && !s.dec.flags.vargaTower && hourOf(s) >= 5 && hourOf(s) < 11 ? 25 : 0; }, // a morning broadcast, so the walk is in daylight
    title: () => 'Varga wants to meet',
    text: (s) => `Dawn, and the radio crackles. It's Dr. Varga, the woman whose broadcast sent you after patient zero. "...survivors. I'm at the relay tower on Ridge Road. I have medicine. I have answers. Come alone or come careful..." Static. Then the same words again, the same pause before "careful."${remembers(s, 'varga_dead') ? ' You know what is in the tower.' : ''}`,
    options: [
      { label: () => 'Go to the tower', cost: { cans: 2 }, lock: (s) => (towerParty(s) ? null : 'You would have to be at camp, and fit to walk'), pros: () => ['She said medicine'], cons: () => ['Half a day away', 'Anyone can say medicine'], apply: (s) => { s.dec.flags.vargaTower = true; s.dec.stories.tower = { at: s.tick }; unlock(s, 'place:relay', 'The relay tower on Ridge Road is on the map.'); const ids = towerParty(s); if (ids) applyCommand(s, { type: 'send', ids, dest: 'relay' }); }, ai: 6 },
      { label: () => 'Stay on course', pros: () => ['No detours'], cons: () => ['You will wonder'], apply: (s) => { s.dec.flags.vargaTower = true; }, ai: 3 },
    ],
  },
  vargaDead: {
    kind: 'minor', story: 'main', // raised when the party reaches the tower
    title: () => 'The relay tower',
    text: () => `The door is chained from the inside. It takes a crowbar. Varga is at the desk with her head on her arms, and the smell says weeks. A tape deck is wired into the transmitter, reels turning, her voice going out on a loop. Her notes are under her hand. They're about the first night: Elias Brandt, patient zero, and a second patient brought in with him and exposed in the same room. One page has a number circled in red. It's the number on your hospital band.`,
    options: [
      { label: () => 'Read the page', pros: () => ['Answers'], cons: () => ['You can\'t put it back'], apply: (s) => { s.dec.stories.tower.done = true; s.events.push({ type: 'scene', id: 'tower' }); remember(s, 'varga_dead'); remember(s, 'patient_two'); s.stock.medicine += 2; const me = s.colonists.find((c) => c.player); if (me) write(s, me, 'Patient 0-2. Exposed with Brandt. Survived. Discharged in error. That\'s my number. That\'s me.'); log(s, 'Varga\'s notes: "Patient 0-2. Exposed with Brandt. Survived. Discharged in error." Your band number.', 'warn', null); }, ai: 8 },
    ],
  },
  kinOffer: {
    kind: 'major', story: 'branch', weight: (s) => (dayOf(s) >= 3 && !s.dec.flags.kin && !isNight(s) ? 8 : 0),
    title: () => 'Mother Agnes',
    text: (s) => `A woman comes up the road with two men and two rifles. They call themselves the Kin. Her coat is clean. Actually clean. "I'm Agnes. We've got the old mall on the bypass. Walls, a doctor, hot water. Forty of us." She smiles at each of you in turn. "You'd be safe." Ines heard "doctor" and hasn't looked away from her since.${remembers(s, 'kin_mall') ? ' You remember the mall. The door.' : ''}`,
    options: [
      { label: () => 'Go with her, all of you', pros: () => ['Walls, a doctor'], cons: () => ['Leave the camp behind'], apply: (s) => { s.dec.flags.kin = true; ending(s, 'mall'); }, ai: 0 },
      { label: () => 'Trade with them', cost: { wood: 6 }, gain: { medicine: 2, ammo: 6 }, pros: () => ['Medicine and ammo'], cons: () => ['They know where you sleep now'], apply: (s) => { s.dec.flags.kin = true; s.stock.medicine += 2; s.stock.ammo += 6; }, ai: 6 },
      { label: () => 'Send her away', pros: () => ['Nobody else knows about you'], cons: () => ['Ines won\'t like it'], apply: (s) => { s.dec.flags.kin = true; const i = castOf(s, 'ines'); if (i) addMood(s, i, 'agnes', -4, 24, 'They said no to a doctor'); }, ai: 4 },
    ],
  },
  coastDream: {
    kind: 'major', story: 'branch', weight: (s) => (s.dec.flags.birthday && castOf(s, 'rey') && !s.dec.flags.coast && dayOf(s) >= 4 && hourOf(s) >= 17 ? 10 : 0),
    focus: (s) => [castOf(s, 'rey')].filter(Boolean).map((c) => c.id),
    title: () => 'Rey wants to run',
    text: (s) => `"Forget patient zero," Rey says. "Forget the cure, okay? There's a fishing town on the coast. My bike's still there, at Tito Ben's. The Fog can't be everywhere." He isn't joking. ${castOf(s, 'ines') ? 'Ines doesn\'t tell him no.' : 'Nobody tells him no.'}${remembers(s, 'coast_fog') ? ' You have stood on that beach.' : ''}`,
    options: [
      { label: () => 'The coast. All of you', pros: () => ['Rey would be happy', 'The sea'], cons: () => ['And the cure?'], apply: (s) => { s.dec.flags.coast = true; ending(s, 'shore'); }, ai: 0 },
      { label: () => 'Not yet. After the cure', pros: () => ['Stick to the plan'], cons: () => ['Rey won\'t like it'], apply: (s) => { s.dec.flags.coast = true; const r = castOf(s, 'rey'); if (r) { addMood(s, r, 'coast', -6, 48, 'We\'re never going to the coast'); write(s, r, 'After the cure. Sure. After the cure we\'ll all go to the beach and the Fog will say sorry.'); } }, ai: 6 },
    ],
  },

  traders: {
    kind: 'major', story: 'traders', weight: (s) => (dayOf(s) >= 3 && (!s.dec.stories.traders || (s.dec.stories.traders.stage === 'fair' && s.tick - s.dec.stories.traders.at > HOUR * 40)) && !isNight(s) ? 5 : 0),
    make: (s) => ({ back: !!s.dec.stories.traders }),
    title: (s, p) => (p.back ? 'The traders are back' : 'A trader cart on the road'),
    text: (s, p) => (p.back ? `Same cart, same tired mule. "You were straight with us last time. Brought you something."` : `Two traders and a mule cart pull up at the edge of camp, hands up where you can see them. "Wood? Scrap? We've got stuff."`),
    dyn: (s, p) => (p.back
      ? [{ label: 'Trade for seeds', cost: { wood: 8 }, pros: ['Unlocks garden plots: food that grows'], cons: [], ai: 8 }, { label: 'Trade for a shotgun', cost: { scrap: 10 }, gain: { ammo: 6 }, pros: ['A shotgun'], cons: ['Loud: draws the dead'], ai: 5 }]
      : [{ label: 'Trade for medicine', cost: { wood: 10 }, gain: { medicine: 3 }, pros: ['Medicine is hard to find'], cons: [], ai: 6 }, { label: 'Trade for a crossbow', cost: { scrap: 8 }, gain: { bolts: 6 }, pros: ['A quiet crossbow'], cons: [], ai: 5 }, { label: 'Rob them', gain: { medicine: 3, ammo: 6, bolts: 6 }, pros: ['A crossbow too'], cons: ['Someone could get hurt', 'Not everyone here could live with it'], ai: 1 }]),
    applyDyn: (s, p, i) => {
      const st = s.dec.stories.traders || (s.dec.stories.traders = { stage: 'fair', at: s.tick });
      st.at = s.tick;
      if (p.back) { st.stage = 'done'; if (i === 0) unlock(s, 'garden', 'Seeds! Garden plots can be built now.'); if (i === 1) { s.gear.push({ uid: s.nextId++, kind: 'shotgun' }); s.stock.ammo += 6; } return; }
      if (i === 0) s.stock.medicine += 3;
      if (i === 1) { s.gear.push({ uid: s.nextId++, kind: 'crossbow' }); s.stock.bolts += 6; }
      if (i === 2) { st.stage = 'robbed'; s.stock.medicine += 3; s.stock.ammo += 6; s.gear.push({ uid: s.nextId++, kind: 'crossbow' }); s.stock.bolts += 6; const c = randPick(s.rng, atCamp(s)); if (c) { c.hp -= 25; c.parts.torso = Math.min(PARTS.torso.hp, (c.parts.torso || 0) + 20); log(s, `${first(c)} was stabbed in the scuffle.`, 'bad', 'camp'); } for (const c2 of alive(s)) if (c2.stats.care >= 6) addMood(s, c2, 'robbed', -8, 48, 'We robbed people'); }
    },
    skip: { label: 'Wave them on', text: 'The mule takes its time leaving.' },
  },

  varga: {
    kind: 'major', story: 'main', weight: (s) => { const st = s.dec.stories.radio, v = s.dec.stories.varga; if (s.dec.unlocks.includes('place:hospital')) return 0; if (v && v.stage === 'known' && s.dec.count >= 1) return 200; return st && st.stage === 'home' && s.tick - st.at > HOUR * 10 && dayOf(s) >= 4 ? 40 : 0; }, // act I runs at least three days
    title: () => 'A voice on the radio',
    text: (s) => `${hasItem(s, 'frequency') ? 'You turn the dial to the numbers you woke up knowing. ' : ''}Static. Then a woman, hoarse, very calm. "...Dr. Ilse Varga. If anyone can hear this. It started with one man. Elias Brandt. They took him to St. Bram's. His blood is, his blood is the way back. Find his file. Repeat. This is Dr. Ilse Varga..."`,
    options: [
      { label: () => 'Mark St. Bram\'s on the map', pros: () => ['A place to start', 'You will remember the numbers'], cons: () => ['Hospitals are where the sick went'], apply: (s) => { unlock(s, 'place:hospital', "St. Bram's hospital is now on the world map."); giveItem(s, 'frequency'); s.dec.stories.radio = { stage: 'marked', at: s.tick }; s.dec.stories.varga = { stage: 'heard', at: s.tick }; }, ai: 9 },
      { label: () => 'Answer her', pros: () => ['A place to start', 'She might know more'], cons: () => ['Anyone could be listening'], apply: (s) => { unlock(s, 'place:hospital', "St. Bram's hospital is now on the world map."); unlock(s, 'serum', 'Syringe kits can be researched now.'); giveItem(s, 'frequency'); s.dec.stories.radio = { stage: 'answered', at: s.tick }; s.dec.stories.varga = { stage: 'talked', at: s.tick }; }, ai: 8 },
    ],
  },
  radioWreck: {
    kind: 'major', story: 'main', weight: (s) => (dayOf(s) >= 3 && !s.dec.stories.radio && !s.dec.unlocks.includes('place:hospital') && !isNight(s) ? 25 : 0),
    title: () => 'A radio in the wreck',
    text: (s) => `${first(randPick(s.rng, alive(s)) || alive(s)[0])} drags a cracked car radio out of a wreck by the road and shakes it. Something rattles. "Could work. Maybe."`,
    options: [
      { label: () => 'Fix it up', cost: { scrap: 2 }, pros: () => ['Somebody might be out there'], cons: () => [], apply: (s) => { s.dec.stories.radio = { stage: 'home', at: s.tick - HOUR * 9 }; }, ai: 8 },
      { label: () => 'Strip it for parts', gain: { scrap: 2 }, pros: () => [], cons: () => ['You will never know'], apply: (s) => { s.stock.scrap += 2; s.dec.stories.radio = { stage: 'left', at: s.tick }; }, ai: 1 },
    ],
  },
  cureStart: {
    kind: 'major', story: 'main', weight: (s) => {
      if (!s.dec.unlocks.includes('cure') || s.research.done.includes('cure') || s.research.current === 'cure' || !s.maps.camp.structs.some((q) => q.kind === 'workbench' && q.built)) return 0;
      if (s.tick - (s.dec.flags.cureWait ?? -1e9) < HOUR * 10) return 0; // you said "not yet": ask again later
      if (Object.entries(RESEARCH.cure.cost).every(([k, v]) => (s.stock[k] || 0) >= v)) return 200;
      return s.tick - (s.dec.flags.cureWait ?? -1e9) < HOUR * 20 ? 0 : 30; // short of supplies: a reminder now and then
    },
    title: () => 'Begin the cure',
    text: () => 'The blood sits in a jar packed with snow next to the workbench. Someone checks it every hour whether it needs it or not.',
    options: [
      { label: () => 'Start the cure', cost: RESEARCH.cure.cost, pros: () => ['What all of it was for'], cons: () => ['A long job', 'Everything else at the bench stops'], apply: (s) => { s.research.current = null; applyCommand(s, { type: 'research', id: 'cure', paid: true }); }, ai: 10 },
      { label: () => 'Send people for what is missing', lock: (s) => (Object.entries(RESEARCH.cure.cost).every(([k, v]) => (s.stock[k] || 0) >= v) ? 'You already have everything' : null), pros: (s) => [`Goes to ${PLACES[placeOpen(s, 'hospital') ? 'hospital' : 'pharmacy'].name}, where medicine and gadgets turn up`], cons: () => ['Fewer hands at camp', 'The road is dangerous'], uses: () => ({ cans: 2 }), apply: (s) => { s.dec.flags.cureWait = s.tick; { const pt = pickParty(s); if (pt) applyCommand(s, { type: 'send', ids: pt.ids, dest: placeOpen(s, 'hospital') ? 'hospital' : 'pharmacy' }); } }, ai: 3 },
    ],
    skip: { label: 'Not yet', text: 'Not yet. You will come back to it.', apply: (s) => { s.dec.flags.cureWait = s.tick; } },
  },
  needBench: {
    kind: 'major', story: 'main', weight: (s) => (s.dec.unlocks.includes('cure') && !s.maps.camp.structs.some((q) => q.kind === 'workbench') && !s.dec.history.slice(-3).includes('needBench') ? 200 : 0),
    title: () => 'The blood needs a workbench',
    text: () => 'You have the blood. Nowhere to work on it.',
    options: [{ label: () => 'Build a workbench', uses: () => STRUCTS.workbench.cost, pros: () => ['Survivors start on it at once'], cons: () => [], apply: (s) => planBuild(s, 'workbench', 1, 4), ai: 10 }],
  },
  radioGuests: {
    kind: 'major', story: 'side', weight: (s) => { const st = s.dec.stories.radio; return st && st.stage === 'answered' && s.tick - st.at > HOUR * 20 && !isNight(s) ? 20 : 0; },
    make: (s) => ({ good: rand(s.rng) < 0.6 }),
    title: () => 'Visitors from the radio',
    text: () => `Two people come up the road waving a white rag on a stick. "We heard you! On the radio! Can we, um. Can we come in?"`,
    options: [
      { label: () => 'Let them in', pros: () => ['Two more people'], cons: () => ['All you know is their voices'], apply: (s, p) => { s.dec.stories.radio.stage = 'done'; if (p.good) { recruit(s, { name: 'Nora', trait: 'kind', bitten: false }); recruit(s, { name: 'Kai', trait: 'tough', bitten: false }); } else { const lost = Math.min(s.stock.cans, 6); s.stock.cans -= lost; s.stock.medicine = 0; log(s, `They were thieves. They left before dawn with ${lost} cans and all the medicine.`, 'bad', 'camp'); } }, ai: 5 },
      { label: () => 'Talk through the wall', pros: () => ['Trade news, a few things'], cons: () => ['They move on'], apply: (s) => { s.dec.stories.radio.stage = 'done'; s.stock.bandage += 2; s.stock.cloth += 3; }, ai: 5 },
    ],
  },
};

// small decisions raised by the simulation
Object.assign(CARDS, {
  find: {
    kind: 'minor',
    title: (s, p) => `${p.name} found ${p.what}`,
    text: (s, p) => `At ${PLACES[p.map].at}. ${p.hour >= 14 ? 'Afternoon is getting on.' : 'Still plenty of light.'}`,
    options: [
      { label: () => 'Keep looking', pros: () => ['More before going home'], cons: () => ['Out longer. Maybe after dark'], apply: (s, p) => { for (const c of alive(s)) if (c.map === p.map) c.stayUntil = s.tick + HOUR * 2; }, ai: 4 },
      { label: () => 'Head home with it', pros: () => ['Get it back to camp safely'], cons: () => ['Leave the rest of the place for later'], apply: (s, p) => applyCommand(s, { type: 'send', ids: alive(s).filter((c) => c.map === p.map).map((c) => c.id), dest: 'camp' }), ai: 5 },
    ],
  },
  radioFind: {
    kind: 'minor', story: 'radio',
    title: (s, p) => `${p.name} found a radio`,
    text: () => 'A beat-up handheld radio, batteries still in. It hisses when you turn the knob.',
    options: [
      { label: () => 'Bring it home', pros: () => ['Someone might be out there'], cons: () => ['Takes room in the pack'], apply: (s) => { s.dec.stories.radio = { stage: 'home', at: s.tick }; }, ai: 7 },
      { label: () => 'Leave it', pros: () => ['Room for more loot'], cons: () => ['You will never know'], apply: (s) => { s.dec.stories.radio = { stage: 'left', at: s.tick }; }, ai: 1 },
    ],
  },
  story_file: {
    kind: 'minor', story: 'main',
    title: () => "Patient zero's file",
    text: (s, p) => `${p.name} pulls it out of the records cabinet. BRANDT, ELIAS. Admitted the night the Fog came. Then a transfer stamp: KESSEL QUARANTINE, ARMY ESCORT. Paper-clipped to the back, a memo. Lab access, army keycard only.`,
    options: [{ label: () => 'Read every page', pros: () => ['Now you know where they took him', 'You will remember this'], cons: () => ['Kessel is far'], apply: (s) => { giveItem(s, 'file'); s.dec.flags.kesselKnown = true; if (remembers(s, 'kessel_road')) unlock(s, 'place:quarantine', 'You remember the army road to Kessel.'); unlock(s, 'place:checkpoint', 'The army checkpoint is now on the world map.'); unlock(s, 'serum'); }, ai: 10 }],
  },
  story_keycard: {
    kind: 'minor', story: 'main',
    title: () => 'An army keycard',
    text: (s, p) => `${p.name} finds an officer's jacket still on its hook in the locker room. The name tape's been torn off. Clipped inside the pocket: KESSEL - LAB ACCESS.`,
    options: [{ label: () => 'Take it', pros: () => ['Opens the lab at Kessel', 'You will remember this'], cons: () => [], apply: (s, p) => { giveItem(s, 'keycard'); s.events.push({ type: 'scene', id: 'checkpoint', cid: p.cid }); }, ai: 10 }],
  },
  sealed: {
    kind: 'minor', story: 'main',
    title: () => 'The lab doors are sealed',
    text: () => 'Kessel station. Steel doors at the back. Behind them something heavy shifts. Bumps the door. Groans, low. The keypad wants a card.',
    options: [
      { label: () => 'Use the keycard', lock: (s) => (hasItem(s, 'keycard') ? null : "You don't have the army keycard"), pros: () => ['Quiet'], cons: () => [], apply: (s) => spawnZero(s), ai: 9 },
      { label: () => 'Break the doors down', pros: () => ['Right now'], cons: () => ['Loud', 'Slow'], apply: (s) => { spawnZero(s); const m = s.maps.quarantine; for (let i = 0; i < 6; i++) { const q = randPick(s.rng, m.spawns); spawnZombie(s, 'quarantine', q.x, q.y, { state: 'hunt' }); } }, ai: 4 },
      { label: () => 'Turn back', pros: () => ['Live to try again'], cons: () => ['All that way'], apply: (s) => applyCommand(s, { type: 'send', ids: alive(s).filter((c) => c.map === 'quarantine').map((c) => c.id), dest: 'camp' }), ai: 2 },
    ],
  },
  story_blood: {
    kind: 'minor', story: 'main',
    title: () => 'Patient zero',
    text: (s, p) => `He was a big man once. Hospital gown, and army boots someone laced onto him. ${p.name} kneels. The blood is dark and thick and still warm.`,
    options: [
      { label: () => 'Draw it with a syringe kit', cost: { syringe: 1 }, pros: () => ['Clean', 'You will remember this'], cons: () => [], apply: (s, p) => { s.events.push({ type: 'scene', id: 'blood', cid: p.cid, kit: true }); giveItem(s, 'sample'); unlock(s, 'cure', 'The cure can be researched now.'); }, ai: 10 },
      { label: () => 'Cut and take it raw', pros: () => ['Kit or no kit'], cons: (s, p) => ['A knife, and his blood, and your hands'], apply: (s, p) => { s.events.push({ type: 'scene', id: 'blood', cid: p.cid, kit: false }); giveItem(s, 'sample'); unlock(s, 'cure', 'The cure can be researched now.'); const c = s.colonists.find((q) => q.id === p.cid); if (c && !c.dead && !c.infected && rand(s.rng) < 0.4) { c.infected = { part: 'rarm', at: s.tick, turnAt: s.tick + HOUR * 16 }; log(s, `${first(c)}'s hand slipped on the blade. His blood got in the cut.`, 'bad', c.map); s.dec.raised.push({ id: 'bitten', p: { cid: c.id, name: first(c), where: 'right arm', limb: true } }); } }, ai: 6 },
    ],
  },
  bitten: {
    kind: 'minor',
    title: (s, p) => `${p.name} was bitten`,
    text: (s, p) => (p.limb ? `The ${p.where}. Nothing stops it once it spreads. Taking the limb, fast, might.` : `The ${p.where}. Nothing to cut away. Sixteen hours, give or take.`),
    dyn: (s, p) => (p.limb
      ? [{ label: 'Amputate now', pros: ['Better odds'], cons: [`The ${p.where}, gone`, 'Someone has to do it'], ai: 9 }, { label: 'Clean it and hope', pros: ['Keeps the limb'], cons: ['There is no cure'], ai: 0 }]
      : [{ label: 'Send them away now', pros: ['Nobody else gets bitten'], cons: ['Everyone has to watch', 'One less pair of hands'], ai: 4 }, { label: 'Keep them close', pros: ['Last hours with people who love them'], cons: ['Someone has to be there at the end'], ai: 2 }, { label: 'Let them work, then say goodbye', pros: ['They keep going a while', 'They pick when'], cons: ['Hard on everyone', 'Far from camp, it may come early'], ai: 8 },
        ...(() => { const c = s.colonists.find((q) => q.id === p.cid), b = c && closest(s, c, 50); return b ? [{ label: `${first(b)} stays with ${p.name} to the end`, pros: [`${p.name} isn't alone`, 'Before the turn'], cons: [`${first(b)} has to be the one`], ai: 6 }] : []; })()]),
    applyDyn: (s, p, i) => { const c = s.colonists.find((q) => q.id === p.cid); if (!c || c.dead) return; if (p.limb && i === 0) applyCommand(s, { type: 'amputate', id: c.id }); if (!p.limb && i === 0) exile(s, c.id); if (!p.limb && i === 2 && c.infected) c.infected.leaveEarly = true; if (!p.limb && i === 3 && c.infected) { const b = closest(s, c, 50); if (b) { c.infected.leaveEarly = true; c.infected.mercy = b.id; write(s, c, `Asked ${first(b)} to do it when it's time. Said yes. Didn't look at me.`); } } },
  },
  sick: {
    kind: 'minor',
    title: (s, p) => `${p.name} is sick`,
    text: (s, p) => `${ILLS[p.ill].name}. ${ILLS[p.ill].desc}`,
    dyn: () => [{ label: 'Use medicine', cost: { medicine: 1 }, pros: ['Much better odds of pulling through'], cons: [], ai: 7 }, { label: 'Bed rest', pros: ['They sleep it off'], cons: ['One less worker for a while'], ai: 5 }],
    applyDyn: (s, p, i) => { const c = s.colonists.find((q) => q.id === p.cid); if (!c || c.dead || !c.illness) return; if (i === 0) { c.illness.treatedAt = s.tick; c.illness.imm = Math.min(0.95, c.illness.imm + 0.2); } else c.restUntil = s.tick + HOUR * 10; },
  },
});

const CRAFT = {
  arms: (s) => ({ label: 'Spears for everyone', pros: ['Reach to fight over the wall'], cons: ['2 wood each'], ai: 5, apply: (st) => applyCommand(st, { type: 'keep', recipe: 'spear', value: Math.max(1, alive(st).length - 1) }) }),
  med: (s) => ({ label: 'Bandages', pros: ['Keep 6 in stock', 'Wounds heal and stay clean'], cons: ['Cloth'], ai: 6, apply: (st) => applyCommand(st, { type: 'keep', recipe: 'bandage', value: 6 }) }),
  armor: (s) => ({ label: 'Scrap vests', pros: ['Real armor against bites'], cons: ['6 scrap each'], ai: 5, apply: (st) => applyCommand(st, { type: 'keep', recipe: 'scrapvest', value: 1 }) }),
  bolts: (s) => ({ label: 'Crossbow bolts', pros: ['Keep 12 bolts'], cons: ['Wood and scrap'], ai: 4, apply: (st) => applyCommand(st, { type: 'keep', recipe: 'bolts', value: 12 }) }),
};
function craftOk(s, k) { if (k === 'bolts') return s.research.done.includes('crossbow'); return true; }
function researchOpen(s) { return Object.keys(RESEARCH).filter((k) => k !== 'cure' && !s.research.done.includes(k) && (!RESEARCH[k].needs || s.dec.unlocks.includes(RESEARCH[k].needs))); }
function placeWorth(s, id) { const m = s.maps[id]; if (!m) return 9; return m.nodes.filter((n) => (n.kind === 'container' || n.kind === 'body') && !n.searched).length; }
// No squads: who goes is the story's call. The most able volunteers; the person who loves them
// most won't let them go alone, or the only one free goes with them, arguing all the way.
// Varga said come alone. You go, and the one who trusts you most won't let you.
function towerParty(s) {
  const me = s.colonists.find((c) => c.player && !c.dead);
  if (!me || me.map !== 'camp' || me.infected || me.hp < me.maxHp * 0.4) return null;
  const fit = atCamp(s).filter((c) => !c.player && !c.infected && c.hp > c.maxHp * 0.5);
  const mate = [...fit].sort((a, b) => bondOf(s, me, b).v - bondOf(s, me, a).v)[0];
  return mate ? [me.id, mate.id] : [me.id];
}
function castOf(s, id) { return s.colonists.find((c) => c.cast === id && !c.dead); }
function names(s, ids) { const l = ids.map((id) => s.colonists.find((c) => c.id === id)).filter(Boolean).map(first); return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0] || 'Nobody'; }
export function pickParty(s) {
  const fit = atCamp(s).filter((c) => !c.infected && c.hp > c.maxHp * 0.5 && !c.grief);
  if (fit.length < 2 && !(fit.length === 1 && atCamp(s).length >= 2)) return null;
  const lead = [...fit].sort((a, b) => (b.stats.agi + b.stats.str + b.stats.grit) - (a.stats.agi + a.stats.str + a.stats.grit))[0];
  if (atCamp(s).length < 3 || fit.length < 2) return { ids: [lead.id], why: `${first(lead)} would have to go alone. Nobody else can be spared.` };
  const others = fit.filter((c) => c !== lead);
  const mate = [...others].sort((a, b) => bondOf(s, lead, b).v - bondOf(s, lead, a).v)[0];
  const bd = bondOf(s, lead, mate);
  const why = bd.rel === 'Siblings' ? `${first(lead)} grabs a bag. ${first(mate)} grabs one too before anyone can say anything.`
    : bd.rel === 'Together' ? `${first(lead)} volunteers. ${first(mate)} is already lacing up.`
    : bd.v >= 30 ? `${first(lead)} and ${first(mate)} would go. They've got a system now, who checks left, who checks right.`
    : bd.v <= -15 ? `${first(lead)} volunteers. The only one free is ${first(mate)}. "Great," one of them says. Hard to tell which.`
    : `${first(lead)} volunteers. ${first(mate)} shrugs and picks up a bag.`;
  return { ids: [lead.id, mate.id], why };
}
function addMood(s, c, key, val, hours, label) { c.thoughts = c.thoughts.filter((t) => t.key !== key); c.thoughts.push({ key, val, until: s.tick + hours * HOUR, label }); }
// story follow-through: someone walks off past the light and stays there for a while
export function walkAway(s, c, hours, dx = 8, dy = -5) {
  if (!c || c.dead || c.map !== 'camp') return;
  const m = s.maps.camp, f = m.structs.find((q) => q.kind === 'campfire'); if (!f) return;
  const t = nearestWalkable(m, Math.max(1, Math.min(m.w - 2, f.tx + dx)), Math.max(1, Math.min(m.h - 2, f.ty + dy)), 6); if (!t) return;
  c.order = { type: 'hold', map: 'camp', x: t.tx + 0.5, y: t.ty + 0.5, until: s.tick + Math.round(hours * HOUR), alone: true };
  c.job = null; c.asleep = false;
}
function exile(s, cid) {
  const c = s.colonists.find((q) => q.id === cid); if (!c || c.dead) return;
  c.dead = true; c.exiled = true; c.hp = 0; c.job = null;
  log(s, `${c.name} walked out into the Fog.`, 'dead', c.map);
  for (const o of alive(s)) addMood(s, o, 'exiled', -12, 36, `${first(c)} is gone`);
}
function recruit(s, p) {
  const camp = s.maps.camp;
  const c = makeColonist(s, s.colonists.length, camp.camp.x + 0.5, camp.exit ? camp.exit.ty + 2.5 : camp.camp.y);
  const sur = c.name.split(' ')[1] || '';
  c.name = `${p.name} ${sur}`.trim();
  if (p.trait && TRAITS[p.trait]) c.trait = p.trait;
  c.squad = 0;
  if (p.cast) { castColonist(s, c, p.cast); for (const g of CAST[p.cast].gear) giveGear(s, c, g); } else { randomPast(s, c); giveGear(s, c, randPick(s.rng, ['hoodie', 'jacket', 'raincoat'])); }
  write(s, c, p.cast === 'pia' ? 'They gave me soup. Ines keeps looking at me like she knows me. Waited till they were all asleep.' : 'New people. Seem okay. Keeping my pack close.');
  if (p.bitten) c.hiddenBite = { at: s.tick + Math.round(HOUR * randRange(s.rng, 10, 30)) };
  s.colonists.push(c);
  log(s, `${first(c)} joins the camp.`, 'good', 'camp');
  return c;
}

// ---- the loop --------------------------------------------------------------------------------
// called each tick; returns true while a decision waits (the sim does not advance)
export function updateDecisions(state) {
  const d = state.dec;
  if (!d) return false;
  if (d.pending) return true;
  // what the simulation raised since last tick
  for (const r of d.raised.splice(0)) {
    if (r.id === 'find' && state.tick - d.lastMinor < HOUR * 1.5) continue;
    if (d.queue.some((q) => q.id === r.id && q.p.cid === r.p.cid)) continue;
    d.queue.push(r);
  }
  updateBonds(state);
  // acts: each one is a new place to wake up
  const act = actOf(state);
  if (act > (state.story.act || 0)) { state.story.act = act; (state.story.actDay ||= {})[act] = dayOf(state); state.events.push({ type: 'act', act }); }
  if (state.story.loop && !d.flags.dejavu && state.tick > HOUR * 5 && !isNight(state) && state.colonists.some((c) => c.cast === 'rey' && !c.dead && c.map === 'camp')) { d.flags.dejavu = true; d.queue.push({ id: 'dejavu', p: {} }); }
  // every death is mourned: last words, grief by how much each survivor loved them
  for (const c of state.colonists) if (c.dead && !c.mourned && !c.player) {
    c.mourned = true;
    const how = c.turned ? 'turned' : c.exiled ? 'walked out into the Fog' : null;
    if (!c.fate || c.exiled || c.turned) c.fate = `${how || 'died'} on day ${dayOf(state)}${c.map && c.map !== 'camp' && PLACES[c.map] ? ' at ' + PLACES[c.map].at : ''}`;
    const deep = grieve(state, c, how);
    if (state.colonists.some((o) => !o.dead)) d.queue.push({ id: 'lastWords', p: { cid: c.id, name: first(c), words: c.exiled || c.turned ? null : lastWords(state, c), how, mourner: deep ? deep.id : null } });
  }
  // hidden bites from recruits
  for (const c of state.colonists) if (!c.dead && c.hiddenBite && state.tick >= c.hiddenBite.at) {
    c.infected = { part: 'larm', at: state.tick, turnAt: state.tick + HOUR * 6, hidden: true };
    delete c.hiddenBite;
    if (c.cast === 'pia') remember(state, 'pia_bite');
    d.queue.push({ id: 'strangerTurns', p: { cid: c.id, name: first(c) } });
  }
  if (d.queue.length) { const r = d.queue.shift(); if (r.id !== 'find' || true) d.lastMinor = state.tick; return open(state, r.id, r.p); }
  if (state.tick >= d.next) {
    d.next = state.tick + Math.round(HOUR * DECISION_EVERY_HOURS);
    const id = drawMajor(state);
    if (id) return open(state, id, null);
  }
  return false;
}

function drawMajor(state) {
  const elig = [];
  for (const [id, c] of Object.entries(CARDS)) {
    if (c.kind !== 'major') continue;
    let w = c.weight(state);
    if (w <= 0) continue;
    if (state.dec.history.slice(-2).includes(id)) w *= 0.15; // not the same card twice in a row
    elig.push([id, w]);
  }
  let tot = elig.reduce((a, [, w]) => a + w, 0);
  for (let tries = 0; tries < 4 && elig.length; tries++) {
    let r = rand(state.rng) * tot, pick = null;
    for (const [id, w] of elig) { r -= w; if (r <= 0) { pick = id; break; } }
    pick = pick || elig[elig.length - 1][0];
    const c = CARDS[pick];
    if (!c.make || c.make(state) !== null) return pick;
    const i = elig.findIndex(([id]) => id === pick); tot -= elig[i][1]; elig.splice(i, 1);
  }
  return null;
}

function open(state, id, p) {
  const c = CARDS[id];
  if (!p && c.make) p = c.make(state);
  if (c.make && p === null) return false;
  p = p || {};
  const val = (v) => (typeof v === 'function' ? v(state, p) : v);
  // options that only exist because you remember them from another loop
  const idx = [];
  const src = c.dyn ? null : c.options.filter((o, i) => { const ok = !o.memory || remembers(state, o.memory); if (ok) idx.push(i); return ok; });
  const opts = c.dyn ? c.dyn(state, p) : src.map((o) => ({ label: val(o.label), pros: val(o.pros) || [], cons: val(o.cons) || [], ai: o.ai, cost: val(o.cost), gain: val(o.gain), uses: val(o.uses), lock: val(o.lock), memory: o.memory }));
  for (const o of opts) {
    if (!o.lock && o.cost) { const short = Object.entries(o.cost).filter(([k, v]) => (state.stock[k] || 0) < v); if (short.length) o.lock = 'Need ' + short.map(([k, v]) => `${v} ${RES[k].name.toLowerCase()} (have ${state.stock[k] || 0})`).join(', '); }
  }
  // choices you can't take aren't shown at all (unless nothing would be left to pick)
  const keep = opts.map((o, i) => i).filter((i) => !opts[i].lock);
  if (!keep.length && c.skip) { if (c.kind === 'minor' && c.skip.apply) c.skip.apply(state, p); return false; } // nothing you could pick: don't ask
  const show = keep.length ? keep : opts.map((o, i) => i);
  const idxShown = c.dyn ? null : show.map((i) => idx[i]);
  const dmap = c.dyn ? show : null;
  const shown = show.map((i) => opts[i]);
  state.dec.pending = {
    id, p, kind: c.kind, story: c.story || null,
    title: c.title(state, p), text: c.text(state, p),
    options: shown.map((o) => ({ label: o.label, pros: o.pros || [], cons: o.cons || [], ai: o.lock ? -1 : o.ai ?? 0, cost: o.cost || null, gain: o.gain || null, uses: o.uses || null, lock: o.lock || null, memory: o.memory || null })),
    map: idxShown, dmap,
    act: actOf(state),
    // who the camera should look at while you decide
    focus: (c.focus ? c.focus(state, p) : [p.cid, p.a, p.b, p.mourner, ...(p.ids || [])]).filter((x) => x != null),
    skip: c.skip ? { label: c.skip.label, text: c.skip.text } : null,
    at: state.tick,
  };
  state.events.push({ type: 'decision', id });
  return true;
}

// i = option index, or -1 to skip
export function decide(state, i) {
  const d = state.dec, pd = d && d.pending;
  if (!pd) return;
  const c = CARDS[pd.id];
  if (i < 0 && !pd.skip) i = pd.options.findIndex((o) => !o.lock);
  if (i >= 0 && pd.options[i].lock) return; // can't pick a locked option
  if (i >= 0) {
    const cost = pd.options[i].cost;
    if (cost) { for (const [k, v] of Object.entries(cost)) if ((state.stock[k] || 0) < v) return; for (const [k, v] of Object.entries(cost)) state.stock[k] -= v; }
    if (c.applyDyn) c.applyDyn(state, pd.p, pd.dmap ? pd.dmap[i] : i); else c.options[pd.map ? pd.map[i] : i].apply(state, pd.p);
    log(state, `Decision: ${pd.options[i].label}.`, 'info', null);
  } else if (c.skip && c.skip.apply) c.skip.apply(state, pd.p);
  d.history.push(pd.id);
  if (d.history.length > 30) d.history.shift();
  if (pd.kind === 'major') d.count++;
  d.pending = null;
}

// what a hands-off player would pick (used by tests and the balance runner)
export function aiChoice(state) {
  const pd = state.dec && state.dec.pending;
  if (!pd) return null;
  if (!pd.options.length) return -1;
  let best = 0;
  pd.options.forEach((o, i) => { if (o.ai > pd.options[best].ai) best = i; });
  return (pd.options[best].ai <= 0 || pd.options[best].lock) ? (pd.skip ? -1 : pd.options.findIndex((o) => !o.lock)) : best;
}

// the simulation raises small decisions through this
export function raise(state, id, p) { if (state.dec) state.dec.raised.push({ id, p }); }
