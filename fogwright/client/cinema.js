// Cinematics: staged moments played in the game's own renderer. While a scene runs the simulation
// is paused; the scene draws a "proxy" of the world (real state underneath, with actors moved,
// added or replayed from a recording of the last few seconds), and lays letterbox bars, captions,
// title cards, tint, flashes and shake over it with plain DOM.
//
// A scene is an async function of a director `c`:
//   await c.wait(1); c.bars(true); c.cam(x, y, z, 1.5); await c.say('Joel', 'I turned the key.', 3);
// Skip ends the scene at once (every wait resolves immediately).

export function createCinema({ R, root }) {
  root.innerHTML = `<div class="cbar top"></div><div class="cbar bot"></div><div class="cblack"></div><div class="cflash"></div>
    <div class="ccard"><b></b><span></span></div><div class="ccap"><i></i><span></span></div><button class="cskip">Skip ▸▸</button>`;
  const el = (s) => root.querySelector(s);
  const canvas = document.querySelector('#view');
  let cur = null; // the running scene
  const queue = [];

  function play(fn, base, opts = {}) {
    return new Promise((done) => { queue.push({ fn, base, opts, done }); if (!cur) next(); });
  }
  function next() {
    const job = queue.shift();
    if (!job) { cur = null; root.classList.remove('on'); document.body.classList.remove('cine-on'); canvas.style.filter = ''; canvas.style.transform = ''; return; }
    const c = director(job);
    cur = c;
    root.classList.add('on'); document.body.classList.add('cine-on');
    job.fn(c).catch((e) => console.error(e)).finally(() => { c.cleanup(); job.done(); next(); });
  }
  el('.cskip').addEventListener('click', () => { if (cur) cur.skipNow(); });

  function director(job) {
    let t = 0, skip = false;
    const waits = [];
    const tweens = [];
    const base = job.base;
    const c = {
      base, map: job.opts.map || 'camp', camv: { ...(job.opts.cam || { x: 0, y: 0, z: 30 }) }, over: new Map(), extraC: [], extraZ: [], sel: [],
      replay: null, frames: null,
      get skipping() { return skip; },
      skipNow() { skip = true; for (const w of waits.splice(0)) w.res(); for (const tw of tweens.splice(0)) tw.set(1); },
      wait(sec) { if (skip) return Promise.resolve(); return new Promise((res) => waits.push({ at: t + sec, res })); },
      tween(dur, set) { if (skip || dur <= 0) { set(1); return Promise.resolve(); } return new Promise((res) => tweens.push({ t0: t, dur, set, res })); },
      cam(x, y, z, dur = 0) { const a = { ...c.camv }; return c.tween(dur, (k) => { const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; c.camv.x = a.x + (x - a.x) * e; c.camv.y = a.y + (y - a.y) * e; c.camv.z = a.z + ((z ?? a.z) - a.z) * e; }); },
      bars(on) { root.classList.toggle('bars', !!on); },
      tint(mode) { canvas.style.filter = { none: '', grey: 'grayscale(0.85) contrast(1.1) brightness(0.9)', red: 'sepia(0.6) saturate(2.4) hue-rotate(-30deg) brightness(0.8)', rewind: 'grayscale(1) contrast(1.6) brightness(1.15) invert(0.08)', dream: 'blur(1px) grayscale(0.5) brightness(1.1)' }[mode] ?? ''; },
      black(on, dur = 0.8) { const b = el('.cblack'); b.style.transition = `opacity ${skip ? 0 : dur}s`; b.style.opacity = on ? 1 : 0; return c.wait(dur); },
      flash(color = '#fff', dur = 0.5) { const f = el('.cflash'); f.style.transition = 'none'; f.style.background = color; f.style.opacity = 1; requestAnimationFrame(() => { f.style.transition = `opacity ${dur}s`; f.style.opacity = 0; }); },
      shake(px = 8, dur = 0.4) { const t0 = t; tweens.push({ t0, dur, set: (k) => { canvas.style.transform = k >= 1 ? '' : `translate(${(Math.random() - 0.5) * px * (1 - k)}px, ${(Math.random() - 0.5) * px * (1 - k)}px)`; }, res: () => {} }); },
      async say(who, text, dur = 3) {
        const cap = el('.ccap');
        cap.querySelector('i').textContent = who || '';
        cap.classList.toggle('narr', !who);
        const span = cap.querySelector('span');
        cap.classList.add('show');
        if (skip) { span.textContent = text; return; }
        for (let i = 1; i <= text.length && !skip; i++) { span.textContent = text.slice(0, i); await c.wait(0.028); }
        span.textContent = text;
        await c.wait(dur);
      },
      hush() { el('.ccap').classList.remove('show'); },
      async card(title, sub, dur = 3) { const k = el('.ccard'); k.querySelector('b').textContent = title; k.querySelector('span').textContent = sub || ''; k.classList.add('show'); await c.wait(dur); k.classList.remove('show'); await c.wait(0.6); },
      // actors: override a colonist or zombie, or add a puppet
      actor(id, props) { c.over.set(id, { ...(c.over.get(id) || {}), ...props }); },
      puppet(kind, obj) { (kind === 'zombie' ? c.extraZ : c.extraC).push(obj); return obj; },
      move(id, x, y, dur) { const o = c.over.get(id) || {}; const src = find(id); const a = { x: o.x ?? src.x, y: o.y ?? src.y }; c.actor(id, { mv: 1 }); return c.tween(dur, (k) => { const fx = x - a.x, fy = y - a.y, d = Math.hypot(fx, fy) || 1; c.actor(id, { x: a.x + fx * k, y: a.y + fy * k, fx: fx / d, fy: fy / d, mv: k < 1 ? 1 : 0 }); }); },
      face(id, x, y) { const p = pos(id); const fx = x - p.x, fy = y - p.y, d = Math.hypot(fx, fy) || 1; c.actor(id, { fx: fx / d, fy: fy / d }); },
      strike(id, tx, ty, kind = 'swipe') { const p = pos(id); R.addEvents(null, [{ type: kind, id, map: c.map, x: p.x, y: p.y, tx, ty }, { type: 'hit', map: c.map, x: tx, y: ty }], c.map); },
      bleed(x, y) { R.addEvents(null, [{ type: 'hurt', map: c.map, x, y }], c.map); },
      // play recorded frames (from the replay buffer): rate < 1 is slow motion, reverse rewinds
      playFrames(frames, rate = 0.35, reverse = false) {
        if (!frames || frames.length < 2) return Promise.resolve();
        c.frames = frames;
        const n = frames.length - 1, dur = n / 20 / rate;
        let fired = -1;
        return c.tween(dur, (k) => {
          const f = reverse ? n * (1 - k) : n * k;
          c.replay = f;
          const i = Math.floor(f);
          if (!reverse && i > fired) { for (let j = fired + 1; j <= i; j++) R.addEvents(null, frames[j].ev, c.map); fired = i; }
        });
      },
      endReplay(at) { c.replay = at ?? null; },
      cleanup() { root.classList.remove('bars'); el('.ccap').classList.remove('show'); el('.ccard').classList.remove('show'); el('.cblack').style.opacity = 0; canvas.style.filter = ''; canvas.style.transform = ''; },
      step(dt) {
        t += dt;
        for (let i = tweens.length - 1; i >= 0; i--) { const tw = tweens[i]; const k = Math.min(1, (t - tw.t0) / tw.dur); tw.set(k); if (k >= 1) { tweens.splice(i, 1); tw.res(); } }
        for (let i = waits.length - 1; i >= 0; i--) if (t >= waits[i].at) { waits[i].res(); waits.splice(i, 1); }
      },
      // the world as the scene shows it this frame
      view() {
        let colonists = base.colonists, zombies = base.zombies, prev = null, alpha = 1;
        if (c.frames && c.replay != null) {
          const fr = c.frames, i = Math.max(0, Math.min(fr.length - 1, Math.floor(c.replay))), j = Math.min(fr.length - 1, i + 1), a = c.replay - i;
          const F = fr[i], G = fr[j];
          const mix = (A, B) => { const m = new Map(B.map((e) => [e.id, e])); return A.map((e) => { const b = m.get(e.id); return b ? { ...e, x: e.x + (b.x - e.x) * a, y: e.y + (b.y - e.y) * a, mv: Math.hypot(b.x - e.x, b.y - e.y) > 0.004 ? 1 : 0 } : e; }); };
          const cs = new Map(mix(F.c, G.c).map((e) => [e.id, e]));
          colonists = base.colonists.map((q) => (cs.has(q.id) ? { ...q, ...cs.get(q.id) } : q));
          zombies = mix(F.z, G.z);
          prev = new Map(); alpha = 1;
        }
        colonists = colonists.map((q) => (c.over.has(q.id) ? { ...q, ...c.over.get(q.id) } : q)).concat(c.extraC.map((q) => (c.over.has(q.id) ? { ...q, ...c.over.get(q.id) } : q)));
        zombies = zombies.map((z) => (c.over.has(z.id) ? { ...z, ...c.over.get(z.id) } : z)).concat(c.extraZ.map((z) => (c.over.has(z.id) ? { ...z, ...c.over.get(z.id) } : z)));
        const st = Object.create(base);
        st.colonists = colonists; st.zombies = zombies;
        if (c.tick != null) st.tick = c.tick;
        return { state: st, map: c.map, cam: c.camv, prev, alpha, sel: c.sel };
      },
    };
    const find = (id) => base.colonists.find((q) => q.id === id) || base.zombies.find((q) => q.id === id) || c.extraC.find((q) => q.id === id) || c.extraZ.find((q) => q.id === id) || { x: 0, y: 0 };
    const pos = (id) => { const s = find(id), o = c.over.get(id) || {}; return { x: o.x ?? s.x, y: o.y ?? s.y }; };
    return c;
  }

  return {
    play,
    get active() { return !!cur; },
    frame(dt) { if (!cur) return null; cur.step(dt); return cur.view(); },
  };
}
