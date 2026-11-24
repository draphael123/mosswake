// Frame-rate probe for the preview. In the page console:
//   const { perf } = await import('/tools/perf-probe.js'); await perf('forest')
// For each of a few spots along a level it lets the game's own frame loop run
// and reports: fps = frames presented per second, p95 = the frame gap 95% of
// frames beat (16.7 ms is a perfect 60), slow = frames that took over 20 ms,
// cpu = milliseconds of script time one draw costs, and the draw calls and
// triangles in one frame. The preview tab must be in front and visible.
export async function perf(id, fracs = [0.05, 0.25, 0.45, 0.65, 0.85], secs = 3) {
  const mw = window.mosswake, R = mw.view.renderer;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  if (mw.level.id !== id || mw.state !== 'play') { mw.go(id); await wait(1500); }
  const z = mw.level.zones.main, rows = [];
  for (const k of fracs) {
    const x = z.x0 + (z.x1 - z.x0) * k;
    let y = -1e9;
    for (const g of mw.level.solids) if (g.kind === 'ground' && x >= g.x0 && x <= g.x1 && g.y1 - z.y0 < 36) y = Math.max(y, g.y1);
    for (const q of mw.level.slopes || []) if (x >= q.x0 && x <= q.x1) y = Math.max(y, q.yA + (q.yB - q.yA) * ((x - q.x0) / (q.x1 - q.x0)));
    if (y < -1e8) y = 10;
    mw.debug.freeze = true; mw.warp(x, y + 0.01);
    await wait(700);
    R.info.autoReset = false; R.info.reset(); mw.draw();
    const calls = R.info.render.calls, tris = R.info.render.triangles;
    R.info.autoReset = true;
    const c0 = performance.now(); for (let i = 0; i < 20; i++) mw.draw(); const cpu = (performance.now() - c0) / 20;
    await wait(700);
    const gaps = [];
    let last = performance.now();
    const t1 = last;
    await new Promise((res) => { const f = (t) => { gaps.push(t - last); last = t; if (t - t1 < secs * 1000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    const n = gaps.length, fps = n / ((performance.now() - t1) / 1000);
    gaps.sort((a, b) => a - b);
    rows.push({ x: Math.round(x), fps: +fps.toFixed(1), p95: +gaps[Math.floor(n * 0.95)].toFixed(1), slow: gaps.filter((g) => g > 20).length, cpu: +cpu.toFixed(1), calls, tris });
  }
  mw.debug.freeze = false;
  return rows;
}
