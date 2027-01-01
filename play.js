// Play: the years run by themselves. A year is held, then melts into the next one, and the big number on the map counts along.
// Nothing moves until the button is pressed, and any touch on the map, the bar or a key stops it.
(window.EXTRAS ||= []).push(kit => {
  const { $, el, hear, map, CALM, engine: E } = kit, b = $('#play'), clock = $('#clock'), num = clock.querySelector('b'), sub = clock.querySelector('span'), over = map.over, HOLD = 1900, MELT = 1500, LAST = 1500;
  let run = 0, on = false, lock = null, eaten = false, late = '', pre = null;
  const NOW = new Date().getFullYear(), year = s => s.kind === 'today' ? NOW : s.year, find = k => E.stops.findIndex(s => s.key === k), ease = k => k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
  const put = (n, t) => { if (num.textContent !== String(n)) num.textContent = n; if (sub.textContent !== t) sub.textContent = t; };
  const draw = () => {
    if (pre) return put(pre[0], late ? 'Getting the map…' : pre[1]); const p = E.pos, i = Math.floor(p + 1e-6), f = p - i, a = E.stops[i], c = E.stops[i + 1]; if (!a) return; const s = f > .5 && c ? c : a, w = E.words(s);
    const n = f > .001 && c ? Math.round(year(a) + (year(c) - year(a)) * f) : a.kind === 'today' ? 'Today' : a.name || a.year; put(n, late || w[1]);
  };
  const wait = (ms, my) => new Promise(r => setTimeout(() => r(my === run), ms));
  // until a year is whole on this screen. A slow one gets time, one that won't come is passed over
  const whole = async (key, my) => {
    let tried = false; for (const t0 = performance.now(); my === run;) {
      const i = find(key); if (i < 0) return false; const h = E.health(i), t = performance.now() - t0; if (h && !h.coming && (!h.busy || t > 2500)) { late = ''; draw(); return !h.bare; }
      if (t > 4500 && !tried) { tried = true; E.ping(); } if (t > 1500 && E.silent(i)) { late = ''; draw(); return false; } // its server says nothing, though the line is fine
      if (t > 14000) { late = ''; draw(); return !!h && !h.bare && h.coming < 3; } if (t > 900 && !late) { late = `Getting ${E.stops[i].kind === 'today' ? 'today' : E.stops[i].name || E.stops[i].year}…`; draw(); } await wait(120, my);
    } return false;
  };
  const melt = (key, my) => new Promise(done => {
    const from = E.pos, t0 = performance.now(), ms = MELT + kit.frames.reduce((m, g) => Math.max(m, g.more?.(E.stops[Math.round(from)], E.stops[find(key)]) || 0), 0);
    const step = t => { if (my !== run) return done(false); const i = find(key); if (i < 1) return done(false); const k = Math.min(1, Math.max(0, (t - t0) / ms)); E.slide(i - 1 + ease(k)); draw(); if (k < 1) requestAnimationFrame(step); else done(true); }; requestAnimationFrame(step);
  });
  // the shores and beaches that were surveyed before the oldest map here was made: they run first, over that map
  const first = () => { const Y = CALM ? [] : over?.early() || []; pre = Y.length ? [Y[0], 'shore survey'] : null; if (pre) over.hold(Y[0], Y[0], 0); return Y; };
  const early = async my => {
    const Y = first(), s = E.stops[0]; if (!pre) return my === run; draw(); await whole(s.key, my); if (!await wait(HOLD * .8, my)) return false; Y.push(over.year(s));
    for (let i = 0; i < Y.length - 1; i++) { const ms = Math.max(900, Math.min(2300, (Y[i + 1] - Y[i]) * 55)); if (!await new Promise(done => { const t0 = performance.now(), step = t => { if (my !== run) return done(false); const k = Math.min(1, Math.max(0, (t - t0) / ms)); over.hold(Y[i], Y[i + 1], k); pre[0] = Math.round(Y[i] + (Y[i + 1] - Y[i]) * k); draw(); if (k < 1) requestAnimationFrame(step); else done(true); }; requestAnimationFrame(step); })) return false; }
    pre = null; over.hold(); draw(); return true;
  };
  const go = async my => {
    if (Math.round(E.pos) === 0 && !await early(my)) return;
    while (my === run) {
      const i = Math.round(E.pos), s = E.stops[i]; if (!s) return stop(); if (E.stops[i + 1]) E.ask(i + 1); await whole(s.key, my); draw(); if (my !== run) return;
      if (!await wait(E.stops[i + 1] ? HOLD : LAST, my)) return; let j = find(s.key) + 1; if (j < 1) j = Math.round(E.pos) + 1; if (!E.stops[j]) return stop(true);
      // the next one that comes
      let k = E.stops[j].key, ok = await whole(k, my); while (!ok && my === run) { j = find(k) + 1; if (j < 1 || !E.stops[j]) return stop(true); k = E.stops[j].key; E.ask(j); ok = await whole(k, my); } if (my !== run) return;
      if (!CALM && Math.abs(find(k) - E.pos) < 1.01) { E.freeze(true); const all = await melt(k, my); E.freeze(false); if (!all) { if (my !== run) return; continue; } } E.slide(find(k)); E.glide(find(k)); draw(); hear(E.words(E.stops[find(k)]).slice(0, 2).join(' ').trim() + '.');
    }
  };
  const face = () => { b.querySelector('path').setAttribute('d', on ? 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z' : 'M7 4.5v15l12.5-7.5z'); b.querySelector('span').textContent = on ? 'Pause' : 'Play'; b.setAttribute('aria-label', on ? 'Pause' : 'Play through the years'); document.body.classList.toggle('playing', on); clock.hidden = !on; };
  const play = async () => {
    if (E.stops.length < 2) return; on = true; const my = ++run; kit.hush(); late = ''; const again = Math.round(E.pos) >= E.stops.length - 1; if (again) E.glide(0); if (again || !Math.round(E.pos)) first(); face(); draw(); hear(`Playing the years, from ${pre ? pre[0] : E.words(E.stops[again ? 0 : Math.round(E.pos)]).slice(0, 2).join(' ').trim()} to today.`);
    try { lock = await navigator.wakeLock?.request('screen'); if (my !== run) lock?.release(); } catch { lock = null; } if (my === run) go(my);
  };
  const stop = (end = false) => { if (!on) return; on = false; run++; E.freeze(false); late = ''; pre = null; over?.hold(); try { lock?.release(); } catch {} lock = null; face(); if (E.pos % 1) E.glide(Math.round(E.pos)); hear(end ? 'That was the newest one.' : 'Paused.'); kit.fit(); };
  b.onclick = () => on ? stop() : play();
  // any touch elsewhere stops it. A tap on the map only stops it: it drops no pin
  const stage = $('.stage'); stage.addEventListener('pointerdown', () => { eaten = on; if (on) stop(); }, true); stage.addEventListener('click', e => { if (eaten) { eaten = false; e.stopPropagation(); e.preventDefault(); } }, true); stage.addEventListener('wheel', () => stop(), { capture: true, passive: true });
  $('.panel').addEventListener('pointerdown', e => { if (!b.contains(e.target)) stop(); }, true); document.addEventListener('keydown', e => { if (on && !/^(Tab|Shift|Control|Alt|Meta)$/.test(e.key) && !(b === document.activeElement && /^( |Enter)$/.test(e.key))) { stop(); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } } }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }); addEventListener('hashchange', () => stop());
  const seen = () => { b.hidden = E.stops.length < 2; }; kit.watch.push(seen); seen();
  return { play, stop, get on() { return on; } };
});
