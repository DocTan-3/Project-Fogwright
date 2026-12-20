// The cast: the same people every loop. Only the player remembers.
// Each survivor has a past (who they were, who they lost, what they carry, what they want), bonds
// with the others (family, love, friends, rivals), a journal, and last words. The main story is
// written around them; daily life around it stays procedural.

import { HOUR, SKIN, HAIR, SHIRT } from './config.js';
import { randPick, rand } from './rng.js';
import { dayOf, addThought, log } from './core.js';

export const CAST = {
  joel: {
    name: 'Joel Hale', he: 'he', him: 'him', his: 'his', trait: 'tough',
    stats: { str: 8, agi: 3, grit: 8, wits: 6, care: 3 }, skin: SKIN[0], hair: HAIR[7], hairStyle: 0, shirt: SHIRT[0], fav: 'tough', gear: ['jacket', 'baton'],
    was: 'A police sergeant for twenty-two years. He ran the shelter at St. Ana\'s school gym in the first week.',
    lost: 'Nobody, he says. He doesn\'t talk about the shelter.',
    carries: 'A ring of keys to a gym that isn\'t there anymore.',
    want: 'To keep one door shut. He won\'t say which.',
  },
  ines: {
    name: 'Ines Santos', he: 'she', him: 'her', his: 'her', trait: 'hardworker',
    stats: { str: 4, agi: 5, grit: 6, wits: 6, care: 9 }, skin: SKIN[1], hair: HAIR[0], hairStyle: 2, shirt: SHIRT[5], fav: 'practical', gear: ['raincoat'],
    was: 'A night-shift nurse at St. Bram\'s. She was on shift when the evacuation buses left.',
    lost: 'Her son Paolo, seven. His yaya took him to the shelter at St. Ana\'s school. Ines got there two days late.',
    carries: 'A dinosaur sticker Paolo stuck on her phone. The phone is dead. She keeps it anyway.',
    want: 'To get somebody all the way through this. Anybody.',
  },
  rey: {
    name: 'Rey Santos', he: 'he', him: 'him', his: 'his', trait: 'quick',
    stats: { str: 6, agi: 9, grit: 4, wits: 5, care: 5 }, skin: SKIN[1], hair: HAIR[5], hairStyle: 1, shirt: SHIRT[1], fav: 'cozy', gear: ['hoodie', 'bat'],
    was: 'A delivery rider. Ines\'s little brother, and he never lets her forget it. Cracks jokes at the worst times, on purpose.',
    lost: 'His bike, his phone, his barkada from the depot. If you ask, he talks about the bike.',
    carries: 'The key to a motorbike that is a wreck somewhere on the coast road.',
    want: 'To make his sister laugh again, once.',
  },
  pia: {
    name: 'Pia Okafor', he: 'she', him: 'her', his: 'her', trait: 'nightowl',
    stats: { str: 3, agi: 7, grit: 5, wits: 8, care: 6 }, skin: SKIN[4], hair: HAIR[0], hairStyle: 2, shirt: SHIRT[4], fav: 'cozy', gear: ['hoodie'],
    was: 'Sixteen. Year eleven. Wanted to be a vet. Nineteen days on her own before she found you.',
    lost: 'Her mother, at the pharmacy, on day four. Pia hid in the stockroom and listened.',
    carries: 'A school ID with her mother\'s phone number written on the back, in case.',
    want: 'For someone to tell her it wasn\'t her fault.',
  },
  you: {
    name: 'Alex', he: 'they', him: 'them', his: 'their', trait: 'brave',
    stats: { str: 5, agi: 6, grit: 6, wits: 6, care: 6 }, skin: SKIN[2], hair: HAIR[1], hairStyle: 1, shirt: SHIRT[3], fav: 'practical', gear: ['jacket', 'knife'],
    was: 'Nobody knows, you included. Ines pulled you out of St. Bram\'s three days ago, half-conscious, with a hospital band on your wrist.',
    lost: 'Your memory of everything before the Fog. Everything after it, you keep. Every time.',
    carries: 'A hospital band from St. Bram\'s. The name on it has been scratched out.',
    want: 'To find one ending where they all live.',
  },
};
export const START_CAST = ['joel', 'ines', 'rey', 'you'];

// fixed ties: how the cast starts out with each other. v runs -100..100.
const TIES = {
  'ines|rey': { rel: 'Siblings', v: 70 },
  'ines|joel': { v: 5 },
  'joel|rey': { v: -30, why: 'Rey doesn\'t trust cops. Joel thinks Rey will get someone killed.' },
  'ines|pia': { v: 25 },
  'pia|rey': { v: 15 },
  'joel|pia': { v: 0 },
  'ines|you': { v: 25, why: 'She found you on the road and patched you up. She still checks your bandage every morning.' },
  'rey|you': { v: 15, why: 'Rey decided you were funny. You aren\'t, he says, but he decided.' },
  'joel|you': { v: -10, why: 'Joel doesn\'t trust someone with no past. He says it to your face.' },
  'pia|you': { v: 5 },
};

