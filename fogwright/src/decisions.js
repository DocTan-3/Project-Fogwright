// Decisions: the player's only lever. A countdown runs to the next big decision; small decisions pop
// up when something happens (a find, a bite, a sickness); some decisions belong to multi-stage stories
// that come back days later, and progression (new places, buildings, research) is unlocked through
// them. Everything is drawn from the seeded RNG, so each run's deck is different but replayable.
//
// A pending decision is plain data (title, text, options with pros and cons) so it saves with the
// game; choosing calls the card's apply function by card id and option index. While a decision is
// pending the simulation does not advance.

import { HOUR, STRUCTS, PLACES, RESEARCH, RECIPES, PARTS, GEAR, TRAITS, ILLS, RES } from './config.js';
import { rand, randInt, randPick, randRange } from './rng.js';
import { hourOf, dayOf, isNight, log, structAt } from './core.js';
import { makeColonist, giveGear } from './colonist.js';
import { applyCommand, canPlace, unlocked } from './sim.js';

export const DECISION_EVERY_HOURS = 3.5;
export const START_PLACES = ['house', 'gas', 'farm', 'pharmacy'];

export function setupDecisions(state) {
  state.dec = { next: 2, pending: null, queue: [], raised: [], stories: {}, flags: {}, unlocks: [], seen: {}, count: 0, lastMinor: -99999, history: [] };
  state.policy = { nightRadius: 7.5, rations: 1 };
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
  { id: 'ring', ok: (s) => count(s, 'wall') + count(s, 'rwall') < 12, label: 'Wall in the fire', pros: () => ['A ring of walls and two doors before the dead come', 'Survivors can fight over the wall'], cons: (s) => [`About ${ringCost(s, 5)} wood, more than you have`, 'Takes a day or two of everyone\'s time'], apply: (s) => planRing(s, 5), ai: (s) => (s.nightsSurvived < 3 ? 9 : 5) },
  { id: 'beds', ok: (s) => count(s, 'bed') < alive(s).length, label: 'Beds for everyone', pros: () => ['Better sleep and faster healing', 'Fights off sickness in bed'], cons: (s) => [`${(alive(s).length - count(s, 'bed')) * 4} wood and some scrap`], apply: (s) => planBuild(s, 'bed', alive(s).length - count(s, 'bed'), 4), ai: () => 6 },
  { id: 'workbench', ok: (s) => !count(s, 'workbench'), label: 'A workbench', pros: () => ['Craft weapons, armor and bandages', 'Opens research'], cons: () => [`${costText(STRUCTS.workbench.cost)}`, 'Scrap is hard to come by'], apply: (s) => planBuild(s, 'workbench', 1, 4), ai: () => 7 },
  { id: 'salvage', ok: (s) => !count(s, 'salvage'), label: 'A salvage bench', pros: () => ['Turns scavenged junk into wood, scrap and cloth'], cons: () => [`${costText(STRUCTS.salvage.cost)}`, 'Useless until scavengers bring junk home'], apply: (s) => planBuild(s, 'salvage', 1, 4), ai: (s) => (s.stock.gadgets + s.stock.oldclothes + s.stock.carparts + s.stock.furniture > 2 ? 7 : 3) },
  { id: 'torches', ok: (s) => count(s, 'torch') < 4, label: 'Torch posts', pros: () => ['Two more pools of light against the Fog', 'Survivors see the dead coming'], cons: () => ['4 wood', 'Light draws attention'], apply: (s) => planBuild(s, 'torch', 2, 5), ai: () => 4 },
  { id: 'traps', ok: (s) => unlocked(s, 'trap') && count(s, 'trap') < 8, label: 'Spike traps', pros: () => ['Hurt the dead before they reach the wall'], cons: () => [`${costText(multCost(STRUCTS.trap.cost, 4))}`, 'Break after a few uses'], apply: (s) => { const { walls } = ringTiles(s, 7); const t = walls.filter(([x, y]) => canPlace(s, 'trap', x, y)).filter((_, i) => i % 6 === 0).slice(0, 4); applyCommand(s, { type: 'build', kind: 'trap', tiles: t }); }, ai: () => 5 },
  { id: 'coolbox', ok: (s) => unlocked(s, 'coolbox') && !count(s, 'coolbox'), label: 'A cool box', pros: () => ['Food spoils much slower'], cons: () => [`${costText(STRUCTS.coolbox.cost)}`], apply: (s) => planBuild(s, 'coolbox', 1, 4), ai: () => 5 },
  { id: 'strong', ok: (s) => unlocked(s, 'rwall') && count(s, 'rwall') < 10 && count(s, 'wall') >= 12, label: 'An outer strong wall', pros: () => ['A second ring braced with scrap', 'Twice as tough as wood'], cons: (s) => [`About ${ringCost(s, 7)} wood and as much scrap`, 'A long job'], apply: (s) => planRing(s, 7, 'rwall'), ai: () => 6 },
  { id: 'garden', ok: (s) => unlocked(s, 'garden') && count(s, 'garden') < 3, label: 'Garden plots', pros: () => ['Vegetables grow on their own every day'], cons: () => ['3 wood each', 'Fresh food still spoils'], apply: (s) => planBuild(s, 'garden', 2, 5), ai: () => 6 },
  { id: 'tower', ok: (s) => unlocked(s, 'tower') && !count(s, 'tower'), label: 'A watchtower', pros: () => ['Sees far into the Fog', 'Light at the edge of camp'], cons: () => [`${costText(STRUCTS.tower.cost)}`], apply: (s) => planBuild(s, 'tower', 1, 6), ai: () => 5 },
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
      { label: () => 'Wall in the fire', pros: () => ['Walls before the dead come', 'Everyone stays close'], cons: () => ['Needs far more wood than you have, so most of today is chopping'], apply: (s) => planRing(s, 5), ai: 9 },
      { label: () => 'Beds and a workbench', pros: () => ['Good sleep and crafting from day one'], cons: () => ['Nothing between you and the dead tonight'], apply: (s) => { planBuild(s, 'bed', 3, 3); planBuild(s, 'workbench', 1, 4); }, ai: 4 },
      { label: () => 'Send Alpha to the house', pros: () => ['Food, clothes and cloth', 'Maybe a weapon'], cons: () => ['Only one survivor left at camp', 'Two hours on the road each way'], apply: (s) => sendSquad(s, 1, 'house'), ai: 3 },
    ],
    skip: { label: 'Let them decide', text: 'They gather wood and food on their own.' },
  },

  build: {
    kind: 'major', weight: (s) => (PROJECTS.some((p) => p.ok(s)) ? 6 : 0),
    make: (s) => { const pool = PROJECTS.filter((p) => p.ok(s)); const pick = []; while (pick.length < Math.min(3, pool.length)) { const p = randPick(s.rng, pool.filter((q) => !pick.includes(q.id)).map((q) => q.id)); pick.push(p); } return { pick }; },
    title: () => 'What do we build next?',
    text: (s) => `Stock: ${s.stock.wood} wood, ${s.stock.scrap} scrap. Survivors fetch what they need and build between other chores.`,
    dyn: (s, p) => p.pick.map((id) => { const P = PROJECTS.find((q) => q.id === id); return { label: P.label, pros: P.pros(s), cons: P.cons(s), ai: P.ai(s) }; }),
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
    dyn: (s, p) => p.pick.map((id) => { const P = PLACES[id]; return { label: `Go to ${P.at}`, pros: [P.loot, `${P.hours} h on the road each way`], cons: [`Danger ${'☠'.repeat(P.danger)}`, s.maps[id] ? `${placeWorth(s, id)} spots left to search` : 'Nobody has been there yet'], ai: 6 - P.danger + (s.maps[id] ? 0 : 1) }; }),
    applyDyn: (s, p, i) => sendSquad(s, p.sq, p.pick[i]),
    skip: { label: 'Stay home', text: 'Everyone keeps working at camp.' },
  },

  research: {
    kind: 'major', weight: (s) => (count(s, 'workbench') && s.maps.camp.structs.some((q) => q.kind === 'workbench' && q.built) && !s.research.current && researchOpen(s).length ? 8 : 0),
    make: (s) => { const open = researchOpen(s); const pick = []; while (pick.length < Math.min(3, open.length)) pick.push(randPick(s.rng, open.filter((q) => !pick.includes(q)))); return { pick }; },
    title: () => 'What should we figure out?',
    text: () => 'The survivor with the best Wits will work it out at the workbench between other jobs.',
    dyn: (s, p) => p.pick.map((id) => ({ label: RESEARCH[id].name, pros: [RESEARCH[id].desc], cons: [`Costs ${costText(RESEARCH[id].cost)} to start`, 'Takes someone away from other work'], ai: 5 })),
    applyDyn: (s, p, i) => applyCommand(s, { type: 'research', id: p.pick[i] }),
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
      { label: () => 'Huddle by the fire', pros: () => ['Everyone stays close to the light', 'Fire fed to full'], cons: () => ['3 wood', 'No work gets done after dark'], apply: (s) => { s.dec.seen.nightDay = dayOf(s); s.policy.nightRadius = 4; const f = fire(s); if (f && s.stock.wood >= 3) { s.stock.wood -= 3; f.fuel = 1; } }, ai: 7 },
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
      { label: () => 'Give food and send them on', pros: () => ['No risk to the camp', 'They will remember the kindness'], cons: () => ['2 cans of food'], apply: (s, p) => { s.stock.cans = Math.max(0, s.stock.cans - 2); s.dec.stories.stranger = { stage: 'kind', at: s.tick, name: p.name }; }, ai: 4 },
      { label: () => 'Turn them away', pros: () => ['No risk, nothing spent'], cons: () => ['They walk back into the Fog', 'Survivors feel worse about it'], apply: (s, p) => { s.dec.stories.stranger = { stage: 'cold', at: s.tick, name: p.name }; for (const c of alive(s)) if (c.stats.care >= 6) addMood(s, c, 'turnedAway', -6, 24, 'We turned someone away'); }, ai: 2 },
    ],
    skip: { label: 'Ignore them', text: 'They wait a while, then leave.', apply: (s, p) => { s.dec.stories.stranger = { stage: 'cold', at: s.tick, name: p.name }; } },
  },
  strangerReturns: {
    kind: 'major', story: 'stranger', weight: (s) => { const st = s.dec.stories.stranger; return st && st.stage === 'kind' && s.tick - st.at > HOUR * 30 && !isNight(s) ? 15 : 0; },
    title: (s) => `${s.dec.stories.stranger.name} came back`,
    text: (s) => `${s.dec.stories.stranger.name} walks up the road with a full pack. "You fed me when you didn't have to. I found a place. A checkpoint up north, soldiers all gone. And this."`,
    options: [
      { label: () => 'Ask them to stay', pros: () => ['They join you, with medicine and scrap', 'The army checkpoint goes on the map'], cons: () => ['Another mouth to feed'], apply: (s) => { const st = s.dec.stories.stranger; recruit(s, { name: st.name, trait: 'brave', bitten: false }); s.stock.medicine += 2; s.stock.scrap += 6; unlock(s, 'place:checkpoint', 'The army checkpoint is now on the world map.'); st.stage = 'done'; }, ai: 8 },
      { label: () => 'Take the gifts and the map', pros: () => ['Medicine and scrap', 'The army checkpoint goes on the map'], cons: () => ['They go their own way'], apply: (s) => { s.stock.medicine += 2; s.stock.scrap += 6; unlock(s, 'place:checkpoint', 'The army checkpoint is now on the world map.'); s.dec.stories.stranger.stage = 'done'; }, ai: 6 },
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
      ? [{ label: 'Seeds for 8 wood', pros: ['Unlocks garden plots: food that grows'], cons: ['8 wood'], ai: 8 }, { label: 'A shotgun for 10 scrap', pros: ['A shotgun and 6 shells'], cons: ['10 scrap', 'Loud'], ai: 5 }]
      : [{ label: 'Medicine for 10 wood', pros: ['3 medicine'], cons: ['10 wood'], ai: 6 }, { label: 'A crossbow for 8 scrap', pros: ['A quiet crossbow and 6 bolts'], cons: ['8 scrap'], ai: 5 }, { label: 'Rob them', pros: ['Everything on the cart'], cons: ['Someone could get hurt', 'Word gets around'], ai: 1 }]),
    applyDyn: (s, p, i) => {
      const st = s.dec.stories.traders || (s.dec.stories.traders = { stage: 'fair', at: s.tick });
      st.at = s.tick;
      const pay = (k, n) => { if (s.stock[k] < n) { log(s, `Not enough ${k}. The traders shrug and move on.`, 'warn', 'camp'); return false; } s.stock[k] -= n; return true; };
      if (p.back) { st.stage = 'done'; if (i === 0 && pay('wood', 8)) unlock(s, 'garden', 'Seeds! Garden plots can be built now.'); if (i === 1 && pay('scrap', 10)) { s.gear.push({ uid: s.nextId++, kind: 'shotgun' }); s.stock.ammo += 6; } return; }
      if (i === 0 && pay('wood', 10)) s.stock.medicine += 3;
      if (i === 1 && pay('scrap', 8)) { s.gear.push({ uid: s.nextId++, kind: 'crossbow' }); s.stock.bolts += 6; }
      if (i === 2) { st.stage = 'robbed'; s.stock.medicine += 3; s.stock.ammo += 6; s.gear.push({ uid: s.nextId++, kind: 'crossbow' }); s.stock.bolts += 6; const c = randPick(s.rng, atCamp(s)); if (c) { c.hp -= 25; c.parts.torso = Math.min(PARTS.torso.hp, (c.parts.torso || 0) + 20); log(s, `${first(c)} was stabbed in the scuffle.`, 'bad', 'camp'); } for (const c2 of alive(s)) if (c2.stats.care >= 6) addMood(s, c2, 'robbed', -8, 48, 'We robbed people'); }
    },
    skip: { label: 'Wave them on', text: 'They move on down the road.' },
  },

  radioVoice: {
    kind: 'major', story: 'radio', weight: (s) => { const st = s.dec.stories.radio; return st && st.stage === 'home' && s.tick - st.at > HOUR * 16 ? 20 : 0; },
    title: () => 'The radio speaks',
    text: () => 'Static, then a voice: "...anyone out there... police station on Route 9... armory still locked... we couldn\'t get in..." Then nothing.',
    options: [
      { label: () => 'Mark the police station', pros: () => ['The police station goes on the map', 'Guns and armor inside'], cons: () => ['Full of the dead in uniform'], apply: (s) => { unlock(s, 'place:police', 'The police station is now on the world map.'); s.dec.stories.radio.stage = 'marked'; s.dec.stories.radio.at = s.tick; }, ai: 7 },
      { label: () => 'Answer them', pros: () => ['Maybe more survivors'], cons: () => ['Whoever is listening knows where you are'], apply: (s) => { unlock(s, 'place:police'); s.dec.stories.radio.stage = 'answered'; s.dec.stories.radio.at = s.tick; }, ai: 5 },
    ],
  },
  radioGuests: {
    kind: 'major', story: 'radio', weight: (s) => { const st = s.dec.stories.radio; return st && st.stage === 'answered' && s.tick - st.at > HOUR * 20 && !isNight(s) ? 20 : 0; },
    make: (s) => ({ good: rand(s.rng) < 0.6 }),
    title: () => 'The voice from the radio',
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
  bitten: {
    kind: 'minor',
    title: (s, p) => `${p.name} was bitten`,
    text: (s, p) => (p.limb ? `On the ${p.where}. There is no cure, but cutting off the limb before it spreads can save them.` : `On the ${p.where}. Nothing can be cut away. In about 16 hours, ${p.name} will turn.`),
    dyn: (s, p) => (p.limb
      ? [{ label: 'Amputate now', pros: ['They will most likely live'], cons: [`They lose the ${p.where} for good`, 'Someone has to do it'], ai: 9 }, { label: 'Clean it and hope', pros: ['They keep the limb, for now'], cons: ['They will turn'], ai: 0 }]
      : [{ label: 'Send them away', pros: ['Nobody gets bitten when they turn'], cons: ['Everyone takes it hard'], ai: 6 }, { label: 'Keep them close', pros: ['They spend their last hours with friends'], cons: ['Someone has to deal with them when they turn'], ai: 3 }]),
    applyDyn: (s, p, i) => { const c = s.colonists.find((q) => q.id === p.cid); if (!c || c.dead) return; if (p.limb && i === 0) applyCommand(s, { type: 'amputate', id: c.id }); if (!p.limb && i === 0) exile(s, c.id); },
  },
  sick: {
    kind: 'minor',
    title: (s, p) => `${p.name} is sick`,
    text: (s, p) => `${ILLS[p.ill].name}. ${ILLS[p.ill].desc}`,
    dyn: (s) => [{ label: 'Use medicine', pros: ['Much better odds of pulling through'], cons: [s.stock.medicine > 0 ? `1 of ${s.stock.medicine} medicine` : 'You have no medicine'], ai: s.stock.medicine > 0 ? 7 : 0 }, { label: 'Bed rest', pros: ['They sleep it off'], cons: ['One less worker for a while'], ai: 5 }],
    applyDyn: (s, p, i) => { const c = s.colonists.find((q) => q.id === p.cid); if (!c || c.dead || !c.illness) return; if (i === 0 && s.stock.medicine > 0) { s.stock.medicine--; c.illness.treatedAt = s.tick; c.illness.imm = Math.min(0.95, c.illness.imm + 0.2); } else c.restUntil = s.tick + HOUR * 10; },
  },
});

