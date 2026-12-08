// Weapon sounds. Doc supplied eight recordings (audio/weapons/): fire sounds for AR, SMG, shotgun, pistol and
// revolver, the pistol reload finish, and the shotgun per-shell reload and finish. Everything keys off sim events
// ('shot' and 'reloaded'), so a guest hears exactly what the host's simulation says happened.
// Types with no recording stay silent, except the Lancer battle rifle, which reuses the AR sound (deeper, slower).
import { ENEMIES, RULES, TICK_RATE, WEAPONS } from '../src/config.js';
import { SFX_DATA } from '../art/sfx-data.js';

// weapon id -> [sound, gain, playback rate] by type; null = silent
function fireSound(kind) {
  const w = WEAPONS[kind];
  if (!w) return null;
  switch (w.type) {
    case 'ar': return ['ar_fire', 0.6, 1];
    case 'lmg': return ['lmg_fire', 0.55, 1];
    case 'marksman': return kind === 'battle_rifle' ? ['ar_fire', 0.9, 0.88] : ['sniper_fire', 0.9, kind === 'sniper' ? 1 : 1.1]; // the Lancer has no recording of its own: AR, lower
    case 'smg': return ['smg_fire', 0.6, 1];
    case 'shotgun': return ['shotgun_fire', 0.55, 1];
    case 'pistol':
      if (kind === 'magnum') return ['revolver_fire', 0.85, 1];
      if (kind === 'syringe') return ['pistol_fire', 0.3, 1.25]; // a quiet dart gun
      return ['pistol_fire', 0.8, kind === 'machine_pistol' ? 1.15 : 1];
    default: return null; // spray, explosive, support, melee: no recording yet
  }
}
function reloadSound(kind, done) {
  const w = WEAPONS[kind];
  if (!w) return null;
  if (w.type === 'shotgun') return done ? ['shotgun_reload_done', 0.7, 1] : ['shotgun_reload_round', 0.7, 1];
  if (w.type === 'pistol' && kind !== 'magnum' && kind !== 'syringe' && done) return ['pistol_reload_done', 0.7, 1];
  return null;
}

// Bug voices. Five recordings from Doc, names told nothing, so they were matched by length and brightness:
// short sharp = attack ("alien 1" is a second attack voice), two short soft ones = hurt, the loudest long one = death, the long steady
// one = idle. "low alien" is the deep voice for heavy bugs and bosses (attack and idle).
// Bigger bugs play the same recordings lower and slower.
const BUG_PITCH = { swarm: 1.12, melee: 1, ranged: 0.95, heavy: 0.8, boss: 0.62, structure: 0.7 };
const bugRate = (type) => BUG_PITCH[ENEMIES[type]?.role] ?? 1;

// Whole-reload recordings (Doc: the unnamed files), played when a reload starts. Matched by length: the quickest to the SMG,
// the longest to the LMG belt box, the heavy 1 s one to launchers, the several-click one to the revolver.
function reloadStart(kind) {
  const w = WEAPONS[kind];
  if (!w) return null;
  switch (w.type) {
    case 'ar': return ['ar_reload', 0.65, 1];
    case 'smg': return ['smg_reload', 0.65, 1];
    case 'lmg': return ['lmg_reload', 0.7, 1];
    case 'marksman': return ['marksman_reload', 0.65, kind === 'sniper' ? 0.9 : 1];
    case 'pistol': return kind === 'magnum' ? ['revolver_reload', 0.65, 1] : null; // other pistols play the finish click instead
    case 'explosive': case 'support': return w.disposable ? null : ['launcher_reload', 0.7, kind === 'railgun' ? 0.85 : 1];
    default: return null;
  }
}