// procedural people (traders, strangers, radio guests) get a smaller past
const WAS = ['A bus driver.', 'A line cook at a mall food court.', 'A wedding photographer.', 'A call-center agent on the night shift.', 'A high school chemistry teacher.', 'A fisherman.', 'A piano tuner.', 'An accountant who hated it.'];
const LOST = ['A husband, at the bridge.', 'A twin sister. They still turn to say things to her.', 'Both parents, in the first week.', 'A dog named Bantay who wouldn\'t leave the house.', 'A daughter. They don\'t say her name.', 'Everyone from the old street.'];
const CARRIES = ['A wedding ring on a string.', 'A photo, folded too many times.', 'A voicemail they can\'t play anymore.', 'A child\'s drawing of a house with a sun.', 'A rosary with three beads missing.'];
const WANTS = ['To see the sun without the Fog.', 'To reach the coast, where a sister might be.', 'To sleep a whole night.', 'To be useful.', 'To bury someone properly, one day.'];

export function castColonist(state, c, id, name) {
  const P = CAST[id];
  Object.assign(c, { cast: id, name: P.name, trait: P.trait, stats: { ...P.stats }, skin: P.skin, hair: P.hair, hairStyle: P.hairStyle, shirt: P.shirt, fav: P.fav });
  c.past = { was: P.was, lost: P.lost, carries: P.carries, want: P.want };
  c.pro = { he: P.he, him: P.him, his: P.his };
  c.diary = [];
  if (id === 'you') { c.player = true; if (name) c.name = name; }
  return c;
}
export function randomPast(state, c) {
  const r = state.rng;
  c.past = { was: randPick(r, WAS), lost: randPick(r, LOST), carries: randPick(r, CARRIES), want: randPick(r, WANTS) };
  c.pro = { he: 'they', him: 'them', his: 'their' };
  c.diary = [];
}

// ---- bonds -------------------------------------------------------------------------------
const key = (a, b) => (a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`);
export function bondOf(state, a, b) {
  state.bonds ||= {};
  const k = key(a, b);
  if (!state.bonds[k]) {
    const t = a.cast && b.cast ? TIES[[a.cast, b.cast].sort().join('|')] : null;
    state.bonds[k] = { v: t ? t.v : 0, rel: t && t.rel ? t.rel : null, why: t && t.why ? t.why : null, sore: t && t.why ? t.why : null };
  }
  return state.bonds[k];
}
export function shiftBond(state, a, b, dv, why) {
  const bd = bondOf(state, a, b);
  bd.v = Math.max(-100, Math.min(100, bd.v + dv));
  if (why) { bd.why = why; if (dv < 0) bd.sore = why; }
  return bd;
}
export function bondLabel(bd) {
  if (bd.rel) return bd.rel;
  if (bd.v >= 65) return 'Like family';
  if (bd.v >= 30) return 'Friends';
  if (bd.v > -15) return bd.v > 8 ? 'Getting close' : 'Getting to know';
  if (bd.v > -50) return 'Rivals';
  return 'Can\'t forgive';
}
// the person someone loves most among the living (or null)
export function closest(state, c, minV = 30) {
  let best = null, bv = minV;
  for (const o of state.colonists) if (o !== c && !o.dead) { const v = bondOf(state, c, o).v; if (v >= bv) { bv = v; best = o; } }
  return best;
}
export function worstPair(state, maxV = -15) {
  let best = null, bv = maxV;
  const al = state.colonists.filter((c) => !c.dead && c.map === 'camp' && !c.player);
  for (let i = 0; i < al.length; i++) for (let j = i + 1; j < al.length; j++) { const bd = bondOf(state, al[i], al[j]); if (bd.deep) continue; if (bd.v <= bv) { bv = bd.v; best = [al[i], al[j]]; } }
  return best;
}
export function bestPair(state, minV, notRel) {
  let best = null, bv = minV;
  const al = state.colonists.filter((c) => !c.dead && c.map === 'camp' && !c.player);
  for (let i = 0; i < al.length; i++) for (let j = i + 1; j < al.length; j++) { const bd = bondOf(state, al[i], al[j]); if (bd.v >= bv && !(notRel && bd.rel)) { bv = bd.v; best = [al[i], al[j]]; } }
  return best;
}

export function write(state, c, text) {
  c.diary ||= [];
  c.diary.push({ day: dayOf(state), text });
  if (c.diary.length > 14) c.diary.shift();
}
const fn = (c) => c.name.split(' ')[0];

// mood from the people around you
export function bondMood(state, c, add) {
  if (c.map == null) return;
  for (const o of state.colonists) {
    if (o === c || o.dead || o.map !== c.map) continue;
    const bd = bondOf(state, c, o);
    if (bd.rel === 'Together' || bd.rel === 'Siblings' || bd.v >= 65) add(`${fn(o)} is here`, 4);
    else if (bd.v <= -50) add(`Has to look at ${fn(o)}`, -8);
    else if (bd.v <= -15) add(`Tension with ${fn(o)}`, -3);
  }
}

// Death touches everyone by how much they loved the dead. Returns who grieves hardest.
export function grieve(state, dead, how) {
  let deepest = null, dv = 0;
  for (const o of state.colonists) {
    if (o === dead || o.dead) continue;
    const v = bondOf(state, o, dead).v;
    const depth = Math.max(0, v);
    o.thoughts = o.thoughts.filter((t) => t.key !== 'friendDied');
    if (v <= -50) { addThought(o, 'griefOf' + dead.id, -4, 24, `${fn(dead)} is dead. They feel nothing, then guilty`, state); continue; }
    addThought(o, 'griefOf' + dead.id, -Math.round(10 + depth * 0.45), Math.round(36 + depth * 1.2), depth >= 50 ? `Lost ${fn(dead)}` : `${fn(dead)} died`, state);
    if (depth >= 50) { o.grief = { of: dead.id, name: fn(dead), depth, until: state.tick + HOUR * (36 + depth) }; }
    if (depth > dv) { dv = depth; deepest = o; }
    write(state, o, grief(o, dead, depth, how));
  }
  return deepest;
}
function grief(o, d, depth, how) {
  const n = fn(d);
  if (o.cast === 'ines' && d.cast === 'rey') return 'Made two portions again. Rey\'s is still in the pot. Hoy, Rey. Hoy.';
  if (o.cast === 'rey' && d.cast === 'ines') return `Ate would yell at me to eat. So. Ate a bit. For her. Threw it up.`;
  if (o.cast === 'ines' && d.cast === 'pia') return 'Held her till she stopped. She asked if her mum would be there. I said yes, anak, of course. Of course.';
  if (o.cast === 'joel' && d.cast === 'ines') return 'Dug for her. Rey wouldn\'t let me near. Fair. Dug anyway, after.';
  if (depth >= 50) return `${n}'s blanket is still folded where ${d.pro ? d.pro.he : 'they'} left it. Nobody's touched it.`;
  if (depth >= 20) return `${n} today${how ? ', ' + how : ''}. Quiet at dinner. Someone dropped a spoon and we all jumped.`;
  return `${n} died. Don't even know where ${d.pro ? d.pro.he : 'they'} were from.`;
}

