// Plays real battles inside the real page with a simulated player and checks that nothing breaks on the way.
// node tests/browser/campaign.cjs <base url> <mission,mission,...> [shots dir]      needs Playwright
const { chromium } = require('playwright');
(async () => {
  const [base = 'http://localhost:8795/', list = '1,2,3,4,5,6,7,8', dir] = process.argv.slice(2), errors = [];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.stack.slice(0, 400))); p.on('console', (e) => { if (e.type() === 'error') errors.push(e.text().slice(0, 400)); });
  await p.goto(base); await p.waitForFunction(() => document.getElementById('load').hidden, null, { timeout: 60000 });
  for (const n of list.split(',').map(Number)) {
    await p.evaluate((i) => { for (let k = 0; k < i; k++) ashline.store.d.best[ashline.missions[k].id] = { stars: 3, diff: 'normal' }; return ashline.play(i); }, n - 1);
    await p.waitForFunction(() => ashline.battle?.ready, null, { timeout: 60000 });
    const run = (until) => p.evaluate(async ([i, until]) => {
      const { brain } = await import('./tests/bots.js'), B = ashline.battle, S = B.sim, V = B.view; B.ready = false; B.brain ||= brain(S, i, 'expert', 3); B.top ||= { tri: 0, calls: 0, ms: 0, n: 0 };
      const real = V.r.render; let k = 0; V.r.render = () => {}; const t0 = performance.now(), end = until * (S.m.lead + S.m.gap * S.m.waves.length);
      while (!S.over && S.t < end && S.t < 900) { S.step(); const E = S.events.splice(0); for (const e of E) { V.handle(e); B.onEvent(e); } B.brain(E); V.update(.05, 1); if (++k % 10 === 0) B.hud(); if (k % 400 === 0) { V.r.render = real; V.update(0, 1); B.top.tri = Math.max(B.top.tri, V.r.info.render.triangles); B.top.calls = Math.max(B.top.calls, V.r.info.render.calls); V.r.render = () => {}; } }
      B.top.ms += performance.now() - t0; B.top.n += k; V.r.render = real; const f = S.ents.filter((e) => e.side === 1 && !e.def.fly).sort((a, b) => a.x - b.x)[0]; if (f) { V.tx = Math.max(30, f.x - 6); V.tz = f.z + 2; V.clampCam(); }
      V.update(.05, 1); B.hud(); return { t: Math.round(S.t), wave: S.wave, over: S.over && { win: S.over.win, stars: S.over.stars, hq: +S.over.hq.toFixed(2), lost: S.over.lost }, bad: S.ents.filter((e) => !(e.hp > 0) || !isFinite(e.x + e.z) || !isFinite(V.vis.get(e.id)?.y ?? 0)).length, msPerStep: +(B.top.ms / B.top.n).toFixed(2), tri: B.top.tri, calls: B.top.calls };
    }, [n - 1, until]);
    const mid = await run(.72); if (dir) await p.screenshot({ path: `${dir}/play${n}.png`, timeout: 60000 }); const end = await run(9); if (!end.over || mid.bad || end.bad) errors.push(`mission ${n}: ${JSON.stringify(end)}`);
    console.log(`m${n}`, JSON.stringify(end)); if (dir) { await p.waitForSelector('.over:not([hidden])', { timeout: 20000 }); await p.screenshot({ path: `${dir}/end${n}.png`, timeout: 60000 }); }
  }
  await b.close(); if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].slice(0, 8).join('\n')); process.exit(1); } console.log('clean');
})().catch((e) => { console.log('FAILED', e.message.slice(0, 600)); process.exit(1); });
