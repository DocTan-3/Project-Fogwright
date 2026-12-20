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
import { applyCommand, canPlace, unlocked } from './sim.js';

export const DECISION_EVERY_HOURS = 3.5;
export const START_PLACES = ['house', 'gas', 'farm', 'pharmacy', 'police'];

export function setupDecisions(state) {
  state.dec = { next: 2, pending: null, queue: [], raised: [], stories: {}, flags: {}, unlocks: [], seen: {}, count: 0, lastMinor: -99999, history: [] };
  state.policy = { nightRadius: 7.5, rations: 1 };
  // what you woke up holding opens doors from the start
  const has = (k) => state.story && state.story.items.includes(k);
  if (has('frequency')) state.dec.stories.varga = { stage: 'known', at: 0 };
  if (has('file')) { state.dec.unlocks.push('place:hospital', 'place:quarantine', 'place:checkpoint', 'serum'); }
  if (has('sample')) state.dec.unlocks.push('cure');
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
  if (a === 2 && !hasItem(state, 'keycard')) goal = 'Reach patient zero at Kessel station. An army keycard from the checkpoint opens the lab.';
  if (a === 2 && hasItem(state, 'keycard')) goal = 'You have the keycard. Reach patient zero at Kessel station and draw his blood.';
  if (a === 3 && state.research.current === 'cure') goal = `Researching the cure: ${Math.round((state.research.progress / RESEARCH.cure.work) * 100)}%. Keep everyone alive.`;
  return { act: A.n, name: A.name, goal };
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
    if (canPlace(state, kind, x, y)) out.push([x, y]);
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
    text: (s) => `${alive(s).map(first).join(', ')} wake by a dying fire. The Fog pulled back at dawn, but it comes back every night. What comes first?`,
    options: [
      { label: () => 'Wall in the fire', uses: (s) => ({ wood: ringCost(s, 5) }), pros: () => ['Walls before the dead come', 'Everyone stays close'], cons: () => ['Far more wood than you have: most of today is chopping'], apply: (s) => planRing(s, 5), ai: 9 },
      { label: () => 'Beds and a workbench', uses: () => ({ wood: 17, scrap: 7 }), pros: () => ['Good sleep and crafting from day one'], cons: () => ['Nothing between you and the dead tonight'], apply: (s) => { planBuild(s, 'bed', 3, 3); planBuild(s, 'workbench', 1, 4); }, ai: 4 },
      { label: () => 'Send Alpha to the house', cost: { cans: 2 }, pros: () => ['Food, clothes and cloth', 'Maybe a weapon'], cons: () => ['Only one survivor left at camp', 'Two hours on the road each way'], apply: (s) => sendSquad(s, 1, 'house'), ai: 3 },
    ],
    skip: { label: 'Let them decide', text: 'They gather wood and food on their own.' },
  },

  build: {
    kind: 'major', weight: (s) => (PROJECTS.some((p) => p.ok(s)) ? 6 : 0),
    make: (s) => { const pool = PROJECTS.filter((p) => p.ok(s)); const pick = []; while (pick.length < Math.min(3, pool.length)) { const p = randPick(s.rng, pool.filter((q) => !pick.includes(q.id)).map((q) => q.id)); pick.push(p); } return { pick }; },
    title: () => 'What do we build next?',
    text: (s) => `Stock: ${s.stock.wood} wood, ${s.stock.scrap} scrap. Survivors fetch what they need and build between other chores.`,
    dyn: (s, p) => p.pick.map((id) => { const P = PROJECTS.find((q) => q.id === id); return { label: P.label, pros: P.pros(s), cons: P.cons(s), uses: P.uses(s), ai: P.ai(s) }; }),
    applyDyn: (s, p, i) => PROJECTS.find((q) => q.id === p.pick[i]).apply(s),
    skip: { label: 'Nothing new', text: 'They keep working on what is already planned.' },
  },

  scavenge: {
    kind: 'major', weight: (s) => (hourOf(s) >= 6 && hourOf(s) < 13 && squadsReady(s).length ? 7 : 0),
    make: (s) => {
      const places = Object.keys(PLACES).filter((id) => placeOpen(s, id) && placeWorth(s, id) > 0);
      if (!places.length) return null;
      const sq = randPick(s.rng, squadsReady(s));
      const pick = [];
      while (pick.length < Math.min(3, places.length)) pick.push(randPick(s.rng, places.filter((q) => !pick.includes(q))));
      return { sq, pick };
    },
    title: (s, p) => `Send ${squadName(s, p.sq)} out?`,
    text: (s, p) => `${squadMembers(s, p.sq).map(first).join(' and ')} could go scavenging. ${atCamp(s).length - squadMembers(s, p.sq).length} would stay to guard the camp. They come home on their own when hurt, full, or before dark.`,
    dyn: (s, p) => p.pick.map((id) => { const P = PLACES[id]; const n = squadMembers(s, p.sq).length; return { label: `Go to ${P.at}`, cost: { cans: n }, pros: [P.loot, s.maps[id] ? `${placeWorth(s, id)} spots left to search` : 'Nobody has been there yet'], cons: [`Danger ${'☠'.repeat(P.danger)}`, `${P.hours} h on the road each way`, `${n} away from camp`], ai: 6 - P.danger + (s.maps[id] ? 0 : 1) + (['hospital', 'quarantine', 'checkpoint'].includes(id) ? 6 : 0) }; }),
    applyDyn: (s, p, i) => sendSquad(s, p.sq, p.pick[i]),
    skip: { label: 'Stay home', text: 'Everyone keeps working at camp.' },
  },

  research: {
    kind: 'major', weight: (s) => (count(s, 'workbench') && s.maps.camp.structs.some((q) => q.kind === 'workbench' && q.built) && !s.research.current && researchOpen(s).length ? 8 : 0),
    make: (s) => { const open = researchOpen(s); const pick = []; while (pick.length < Math.min(3, open.length)) pick.push(randPick(s.rng, open.filter((q) => !pick.includes(q)))); return { pick }; },
    title: () => 'What should we figure out?',
    text: () => 'The survivor with the best Wits will work it out at the workbench between other jobs.',
    dyn: (s, p) => p.pick.map((id) => ({ label: RESEARCH[id].name, cost: RESEARCH[id].cost, pros: [RESEARCH[id].desc], cons: ['Takes someone away from other work'], ai: id === 'serum' ? 9 : 5 })),
    applyDyn: (s, p, i) => applyCommand(s, { type: 'research', id: p.pick[i], paid: true }),
    skip: { label: 'Not now', text: 'Nobody spends time on research.' },
  },

  craft: {
    kind: 'major', weight: (s) => (s.maps.camp.structs.some((q) => q.kind === 'workbench' && q.built) ? 4 : 0),
    make: (s) => { const pool = ['arms', 'med', 'armor', 'bolts'].filter((k) => craftOk(s, k)); if (pool.length < 2) return null; const pick = []; while (pick.length < Math.min(3, pool.length)) pick.push(randPick(s.rng, pool.filter((q) => !pick.includes(q)))); return { pick }; },
    title: () => 'What should the workbench make?',
    text: () => 'Whatever you choose, survivors keep that much in stock and make more when it runs out.',
    dyn: (s, p) => p.pick.map((k) => CRAFT[k](s)),
    applyDyn: (s, p, i) => CRAFT[p.pick[i]](s).apply(s),
    skip: { label: 'Leave it', text: 'The workbench sits idle unless told.' },
  },

  night: {
    kind: 'major', weight: (s) => (hourOf(s) >= 16 && hourOf(s) < 19.5 && s.dec.seen.nightDay !== dayOf(s) ? 30 : 0),
    title: (s) => `Night ${s.nightsSurvived + 1} is coming`,
    text: (s) => `The Fog rolls in at 20:00. ${s.stock.wood} wood on the pile. How do we spend the night?`,
    options: [
      { label: () => 'Huddle by the fire', cost: { wood: 3 }, pros: () => ['Everyone stays close to the light', 'Fire fed to full'], cons: () => ['No work gets done after dark'], apply: (s) => { s.dec.seen.nightDay = dayOf(s); s.policy.nightRadius = 4; const f = fire(s); if (f) f.fuel = 1; }, ai: 7 },
      { label: () => 'Keep working by firelight', pros: () => ['Chores near the fire carry on'], cons: () => ['Some will be out in the Fog when the dead come'], apply: (s) => { s.dec.seen.nightDay = dayOf(s); s.policy.nightRadius = 7.5; }, ai: 5 },
      { label: () => 'Push on through the night', pros: () => ['Most work carries on in the dark'], cons: () => ['Out in the Fog: bites and Fog cough', 'Tired survivors tomorrow'], apply: (s) => { s.dec.seen.nightDay = dayOf(s); s.policy.nightRadius = 12; }, ai: 1 },
    ],
    skip: { label: 'As usual', text: 'They work near the fire.', apply: (s) => { s.dec.seen.nightDay = dayOf(s); } },
  },

  rations: {
    kind: 'major', weight: (s) => (food(s) < alive(s).length * 2.5 && s.policy.rations === 1 ? 12 : food(s) > alive(s).length * 6 && s.policy.rations < 1 ? 8 : 0),
    title: (s) => (s.policy.rations < 1 ? 'Food is holding up' : 'Food is running low'),
    text: (s) => `${food(s)} portions of food for ${alive(s).length} people.`,
    dyn: (s) => (s.policy.rations < 1
      ? [{ label: 'Back to full meals', pros: ['Mood recovers'], cons: ['Food goes faster'], ai: 6 }]
      : [{ label: 'Half rations', pros: ['Food lasts about half again as long'], cons: ['Everyone is hungry and unhappy', 'Slower healing'], ai: 6 },
        { label: 'Forage the bushes and gardens', pros: ['Survivors pick berries first'], cons: ['Less wood and scrap gathered', 'Berries can make you sick'], ai: 4 }]),
    applyDyn: (s, p, i) => { if (s.policy.rations < 1) s.policy.rations = 1; else if (i === 0) s.policy.rations = 0.6; else s.policy.forage = s.tick + HOUR * 24; },
    skip: { label: 'Carry on', text: 'They eat as usual.' },
  },

  stranger: {
    kind: 'major', story: 'stranger', weight: (s) => (dayOf(s) >= 2 && !s.dec.stories.stranger && alive(s).length < 12 && hourOf(s) > 7 && hourOf(s) < 17 ? 5 : 0),
    make: (s) => ({ name: randPick(s.rng, ['Ines', 'Marco', 'Pia', 'Jun', 'Bea', 'Cruz', 'Liza', 'Ash'].filter((n) => !s.colonists.some((c) => first(c) === n))) || 'Sam', trait: randPick(s.rng, Object.keys(TRAITS)), bitten: rand(s.rng) < 0.25 }),
    title: () => 'A stranger at the edge of camp',
    text: (s, p) => `A thin figure walks out of the trees with empty hands. "I'm ${p.name}. I can work. Please." They look ${TRAITS[p.trait].name.toLowerCase()}, and they keep their sleeves down.`,
    options: [
      { label: (s, p) => `Take ${p.name} in`, pros: () => ['Another pair of hands', 'Could fight, could build'], cons: () => ['Another mouth to feed', 'They might be hiding a bite'], apply: (s, p) => { recruit(s, p); s.dec.stories.stranger = { stage: 'joined', at: s.tick, name: p.name }; }, ai: 7 },
      { label: () => 'Give food and send them on', cost: { cans: 2 }, pros: () => ['No risk to the camp', 'They will remember the kindness'], cons: () => ['Food you might need'], apply: (s, p) => { s.dec.stories.stranger = { stage: 'kind', at: s.tick, name: p.name }; }, ai: 4 },
      { label: () => 'Turn them away', pros: () => ['No risk, nothing spent'], cons: () => ['They walk back into the Fog', 'Survivors feel worse about it'], apply: (s, p) => { s.dec.stories.stranger = { stage: 'cold', at: s.tick, name: p.name }; for (const c of alive(s)) if (c.stats.care >= 6) addMood(s, c, 'turnedAway', -6, 24, 'We turned someone away'); }, ai: 2 },
    ],
    skip: { label: 'Ignore them', text: 'They wait a while, then leave.', apply: (s, p) => { s.dec.stories.stranger = { stage: 'cold', at: s.tick, name: p.name }; } },
  },
  strangerReturns: {
    kind: 'major', story: 'stranger', weight: (s) => { const st = s.dec.stories.stranger; return st && st.stage === 'kind' && s.tick - st.at > HOUR * 30 && !isNight(s) ? 15 : 0; },
    title: (s) => `${s.dec.stories.stranger.name} came back`,
    text: (s) => `${s.dec.stories.stranger.name} walks up the road with a full pack. "You fed me when you didn't have to. I found a place. A checkpoint up north, soldiers all gone. And this."`,
    options: [
      { label: () => 'Ask them to stay', gain: { medicine: 2, scrap: 6 }, pros: () => ['They join you', 'The army checkpoint goes on the map'], cons: () => ['Another mouth to feed'], apply: (s) => { const st = s.dec.stories.stranger; recruit(s, { name: st.name, trait: 'brave', bitten: false }); s.stock.medicine += 2; s.stock.scrap += 6; unlock(s, 'place:checkpoint', 'The army checkpoint is now on the world map.'); st.stage = 'done'; }, ai: 8 },
      { label: () => 'Take the gifts and the map', gain: { medicine: 2, scrap: 6 }, pros: () => ['The army checkpoint goes on the map'], cons: () => ['They go their own way'], apply: (s) => { s.stock.medicine += 2; s.stock.scrap += 6; unlock(s, 'place:checkpoint', 'The army checkpoint is now on the world map.'); s.dec.stories.stranger.stage = 'done'; }, ai: 6 },
    ],
  },
  strangerTurns: {
    kind: 'minor', story: 'stranger', weight: () => 0, // raised when a recruit hiding a bite starts to turn
    title: (s, p) => `${p.name} was hiding a bite`,
    text: (s, p) => `${p.name} is burning up. Under the sleeve, an old bite has gone black. They have hours, not days.`,
    options: [
      { label: () => 'Send them out into the Fog', pros: () => ['Nobody gets bitten when they turn'], cons: () => ['Everyone takes it hard'], apply: (s, p) => exile(s, p.cid), ai: 7 },
      { label: () => 'Let them stay until the end', pros: () => ['They are not alone'], cons: () => ['Someone has to deal with them when they turn'], apply: () => {}, ai: 2 },
    ],
  },

  traders: {
    kind: 'major', story: 'traders', weight: (s) => (dayOf(s) >= 3 && (!s.dec.stories.traders || (s.dec.stories.traders.stage === 'fair' && s.tick - s.dec.stories.traders.at > HOUR * 40)) && !isNight(s) ? 5 : 0),
    make: (s) => ({ back: !!s.dec.stories.traders }),
    title: (s, p) => (p.back ? 'The traders are back' : 'A trader cart on the road'),
    text: (s, p) => (p.back ? 'The same cart, the same tired mule. "You were straight with us. We brought something special."' : 'Two traders and a mule cart stop at the edge of camp, hands where you can see them. "Wood and scrap for what we have?"'),
    dyn: (s, p) => (p.back
      ? [{ label: 'Trade for seeds', cost: { wood: 8 }, pros: ['Unlocks garden plots: food that grows'], cons: [], ai: 8 }, { label: 'Trade for a shotgun', cost: { scrap: 10 }, gain: { ammo: 6 }, pros: ['A shotgun'], cons: ['Loud: draws the dead'], ai: 5 }]
      : [{ label: 'Trade for medicine', cost: { wood: 10 }, gain: { medicine: 3 }, pros: ['Medicine is hard to find'], cons: [], ai: 6 }, { label: 'Trade for a crossbow', cost: { scrap: 8 }, gain: { bolts: 6 }, pros: ['A quiet crossbow'], cons: [], ai: 5 }, { label: 'Rob them', gain: { medicine: 3, ammo: 6, bolts: 6 }, pros: ['A crossbow too'], cons: ['Someone could get hurt', 'They never come back', 'Caring survivors feel awful'], ai: 1 }]),
    applyDyn: (s, p, i) => {
      const st = s.dec.stories.traders || (s.dec.stories.traders = { stage: 'fair', at: s.tick });
      st.at = s.tick;
      if (p.back) { st.stage = 'done'; if (i === 0) unlock(s, 'garden', 'Seeds! Garden plots can be built now.'); if (i === 1) { s.gear.push({ uid: s.nextId++, kind: 'shotgun' }); s.stock.ammo += 6; } return; }
      if (i === 0) s.stock.medicine += 3;
      if (i === 1) { s.gear.push({ uid: s.nextId++, kind: 'crossbow' }); s.stock.bolts += 6; }
      if (i === 2) { st.stage = 'robbed'; s.stock.medicine += 3; s.stock.ammo += 6; s.gear.push({ uid: s.nextId++, kind: 'crossbow' }); s.stock.bolts += 6; const c = randPick(s.rng, atCamp(s)); if (c) { c.hp -= 25; c.parts.torso = Math.min(PARTS.torso.hp, (c.parts.torso || 0) + 20); log(s, `${first(c)} was stabbed in the scuffle.`, 'bad', 'camp'); } for (const c2 of alive(s)) if (c2.stats.care >= 6) addMood(s, c2, 'robbed', -8, 48, 'We robbed people'); }
    },
    skip: { label: 'Wave them on', text: 'They move on down the road.' },
  },

  varga: {
    kind: 'major', story: 'main', weight: (s) => { const st = s.dec.stories.radio, v = s.dec.stories.varga; if (s.dec.unlocks.includes('place:hospital')) return 0; if (v && v.stage === 'known' && s.dec.count >= 1) return 200; return st && st.stage === 'home' && s.tick - st.at > HOUR * 10 ? 40 : 0; },
    title: () => 'A voice on the radio',
    text: (s) => `${hasItem(s, 'frequency') ? 'You turn the dial to the numbers you woke up knowing. ' : ''}Static, then a woman, tired and steady: "This is Dr. Ilse Varga. The Fog started with one man, Elias Brandt. Patient zero. They took him to St. Bram's. His blood is the key to a cure. If anyone can hear this, find his file."`,
    options: [
      { label: () => 'Mark St. Bram\'s on the map', pros: () => ["St. Bram's hospital goes on the map", 'You will remember the frequency'], cons: () => ['The hospital is crawling with the dead'], apply: (s) => { unlock(s, 'place:hospital', "St. Bram's hospital is now on the world map."); giveItem(s, 'frequency'); s.dec.stories.radio = { stage: 'marked', at: s.tick }; s.dec.stories.varga = { stage: 'heard', at: s.tick }; }, ai: 9 },
      { label: () => 'Answer her', pros: () => ["St. Bram's goes on the map", 'She tells you how to make syringe kits'], cons: () => ['Whoever else is listening knows where you are'], apply: (s) => { unlock(s, 'place:hospital', "St. Bram's hospital is now on the world map."); unlock(s, 'serum', 'Syringe kits can be researched now.'); giveItem(s, 'frequency'); s.dec.stories.radio = { stage: 'answered', at: s.tick }; s.dec.stories.varga = { stage: 'talked', at: s.tick }; }, ai: 8 },
    ],
  },
  radioWreck: {
    kind: 'major', story: 'main', weight: (s) => (dayOf(s) >= 2 && !s.dec.stories.radio && !s.dec.unlocks.includes('place:hospital') && !isNight(s) ? 25 : 0),
    title: () => 'A radio in the wreck',
    text: (s) => `${first(randPick(s.rng, alive(s)) || alive(s)[0])} pulls a cracked car radio out of a wreck by the road. It might work with a few parts.`,
    options: [
      { label: () => 'Fix it up', cost: { scrap: 2 }, pros: () => ['Maybe someone is out there'], cons: () => [], apply: (s) => { s.dec.stories.radio = { stage: 'home', at: s.tick - HOUR * 9 }; }, ai: 8 },
      { label: () => 'Strip it for parts', gain: { scrap: 2 }, pros: () => [], cons: () => ['You will never know who was out there'], apply: (s) => { s.stock.scrap += 2; s.dec.stories.radio = { stage: 'left', at: s.tick }; }, ai: 1 },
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
    text: () => 'The blood sits in a jar of snow by the workbench. Everything you need is here, if you have the supplies and the nerve.',
    options: [
      { label: () => 'Start the cure', cost: RESEARCH.cure.cost, pros: () => ['The way out of all of this'], cons: () => ['A long job for your best mind', 'Anything else at the bench stops'], apply: (s) => { s.research.current = null; applyCommand(s, { type: 'research', id: 'cure', paid: true }); }, ai: 10 },
      { label: () => 'Send a squad for what is missing', lock: (s) => (Object.entries(RESEARCH.cure.cost).every(([k, v]) => (s.stock[k] || 0) >= v) ? 'You already have everything' : null), pros: (s) => [`Goes to ${PLACES[placeOpen(s, 'hospital') ? 'hospital' : 'pharmacy'].name}, where medicine and gadgets turn up`], cons: () => ['Fewer hands at camp', 'The road is dangerous'], uses: () => ({ cans: 2 }), apply: (s) => { s.dec.flags.cureWait = s.tick; sendSquad(s, 1, placeOpen(s, 'hospital') ? 'hospital' : 'pharmacy'); }, ai: 3 },
    ],
    skip: { label: 'Not yet', text: 'Gather more supplies first. You will be asked again later.', apply: (s) => { s.dec.flags.cureWait = s.tick; } },
  },
  needBench: {
    kind: 'major', story: 'main', weight: (s) => (s.dec.unlocks.includes('cure') && !s.maps.camp.structs.some((q) => q.kind === 'workbench') && !s.dec.history.slice(-3).includes('needBench') ? 200 : 0),
    title: () => 'The blood needs a workbench',
    text: () => 'You have the blood. Without a workbench there is nowhere to turn it into a cure.',
    options: [{ label: () => 'Build a workbench', uses: () => STRUCTS.workbench.cost, pros: () => ['Survivors start on it at once'], cons: () => [], apply: (s) => planBuild(s, 'workbench', 1, 4), ai: 10 }],
  },
  radioGuests: {
    kind: 'major', story: 'side', weight: (s) => { const st = s.dec.stories.radio; return st && st.stage === 'answered' && s.tick - st.at > HOUR * 20 && !isNight(s) ? 20 : 0; },
    make: (s) => ({ good: rand(s.rng) < 0.6 }),
    title: () => 'Visitors from the radio',
    text: () => 'Two people walk up the road, waving a white rag. "We heard you on the radio. Can we come in?"',
    options: [
      { label: () => 'Let them in', pros: () => ['Two more survivors'], cons: () => ['You only know their voices'], apply: (s, p) => { s.dec.stories.radio.stage = 'done'; if (p.good) { recruit(s, { name: 'Nora', trait: 'kind', bitten: false }); recruit(s, { name: 'Kai', trait: 'tough', bitten: false }); } else { const lost = Math.min(s.stock.cans, 6); s.stock.cans -= lost; s.stock.medicine = 0; log(s, `They were thieves. They left before dawn with ${lost} cans and all the medicine.`, 'bad', 'camp'); } }, ai: 5 },
      { label: () => 'Talk through the wall', pros: () => ['Trade news and a few supplies safely'], cons: () => ['They leave'], apply: (s) => { s.dec.stories.radio.stage = 'done'; s.stock.bandage += 2; s.stock.cloth += 3; }, ai: 5 },
    ],
  },
};

