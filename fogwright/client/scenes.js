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
  await c.say(null, 'No. Not like this. Not again.', 1.6);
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
  await c.card("St. Bram's Hospital", 'Three days before. The night shift.', 3.4);
  c.bars(true);
  await c.black(false, 1.8);
  await c.say(null, 'The television in the corner has been on the same channel for two days. A weather map. A grey smear rolling in off the coast. The anchor keeps calling it a fog bank.', 3.4);
  await c.say(null, 'Ward 4. Eleven patients with the same fever. Glassy eyes, black gums, a cough that sounds wet. Nobody knows what it is yet. Nobody has slept.', 3.4);
  await c.say(null, 'You are in bed two, by the window. They brought you in this morning with no wallet, no phone, and no name. Just a fever, like everyone else.', 3.2);
  c.move(ines.id, near(1)[0] + 0.6, near(1)[1], 1.6);
  await c.wait(1);
  await c.say('Ines', 'Shh. You\'re okay. Your fever is coming down, see? You\'re one of the lucky ones.', 2.6);
  await c.say('Ines', 'I have a son about your age. Well. Younger. He thinks nurses just give people candy.', 2.6);
  c.move(ines.id, near(2)[0] + 0.6, near(2)[1], 1.2);
  await c.say(null, 'Down the hall, a phone rings and rings, and nobody picks it up.', 2.6);
  const six = [pts[2].x + (pts[2].x < wx ? 0.9 : -0.9), pts[2].y + 0.2];
  c.move(doc.id, six[0], six[1], 1.6);
  await c.say('Dr. Lim', 'Santos. Bed six stopped breathing ten minutes ago. Help me get him to the—', 1.6);
  c.hush();
  turn(2);
  c.shake(6, 0.3);
  await c.move(pts[2].id, six[0] - (six[0] - pts[2].x) * 0.45, six[1] - 0.1, 0.5);
  c.strike(pts[2].id, six[0], six[1]); c.bleed(six[0], six[1]);
  c.flash('rgba(200,30,30,0.7)', 0.6); c.shake(10, 0.5);
  c.actor(doc.id, { dead: true });
  await c.wait(1.4);
  await c.say(null, 'Bed six did not stop breathing. Bed six stopped being a person.', 2.8);
  await c.say(null, 'Then bed nine sits up. Then bed eleven.', 2.2);
  turn(0); turn(1);
  c.shake(5, 0.4);
  c.move(ines.id, wx + 0.6, wy, 0.8); c.cam(wx, wy, 46, 1);
  await c.wait(1.1);
  c.actor(you.id, { asleep: false });
  await c.say('Ines', 'Hey. HEY. Can you walk? Get up. Get up!', 1.8);
  await c.say('You', 'What... what is happening? Who are you?', 1.6);
  await c.say('Ines', 'I\'m your nurse. It doesn\'t matter. Hold my hand and RUN.', 1.6);
  c.hush();
  const run = async (id, off) => { for (let i = 1; i < Math.min(path.length, 14); i++) await c.move(id, path[i][0] + off, path[i][1], 0.2); };
  run(you.id, 0); run(ines.id, 0.5);
  c.cam(near(8)[0], near(8)[1], 40, 2.6);
  for (const z of pts) c.move(z.id, near(7)[0], near(7)[1], 3.2);
  await c.wait(2.6);
  await c.black(true, 1.4);
  c.bars(false);
  await c.say(null, 'The stairwell. The car park. The Fog outside, so thick the streetlights are just smudges. Ines does not let go of your hand once.', 3.6);
  await c.say(null, 'She is not running away from the hospital. She is running toward somewhere. A school called St. Ana\'s, where her son was sent when the schools closed.', 3.6);
  await c.say(null, 'You never get there. Your fever comes back on the road, and the world goes dark.', 3);
  c.hush();
  await c.wait(0.8);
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
  await c.card('Three days later', 'A clearing off the coast road.', 3);
  c.bars(true);
  await c.black(false, 1.6);
  await c.say(null, 'You wake by a dying fire. Your head is full of fever and smoke. You still cannot remember your own name, only the hospital, and the hand pulling you through the dark.', 3.6);
  if (ines) { c.cam(ines.x, ines.y - 0.3, 46, 1.6); await c.wait(1);
    await c.say(null, 'Ines Santos. The nurse. She carried you here, the last mile on her back. She has not found her son.', 3);
    await c.say('Ines', 'You\'re awake. Good. Don\'t try to stand yet. Your fever broke last night.', 2.6); }
  if (rey) { c.cam(rey.x, rey.y - 0.3, 46, 1.6); await c.wait(1);
    await c.say(null, 'Rey Santos. Her little brother. He found you both on the road with his delivery bike and a bag of stolen pharmacy food.', 3.2);
    await c.say('Rey', 'Welcome to the best hotel on the coast road. Breakfast is beans. Lunch is also beans.', 2.6); }
  if (joel) { c.cam(joel.x, joel.y - 0.3, 46, 1.6); await c.wait(1);
    await c.say(null, 'Joel Hale. A police sergeant, once. He was already here when they came. He has not let go of his baton since.', 3.2);
    await c.say('Joel', 'Hospital band. St. Bram\'s. That\'s where it started, you know. If you start coughing, I won\'t wait to find out.', 3);
    if (ines) await c.say('Ines', 'Joel. Enough.', 1.6); }
  if (you) c.cam(you.x, you.y - 0.3, 40, 1.6);
  await c.wait(1);
  await c.say(null, 'The Fog pulled back at dawn. It comes back every night, and the dead come with it. Four people, one fire, and no plan.', 3.4);
  await c.say(null, 'You can\'t give orders here. You are the stranger. But they will ask what you think, and what you say will matter.', 3.4);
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
    await c.say(null, 'Dawn. Joel asked her to walk with him. He did not make you do it.', 2.2);
    await c.say('Joel', 'St. Ana\'s school. I ran the shelter. Third night, they came through the fence.', 2.2);
    await c.say('Joel', 'There were kids outside the gym door. One of them had a dinosaur on his shirt.', 2.4);
    await c.say('Joel', 'I turned the key, Ines. I\'ve been trying to say it for three days.', 2.4);
    c.hush(); await c.wait(1.2);
    await c.move(ines.id, fx + 0.6, fy + 0.3, 1.4);
    await c.say(null, 'Ines does not say anything. She does not leave, either.', 2.6);
  } else {
    await c.say('Joel', 'St. Ana\'s. Third night. They came through the fence. I had forty-one people in that gym.', 2.4);
    await c.say('Joel', 'There were kids still outside. Six, maybe seven. They were banging on the door.', 2.4);
    await c.say('Joel', 'One of them kept calling for his mother. I turned the key.', 2.2);
    c.hush(); await c.wait(1.4);
    c.move(ines.id, fx + 1.8, fy - 0.4, 1);
    await c.say('Ines', 'What was he wearing.', 1.8);
    await c.say('Joel', 'A dinosaur. On his shirt.', 1.8);
    c.hush(); c.shake(4, 0.3);
    await c.wait(0.6);
    c.tint('grey');
    c.move(ines.id, fx + 8, fy - 5, 4);
    await c.say(null, 'Ines walks out past the light. She does not come back to the fire that night.', 2.6);
    if (rey) { c.face(rey.id, fx - 1.3, fy + 0.3); await c.say('Rey', 'You should have let them in. You should have let them ALL in.', 2.4); }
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
    await c.say('Pia', ines ? 'Ines? Will you stay until I fall asleep?' : 'Will somebody stay until I fall asleep?', 2.2);
    if (ines) await c.say('Ines', 'I\'m right here, anak. I\'m not going anywhere.', 2.2);
    await c.say('Pia', 'My mom used to hum when I couldn\'t sleep.', 2.2);
    await c.say(null, ines ? 'Ines hums. She doesn\'t know the song. It doesn\'t matter.' : 'Nobody knows her mother\'s song. Someone hums anyway.', 3);
  } else {
    const ex = state.maps.camp.exit;
    c.actor(pia.id, { map: 'camp', x: fx, y: fy - 2, asleep: false, travel: null, dead: false });
    c.camv = { x: fx, y: fy - 3, z: 40 };
    await c.black(false, 1.2);
    await c.move(pia.id, ex.tx + 0.5, Math.max(2, fy - 9), 3.2);
    c.face(pia.id, fx, fy);
    await c.say(null, 'She looks back once.', 1.6);
    await c.say('Pia', 'Thank you for the soup.', 2);
    c.hush();
    c.tint('grey');
    await c.move(pia.id, ex.tx + 0.5, 1, 2.6);
  }
  c.hush();
  await c.black(true, 1.2);
}