// Last words: written for the cast, by who they are and who is left.
export function lastWords(state, d) {
  const alive = (id) => state.colonists.find((c) => c.cast === id && !c.dead);
  const st = state.dec && state.dec.stories;
  if (d.cast === 'ines') {
    if (alive('rey')) return '"Rey. Hoy. Look at me. You eat, okay? You eat—"';
    if (alive('pia')) return '"Don\'t look, anak. Pia. Eyes on me. Good girl."';
    return '"Paolo? Anak, sandali lang. Mama\'s coming, wait—"';
  }
  if (d.cast === 'rey') {
    if (alive('ines')) return '"Ate. Ate, stop, your face. You\'re so ugly when you—" He tries to laugh and it comes out wrong.';
    return '"Ha. Late again. Ate\'s gonna kill me."';
  }
  if (d.cast === 'joel') {
    if (st && st.joel && st.joel.stage === 'told' && alive('ines')) return '"The door. I had my hand on it. Tell her I had my hand on—"';
    return '"Don\'t open it. Whatever they say out there. Don\'t—"';
  }
  if (d.cast === 'pia') return '"Is it bad? It doesn\'t hurt. That\'s bad. That\'s bad, isn\'t it."';
  return randPick(state.rng, ['"Don\'t let me— not like them. Okay? Okay."', '"My bag. There\'s a letter in— no. Doesn\'t matter."', '"Why\'s it warm? It\'s so warm."', '"Is it morning? Feels like morning."']);
}

// hourly: shared hardship slowly ties people together, grief fades, broken hearts break
export function updateBonds(state) {
  if (state.tick % HOUR !== 0) return;
  const al = state.colonists.filter((c) => !c.dead);
  for (const c of al) {
    if (c.grief && state.tick > c.grief.until) { c.grief = null; write(state, c, 'Ate a whole bowl today. Didn\'t notice till it was empty.'); }
    if (c.grief && !c.player && !c.grief.asked && c.mood < 18 && c.grief.depth >= 50 && state.dec) { c.grief.asked = true; state.dec.raised.push({ id: 'breaking', p: { cid: c.id, name: fn(c), of: c.grief.name } }); }
  }
}
export function dawnBonds(state) {
  const al = state.colonists.filter((c) => !c.dead && c.map === 'camp');
  for (let i = 0; i < al.length; i++) for (let j = i + 1; j < al.length; j++) shiftBond(state, al[i], al[j], 3);
}
export function griefMult(c) { return c.grief ? 0.75 : 1; }
