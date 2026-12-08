// The Mission Table screen: galaxy -> planet -> chain of missions -> launch. One canvas, drawn in code.
// Screen 1 is the galaxy and its planets, nothing else; tapping a planet opens one column on the right
// (planet, features, chain, difficulty, Launch). Scanning makes a random planet (15 s cooldown).
// Campaign progress lives in its own localStorage key, so the main profile format is untouched.

import {
  GALAXIES, SCAN_COOLDOWN_MS, REWARD_BONUS, canScan, chainProgress, chainStep, emptyCampaign, galaxyOpen, missionOpts,
  planetsIn, recordMission, scanLeftMs, scanPlanet, siteReport,
} from '../src/galaxy.js';
import { DIFFICULTY_NAMES } from '../src/config.js';
import { shipTier } from '../src/progression.js';
import { PLANET_STYLE, drawGalaxy, drawIcon, renderPlanet } from './planetart.js';

const KEY = 'squad-defense-campaign-v1';
const AM = '#e8a21c', DIM = '#8d949a', TX = '#d7d9d6', FONT = '"JetBrains Mono","DejaVu Sans Mono",monospace';
const PLANET_TURN_S = 20; // one planet turn, Doc's call
const GALAXY_TURN_S = 90;

export function loadCampaign(storage = globalThis.localStorage) {
  try { return { ...emptyCampaign(), ...JSON.parse(storage.getItem(KEY) || '{}') }; } catch { return emptyCampaign(); }
}
export function saveCampaign(c, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(c)); } catch { /* storage may be blocked */ }
}