// small decisions raised by the simulation
Object.assign(CARDS, {
  find: {
    kind: 'minor',
    title: (s, p) => `${p.name} found ${p.what}`,
    text: (s, p) => `At ${PLACES[p.map].at}. ${p.hour >= 14 ? 'The afternoon is getting on.' : 'There is still daylight.'}`,
    options: [
      { label: () => 'Keep searching', pros: () => ['More loot before going home'], cons: () => ['Staying out longer, maybe after dark'], apply: (s, p) => { for (const c of alive(s)) if (c.map === p.map) c.stayUntil = s.tick + HOUR * 2; }, ai: 4 },
      { label: () => 'Head home with it', pros: () => ['Get it back to camp safely'], cons: () => ['Leave the rest of the place for later'], apply: (s, p) => applyCommand(s, { type: 'send', ids: alive(s).filter((c) => c.map === p.map).map((c) => c.id), dest: 'camp' }), ai: 5 },
    ],
  },
  radioFind: {
    kind: 'minor', story: 'radio',
    title: (s, p) => `${p.name} found a radio`,
    text: () => 'A battered handheld radio, still with batteries. It hisses quietly.',
    options: [
      { label: () => 'Bring it home', pros: () => ['Someone might be out there'], cons: () => ['Takes room in the pack'], apply: (s) => { s.dec.stories.radio = { stage: 'home', at: s.tick }; }, ai: 7 },
      { label: () => 'Leave it', pros: () => ['Room for more loot'], cons: () => ['You will never know'], apply: (s) => { s.dec.stories.radio = { stage: 'left', at: s.tick }; }, ai: 1 },
    ],
  },
  story_file: {
    kind: 'minor', story: 'main',
    title: () => "Patient zero's file",
    text: (s, p) => `${p.name} finds it in the records cabinet. ELIAS BRANDT. Admitted the night the Fog came. Moved under army guard to the Kessel quarantine station. A note: lab doors open with army keycards only.`,
    options: [{ label: () => 'Read every page', pros: () => ['Kessel station and the army checkpoint go on the map', 'Syringe kits can be researched', 'You will remember this'], cons: () => ['Kessel is far, and dangerous'], apply: (s) => { giveItem(s, 'file'); unlock(s, 'place:quarantine', 'Kessel quarantine station is now on the world map.'); unlock(s, 'place:checkpoint', 'The army checkpoint is now on the world map.'); unlock(s, 'serum'); }, ai: 10 }],
  },
  story_keycard: {
    kind: 'minor', story: 'main',
    title: () => 'An army keycard',
    text: (s, p) => `${p.name} finds it clipped to an officer's jacket in the locker. KESSEL - LAB ACCESS.`,
    options: [{ label: () => 'Take it', pros: () => ['Opens the lab at Kessel station', 'You will remember this'], cons: () => [], apply: (s) => giveItem(s, 'keycard'), ai: 10 }],
  },
  sealed: {
    kind: 'minor', story: 'main',
    title: () => 'The lab doors are sealed',
    text: () => 'Kessel station. Behind steel doors at the back, something heavy shifts and groans. The keypad wants a card.',
    options: [
      { label: () => 'Use the keycard', lock: (s) => (hasItem(s, 'keycard') ? null : "You don't have the army keycard"), pros: () => ['The doors slide open quietly'], cons: () => [], apply: (s) => spawnZero(s), ai: 9 },
      { label: () => 'Break the doors down', pros: () => ['Reach patient zero now'], cons: () => ['The noise brings more of the dead', 'It takes time'], apply: (s) => { spawnZero(s); const m = s.maps.quarantine; for (let i = 0; i < 6; i++) { const q = randPick(s.rng, m.spawns); spawnZombie(s, 'quarantine', q.x, q.y, { state: 'hunt' }); } }, ai: 4 },
      { label: () => 'Turn back', pros: () => ['Live to try again'], cons: () => ['A long walk for nothing'], apply: (s) => applyCommand(s, { type: 'send', ids: alive(s).filter((c) => c.map === 'quarantine').map((c) => c.id), dest: 'camp' }), ai: 2 },
    ],
  },
  story_blood: {
    kind: 'minor', story: 'main',
    title: () => 'Patient zero',
    text: (s, p) => `He was a big man once. ${p.name} kneels by the body. His blood is dark and thick and still warm.`,
    options: [
      { label: () => 'Draw it with a syringe kit', cost: { syringe: 1 }, pros: () => ['A clean sample', 'You will remember this'], cons: () => [], apply: (s) => { giveItem(s, 'sample'); unlock(s, 'cure', 'The cure can be researched now.'); }, ai: 10 },
      { label: () => 'Cut and take it raw', pros: () => ['A sample, kit or not'], cons: (s, p) => [`${p.name} may get infected`], apply: (s, p) => { giveItem(s, 'sample'); unlock(s, 'cure', 'The cure can be researched now.'); const c = s.colonists.find((q) => q.id === p.cid); if (c && !c.dead && !c.infected && rand(s.rng) < 0.4) { c.infected = { part: 'rarm', at: s.tick, turnAt: s.tick + HOUR * 16 }; log(s, `${first(c)} cut their hand on the blade. The blood got in.`, 'bad', c.map); s.dec.raised.push({ id: 'bitten', p: { cid: c.id, name: first(c), where: 'right arm', limb: true } }); } }, ai: 6 },
    ],
  },
  bitten: {
    kind: 'minor',
    title: (s, p) => `${p.name} was bitten`,
    text: (s, p) => (p.limb ? `On the ${p.where}. There is no cure, but cutting off the limb before it spreads can save them.` : `On the ${p.where}. Nothing can be cut away. In about 16 hours, ${p.name} will turn.`),
    dyn: (s, p) => (p.limb
      ? [{ label: 'Amputate now', pros: ['They will most likely live'], cons: [`They lose the ${p.where} for good`, 'Someone has to do it'], ai: 9 }, { label: 'Clean it and hope', pros: ['They keep the limb, for now'], cons: ['They will turn'], ai: 0 }]
      : [{ label: 'Send them away now', pros: ['Nobody gets bitten when they turn'], cons: ['Everyone takes it hard', 'One less pair of hands, today'], ai: 4 }, { label: 'Keep them close', pros: ['They spend their last hours with friends'], cons: ['Someone has to deal with them when they turn'], ai: 2 }, { label: 'Let them work, then say goodbye', pros: ['They keep working for about 15 hours', 'They walk out an hour before they turn'], cons: ['Everyone takes it hard', 'If they are far from camp, it may come early'], ai: 8 }]),
    applyDyn: (s, p, i) => { const c = s.colonists.find((q) => q.id === p.cid); if (!c || c.dead) return; if (p.limb && i === 0) applyCommand(s, { type: 'amputate', id: c.id }); if (!p.limb && i === 0) exile(s, c.id); if (!p.limb && i === 2 && c.infected) c.infected.leaveEarly = true; },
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
function squadMembers(s, sq) { return atCamp(s).filter((c) => c.squad === sq && !c.infected && c.hp > c.maxHp * 0.5); }
function squadsReady(s) { return s.squads.map((q) => q.id).filter((id) => squadMembers(s, id).length && atCamp(s).length - squadMembers(s, id).length >= 1); }
function squadName(s, sq) { return s.squads.find((q) => q.id === sq).name; }
function sendSquad(s, sq, dest) { const ids = squadMembers(s, sq).map((c) => c.id); if (!ids.length) ids.push(...atCamp(s).slice(0, 2).map((c) => c.id)); applyCommand(s, { type: 'send', ids, dest }); }
function addMood(s, c, key, val, hours, label) { c.thoughts = c.thoughts.filter((t) => t.key !== key); c.thoughts.push({ key, val, until: s.tick + hours * HOUR, label }); }
function exile(s, cid) {
  const c = s.colonists.find((q) => q.id === cid); if (!c || c.dead) return;
  c.dead = true; c.exiled = true; c.hp = 0; c.job = null;
  log(s, `${c.name} walked out into the Fog and did not look back.`, 'dead', c.map);
  for (const o of alive(s)) addMood(s, o, 'exiled', -12, 36, `${first(c)} is gone`);
}
function recruit(s, p) {
  const camp = s.maps.camp;
  const c = makeColonist(s, s.colonists.length, camp.camp.x + 0.5, camp.exit ? camp.exit.ty + 2.5 : camp.camp.y);
  const sur = c.name.split(' ')[1] || '';
  c.name = `${p.name} ${sur}`.trim();
  if (p.trait && TRAITS[p.trait]) c.trait = p.trait;
  c.squad = (s.colonists.filter((q) => !q.dead && q.squad === 1).length <= s.colonists.filter((q) => !q.dead && q.squad === 2).length) ? 1 : 2;
  giveGear(s, c, randPick(s.rng, ['hoodie', 'jacket', 'raincoat']));
  if (p.bitten) c.hiddenBite = { at: s.tick + Math.round(HOUR * randRange(s.rng, 10, 30)) };
  s.colonists.push(c);
  log(s, `${first(c)} joins the camp.`, 'good', 'camp');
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
  // hidden bites from recruits
  for (const c of state.colonists) if (!c.dead && c.hiddenBite && state.tick >= c.hiddenBite.at) {
    c.infected = { part: 'larm', at: state.tick, turnAt: state.tick + HOUR * 6, hidden: true };
    delete c.hiddenBite;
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
  const opts = c.dyn ? c.dyn(state, p) : c.options.map((o) => ({ label: val(o.label), pros: val(o.pros) || [], cons: val(o.cons) || [], ai: o.ai, cost: val(o.cost), gain: val(o.gain), uses: val(o.uses), lock: val(o.lock) }));
  for (const o of opts) {
    if (!o.lock && o.cost) { const short = Object.entries(o.cost).filter(([k, v]) => (state.stock[k] || 0) < v); if (short.length) o.lock = 'Need ' + short.map(([k, v]) => `${v} ${RES[k].name.toLowerCase()} (have ${state.stock[k] || 0})`).join(', '); }
  }
  state.dec.pending = {
    id, p, kind: c.kind, story: c.story || null,
    title: c.title(state, p), text: c.text(state, p),
    options: opts.map((o) => ({ label: o.label, pros: o.pros || [], cons: o.cons || [], ai: o.lock ? -1 : o.ai ?? 0, cost: o.cost || null, gain: o.gain || null, uses: o.uses || null, lock: o.lock || null })),
    act: actOf(state),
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
    if (c.applyDyn) c.applyDyn(state, pd.p, i); else c.options[i].apply(state, pd.p);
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
  let best = 0;
  pd.options.forEach((o, i) => { if (o.ai > pd.options[best].ai) best = i; });
  return (pd.options[best].ai <= 0 || pd.options[best].lock) ? (pd.skip ? -1 : pd.options.findIndex((o) => !o.lock)) : best;
}

// the simulation raises small decisions through this
export function raise(state, id, p) { if (state.dec) state.dec.raised.push({ id, p }); }
