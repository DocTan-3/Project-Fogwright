// The scenes: written moments for the big beats. Each is an async function of the director (see
// cinema.js) and a context of who is in it.

import { HOUR, START_HOUR } from '../src/config.js';
import { walkable, nearestWalkable, TREE, FLOOR } from '../src/map.js';
import { addStruct, GROUND } from '../src/gen.js';

const fn = (c) => c.name.split(' ')[0];
export const EPITAPH = {
  joel: ['Joel Hale', '52 · Sergeant. He kept the door shut.'],
  ines: ['Ines Santos', '34 · Nurse. Paolo\'s mother.'],
  rey: ['Rey Santos', '27 · Delivery rider. Little brother.'],
  pia: ['Pia Okafor', '16 · Wanted to be a vet.'],
};

// A cast member's last seconds, slowed down; then their name, and what they said.
export async function deathScene(c, { victim, frames, words }) {
  const last = frames[frames.length - 1].c.find((q) => q.id === victim.id) || victim;
  c.map = last.map || victim.map;
  c.sel = [];
  c.camv = { x: last.x, y: last.y - 0.5, z: c.camv.z };
  c.bars(true);
  c.cam(last.x, last.y - 0.5, Math.max(c.camv.z, 46), 2.5);
  await c.playFrames(frames, 0.32);
  c.flash('rgba(200,30,30,0.85)', 0.9); c.shake(10, 0.5);
  c.tint('grey');
  await c.wait(1.6);
  const ep = EPITAPH[victim.cast] || [victim.name, victim.past ? victim.past.was : ''];
  await c.card(ep[0], ep[1], 3.2);
  if (words) await c.say(null, words.replace(/^"|"$/g, '').replace(/" /, ' '), 2.6);
  c.hush();
  await c.black(true, 1.2);
}

// Your death: the last seconds, then the world rewinds, and you wake.
export async function youDieScene(c, { me, frames }) {
  const last = frames.length ? frames[frames.length - 1].c.find((q) => q.id === me.id) || me : me;
  c.map = last.map || 'camp';
  c.camv = { x: last.x, y: last.y - 0.5, z: c.camv.z };
  c.bars(true);
  c.cam(last.x, last.y - 0.5, Math.max(c.camv.z, 48), 2.2);
  await c.playFrames(frames, 0.3);
  c.flash('rgba(200,30,30,0.9)', 1); c.shake(12, 0.6); c.tint('grey');
  await c.wait(1.2);
  await c.say('You', 'No— wait, wait—', 1.2);
  c.hush();
  c.tint('rewind');
  await c.playFrames(frames, 3.2, true);
  c.flash('#fff', 1.4);
  await c.black(true, 0.4);
}

// Cold open: St. Bram's, three days before day 1. Ines pulls you out.
export async function prologue(c, { pstate, map, ines, you }) {
  // a walkable path from the deepest room to the exit
  const W = map.w, start = [map.exit.tx, map.exit.ty - 1];
  const par = new Map([[start[1] * W + start[0], -1]]), q = [start];
  let far = start;
  while (q.length) { const [x, y] = q.shift(); far = [x, y]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= map.h || par.has(k) || !walkable(map, nx, ny)) continue; par.set(k, y * W + x); q.push([nx, ny]); } }
  // the ward: the room around the container deepest inside the building
  const depth = (k) => { let d = 0; for (let j = k; j !== -1 && j != null; j = par.get(j)) d++; return d; };
  let best = -1;
  for (const n of map.nodes) if (n.kind === 'container') for (const [ddx, ddy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const k = (n.ty + ddy) * W + n.tx + ddx; if (par.has(k)) { const d = depth(k); if (d > best) { best = d; far = [k % W, Math.floor(k / W)]; } } }
  // your bed: the ward bed deepest inside the building
  const wardBeds = (map.wards || []).flatMap((w) => w.beds.map((bd) => ({ bd, w })));
  let mine = null, md = -1;
  // the biggest ward (the most beds anyone can reach), and in it the bed furthest from the exit
  const reach = (e) => par.has(e.bd[1] * W + e.bd[0]);
  const big = (map.wards || []).filter((w) => w.beds.some((bd) => par.has(bd[1] * W + bd[0]))).sort((a2, b2) => b2.beds.length - a2.beds.length)[0];
  for (const e of wardBeds) { if (!reach(e) || (big && e.w !== big)) continue; const d = depth(e.bd[1] * W + e.bd[0]); if (d > md) { md = d; mine = e; } }
  if (mine) far = mine.bd;
  const path = []; for (let k = far[1] * W + far[0]; k !== -1 && k != null; k = par.get(k)) path.push([k % W + 0.5, Math.floor(k / W) + 0.5]);
  const near = (i) => path[Math.min(path.length - 1, i)];
  // dress the set: a car park around the hospital instead of a field
  for (let i = 0; i < map.floor.length; i++) { if (map.floor[i] === GROUND.grass || map.floor[i] === GROUND.dirt) map.floor[i] = GROUND.asphalt; if (map.tiles[i] === TREE) map.tiles[i] = FLOOR; }
  map.nodes = map.nodes.filter((n) => map.floor[n.ty * W + n.tx] === GROUND.tile);
  const [wx, wy] = mine ? [mine.bd[0] + 0.5, mine.bd[1] + 0.5] : near(0);
  // the rest of the ward: every other bed has someone in it
  const others = mine ? wardBeds.filter((e) => e.w === mine.w && e !== mine).map((e) => [e.bd[0] + 0.5, e.bd[1] + 0.5]) : [];
  others.sort((p1, p2) => Math.hypot(p1[0] - wx, p1[1] - wy) - Math.hypot(p2[0] - wx, p2[1] - wy));
  while (others.length < 3) { const q2 = near(3 + others.length * 2); others.push([q2[0] + 0.7, q2[1]]); }
  const [dx, dy] = near(Math.min(path.length - 1, 9));
  c.map = 'prologue'; c.tick = HOUR * 16.5;
  const bare = { weapon: null, body: null, head: null };
  c.actor(you.id, { map: 'prologue', x: wx, y: wy, asleep: true, gear: bare });
  c.actor(ines.id, { map: 'prologue', x: near(2)[0] + 0.6, y: near(2)[1], fx: -1, fy: 0, gear: bare });
  const doc = c.puppet('c', { ...ines, cast: null, id: 990001, name: 'Dr.\u00a0Lim', shirt: '#e8f1f4', skin: '#e0ac69', hair: '#1a1a1a', map: 'prologue', x: dx, y: dy, fx: 0, fy: -1, gear: bare, infected: null, dead: false });
  const SK = ['#c68642', '#f1c27d', '#8d5524', '#e0ac69', '#ffdbac', '#a0522d'];
  const sick = others.map(([x, y], i) => c.puppet('c', { ...ines, cast: null, id: 990200 + i, name: 'Patient', shirt: '#cfe0e8', skin: SK[i % SK.length], hair: i % 3 ? '#2a2a2a' : '#8a8a8a', map: 'prologue', x, y, asleep: true, gear: bare, infected: null, dead: false, nolabel: true }));
  // three of them turn: the far ones first (bed six is the one by the doctor)
  const turners = [Math.min(2, sick.length - 1), Math.min(1, sick.length - 1), 0];
  const pts = turners.map((si, i) => { const sp = sick[si]; return c.puppet('zombie', { id: 990100 + i, kind: 'walker', map: 'gone', x: sp.x, y: sp.y, fx: 0, fy: 1, hp: 100, maxHp: 100, state: 'dormant', dead: false }); });
  const turn = (i) => { c.actor(sick[turners[i]].id, { map: 'gone' }); c.actor(pts[i].id, { map: 'prologue', state: 'hunt' }); };
  c.camv = { x: near(2)[0], y: near(2)[1], z: 40 };
  await c.black(true, 0);
  await c.card("St. Bram's Hospital", 'Ward 4. Night shift.', 3);
  c.bars(true);
  await c.black(false, 1.6);
  await c.say('TV', '...residents along the coast road are advised to stay indoors until the fog bank—', 2.4);
  c.hush(); await c.wait(0.8);
  c.move(ines.id, near(1)[0] + 0.6, near(1)[1], 1.6);
  await c.say('Bed 9', '(coughing)', 1.2);
  await c.say('Ines', 'I hear you, nine. One second.', 1.6);
  await c.move(ines.id, wx + 0.7, wy, 1.2);
  c.face(ines.id, wx, wy);
  await c.say('Ines', 'Okay... thirty-eight point one. Better than this morning, ha?', 2.2);
  await c.say('Ines', 'You don\'t complain. My son complains about everything. Socks. Rice. Everything.', 2.6);
  c.hush(); await c.wait(0.6);
  c.move(ines.id, near(2)[0] + 0.6, near(2)[1], 1.2);
  const six = [pts[2].x + (pts[2].x < wx ? 0.9 : -0.9), pts[2].y + 0.2];
  c.move(doc.id, six[0], six[1], 1.4);
  await c.say('Dr. Lim', 'Santos. Six.', 1.2);
  await c.say('Ines', 'What about six?', 1);
  await c.say('Dr. Lim', 'I can\'t find a pulse, and his eyes are— can you just come and look at his—', 1.4);
  c.hush();
  turn(2);
  c.shake(6, 0.3);
  await c.move(pts[2].id, six[0] - (six[0] - pts[2].x) * 0.45, six[1] - 0.1, 0.5);
  c.strike(pts[2].id, six[0], six[1]); c.bleed(six[0], six[1]);
  c.flash('rgba(200,30,30,0.7)', 0.6); c.shake(10, 0.5);
  c.actor(doc.id, { dead: true });
  await c.say('Ines', 'DOC—', 0.8);
  await c.wait(1.2);
  turn(0); turn(1);
  c.shake(5, 0.4);
  await c.say('Ines', 'No. No no no no—', 1.2);
  c.move(ines.id, wx + 0.6, wy, 0.8); c.cam(wx, wy, 46, 1);
  await c.wait(0.9);
  c.actor(you.id, { asleep: false });
  await c.say('Ines', 'Up. Up, come on. Can you stand?', 1.4);
  await c.say('You', 'What— what\'s wrong with—', 1.2);
  await c.say('Ines', 'Don\'t look at him. Look at me. Give me your hand.', 1.6);
  c.hush();
  const run = async (id, off) => { for (let i = 1; i < Math.min(path.length, 14); i++) await c.move(id, path[i][0] + off, path[i][1], 0.2); };
  run(you.id, 0); run(ines.id, 0.5);
  c.cam(near(8)[0], near(8)[1], 40, 2.6);
  for (const z of pts) c.move(z.id, near(7)[0], near(7)[1], 3.2);
  await c.wait(2.6);
  await c.black(true, 1.4);
  c.bars(false);
  await c.say('Ines', 'St. Ana\'s is twenty minutes. My son is there. We just get to St. Ana\'s, okay?', 2.8);
  await c.say('You', 'I can\'t... my legs...', 1.6);
  await c.say('Ines', 'Then I\'ll carry you. Hoy. Stay awake. What\'s your name?', 2.2);
  await c.say('You', 'I don\'t know.', 1.6);
  await c.say('Ines', 'That\'s okay. That\'s okay. Just keep talking.', 2.2);
  c.hush();
  await c.wait(1.2);
}

// After the cold open, before the first decision: three days later, the people at the fire.
export async function campIntro(c, { state }) {
  const camp = state.maps.camp, f = camp.structs.find((s) => s.kind === 'campfire');
  const fx = f ? f.tx + 0.5 : camp.w / 2, fy = f ? f.ty + 0.5 : camp.h / 2;
  const who = (k) => state.colonists.find((q) => q.cast === k && !q.dead);
  const ines = who('ines'), rey = who('rey'), joel = who('joel'), you = state.colonists.find((q) => q.player);
  c.map = 'camp';
  c.camv = { x: fx, y: fy, z: 30 };
  await c.black(true, 0);
  if (you) c.actor(you.id, { asleep: true });
  await c.card('Three days later', '', 2.6);
  c.bars(true);
  await c.black(false, 1.6);
  if (rey) { c.cam(fx, fy, 44, 1.2); c.move(rey.id, fx + 0.9, fy + 0.5, 1.2); await c.wait(1.2); c.face(rey.id, fx, fy);
    await c.say('Rey', 'Ate, it\'s going out again.', 1.6);
    if (ines) await c.say('Ines', 'So put wood on it. I\'m not your yaya.', 1.8);
    await c.say('Rey', 'It\'s all wet...', 1.2); }
  if (you) { c.cam(you.x, you.y - 0.3, 46, 1.4); await c.wait(1); }
  if (rey && you) { c.face(rey.id, you.x, you.y); await c.say('Rey', 'Oy. Ate. They\'re up.', 1.4); }
  if (ines && you) { c.move(ines.id, you.x + 0.8, you.y + 0.2, 1.4); await c.wait(1.2); c.face(ines.id, you.x, you.y);
    await c.say('Ines', 'Don\'t sit up yet. Your fever only broke last night.', 2);
    await c.say('Ines', 'You talked a lot in your sleep. None of it made sense.', 2.2);
    c.actor(you.id, { asleep: false }); c.face(you.id, ines.x, ines.y); }
  if (rey) { await c.say('Rey', 'I\'m Rey. She carried you, like, a whole kilometre. I offered.', 2.2);
    if (ines) await c.say('Ines', 'You would\'ve dropped them.', 1.4);
    await c.say('Rey', '...Probably.', 1.2); }
  if (joel) { c.cam(joel.x, joel.y - 0.3, 44, 1.4); await c.wait(0.6);
    await c.say('Joel', 'Ask about the band.', 1.4);
    if (ines) await c.say('Ines', 'Joel.', 1);
    await c.say('Joel', 'St. Bram\'s. That\'s where it started. Nobody walks out of there clean.', 2.4);
    if (rey) await c.say('Rey', 'You walked out of a school, sarge. Nobody asks you how.', 2.2);
    c.hush(); await c.wait(1.4);
    if (ines) { c.face(ines.id, joel.x, joel.y); await c.say('Ines', 'St. Ana\'s. You were there. Did you see a boy, about this tall—', 2.2);
      await c.say('Joel', 'I told you. It was dark.', 1.6); }
    c.move(joel.id, joel.x + 3, joel.y - 2, 2.2); c.hush(); await c.wait(1.8); }
  if (ines && you) { c.cam(you.x, you.y - 0.3, 46, 1.4); await c.wait(0.8);
    await c.say('Ines', 'When it\'s light we decide what to do. You get a say. Whatever he thinks.', 2.6); }
  c.hush();
  await c.black(true, 1);
}

// Joel's confession at the fire. gentle: he tells her himself, at dawn.
export async function joelScene(c, { state, joel, ines, rey, gentle }) {
  const f = state.maps.camp.structs.find((s) => s.kind === 'campfire');
  const fx = f.tx + 0.5, fy = f.ty + 0.5;
  c.map = 'camp';
  await c.black(true, 0.6);
  c.actor(joel.id, { map: 'camp', x: fx - 1.3, y: fy + 0.3, fx: 1, fy: 0, asleep: false, travel: null });
  c.actor(ines.id, { map: 'camp', x: fx + 1.3, y: fy + 0.3, fx: -1, fy: 0, asleep: false, travel: null });
  if (rey) c.actor(rey.id, { map: 'camp', x: fx + 0.2, y: fy + 1.8, fx: 0, fy: -1, asleep: false, travel: null });
  c.camv = { x: fx, y: fy + 0.8, z: 46 };
  c.bars(true);
  await c.black(false, 1.2);
  if (gentle) {
    await c.move(joel.id, fx - 0.5, fy + 0.4, 1.4);
    await c.say('Joel', 'Ines. Can we... can I talk to you.', 1.8);
    await c.say('Joel', 'St. Ana\'s. I was running the shelter. Third night they came over the fence.', 2.4);
    await c.say('Joel', 'There were kids still out by the gym doors. One of them had a dinosaur on his shirt.', 2.6);
    c.hush(); await c.wait(1);
    await c.say('Joel', 'I locked it. I\'ve been trying to tell you for three days.', 2.4);
    c.hush(); await c.wait(1.6);
    await c.move(ines.id, fx + 0.4, fy + 0.4, 1.6);
    await c.wait(2.2);
    await c.say('Ines', 'Was he scared?', 1.6);
    await c.say('Joel', '...Yeah.', 1.4);
    c.hush(); await c.wait(2);
  } else {
    await c.say('Joel', 'St. Ana\'s. Third night. They came over the fence. I had forty-one people inside.', 2.4);
    await c.say('Joel', 'There were kids still out by the doors. I could hear them.', 2.2);
    await c.say('Joel', 'One of them kept yelling for his mom.', 1.8);
    c.hush(); await c.wait(1.2);
    await c.say('Joel', 'I locked it.', 1.4);
    c.hush(); await c.wait(1.6);
    c.move(ines.id, fx + 1.8, fy - 0.4, 1);
    await c.say('Ines', 'What was he wearing.', 1.6);
    await c.say('Joel', 'Ines—', 0.9);
    await c.say('Ines', 'What was he WEARING, Joel.', 1.6);
    await c.say('Joel', 'A dinosaur shirt.', 1.6);
    c.hush(); c.shake(4, 0.3);
    await c.wait(0.8);
    c.tint('grey');
    c.move(ines.id, fx + 8, fy - 5, 4);
    await c.wait(1.8);
    if (rey) { c.face(rey.id, fx - 1.3, fy + 0.3); await c.say('Rey', 'You locked the door on kids.', 1.8); await c.say('Rey', 'On my nephew.', 1.6); }
    await c.wait(1);
  }
  c.hush();
  await c.black(true, 1);
}

export async function piaScene(c, { state, pia, ines, stays }) {
  const f = state.maps.camp.structs.find((s) => s.kind === 'campfire');
  const fx = f.tx + 0.5, fy = f.ty + 0.5;
  c.map = 'camp';
  await c.black(true, 0.6);
  c.bars(true);
  if (stays) {
    c.actor(pia.id, { map: 'camp', x: fx + 1.2, y: fy + 0.8, asleep: true, travel: null, dead: false });
    if (ines) c.actor(ines.id, { map: 'camp', x: fx + 0.5, y: fy + 0.9, fx: 1, fy: 0, asleep: false, travel: null });
    c.camv = { x: fx + 0.9, y: fy + 1.2, z: 52 };
    c.tint('grey');
    await c.black(false, 1.4);
    await c.say('Pia', ines ? 'Ines? Can you stay till I fall asleep?' : 'Can someone stay? Just till I fall asleep.', 2.2);
    if (ines) await c.say('Ines', 'Of course, anak. Scoot over.', 1.8);
    await c.say('Pia', 'My mom had this song. I don\'t remember how it goes.', 2.2);
    await c.say(ines ? 'Ines' : 'Rey', 'Hm. Like this?', 1.4);
    await c.say(ines ? 'Ines' : 'Rey', '(humming)', 3);
  } else {
    const ex = state.maps.camp.exit;
    c.actor(pia.id, { map: 'camp', x: fx, y: fy - 2, asleep: false, travel: null, dead: false });
    c.camv = { x: fx, y: fy - 3, z: 40 };
    await c.black(false, 1.2);
    await c.move(pia.id, ex.tx + 0.5, Math.max(2, fy - 9), 3.2);
    c.face(pia.id, fx, fy);
    await c.wait(1.4);
    await c.say('Pia', 'Thanks for the soup.', 1.8);
    c.hush();
    c.tint('grey');
    await c.move(pia.id, ex.tx + 0.5, 1, 2.6);
  }
  c.hush();
  await c.black(true, 1.2);
}

// ---- the main story's big beats ----------------------------------------------------------------
const onMap = (state, m) => state.colonists.filter((q) => !q.dead && q.map === m);
// a line for whoever is speaking, by who they are (any: everyone else, you: the player)
const by = (q, L) => (q.player && L.you !== undefined ? L.you : L[q.cast] !== undefined ? L[q.cast] : L.any);
const who = (q) => (q.player ? 'You' : fn(q));
async function line(c, q, L, dur) { if (!q) return; const t = by(q, L); if (t) await c.say(who(q), t, dur); }
const BARE = { weapon: null, body: null, head: null };

// Varga's tower: she has been dead for weeks, and the page on her desk has your number on it.
export async function towerScene(c, { state }) {
  const m = state.maps.relay; if (!m || !m.vargaAt) return;
  const party = onMap(state, 'relay'), me = party.find((q) => q.player) || party[0], mate = party.find((q) => q !== me);
  if (!me) return;
  const V = m.vargaAt;
  c.map = 'relay';
  await c.black(true, 0.4);
  const tpl = me;
  c.puppet('c', { ...tpl, id: 990301, cast: null, player: false, name: 'Varga', nolabel: true, shirt: '#e8f1f4', skin: '#a9a493', hair: '#9a9a9a', map: 'relay', x: V.x, y: V.y, fx: 0, fy: -1, gear: BARE, infected: null, dead: false, asleep: false, travel: null, order: null });
  c.actor(me.id, { x: V.x - 0.6, y: V.y + 6, fx: 0, fy: -1, asleep: false, travel: null });
  if (mate) c.actor(mate.id, { x: V.x + 0.8, y: V.y + 6.6, fx: 0, fy: -1, asleep: false, travel: null });
  c.camv = { x: V.x, y: V.y + 4.5, z: 40 };
  await c.card('Ridge Road relay tower', '', 2.4);
  c.bars(true);
  await c.black(false, 1.4);
  await c.say('Radio', '...I have medicine. I have answers. Come alone, or come careful...', 2.4);
  c.hush();
  c.move(me.id, V.x - 0.9, V.y + 2, 2.2); if (mate) c.move(mate.id, V.x + 1, V.y + 2.3, 2.4);
  await c.cam(V.x, V.y + 1.2, 50, 2.4);
  if (mate) { c.face(mate.id, V.x, V.y);
    await line(c, mate, { joel: 'Don\'t touch anything.', ines: 'Oh. Oh, no.', rey: 'Ay, grabe. Okay. Okay, that smell—', pia: 'Is she... is she asleep?', any: 'God. The smell.' }, 1.6); }
  await c.say('Radio', '...survivors. I\'m at the relay tower on Ridge Road...', 2);
  if (mate) {
    if (mate.cast === 'joel' || mate.cast === 'ines') { await c.move(mate.id, V.x + 0.7, V.y + 0.7, 1); c.face(mate.id, V.x + 0.6, V.y - 0.3); }
    c.hush(); await c.wait(0.6);
    await line(c, mate, { joel: null, ines: 'Three weeks. Maybe more.', rey: 'She\'s been talking to us. This whole time she was—', pia: 'She sounds so nice on it.', any: 'How long has she been like this?' }, 2);
  }
  c.hush(); await c.wait(1.2);
  await c.move(me.id, V.x - 0.5, V.y + 0.9, 1.2); c.face(me.id, V.x, V.y);
  await c.wait(0.8);
  await c.card('PATIENT 0-2', 'Exposed with E. Brandt. Survived. Discharged in error.', 3.4);
  await c.cam(V.x - 0.3, V.y + 1.2, 54, 0.8);
  if (mate) { c.face(mate.id, V.x - 0.5, V.y + 0.9); await c.say(who(mate), 'What\'s it say?', 1.4); }
  c.hush(); await c.wait(1.2);
  await c.say('You', 'That\'s the number on my band.', 1.8);
  c.hush(); await c.wait(1.2);
  if (mate) {
    if (mate.cast === 'ines') { await c.move(mate.id, V.x - 0.1, V.y + 1.4, 0.8); await c.say('Ines', 'Give me your arm.', 1.2); await c.say('You', 'Ines—', 0.8); await c.say('Ines', 'Give me your arm.', 1.6); }
    else await line(c, mate, { joel: '...Huh.', rey: 'Okay. So that\'s. That\'s fine, right? That\'s probably fine.', pia: 'So you\'re, like. Immune?', any: 'What does that mean?' }, 1.8);
    if (mate.cast === 'joel') { c.hush(); await c.wait(1.4); await c.say('Joel', 'Take the medicine. We\'re going.', 1.6); }
    if (mate.cast === 'pia' || !mate.cast) await c.say('You', 'I don\'t know.', 1.4);
  }
  c.hush(); await c.wait(1);
  await c.say('Radio', '...This is Dr. Ilse Varga. If anyone can hear this...', 2.4);
  c.tint('grey');
  c.hush();
  await c.black(true, 1.4);
}

// The checkpoint: the keycard was easy. What the soldiers left at the sandbags wasn't.
export async function checkpointScene(c, { state, cid }) {
  const m = state.maps.checkpoint; if (!m) return;
  const party = onMap(state, 'checkpoint'), finder = party.find((q) => q.id === cid) || party[0], mate = party.find((q) => q !== finder);
  if (!finder) return;
  const cx = m.exit.tx + 0.5;
  c.map = 'checkpoint';
  await c.black(true, 0.4);
  const SK = ['#c68642', '#f1c27d', '#8d5524', '#e0ac69', '#ffdbac', '#a0522d'], SH = ['#7a4b6b', '#3f6b8a', '#b5843a', '#5b7a4a', '#a33f3f', '#d9d4c7', '#2f4f6f', '#e0a3b4', '#6b6b6b'];
  for (let i = 0; i < 9; i++) {
    const x = cx - 6 + i * 1.45 + ((i * 37) % 5) * 0.12, y = 11.3 + ((i * 53) % 7) * 0.13;
    if (Math.abs(x - cx) < 0.9) continue;
    c.puppet('c', { ...finder, id: 990400 + i, cast: null, player: false, name: '', nolabel: true, shirt: SH[i], skin: SK[i % SK.length], hair: i % 3 ? '#2a2a2a' : '#6a4a2a', map: 'checkpoint', x, y, asleep: true, gear: BARE, infected: null, dead: false, travel: null, order: null });
  }
  c.actor(finder.id, { x: cx - 1.4, y: 17, fx: 0, fy: -1, asleep: false, travel: null });
  if (mate) c.actor(mate.id, { x: cx + 1.6, y: 14.3, fx: 0, fy: -1, asleep: false, travel: null });
  c.camv = { x: cx, y: 16, z: 44 };
  c.bars(true);
  await c.black(false, 1.2);
  await c.say(who(finder), 'Got it. Lab access, Kessel. It was just sitting in his—', 2);
  c.hush(); await c.wait(0.8);
  if (mate) { await c.say(who(finder), 'Hey. You hear me?', 1.4); c.hush(); }
  c.move(finder.id, cx - 0.8, 14.6, 2.2);
  await c.cam(cx + 0.5, 12.6, 42, 2.6);
  await c.wait(1);
  const sp = mate || finder;
  if (sp.cast === 'joel') { await c.say('Joel', 'They had orders. Nobody past the sandbags.', 2); c.hush(); await c.wait(1.4); await c.say('Joel', 'I\'d have done it too.', 1.8); }
  else if (sp.cast === 'ines') { await c.say('Ines', '...thirty-nine. Forty.', 1.8); c.hush(); await c.wait(1.2); await c.say('Ines', 'Forty-one.', 1.6); }
  else if (sp.cast === 'rey') { c.move(sp.id, cx + 2.6, 12.4, 1.4); await c.wait(1.4); await c.say('Rey', 'This one\'s still got her school bag on.', 2); c.hush(); await c.wait(1); await c.say('Rey', 'She\'s like twelve. Why would they—', 1.8); }
  else await line(c, sp, { pia: 'They were just in a line. Like they were waiting for a bus.', you: 'They were just standing in line.', any: 'They were just standing in line.' }, 2.2);
  c.hush(); await c.wait(1.2);
  c.tint('grey');
  await c.black(true, 1.4);
}

// Kessel: the lab doors open, and he is standing in the dark, facing the wall.
export async function zeroScene(c, { state }) {
  const m = state.maps.quarantine, z = state.zombies.find((q) => q.kind === 'zero' && !q.dead && q.map === 'quarantine');
  if (!m || !z) return;
  const party = onMap(state, 'quarantine');
  const sp = party.find((q) => q.cast === 'ines') || party.find((q) => q.cast === 'joel') || party.find((q) => !q.player) || party[0];
  const sp2 = party.find((q) => q !== sp && !q.player) || party.find((q) => q !== sp) || sp;
  c.map = 'quarantine';
  await c.black(true, 0.4);
  c.actor(z.id, { fx: 0, fy: -1 });
  const p0 = sp || { x: z.x, y: z.y + 5 };
  c.camv = { x: p0.x, y: p0.y - 0.5, z: 44 };
  await c.card('Kessel quarantine station', 'Lab 2.', 2.4);
  c.bars(true);
  await c.black(false, 1.2);
  c.shake(3, 0.5);
  await c.wait(1);
  await c.cam(z.x, z.y + 0.6, 54, 3.6);
  await c.wait(0.8);
  await line(c, sp, { ines: 'Brandt, Elias. Forty-four. Admitted the eleventh.', joel: 'That\'s him.', rey: 'He\'s huge. Nobody said he was huge.', pia: 'He\'s just... standing there.', you: 'That\'s him.', any: 'Is that him?' }, 2);
  c.hush(); await c.wait(1.2);
  c.face(z.id, p0.x, p0.y); c.shake(5, 0.3);
  await c.wait(1.4);
  c.move(z.id, z.x, z.y + 0.7, 1.4);
  await line(c, sp2, { joel: 'Back up. Slow.', ines: 'Don\'t run. Nobody run.', rey: 'Okay he\'s looking. He\'s looking at us—', pia: 'Guys.', you: 'Back up. Back up.', any: 'Back up. Back up.' }, 1.4);
  c.flash('rgba(200,30,30,0.5)', 0.5);
  c.hush();
  await c.black(true, 0.8);
}

// Drawing his blood. kit: with a syringe kit, or with a knife and a jar.
export async function bloodScene(c, { state, cid, kit }) {
  const f = state.colonists.find((q) => q.id === cid && !q.dead); if (!f || !f.map) return;
  const party = onMap(state, f.map), mate = party.find((q) => q !== f);
  c.map = f.map;
  await c.black(true, 0.4);
  c.puppet('zombie', { id: 990500, kind: 'zero', map: f.map, x: f.x + 0.75, y: f.y + 0.1, fx: 1, fy: 0, hp: 0, maxHp: 1, state: 'dormant', dead: true });
  c.actor(f.id, { fx: 1, fy: 0, asleep: false, travel: null });
  if (mate) c.actor(mate.id, { x: f.x - 0.5, y: f.y + 0.9, fx: 0.8, fy: -0.6, asleep: false, travel: null });
  c.camv = { x: f.x + 0.35, y: f.y - 0.1, z: 58 };
  c.bars(true);
  await c.black(false, 1.2);
  if (kit) {
    await line(c, mate, { ines: 'Not the arm. Neck. Here, give me your hand. Here.', joel: 'Make it quick.', rey: 'He\'s not gonna move, right? Tell me he\'s not gonna—', pia: 'I\'ve got the light. Go.', any: 'Quick. Quick.' }, 1.8);
    c.hush(); await c.wait(0.6);
    await line(c, f, { ines: 'Okay, Mr. Brandt. Small scratch.', joel: 'Hold still.', rey: 'Sorry. Sorry, sorry, sorry.', pia: 'Ew. Okay. Ew.', you: 'Okay.', any: 'Okay. Okay.' }, 1.6);
    c.hush();
    await c.wait(2.4);
  } else {
    await line(c, mate, { ines: 'You don\'t have a kit. You\'ll cut yourself, wait—', joel: 'No kit. You sure?', rey: 'With a KNIFE? Hoy—', pia: 'Wait, with that?', any: 'With that? You sure?' }, 1.6);
    c.hush();
    c.strike(f.id, f.x + 0.75, f.y + 0.1); c.bleed(f.x + 0.75, f.y + 0.1); c.shake(4, 0.3);
    await c.wait(1);
    await c.say(who(f), 'Jar. Jar, jar, give me the—', 1.4);
    c.hush(); await c.wait(1.6);
  }
  await c.say(who(f), 'Got it.', 1.4);
  if (mate) {
    if (mate.cast === 'joel') { c.face(mate.id, f.x - 4, f.y + 2); await c.wait(0.6); }
    await line(c, mate, { ines: 'Cap it. Inside your shirt, keep it warm.', joel: 'Something\'s moving out there. Let\'s go.', rey: 'Don\'t drop it. Do NOT drop it.', pia: 'We actually did it. Oh my god.', any: 'Let\'s go. Now.' }, 1.8);
  }
  c.hush();
  await c.black(true, 1.2);
}

// The cure: dawn at the fire, and nobody wakes up on day one.
export async function cureScene(c, { state }) {
  const camp = state.maps.camp, fire = camp.structs.find((s) => s.kind === 'campfire');
  const fx = fire ? fire.tx + 0.5 : camp.w / 2, fy = fire ? fire.ty + 0.5 : camp.h / 2;
  const al = state.colonists.filter((q) => !q.dead && q.map === 'camp');
  const cast = (k) => al.find((q) => q.cast === k), me = al.find((q) => q.player);
  const ines = cast('ines'), rey = cast('rey'), joel = cast('joel'), pia = cast('pia');
  const A = START_HOUR + state.tick / HOUR, dawn = Math.ceil((A - 5) / 24) * 24 + 5;
  const t0 = (dawn - START_HOUR) * HOUR;
  c.map = 'camp'; c.tick = t0;
  await c.black(true, 0.6);
  al.forEach((q, i) => { const a = (i / Math.max(1, al.length)) * Math.PI * 2 + 0.3, r = q.player ? 1.2 : 1.6; c.actor(q.id, { x: fx + Math.cos(a) * r, y: fy + Math.sin(a) * r * 0.8, fx: -Math.cos(a), fy: -Math.sin(a), asleep: false, travel: null }); });
  c.camv = { x: fx, y: fy, z: 46 };
  c.bars(true);
  await c.black(false, 1.6);
  if (rey) { await c.say('Rey', 'So do we drink it, or—', 1.4); if (ines) { await c.say('Ines', 'It\'s a needle, Rey.', 1.2); await c.say('Rey', 'I KNOW. I know. Joke.', 1.4); } }
  if (joel) { c.hush(); await c.wait(0.8); await c.say('Joel', 'Who goes first.', 1.6); }
  else if (pia) { c.hush(); await c.wait(0.8); await c.say('Pia', 'Who goes first?', 1.6); }
  c.hush(); await c.wait(1.4);
  if (me) {
    await c.say('You', 'Me.', 1.4);
    const nurse = ines || al.find((q) => !q.player);
    if (nurse) {
      const mp = { x: fx + 1.2 * Math.cos(0.3 + (al.indexOf(me) / Math.max(1, al.length)) * Math.PI * 2), y: fy + 1.2 * 0.8 * Math.sin(0.3 + (al.indexOf(me) / Math.max(1, al.length)) * Math.PI * 2) };
      await c.move(nurse.id, mp.x + 0.6, mp.y + 0.2, 1.4); c.face(nurse.id, mp.x, mp.y);
      c.cam(mp.x + 0.3, mp.y, 56, 1.2);
      await c.say(who(nurse), 'Sleeve up.', 1.2);
      if (nurse === ines) await c.say('Ines', 'Small scratch.', 1.4);
    }
  }
  c.hush(); await c.wait(2);
  c.tween(7, (k) => { c.tick = t0 + k * HOUR * 2.2; });
  c.cam(fx, fy - 2, 30, 7);
  await c.wait(3.4);
  if (rey && ines) { c.face(rey.id, fx, fy - 12); await c.say('Rey', 'Ate. Ate, look.', 1.6); c.face(ines.id, fx, fy - 12); await c.say('Ines', '...I see it.', 1.8); }
  else if (al.find((q) => !q.player)) { const q = al.find((x) => !x.player); c.face(q.id, fx, fy - 12); await c.say(who(q), 'You can see the road.', 2); }
  c.hush();
  await c.wait(2);
  const d = Math.floor((START_HOUR * HOUR + c.tick) / (HOUR * 24)) + 1;
  await c.card(`Day ${d}`, '', 3);
  await c.black(true, 1.6);
}