export function createDeploy(root, opts) {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
  root.appendChild(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  let open = false, raf = 0, t0 = 0;
  let campaign = loadCampaign();
  let gIdx = 0, sel = null, difficulty = 2, lastScanAt = -1e9, scanFlash = 0, toast = null;
  let hits = [];
  const cache = { galaxy: null, galaxyKey: '', planets: new Map(), big: null, bigKey: '' };
  let report = null, reportKey = '', reportTimer = 0;

  const profile = () => opts.getProfile();
  const bridge = () => shipTier(profile(), 'bridge');
  const now = () => performance.now();
  function say(msg) { toast = { msg, until: now() + 2600 }; }

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    W = root.clientWidth || 1280; H = root.clientHeight || 720;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cache.galaxyKey = ''; cache.planets.clear(); cache.bigKey = '';
  }

  // ---- selecting ---------------------------------------------------------------------------------
  function curChainIndex() { return sel ? chainProgress(campaign, sel) : 0; }
  function ensureReport() {
    if (!sel) { report = null; return; }
    const idx = curChainIndex();
    const k = `${sel.id}:${idx}:${difficulty}:${bridge()}`;
    if (k === reportKey) return;
    reportKey = k; report = null;
    clearTimeout(reportTimer);
    reportTimer = setTimeout(() => { if (reportKey === k && sel) { try { report = siteReport(sel, idx, difficulty, profile()); } catch (e) { report = { features: [], hidden: 0, error: true }; } } }, 30);
  }
  function select(p) { sel = p; reportKey = ''; cache.bigKey = ''; ensureReport(); }
  function setGalaxy(i) {
    if (!galaxyOpen(campaign, GALAXIES[i].id)) { say('Locked. A High Command order opens it.'); return; }
    gIdx = i; sel = null; cache.galaxyKey = ''; cache.planets.clear(); reportKey = '';
  }
  function scan() {
    const t = now();
    if (!canScan(t, lastScanAt)) return;
    lastScanAt = t; scanFlash = t;
    const g = GALAXIES[gIdx];
    const seed = `${campaign.scanned.length}-${Math.floor(Math.random() * 1e6)}`;
    campaign.scanned.push({ seed, galaxy: g.id });
    if (campaign.scanned.length > 12) campaign.scanned.shift();
    saveCampaign(campaign);
    const p = scanPlanet(seed, g.id);
    setTimeout(() => { select(p); say(`Scan found ${p.name}.`); }, 700);
  }
  function launch() {
    if (!sel) return;
    const idx = curChainIndex();
    const o = missionOpts(sel, idx, difficulty);
    const run = { planet: sel, index: idx, difficulty: o.difficulty, last: idx >= sel.chain.length - 1 };
    close();
    opts.onLaunch(run, o);
  }

  // ---- layout and hit regions ------------------------------------------------------------------------
  const geo = () => {
    const s = Math.min(W, H) / 800;
    const gcx = sel ? W * 0.36 : W * 0.5, gcy = H * 0.52, R = Math.min(W * (sel ? 0.34 : 0.46), H * 0.46);
    return { s, gcx, gcy, R };
  };
  const nodeAt = (p, g) => ({ x: g.gcx + (p.pos[0] - 0.5) * 2 * g.R * 1.1, y: g.gcy + (p.pos[1] - 0.5) * 2 * g.R * 0.85, r: (p.kind === 'campaign' ? 40 : 30) * g.s });
  const panelX = () => W - Math.min(380, W * 0.34) - 24;

  // ---- drawing ---------------------------------------------------------------------------------------
  function galaxyLayer(g, t) {
    const key = `${GALAXIES[gIdx].id}:${Math.round(g.R)}:${sel ? 1 : 0}:${Math.floor(t * 8)}`;
    if (key !== cache.galaxyKey) {
      cache.galaxyKey = key;
      const c = cache.galaxy ?? (cache.galaxy = document.createElement('canvas'));
      c.width = W; c.height = H;
      const gx = c.getContext('2d');
      drawGalaxy(gx, g.gcx, g.gcy, g.R, (t / GALAXY_TURN_S) * Math.PI * 2, GALAXIES[gIdx].id, GALAXIES[gIdx].type);
    }
    ctx.drawImage(cache.galaxy, 0, 0, W, H);
  }
  function planetBitmap(p, n, t) {
    const frame = Math.floor(t * 12), k = `${p.id}:${Math.round(n.r)}`;
    const c = cache.planets.get(k);
    if (c && c.frame === frame) return c.cv;
    const biome = p.biomes[0] ?? 'dust';
    const seedN = [...p.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 40;
    const cvp = renderPlanet(biome, n.r, (t / PLANET_TURN_S) * Math.PI * 2 + seedN, seedN + 1);
    cache.planets.set(k, { frame, cv: cvp });
    return cvp;
  }
  function text(s, x, y, size, col, align = 'left', bold = false) {
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; ctx.fillStyle = col; ctx.textAlign = align; ctx.fillText(s, x, y);
  }
  function button(id, x, y, w, h, label, fill, fg, size = 22) {
    ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); text(label, x + w / 2, y + h / 2 + size * 0.36, size, fg, 'center', true);
    hits.push({ id, x, y, w, h });
  }

  function frame() {
    if (!open) return;
    raf = requestAnimationFrame(frame);
    const t = (now() - t0) / 1000;
    hits = [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#14171a'; ctx.fillRect(0, 0, W, H);
    // stars
    ctx.fillStyle = 'rgba(220,225,230,.45)';
    for (let i = 0; i < 160; i++) { const x = (i * 7919 % 1009) / 1009 * W, y = (i * 104729 % 997) / 997 * H; ctx.fillRect(x, y, 1.3, 1.3); }
    const g = geo();
    galaxyLayer(g, t);
    const gal = GALAXIES[gIdx];
    // title and galaxy dots
    text(gal.name.toUpperCase(), 40, 56, 28, AM, 'left', true);
    GALAXIES.forEach((q, i) => {
      const x = 46 + i * 24, ok = galaxyOpen(campaign, q.id);
      ctx.fillStyle = i === gIdx ? AM : ok ? '#8d949a' : '#3b4148'; ctx.beginPath(); ctx.arc(x, 78, 5.5, 0, 7); ctx.fill();
      hits.push({ id: 'gal', i, x: x - 12, y: 64, w: 24, h: 28 });
    });
    text('‹ Ship', 40, H - 28, 16, DIM); hits.push({ id: 'back', x: 30, y: H - 50, w: 90, h: 34 });
    // planets
    const list = planetsIn(campaign, gal.id);
    // order route between the campaign planets of this galaxy
    const camp = list.filter((p) => p.kind === 'campaign');
    if (camp.length > 1) {
      ctx.setLineDash([10, 8]); ctx.strokeStyle = AM; ctx.lineWidth = 3; ctx.beginPath();
      camp.forEach((p, i) => { const n = nodeAt(p, g); if (i) ctx.lineTo(n.x, n.y); else ctx.moveTo(n.x, n.y); }); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const p of list) {
      const n = nodeAt(p, g), bm = planetBitmap(p, n, t);
      ctx.drawImage(bm, n.x - bm.half, n.y - bm.half);
      ctx.strokeStyle = sel && sel.id === p.id ? AM : 'rgba(232,162,28,.35)'; ctx.lineWidth = sel && sel.id === p.id ? 3 : 2; ctx.setLineDash(sel && sel.id === p.id ? [] : [6, 8]);
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 14 * g.s, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      text(p.name.toUpperCase(), n.x, n.y - n.r - 22 * g.s, 15 * Math.max(0.9, g.s), p.kind === 'campaign' ? AM : TX, 'center', true);
      if (p.kind === 'campaign' && !sel) text(`Order: ${p.orderName}`, n.x, n.y + n.r + 30 * g.s, 13, DIM, 'center');
      hits.push({ id: 'planet', p, x: n.x - n.r - 14, y: n.y - n.r - 14, w: 2 * n.r + 28, h: 2 * n.r + 28 });
    }
    if (!list.length) text('Nothing known here yet. Scan.', g.gcx, g.gcy, 18, DIM, 'center');
    // scan button: a ring that fills over the cooldown
    const sx = W - 70, sy = H - 70, left = scanLeftMs(now(), lastScanAt), ready = left === 0;
    ctx.strokeStyle = '#444c54'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(sx, sy, 38, 0, 7); ctx.stroke();
    ctx.strokeStyle = AM; ctx.beginPath(); ctx.arc(sx, sy, 38, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - left / SCAN_COOLDOWN_MS)); ctx.stroke();
    text('SCAN', sx, sy + 6, 16, ready ? AM : DIM, 'center', true);
    if (!ready) text(`${Math.ceil(left / 1000)}s`, sx, sy + 60, 13, DIM, 'center');
    if (sel) { /* scan stays reachable */ }
    hits.push({ id: 'scan', x: sx - 44, y: sy - 44, w: 88, h: 88 });
    const sf = (now() - scanFlash) / 1100;
    if (sf >= 0 && sf < 1) { ctx.strokeStyle = `rgba(232,162,28,${0.45 * (1 - sf)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, sy, 40 + sf * Math.max(W, H), 0, 7); ctx.stroke(); }
    if (!sel) text(list.length > 1 ? 'Pick a planet' : 'Pick Calder, or scan for more planets', 40, H - 70, 15, DIM);
    // right column
    if (sel) drawColumn(t, g);
    if (toast && now() < toast.until) { ctx.fillStyle = 'rgba(42,47,53,.95)'; const w = 18 + toast.msg.length * 9; ctx.fillRect(W / 2 - w / 2, 22, w, 38); text(toast.msg, W / 2, 47, 15, TX, 'center'); }
  }

  function drawColumn(t, g) {
    const px = panelX(), pw = W - px - 24, cx = px + pw / 2;
    const grad = ctx.createLinearGradient(px - 80, 0, px + 40, 0); grad.addColorStop(0, 'rgba(20,23,26,0)'); grad.addColorStop(1, 'rgba(20,23,26,.94)');
    ctx.fillStyle = grad; ctx.fillRect(px - 80, 0, W - px + 80, H); ctx.fillStyle = 'rgba(20,23,26,.94)'; ctx.fillRect(px + 40, 0, W, H);
    const big = Math.min(110, pw * 0.3, H * 0.15), by = 24 + big + 18;
    const bk = `${sel.id}:${Math.round(big)}:${Math.floor(t * 8)}`;
    if (bk !== cache.bigKey) { cache.bigKey = bk; const seedN = [...sel.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 40; cache.big = renderPlanet(sel.biomes[0] ?? 'dust', big, (t / PLANET_TURN_S) * Math.PI * 2 + seedN, seedN + 1); }
    ctx.drawImage(cache.big, cx - cache.big.half, by - cache.big.half);
    let y = by + big + 40;
    text(sel.name.toUpperCase(), cx, y, 30, AM, 'center', true); y += 24;
    const biomes = (sel.biomes.length ? sel.biomes : []).map((b) => PLANET_STYLE[b].name);
    text(['Dustlands', ...biomes].join(' · '), cx, y, 13, DIM, 'center'); y += 18;
    text(sel.kind === 'campaign' ? `High Command order: ${sel.orderName}` : 'Scanned planet. No campaign.', cx, y, 13, DIM, 'center'); y += 40;
    // features: icons only
    ensureReport();
    if (report && report.features.length) {
      const n = report.features.length, step = Math.min(84, pw / n);
      report.features.forEach((f, i) => {
        const x = cx + (i - (n - 1) / 2) * step;
        drawIcon(ctx, f.icon, x, y, f.confidence === 'confirmed' ? '#7fb069' : '#6aa6d6');
        text(f.name.toLowerCase(), x, y + 34, 11, DIM, 'center');
      });
      if (report.hidden) text(`${report.hidden} more unknown`, cx, y + 54, 11, DIM, 'center');
    } else text(!report ? 'Scanning the site...' : report.note ? 'Hold the base: no map report' : 'No special features', cx, y + 6, 13, DIM, 'center');
    y += 96;
    // chain as a line of icons
    const idx = curChainIndex(), len = sel.chain.length, gap = Math.min(110, (pw - 60) / Math.max(1, len - 1));
    const x0 = cx - gap * (len - 1) / 2;
    ctx.strokeStyle = '#444c54'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + gap * (len - 1), y); ctx.stroke();
    sel.chain.forEach((k, i) => {
      const x = x0 + i * gap, st = chainStep(sel, i), done = i < idx;
      ctx.fillStyle = '#14171a'; ctx.beginPath(); ctx.arc(x, y, 24, 0, 7); ctx.fill();
      ctx.strokeStyle = i === idx ? AM : done ? '#7fb069' : '#59616a'; ctx.lineWidth = i === idx ? 3.5 : 2.5; ctx.beginPath(); ctx.arc(x, y, 24, 0, 7); ctx.stroke();
      drawIcon(ctx, st.icon, x, y, i === idx ? AM : done ? '#7fb069' : '#8d949a');
      text(st.name, x, y + 46, 12, i === idx ? TX : DIM, 'center');
    });
    y += 86;
    // difficulty slider
    const x1 = px + 30, x2 = px + pw - 30;
    ctx.strokeStyle = '#444c54'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
    ctx.strokeStyle = AM; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x1 + (x2 - x1) * (difficulty - 1) / 4, y); ctx.stroke();
    for (let i = 1; i <= 5; i++) { const x = x1 + (x2 - x1) * (i - 1) / 4; ctx.fillStyle = i <= difficulty ? AM : '#444c54'; ctx.beginPath(); ctx.arc(x, y, i === difficulty ? 11 : 5, 0, 7); ctx.fill(); }
    hits.push({ id: 'diff', x: x1 - 14, y: y - 22, w: x2 - x1 + 28, h: 44, x1, x2 });
    text(DIFFICULTY_NAMES[difficulty], x1 + (x2 - x1) * (difficulty - 1) / 4, y + 36, 17, AM, 'center', true);
    text(`+${Math.round(REWARD_BONUS[difficulty - 1] * 100)}% rewards`, cx, y + 58, 12, DIM, 'center');
    y = H - 100;
    const lbl = idx >= len ? 'REPLAY' : len > 1 ? `LAUNCH · ${idx + 1} of ${len}` : 'LAUNCH';
    button('launch', px + 20, y, pw - 40, 54, lbl, AM, '#1b1e22', 22);
  }

  // ---- input ------------------------------------------------------------------------------------------
  let dragDiff = false;
  const pos = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const hitAt = (x, y) => [...hits].reverse().find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
  function setDiffFrom(h, x) { difficulty = Math.max(1, Math.min(5, 1 + Math.round(((x - h.x1) / (h.x2 - h.x1)) * 4))); ensureReport(); }
  cv.addEventListener('pointerdown', (e) => {
    const [x, y] = pos(e), h = hitAt(x, y);
    if (!h) { if (sel) { sel = null; reportKey = ''; } return; }
    if (h.id === 'planet') select(h.p);
    else if (h.id === 'gal') setGalaxy(h.i);
    else if (h.id === 'scan') { if (canScan(now(), lastScanAt)) scan(); else say(`Scanner cooling down: ${Math.ceil(scanLeftMs(now(), lastScanAt) / 1000)}s`); }
    else if (h.id === 'back') close();
    else if (h.id === 'launch') launch();
    else if (h.id === 'diff') { dragDiff = h; cv.setPointerCapture?.(e.pointerId); setDiffFrom(h, x); }
  });
  cv.addEventListener('pointermove', (e) => { if (dragDiff) setDiffFrom(dragDiff, pos(e)[0]); });
  cv.addEventListener('pointerup', () => { dragDiff = false; });
  function onKey(e) {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); if (sel) { sel = null; reportKey = ''; } else close(); }
    else if (e.key === 'Enter' && sel) launch();
    else if (/^[1-5]$/.test(e.key) && sel) { difficulty = Number(e.key); ensureReport(); }
    else if (e.key === 's' || e.key === 'S') { if (canScan(now(), lastScanAt)) scan(); }
  }
  addEventListener('keydown', onKey);
  addEventListener('resize', () => { if (open) resize(); });

  function openScreen() {
    if (open) return;
    open = true; root.classList.remove('hidden'); t0 = now() - 4000; resize();
    difficulty = Number(opts.getDifficulty?.() ?? difficulty) || 2;
    raf = requestAnimationFrame(frame);
  }
  function close() { open = false; cancelAnimationFrame(raf); clearTimeout(reportTimer); root.classList.add('hidden'); opts.onClose?.(); }

  return {
    open: openScreen, close, isOpen: () => open,
    // test hooks and run bookkeeping
    state: () => ({ campaign, gIdx, sel, difficulty, report }),
    select, setGalaxy, scan, setDifficulty: (d) => { difficulty = d; ensureReport(); },
    finish(run, won) {
      const before = GALAXIES.filter((g) => galaxyOpen(campaign, g.id)).map((g) => g.id);
      const r = recordMission(campaign, run.planet, run.index, won); saveCampaign(campaign);
      return { ...r, galaxyOpened: GALAXIES.find((g) => galaxyOpen(campaign, g.id) && !before.includes(g.id)) ?? null };
    },
    reset() { campaign = emptyCampaign(); saveCampaign(campaign); },
  };
}