const CRAFT = {
  arms: (s) => ({ label: 'Spears for everyone', pros: ['Reach to fight over the wall'], cons: ['2 wood each'], ai: 5, apply: (st) => applyCommand(st, { type: 'keep', recipe: 'spear', value: Math.max(1, alive(st).length - 1) }) }),
  med: (s) => ({ label: 'Bandages', pros: ['Keep 6 in stock', 'Wounds heal and stay clean'], cons: ['Cloth'], ai: 6, apply: (st) => applyCommand(st, { type: 'keep', recipe: 'bandage', value: 6 }) }),
  armor: (s) => ({ label: 'Scrap vests', pros: ['Real armor against bites'], cons: ['6 scrap each'], ai: 5, apply: (st) => applyCommand(st, { type: 'keep', recipe: 'scrapvest', value: 1 }) }),
  bolts: (s) => ({ label: 'Crossbow bolts', pros: ['Keep 12 bolts'], cons: ['Wood and scrap'], ai: 4, apply: (st) => applyCommand(st, { type: 'keep', recipe: 'bolts', value: 12 }) }),
};
function craftOk(s, k) { if (k === 'bolts') return s.research.done.includes('crossbow'); return true; }
function researchOpen(s) { return Object.keys(RESEARCH).filter((k) => !s.research.done.includes(k) && (!RESEARCH[k].needs || s.dec.unlocks.includes(RESEARCH[k].needs))); }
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
  const opts = c.dyn ? c.dyn(state, p) : c.options.map((o) => ({ label: o.label(state, p), pros: o.pros(state, p), cons: o.cons(state, p), ai: o.ai }));
  state.dec.pending = {
    id, p, kind: c.kind, story: c.story || null,
    title: c.title(state, p), text: c.text(state, p),
    options: opts.map((o) => ({ label: o.label, pros: o.pros, cons: o.cons, ai: o.ai ?? 0 })),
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
  if (i < 0 && !pd.skip) i = 0;
  if (i >= 0) {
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
  return pd.options[best].ai <= 0 && pd.skip ? -1 : best;
}

// the simulation raises small decisions through this
export function raise(state, id, p) { if (state.dec) state.dec.raised.push({ id, p }); }