// Mixer: every sound belongs to a category with its own gain (the knobs for tuning the balance), all feeding one master
// through a limiter, so many fast guns at once cannot clip. Gunfire is the quietest of the main groups (Doc: too loud).
// Explosions have no recordings yet; the category is here so they land at a sensible level when they do.
export const CATEGORY_GAIN = { guns: 0.3, reloads: 0.6, bugs: 0.8, explosions: 0.8, steps: 0.16, voice: 0.5, ambience: 0.12 };
const MAX_VOICES = { guns: 8, reloads: 6, bugs: 8, explosions: 4, steps: 4, voice: 2, ambience: 8 };
const categoryOf = (name) => (name.startsWith('amb_') ? 'ambience' : name.startsWith('say_') ? 'voice' : name.startsWith('step_') ? 'steps' : name.startsWith('bug_') ? 'bugs' : name.includes('reload') ? 'reloads' : name.includes('boom') ? 'explosions' : 'guns');
const VOLUME_KEY = 'squad-defense-volume';

export function createSfx() {
  let ctx = null, master = null, loading = null, active = 0;
  const buffers = {};
  let volume = 0.6;
  const cats = {}; const live = { guns: 0, reloads: 0, bugs: 0, explosions: 0, steps: 0, voice: 0, ambience: 0 };
  const userGuns = { v: 1, amb: 1, voice: 1 }; // the pause menu's Gunfire slider scales the guns category
  try { const s = JSON.parse(globalThis.localStorage?.getItem(VOLUME_KEY) || 'null'); if (s) { volume = s.master ?? volume; userGuns.v = s.guns ?? 1; userGuns.amb = s.ambience ?? 1; userGuns.voice = s.voices ?? 1; } } catch { /* no storage */ }
  const dataToBuffer = async (uri) => {
    const bin = atob(uri.slice(uri.indexOf(',') + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return ctx.decodeAudioData(bytes.buffer);
  };
  function ensure() {
    if (ctx || typeof AudioContext === 'undefined') return;
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = volume;
    const limiter = ctx.createDynamicsCompressor(); // acts as a limiter: low threshold, hard ratio, fast attack
    limiter.threshold.value = -14; limiter.knee.value = 6; limiter.ratio.value = 14; limiter.attack.value = 0.003; limiter.release.value = 0.12;
    master.connect(limiter); limiter.connect(ctx.destination);
    for (const k of Object.keys(CATEGORY_GAIN)) { cats[k] = ctx.createGain(); cats[k].gain.value = CATEGORY_GAIN[k] * (k === 'guns' ? userGuns.v : k === 'ambience' ? userGuns.amb : k === 'voice' ? userGuns.voice : 1); cats[k].connect(master); }
    // gunfire, bugs and steps decode at once; the voice lines decode one by one afterwards, so the first seconds of a mission
    // are not spent decoding (a callout is never needed in the first moments)
    const load = async ([k, uri]) => { try { buffers[k] = await dataToBuffer(uri); } catch { /* a bad file just stays silent */ } };
    const entries = Object.entries(SFX_DATA), voice = entries.filter(([k]) => k.startsWith('say_'));
    loading = Promise.all(entries.filter(([k]) => !k.startsWith('say_')).map(load));
    loading.then(async () => { for (const e of voice) { await load(e); await new Promise((r) => setTimeout(r, 40)); } });
  }
  // browsers only start audio after a click or key; unlock on the first one
  function unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); }
  if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, unlock, { passive: true });

  function play(spec, loud) {
    if (!spec || !ctx || ctx.state !== 'running' || loud < 0.03) return;
    const cat = categoryOf(spec[0]);
    if (live[cat] >= MAX_VOICES[cat]) return;
    const buf = buffers[spec[0]]; if (!buf) return;
    const src = ctx.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = spec[2] * (0.96 + Math.random() * 0.08); // a little variation so automatic fire does not phase
    const g = ctx.createGain(); g.gain.value = spec[1] * loud;
    src.connect(g); g.connect(cats[cat]);
    active++; live[cat]++; src.onended = () => { active--; live[cat]--; };
    src.start();
  }
  // incoming-shell whistle: synthesized (no recording yet), a falling band-passed tone over the shell's flight
  function whistle(e, me) {
    if (!ctx || ctx.state !== 'running' || !ok('whistle', 400)) return;
    const loud = me ? Math.max(0.15, 1 - Math.hypot(e.x - me.x, e.y - me.y) / 40) ** 1.5 : 0.6;
    const dur = Math.max(0.3, (e.lead || 12) / TICK_RATE), t0 = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(2300, t0); o.frequency.exponentialRampToValueAtTime(650, t0 + dur);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(2300, t0); f.frequency.exponentialRampToValueAtTime(650, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35 * loud, t0 + dur * 0.8); g.gain.linearRampToValueAtTime(0, t0 + dur);
    o.connect(f); f.connect(g); g.connect(cats.explosions); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  // ---- drop pod landing: synthesized (no recordings yet) ----
  let noiseBuf = null;
  const noiseSrc = (dur) => {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(ctx.currentTime); s.stop(ctx.currentTime + dur + 0.05); return s;
  };
  const podLoud = (e, me) => (me ? Math.max(0.12, 1 - Math.hypot(e.x - me.x, e.y - me.y) / 38) ** 1.4 : 0.6);
  function podSound(e, me) {
    if (!ctx || ctx.state !== 'running') return;
    const loud = e.id === me?.id ? 1 : podLoud(e, me), t0 = ctx.currentTime, out = cats.explosions;
    const env = (g, peak, a, dur) => { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a); g.gain.exponentialRampToValueAtTime(0.0002, t0 + dur); };
    if (e.type === 'pod_fall') { // roaring descent: band-passed noise rising in pitch and level
      const dur = Math.max(0.5, e.ticks / TICK_RATE), n = noiseSrc(dur), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(260, t0); f.frequency.exponentialRampToValueAtTime(1500, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.5 * loud, t0 + dur * 0.92); g.gain.linearRampToValueAtTime(0, t0 + dur);
      n.connect(f); f.connect(g); g.connect(out);
    } else if (e.type === 'pod_land') { // thump: falling sine plus a short burst of low-passed noise
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(95, t0); o.frequency.exponentialRampToValueAtTime(34, t0 + 0.4);
      env(g, 0.9 * loud, 0.01, 0.55); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 0.6);
      const n = noiseSrc(0.5), f = ctx.createBiquadFilter(), g2 = ctx.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t0); f.frequency.exponentialRampToValueAtTime(220, t0 + 0.45);
      env(g2, 0.7 * loud, 0.008, 0.5); n.connect(f); f.connect(g2); g2.connect(out);
    } else if (e.type === 'pod_open') { // pressure hiss, then the hatch clank
      const n = noiseSrc(0.9), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'highpass'; f.frequency.value = 3200;
      env(g, 0.28 * loud, 0.05, 0.85); n.connect(f); f.connect(g); g.connect(out);
      for (const [dt, fr] of [[0.05, 420], [0.17, 310]]) { // two hard metallic knocks
        const o = ctx.createOscillator(), og = ctx.createGain(), bp = ctx.createBiquadFilter(); o.type = 'square'; o.frequency.value = fr; bp.type = 'bandpass'; bp.frequency.value = fr * 2.1; bp.Q.value = 4;
        og.gain.setValueAtTime(0.0001, t0 + dt); og.gain.exponentialRampToValueAtTime(0.35 * loud, t0 + dt + 0.005); og.gain.exponentialRampToValueAtTime(0.0002, t0 + dt + 0.16);
        o.connect(bp); bp.connect(og); og.connect(out); o.start(t0 + dt); o.stop(t0 + dt + 0.2);
      }
    }
  }
  // how loud a sound at (x, y) is for the listener
  const loudness = (me, who, range) => {
    if (!me || !who || who === me) return 1;
    const d = Math.hypot(who.x - me.x, who.y - me.y);
    return d >= range ? 0 : Math.max(0.1, 1 - d / range) ** 1.5;
  };
  function save() { try { globalThis.localStorage?.setItem(VOLUME_KEY, JSON.stringify({ master: volume, guns: userGuns.v, ambience: userGuns.amb, voices: userGuns.voice, voiceFreq: freq })); } catch { /* ignore */ } }
  // ---- footsteps and bug skitter: looping recordings whose level follows who is moving ----
  // Ground: the mission map is all dirt, so steps are dirt_walk, and sprinting uses grass_run (the only run loop) a little
  // slower. grass_walk is saved for when grass ground exists. The ship hub is metal deck and has no steps.
  const loops = new Map();
  const lastPos = new Map();
  let lastAmbient = 0;
  function loopVoice(key, name, cat) {
    let v = loops.get(key);
    if (v) return v;
    const buf = buffers[name]; if (!buf) return null;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(cats[cat]);
    src.start(0, Math.random() * buf.duration);
    v = { src, g }; loops.set(key, v);
    return v;
  }
  const setLoop = (v, level, rate) => {
    if (!v) return;
    v.g.gain.setTargetAtTime(level, ctx.currentTime, 0.06);
    if (rate) v.src.playbackRate.value = rate;
  };
  function movement(state, me) {
    const walk = RULES.playerSpeed / TICK_RATE;
    const speedFor = (key, o) => {
      const r = lastPos.get(key);
      if (r) { const px = r.x, py = r.y, pt = r.tick; r.x = o.x; r.y = o.y; r.tick = state.tick; if (state.tick <= pt || state.tick - pt > 20) return 0; return Math.hypot(o.x - px, o.y - py) / (state.tick - pt); }
      lastPos.set(key, { x: o.x, y: o.y, tick: state.tick });
      if (!r || state.tick <= r.tick || state.tick - r.tick > 20) return 0;
      return Math.hypot(o.x - r.x, o.y - r.y) / (state.tick - r.tick);
    };
    for (const p of state.players) {
      const sp = p.alive ? speedFor('p' + p.id, p) : 0;
      const wk = loopVoice('pw' + p.id, 'step_dirt_walk', 'steps'), rn = loopVoice('pr' + p.id, 'step_grass_run', 'steps');
      let level = 0, run = false;
      if (sp > walk * 0.3 && !p.manning && !(p.boostUntil > state.tick)) {
        run = sp > walk * 1.25;
        const foot = p.mods?.footstep ?? 8; // armor weight: light 4, medium 8, heavy 14 tiles
        const weight = 0.4 + 0.6 * (foot / 14);
        const reach = Math.max(6, foot * (run ? 1.5 : 1.2)); // how far a step carries
        level = p === me ? weight : Math.max(0, 1 - Math.hypot(p.x - me.x, p.y - me.y) / reach) ** 1.5 * weight;
      }
      setLoop(wk, run ? 0 : level, 1); setLoop(rn, run ? level : 0, 0.9);
    }
    // bugs: the three nearest moving ones get a quiet skitter, so a swarm is not a wall of noise.
    // Only bugs inside the hearing range are looked at (and tracked), so the cost does not grow with the size of the swarm.
    const moving = [];
    for (const e of state.enemies) {
      if (e.dead) continue;
      const dx = e.x - me.x, dy = e.y - me.y, d2 = dx * dx + dy * dy;
      if (d2 >= 22 * 22) { if (lastPos.size && lastPos.has(e.id)) lastPos.delete(e.id); continue; } // out of range: forget it
      const sp = speedFor(e.id, e);
      const d = Math.sqrt(d2);
      if (sp > 0.03 && d < 18 && ['swarm', 'melee'].includes(ENEMIES[e.type]?.role)) moving.push([d, e]);
    }
    if (lastPos.size > 600) for (const [k, r] of lastPos) if (state.tick - r.tick > 40) lastPos.delete(k); // dead or long gone
    moving.sort((x, y) => x[0] - y[0]);
    for (let i = 0; i < 3; i++) {
      const v = loopVoice('skit' + i, 'bug_skitter', 'bugs');
      const m = moving[i];
      setLoop(v, m ? 0.22 * Math.max(0.1, 1 - m[0] / 18) ** 1.5 : 0, m ? bugRate(m[1].type) * (0.95 + 0.05 * i) : null);
    }
  }
  // the ship deck is metal: its own walking loop (Doc's "walking on metal"), run a little faster
  function hubSteps(walking, running) {
    if (!ctx || ctx.state !== 'running') return;
    lastAmbient = typeof performance !== 'undefined' ? performance.now() : Date.now();
    setLoop(loopVoice('hub', 'step_metal_walk', 'steps'), walking ? 0.8 : 0, running ? 1.25 : 1);
  }
  // ---- Teammate voice callouts ----
  // Two voices (female / male), one per teammate by slot: odd ids speak with the female voice, even ids the male one.
  // ONE shared queue for everybody so nobody talks over anybody: at most 2 lines waiting, urgent lines (medic,
  // extraction) jump ahead, and a line that is no longer true by the time it would play (a reload that is over) is dropped.
  // Frequency (pause menu): normal / rare (default) / off. Rare cuts routine chatter (reloads, grenades) completely and
  // spaces everything else out; off keeps every teammate silent. Medic and extraction stay prompt in normal and rare.
  const FREQ = {
    normal: { global: 8, scale: 1, routine: true }, rare: { global: 14, scale: 2, routine: false }, off: null,
  };
  const LINES = {
    reloading: { gap: 45, ttl: 3, prio: 0, routine: true }, grenade_out: { gap: 30, ttl: 3, prio: 0, routine: true }, medic: { gap: 25, ttl: 8, prio: 1 },
    bugs_incoming: { gap: 60, ttl: 6, prio: 0, fight: true }, contact_left: { gap: 40, ttl: 3, prio: 0, fight: true }, contact_right: { gap: 40, ttl: 3, prio: 0, fight: true },
    extraction_ready: { gap: 60, ttl: 10, prio: 1 }, need_ammo: { gap: 90, ttl: 8, prio: 0 },
  };
  // Idle chatter (Doc approved all ten, 2026-12-07): a teammate speaks when it has been quiet for a while.
  const IDLE_LINES = ['all_clear', 'dont_like_quiet', 'eyes_open', 'hold_the_line', 'keep_moving', 'nothing_on_radar', 'quiet_out_here', 'stay_close', 'stay_sharp', 'watch_corners'];
  for (const n of IDLE_LINES) LINES[`idle_${n}`] = { gap: 240, ttl: 4, prio: 0, idle: true };
  let lastIdle = 0;
  const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const said = new Map(); // `${player}:${line}` -> time
  const lastByPlayer = new Map();
  const queue = [], voiceLog = [];
  let freq = 'rare';
  try { const f = JSON.parse(globalThis.localStorage?.getItem(VOLUME_KEY) || 'null')?.voiceFreq; if (f in FREQ) freq = f; } catch { /* no storage */ }
  let lastLine = -1e9, fightId = 0, fightSaid = new Set(), fightQuietSince = null;
  let speaking = false, speakerId = 0, cur = { state: null, me: null }, bigNow = false, extractSaid = false, lastTick = 0;
  function say(line, p, valid = null) {
    if (!ctx || ctx.state !== 'running' || !p || !cur.me || p === cur.me) return; // your own character stays quiet; teammates call things out
    const f = FREQ[freq], def = LINES[line], t = nowMs();
    if (!f) return; // voices off
    if (def.idle && t - lastIdle < 45000) return; // idle chatter at most every 45 s
    if (def.routine && !f.routine) return; // routine lines (reloads, grenades) only at normal
    if (def.prio === 0 && t - lastLine < f.global * 1000) return; // one line in any window; whatever comes first wins
    if (def.fight) { if (fightSaid.has(line === 'bugs_incoming' ? 'big' : 'contact')) return; } // once per fight
    if (t - (said.get(p.id + ':' + line) ?? -1e9) < def.gap * f.scale * 1000) return;
    if (t - (lastByPlayer.get(p.id) ?? -1e9) < 30000 * (f.scale > 1 ? 1 : 0.5) && def.prio === 0) return; // each teammate speaks rarely
    if (loudness(cur.me, p, 32) < 0.04 && line !== 'extraction_ready') return; // too far to be heard
    said.set(p.id + ':' + line, t); lastByPlayer.set(p.id, t); lastLine = t; if (def.idle) lastIdle = t;
    if (def.fight) fightSaid.add(line === 'bugs_incoming' ? 'big' : 'contact');
    const entry = { name: `say_${p.id % 2 ? 'f' : 'm'}_${line}`, p, prio: def.prio, until: t + def.ttl * 1000, valid };
    if (def.prio > 0) { // urgent: ahead of every waiting normal line; a full queue drops its last
      const at = queue.findIndex((q) => q.prio < def.prio);
      queue.splice(at < 0 ? queue.length : at, 0, entry);
    } else queue.push(entry);
    while (queue.length > 2) queue.pop();
    pump();
  }
  function pump() {
    if (speaking) return;
    while (queue.length) {
      const q = queue.shift();
      if (nowMs() > q.until || (q.valid && !q.valid(cur.state))) continue; // stale
      const buf = buffers[q.name]; if (!buf) continue;
      const loud = loudness(cur.me, q.p, 32);
      speaking = true; speakerId = q.p.id; voiceLog.push(q.name); if (voiceLog.length > 20) voiceLog.shift();
      play(['say_radio_beep_1', 0.35, 1], 1); // radio click as the line opens
      const src = ctx.createBufferSource(); src.buffer = buf;
      const g = ctx.createGain(); g.gain.value = 0.85 * Math.max(0.5, loud); // teammates stay clearly audible; the limiter on the master keeps peaks in check
      src.connect(g); g.connect(cats.voice);
      src.onended = () => { speaking = false; speakerId = 0; play(['say_radio_beep_2', 0.25, 1], 1); pump(); };
      src.start();
      return;
    }
  }
  const rightOf = (p) => ({ x: -p.fy, y: p.fx });
  function voiceScan(state, me) {
    if (state.tick < lastTick) { extractSaid = false; said.clear(); queue.length = 0; lastLine = -1e9; fightSaid.clear(); fightQuietSince = null; } // a new mission
    lastTick = state.tick;
    cur = { state, me };
    if (!ok('voicescan', 500)) return;
    const mates = state.players.filter((p) => p !== me && p.alive);
    // a fight ends after 15 s with no bug within 20 tiles of anyone; the next contact gets a line again
    const anyNear = state.enemies.some((e) => !e.dead && state.players.some((p) => p.alive && (p.x - e.x) ** 2 + (p.y - e.y) ** 2 < 400));
    if (anyNear) fightQuietSince = null; else if (fightQuietSince === null) fightQuietSince = nowMs(); else if (nowMs() - fightQuietSince > 15000) fightSaid.clear();
    const downedFirst = state.players.filter((p) => p !== me);
    for (const p of mates) {
      if (p.hp < p.maxHp * 0.35) say('medic', p);
      const g = p.guns?.[0], w = g && WEAPONS[g.id];
      if (w && !w.infinite && g.mag + g.reserve < (w.mag + w.reserve) * 0.25) say('need_ammo', p);
      let best = null, bd = 14 * 14;
      for (const e of state.enemies) { if (e.dead) continue; const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2; if (d < bd) { bd = d; best = e; } }
      if (best) { const r = rightOf(p); say((best.x - p.x) * r.x + (best.y - p.y) * r.y >= 0 ? 'contact_right' : 'contact_left', p); }
    }
    // a big group coming: eight or more bugs within 25 tiles of anyone on the squad
    const near = state.enemies.filter((e) => !e.dead && state.players.some((p) => p.alive && (p.x - e.x) ** 2 + (p.y - e.y) ** 2 < 625)).length;
    if (near >= 8 && !bigNow && mates.length) say('bugs_incoming', mates[Math.floor(Math.random() * mates.length)]);
    bigNow = near >= 8;
    // the way out is open: the build phase ended with the landing zone live, or every objective is done
    const ready = state.phase === 'extract' || (state.op && state.op.objectives.length && state.op.objectives.every((o) => o.done));
    if (ready && !extractSaid && mates.length) { extractSaid = true; say('extraction_ready', mates[0]); }
    // quiet for 20 s with no bug near anyone: one teammate says an idle line
    if (fightQuietSince !== null && nowMs() - fightQuietSince > 20000 && mates.length && !speaking) say(`idle_${IDLE_LINES[Math.floor(Math.random() * IDLE_LINES.length)]}`, mates[Math.floor(Math.random() * mates.length)]);
    void downedFirst;
  }
  // ---- Ambience: six background beds and two skitter layers, all looping with random offsets ----
  // Beds (9 s, low and soft; Doc: layer and overlap them): up to 3 play at once, each fading in and out slowly, each
  // living 20 to 45 s before a different one takes over, so the background never repeats the same way twice. The
  // skitter layers (4 s, bright) fade in as bugs get close and out when they leave. Everything sits on the quiet
  // Ambience category, and the layer levels are shared out so their sum can never exceed one bed's worth x 1.
  const BEDS = ['amb_bed1', 'amb_bed2', 'amb_bed3', 'amb_bed4', 'amb_bed5', 'amb_bed6'];
  const amb = { beds: new Map(), skit: [null, null], skitLevel: 0 };
  const fade = (v, level, tau) => v.g.gain.setTargetAtTime(level, ctx.currentTime, tau);
  function ambVoice(name) {
    const buf = buffers[name]; if (!buf) return null;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    src.playbackRate.value = 0.97 + Math.random() * 0.06;
    const g = ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(cats.ambience);
    src.start(0, Math.random() * buf.duration);
    return { src, g };
  }
  function ambience(state, me) {
    const t = nowMs();
    const near = state.enemies.reduce((n, e) => n + (!e.dead && Math.hypot(e.x - me.x, e.y - me.y) < 24 ? 1 : 0), 0);
    amb.skitLevel = Math.min(1, near / 12); // a handful of bugs nearby is quiet, a swarm is the full layer
    // beds: retire the ones that have lived their time, start a new random one when fewer than 3 play
    for (const [name, b] of amb.beds) {
      if (t > b.until && !b.fading) { b.fading = true; fade(b.v, 0, 1.6); b.until = t + 9000; }
      else if (b.fading && t > b.until) { try { b.v.src.stop(); } catch { /* already stopped */ } amb.beds.delete(name); }
    }
    const live = [...amb.beds.values()].filter((b) => !b.fading).length;
    if (live < 3 && ok('bed', 7000)) {
      const free = BEDS.filter((n) => !amb.beds.has(n));
      const name = free[Math.floor(Math.random() * free.length)];
      const v = name && ambVoice(name);
      if (v) { amb.beds.set(name, { v, until: t + 20000 + Math.random() * 25000, fading: false }); fade(v, 0, 1.6); }
    }
    // shared level: three beds at one third each, ducked a little while the skitter layer is up, so the sum stays capped
    const bedLevel = (1 / 3) * (1 - 0.35 * amb.skitLevel);
    for (const b of amb.beds.values()) if (!b.fading) fade(b.v, bedLevel, 1.6);
    for (let i = 0; i < 2; i++) {
      if (!amb.skit[i]) amb.skit[i] = ambVoice('amb_skitter' + (i + 1));
      if (amb.skit[i]) fade(amb.skit[i], amb.skitLevel * 0.45, amb.skitLevel > 0.05 ? 1.2 : 2.5); // 0.45 each: two layers at most 0.9 together
    }
  }
  // if the game stops calling (paused, over, left), every loop fades out
  if (typeof setInterval !== 'undefined') setInterval(() => {
    if (!ctx || !loops.size) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastAmbient > 400) {
      for (const v of loops.values()) setLoop(v, 0);
      for (const b of amb.beds.values()) fade(b.v, 0, 0.3);
      for (const v of amb.skit) if (v) fade(v, 0, 0.3);
    }
  }, 250)?.unref?.(); // unref: in node (tests) the timer must not keep the process alive
  // bugs make a lot of events at once; one voice per kind every so often is plenty
  const gate = {};
  const ok = (kind, ms) => { const t = typeof performance !== 'undefined' ? performance.now() : Date.now(); if (gate[kind] && t - gate[kind] < ms) return false; gate[kind] = t; return true; };
  const bugLoud = (me, e) => (me ? (Math.hypot(e.x - me.x, e.y - me.y) >= 32 ? 0 : Math.max(0.1, 1 - Math.hypot(e.x - me.x, e.y - me.y) / 32) ** 1.4) : 0.5);
  return {
    hubSteps,
    stats: () => ({ playing: active, live: { ...live }, loops: loops.size, buffers: Object.keys(buffers).length, bufferMB: +(Object.values(buffers).reduce((a, b) => a + b.length * b.numberOfChannels * 4, 0) / 1048576).toFixed(1), tracked: lastPos.size }),
    // call now and then with the live state: nearby bugs chatter a little even when nothing is happening
    ambient(state, me) {
      if (!ctx || !me || ctx.state !== 'running') return;
      cur = { state, me };
      lastAmbient = typeof performance !== 'undefined' ? performance.now() : Date.now();
      movement(state, me);
      voiceScan(state, me);
      ambience(state, me);
      if (!ok('idle', 2600)) return;
      const near = state.enemies.filter((e) => !e.dead && Math.hypot(e.x - me.x, e.y - me.y) < 22);
      if (!near.length) return;
      const e = near[Math.floor(Math.random() * near.length)];
      const big = ['heavy', 'boss'].includes(ENEMIES[e.type]?.role);
      play(big ? ['bug_low', 0.4, 0.9] : ['bug_idle', 0.35, bugRate(e.type)], bugLoud(me, e));
    },
    // call once per sim event; `players` is state.players, `me` the local player
    onEvent(e, players, me) {
      if (!ctx) return;
      cur.me = me;
      if (e.type === 'shell_fall') { whistle(e, me); return; }
      if (e.type === 'pod_fall' || e.type === 'pod_land' || e.type === 'pod_open') { podSound(e, me); return; }
      if (e.type === 'item_used') { say('grenade_out', players.find((p) => p.id === e.id)); return; }
      if (e.type === 'player_down') { say('medic', players.find((p) => p.id === e.id), (st) => !st.players.find((p) => p.id === e.id)?.alive); return; } // dropped if they were revived already
      if (e.type === 'bug_attack') { if (ok('atk', 90)) { const big = ['heavy', 'boss'].includes(ENEMIES[e.bug]?.role); play(big ? ['bug_low', 0.6, 1] : [Math.random() < 0.4 ? 'bug_alien1' : 'bug_attack', 0.55, bugRate(e.bug)], bugLoud(me, e)); } return; }
      if (e.type === 'hit') { if (ok('hurt', 110)) play([Math.random() < 0.5 ? 'bug_hurt1' : 'bug_hurt2', 0.4, bugRate(e.bug)], bugLoud(me, e)); return; }
      if (e.type === 'kill') { if (ok('death', 70)) play(['bug_death', 0.65, bugRate(e.bug)], bugLoud(me, e)); return; }
      if (e.type === 'shot') {
        const who = players.find((p) => p.id === e.id);
        play(fireSound(e.kind), loudness(me, who, 45));
      } else if (e.type === 'reload_start') {
        const who = players.find((p) => p.id === e.id);
        say('reloading', who, (st) => st.players.find((p) => p.id === e.id)?.guns?.some((g) => g && g.reloadLeft > 0)); // dropped if the reload is already over
        play(reloadStart(e.kind), loudness(me, who, 14));
      } else if (e.type === 'reloaded') {
        const who = players.find((p) => p.id === e.id);
        play(reloadSound(e.kind, e.done), loudness(me, who, 14));
      }
    },
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master) master.gain.value = volume; save(); },
    get volume() { return volume; },
    setGunVolume(v) { userGuns.v = Math.max(0, Math.min(1, v)); if (cats.guns) cats.guns.gain.value = CATEGORY_GAIN.guns * userGuns.v; save(); },
    get gunVolume() { return userGuns.v; },
    setAmbienceVolume(v) { userGuns.amb = Math.max(0, Math.min(1, v)); if (cats.ambience) cats.ambience.gain.value = CATEGORY_GAIN.ambience * userGuns.amb; save(); },
    get ambienceVolume() { return userGuns.amb; },
    setVoiceVolume(v) { userGuns.voice = Math.max(0, Math.min(1, v)); if (cats.voice) cats.voice.gain.value = CATEGORY_GAIN.voice * userGuns.voice; save(); },
    get voiceVolume() { return userGuns.voice; },
    setVoiceFreq(f) { if (f in FREQ) { freq = f; if (!FREQ[f]) queue.length = 0; save(); } },
    get voiceFreq() { return freq; },
    ready: () => loading,
    get loaded() { return Object.keys(buffers).length; },
    get playing() { return active; },
    get voiceLog() { return voiceLog.slice(); },
    get voiceQueue() { return queue.length; },
    get speaker() { return speakerId; }, // player id whose line is playing now (0 = nobody): the HUD lights that teammate
  };
}
