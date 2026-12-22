// The few recordings the prototype uses. tools/build.mjs trims SFX_DATA down to SOUND_KEYS.
import { SFX_DATA } from '../art/sfx-data.js';

export const SOUND_KEYS = ['ar_fire', 'ar_reload', 'bug_attack', 'bug_alien1', 'bug_low', 'bug_hurt1', 'bug_hurt2', 'bug_death', 'step_dirt_walk', 'step_grass_run', 'amb_bed1'];
const MAX = { ar_fire: 7, bug_attack: 3, bug_alien1: 2, bug_low: 2, bug_hurt1: 2, bug_hurt2: 2, bug_death: 4, ar_reload: 2 };

export function createSound() {
  let ctx = null, master = null, steps = null, run = null, noise = null;
  const buf = {}, live = {}, lastAt = {};
  const load = async (k) => {
    try {
      const uri = SFX_DATA[k], bin = atob(uri.slice(uri.indexOf(',') + 1)), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      buf[k] = await ctx.decodeAudioData(bytes.buffer);
    } catch { /* stays silent */ }
  };
  const loop = (k, level) => {
    if (!buf[k]) return null;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf[k]; src.loop = true; g.gain.value = level; src.connect(g); g.connect(master); src.start();
    return g;
  };
  function unlock() {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 12; lim.connect(ctx.destination);
        master = ctx.createGain(); master.gain.value = 0.55; master.connect(lim);
        Promise.all(SOUND_KEYS.map(load)).then(() => loop('amb_bed1', 0.1));
      }
      if (ctx.state === 'suspended') ctx.resume();
    } catch { ctx = null; }
  }
  if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, unlock, { passive: true });
  // loudness rises to its peak at `peak` (share of the length) and dies away
  function shape(node, len, loud, peak) {
    const g = ctx.createGain(), t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + len * peak); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    node.connect(g); g.connect(master);
  }
  const sweep = (param, [a, b, c], len) => { const t = ctx.currentTime; param.setValueAtTime(a, t); param.exponentialRampToValueAtTime(b, t + len * 0.5); param.exponentialRampToValueAtTime(c, t + len); };
  function burst(len, type, freq, q, loud, peak) {
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    src.buffer = noise; f.type = type; f.Q.value = q; sweep(f.frequency, freq, len);
    src.connect(f); shape(f, len, loud, peak); src.start(0, Math.random() * 0.4, len);
  }
  function tone(type, freq, len, loud) {
    const o = ctx.createOscillator(); o.type = type; sweep(o.frequency, freq, len);
    shape(o, len, loud, 0.06); o.start(); o.stop(ctx.currentTime + len);
  }
  return {
    pause(p) { if (!ctx) return; if (p) ctx.suspend(); else ctx.resume(); },
    // loud 0..1, pan -1..1
    play(name, loud = 1, pan = 0, rate = 1, gap = 0) {
      if (!ctx || ctx.state !== 'running' || !buf[name] || loud < 0.03) return;
      const t = ctx.currentTime;
      if ((live[name] ?? 0) >= (MAX[name] ?? 3) || (gap && t - (lastAt[name] ?? -9) < gap)) return;
      lastAt[name] = t;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buf[name]; src.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = loud;
      src.connect(g);
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(master); } else g.connect(master);
      live[name] = (live[name] ?? 0) + 1;
      src.onended = () => { live[name]--; };
      src.start();
    },
    // no recordings for melee yet: these are made on the spot. heavy 0 = saber, 1 = hammer
    whoosh(heavy) {
      if (!ctx || ctx.state !== 'running') return;
      const len = heavy ? 0.42 : 0.24, f = heavy ? [160, 620, 200] : [700, 2600, 900];
      burst(len, 'bandpass', f, heavy ? 1.1 : 1.6, heavy ? 0.5 : 0.22, 0.45);
      if (!heavy) tone('sawtooth', [190, 330, 170], len, 0.035);
    },
    thud(heavy, loud) {
      if (!ctx || ctx.state !== 'running') return;
      tone('sine', heavy ? [120, 42, 34] : [210, 90, 70], heavy ? 0.34 : 0.13, (heavy ? 0.75 : 0.3) * loud);
      burst(heavy ? 0.2 : 0.09, 'lowpass', heavy ? [2400, 500, 120] : [5200, 1600, 500], 0.7, (heavy ? 0.5 : 0.28) * loud, 0.04);
    },
    footsteps(moving, sprinting) {
      if (!ctx || ctx.state !== 'running') return;
      steps ||= loop('step_dirt_walk', 0); run ||= loop('step_grass_run', 0);
      steps?.gain.setTargetAtTime(moving && !sprinting ? 0.2 : 0, ctx.currentTime, 0.06);
      run?.gain.setTargetAtTime(moving && sprinting ? 0.2 : 0, ctx.currentTime, 0.06);
    },
  };
}
