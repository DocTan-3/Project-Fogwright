// The scenes: written moments for the big beats. Each is an async function of the director (see
// cinema.js) and a context of who is in it.

import { HOUR } from '../src/config.js';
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
