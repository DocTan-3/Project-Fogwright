const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const b = await chromium.launch();
  /* landscape everywhere: desk = PC window, phone = a large phone sideways, small = a small phone sideways,
     upright = a phone held upright (should ask to turn it) */
  const name = process.argv[2], touch = { isMobile: true, hasTouch: true };
  const ctx = { desk: { viewport: { width: 1280, height: 800 } }, small: { viewport: { width: 640, height: 320 }, ...touch },
    upright: { viewport: { width: 390, height: 844 }, ...touch } }[name] || { viewport: { width: 844, height: 390 }, ...touch };
  const p = await (await b.newContext(ctx)).newPage(), errs = [], seen = {}, t0 = Date.now();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  p.on('pageerror', e => errs.push(e.message));
  await p.clock.install(); await p.goto('file://' + __dirname + '/index.html'); await p.clock.runFor(1500);
  if (name === 'upright') {
    const asked = await p.locator('#rotate').isVisible(); await p.screenshot({ path: `${name}-rotate.png` });
    console.log(name, JSON.stringify({ asksToRotate: asked, errs })); await b.close(); return;
  }
  const shot = async k => { if (!seen[k]) { seen[k] = 1; await p.screenshot({ path: `${name}-${k}.png` }); } };
  const trail = [], notices = [];
  while (Date.now() - t0 < +process.argv[3] && !seen.done) {
    const h = await p.locator('#panel h2').first().innerText().catch(() => '');
    const go = p.locator('#panel .go');
    if (await p.locator('#notice').isVisible()) { await shot('notice'); notices.push(await p.locator('#noticeTitle').innerText()); await p.locator('#noticeOk').click(); await p.clock.runFor(100); continue; }
    if (/^Act 1: /.test(h)) { await shot('map'); await go.click(); }
    else if (/^Choose \d/.test(h)) { await shot('prep'); for (let i = 0; i < 3; i++) await p.locator('.card').nth(i).click(); await go.click(); await p.clock.runFor(300); await p.locator('#speed').evaluate(e => { while (e.textContent !== '2×') e.click(); }); }
    else if (/battle waits/.test(h)) { await p.clock.runFor(500); await p.locator('.card').first().click(); await shot('pick'); await p.locator('.card').first().click(); }
    else if (/ falls$/.test(h) && !/Summoner/.test(h)) { trail.push('won'); await shot('reward'); await go.click(); }
    else if (/Summoner falls/.test(h)) { trail.push('lost'); await shot('lost'); await go.click(); }
    else if (/torn banner|Voices|bridge/.test(h)) { await shot('event'); await p.locator('.choice').first().click(); }
    else if (/complete/.test(h)) { await shot('done'); trail.push('ACT'); }
    else { await p.clock.runFor(4000); if (trail.length >= 1) await shot('battle2'); }
    await p.clock.runFor(200);
  }
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth - innerWidth, sh: document.documentElement.scrollHeight - innerHeight, stage: document.getElementById('stage').offsetHeight, saved: localStorage.getItem('summoner-act1-v1')?.slice(0, 90) }));
  await p.reload(); await p.clock.runFor(500);
  console.log(name, JSON.stringify({ notices, trail, seen: Object.keys(seen), ...m, afterReload: await p.locator('#panel h2').first().innerText(), errs }));
  await b.close();
})();
