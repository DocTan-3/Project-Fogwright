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
    if (await p.locator('#notice').isVisible()) { await shot('notice'); notices.push(await p.locator('#noticeTitle').innerText()); await p.locator('#noticeOk').click(); await p.clock.runFor(100); continue; }
    const onPage = await p.locator('#screen').isVisible(), h = onPage ? await p.locator('#screen h2').first().innerText() : '';
    const go = p.locator('#screen .go'), goBtn = p.locator('#go');
    const handN = await p.locator('#hand .card').count(), goText = await goBtn.isVisible() ? await goBtn.innerText() : '';
    const goTxt = onPage && await go.count() ? await go.first().innerText() : '';
    if (onPage && /^(Next|Continue)$/.test(goTxt) && !/ falls$/.test(h)) { await shot('story-' + trail.length); await go.click(); await p.clock.runFor(100); }
    else if (onPage && /^(Prepare|Begin the drill)/.test(goTxt)) { await shot('map-' + trail.length); await go.click(); await p.clock.runFor(600); }
    else if (onPage && / falls$/.test(h) && !/Summoner/.test(h)) { trail.push('won'); await shot('reward'); await p.locator('#screen .choice').first().click(); }
    else if (onPage && /Choose what he remembers/.test(h)) { await shot('skill'); await p.locator('#screen .choice').first().click(); }
    else if (onPage && /blessings/.test(h)) { await shot('blessings'); await go.click(); }
    else if (onPage && /Summoner falls/.test(h)) { trail.push('lost'); await shot('lost'); await go.click(); }
    else if (onPage && await p.locator('#screen .choice').count()) { await shot('event'); await p.locator('#screen .choice').first().click(); }
    else if (onPage && /Begin a new run/.test(goTxt)) { await shot('done'); trail.push('ACT'); seen.done = 1; }
    else if (handN && /^Choose|Start battle/.test(goText)) { await shot('prep-' + trail.length); for (let i = 0; i < 5 && !/Start battle/.test(await goBtn.innerText()); i++) await p.locator('#hand .card').nth(i).click(); await shot('prep3'); await goBtn.click(); await p.clock.runFor(300); await p.locator('#speed').evaluate(e => { while (e.textContent !== '2×') e.click(); }); }
    else if (handN && /Pick a card/.test(goText)) { await p.clock.runFor(500); await p.locator('#hand .card').first().click(); await shot('pick-' + trail.length); await p.locator('#hand .card').first().click(); }
    else { await p.clock.runFor(4000); await shot(trail.length ? 'battle2' : 'battle'); }
    await p.clock.runFor(200);
  }
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth - innerWidth, sh: document.documentElement.scrollHeight - innerHeight,  saved: localStorage.getItem('summoner-run-v3')?.slice(0, 90) }));
  await p.reload(); await p.clock.runFor(500);
  console.log(name, JSON.stringify({ notices, trail, seen: Object.keys(seen), ...m, afterReload: await p.locator('#screen h2').first().innerText().catch(() => '(no page)'), errs }));
  await b.close();
})();
