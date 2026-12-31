// Used to be water: ground that is land today and was open water on an old map or survey. As the years go by, the land grows out from the old shore.
// water/index.json: { areas: [[id, south, west, north, east], ...], cells: { id: [...] } }, a cell = a 200th of a degree with made land in it
// water/ID.json: y = the years there is a shore for, last = today. r = pieces: [last seen as water, first seen as land, nearest and farthest meters from the old shore, rings]. s = the old shores. l = spots for their years.
// All lengths are web map meters from the corner o, rings and lines as steps from point to point.
(window.EXTRAS ||= []).push(kit => {
  const { $, map, file, hear, tell, notes, fit } = kit, sw = $('#water'), over = map.over, END = over.END; let IX = null, on = false, here = [], shown = [], sheet = null, job = 0, told = 0;
  try { on = localStorage.getItem('water') === '1'; told = +localStorage.getItem('water-told') || 0; } catch {}
  const got = new Map(), load = id => { if (!got.has(id)) { const p = file(`water/${id}.json`).then(ready); got.set(id, p); p.catch(() => got.delete(id)); } return got.get(id); };
  const pts = a => { const o = new Float64Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { o[i] = x += a[i]; o[i + 1] = y += a[i + 1]; } return o; }, trace = (p, o, shut) => { p.moveTo(o[0], o[1]); for (let i = 2; i < o.length; i += 2) p.lineTo(o[i], o[i + 1]); if (shut) p.closePath(); };
  const ready = d => {
    const last = d.y.length - 1; d.Y = d.y.map((y, i) => i === last ? END : y);
    d.R = d.r.map(([f, t, lo, hi, P]) => { const R = P.map(pts), p = new Path2D(); R.forEach(o => trace(p, o, true)); let b = [1e9, 1e9, -1e9, -1e9]; R.forEach(o => { for (let i = 0; i < o.length; i += 2) b = [Math.min(b[0], o[i]), Math.min(b[1], o[i + 1]), Math.max(b[2], o[i]), Math.max(b[3], o[i + 1])]; }); return { f, t, lo, hi: Math.max(hi, lo + 1), R, p, b }; });
    d.S = d.s.map(l => { const p = new Path2D(), Q = l.map(pts); Q.forEach(o => trace(p, o)); return { p, Q }; }); d.big = Math.cos((d.b[0] + d.b[2]) / 360 * Math.PI); d.r = d.s = null; return d;
  };
  // how much of a piece is land in a year: none while the last old map still shows water, all once a map shows land
  const part = (d, r, T) => { const y = d.Y[r.t], a = +(T.a >= y), b = +(T.b >= y); return a + (b - a) * T.f; };
  const NAVY = '#0b2f6b', FAR = [3.5, 8, 13.5, 20, 27.5, 36, 45.5, 56, 67.5, 80, 93.5, 108], shade = (d, t) => { const n = d.Y.length - 1, k = n > 1 ? (t - 1) / (n - 1) : 1, c = (a, b) => Math.round(a + (b - a) * k); return `rgb(${c(9, 70)} ${c(52, 168)} ${c(122, 240)})`; };
  const canvas = v => { const c = document.createElement('canvas'); c.width = v.w; c.height = v.h; return c; }, ground = (g, v, d) => g.setTransform(v.k, 0, 0, v.k, (d.o[0] - v.x) * v.k, (v.y - d.o[1]) * v.k);
  const seen = (v, d, b) => { const x = (d.o[0] - v.x) * v.k, y = (v.y - d.o[1]) * v.k; return x + b[2] * v.k > 0 && y + b[3] * v.k > 0 && x + b[0] * v.k < v.w && y + b[1] * v.k < v.h; };
  // the look of open water: a wash, and lines that follow the shore and thin out away from it, the way old engraved maps have them
  const waves = (v, D) => {
    const W = canvas(v), g = W.getContext('2d'), X = canvas(v), x = X.getContext('2d'), u = v.dpr / v.k; x.lineJoin = x.lineCap = 'round';
    D.forEach(d => { const near = d.R.filter(r => seen(v, d, r.b)); if (!near.length) return; ground(g, v, d); g.fillStyle = 'rgb(150 200 240 / .5)'; near.forEach(r => g.fill(r.p, 'evenodd'));
      const sets = d.Y.map((y, f) => near.filter(r => r.f === f && r.lo < 60 / d.big)).map((R, f) => [R, d.S[f].p]).concat(near.filter(r => r.lo >= 60 / d.big).map(r => [[r], r.p])).filter(([R]) => R.length);
      sets.forEach(([R, line]) => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, v.w, v.h); ground(x, v, d); x.save(); const c = new Path2D(); R.forEach(r => c.addPath(r.p)); x.clip(c, 'evenodd'); for (let i = FAR.length - 1; i >= 0; i--) { x.globalCompositeOperation = 'source-over'; x.strokeStyle = `rgb(18 84 158 / ${.95 - i * .055})`; x.lineWidth = (FAR[i] * 2 + 1.1) * u; x.stroke(line); x.globalCompositeOperation = 'destination-out'; x.strokeStyle = '#000'; x.lineWidth = (FAR[i] * 2 - 1.1) * u; x.stroke(line); } x.restore(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(X, 0, 0); ground(g, v, d); });
    }); return W;
  };
  // where the years stand: the oldest first, none on top of another. Settled once for a view, so they stay put while the years play
  const places = (v, D) => { const P = [], k = v.dpr; D.forEach(d => { const L = d.l.map(([e, x, y, a]) => [e, (d.o[0] + x - v.x) * v.k, (v.y - d.o[1] + y) * v.k, a]).filter(([e, x, y]) => over.room(v, x, y)).sort((p, q) => p[0] - q[0]); const turn = d.Y.map((y, e) => L.filter(l => l[0] === e)); for (let n = 0; n < 40; n++) turn.forEach((T, e) => { const i = T.findIndex(([, x, y]) => P.every(p => Math.hypot(p.x - x, p.y - y) > (p.d === d && p.e === e ? 210 : 74) * k)); if (i >= 0) { const [, x, y, a] = T.splice(i, 1)[0]; P.push({ d, e, x, y, a, t: e === d.Y.length - 1 ? 'today' : d.names[e] }); } }); }); return P; };
  const shore = (g, v, d, e) => { const u = v.dpr / v.k, today = e === d.Y.length - 1; ground(g, v, d); g.lineJoin = 'round'; g.lineCap = today ? 'butt' : 'round'; g.setLineDash([]); g.strokeStyle = 'rgb(255 255 255 / .92)'; g.lineWidth = (today ? 5 : 4) * u; g.stroke(d.S[e].p); if (today) g.setLineDash([9 * u, 6 * u]); g.strokeStyle = NAVY; g.lineWidth = (today ? 2.5 : 1.8) * u; g.stroke(d.S[e].p); g.setLineDash([]); };
  const write = (g, v, l) => { g.setTransform(1, 0, 0, 1, 0, 0); g.translate(l.x, l.y); g.rotate(l.a * Math.PI / 180); g.font = `800 ${16 * v.dpr}px Overpass, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 5 * v.dpr; g.strokeText(l.t, 0, v.dpr); g.fillStyle = NAVY; g.fillText(l.t, 0, v.dpr); };
  // which shores show in a year: the ones it has behind it, and today's as a dashed line while it isn't today yet
  const shores = (d, y) => d.Y.map((q, e) => e).filter(e => e === d.Y.length - 1 ? y < END : d.Y[e] <= y || e === 0);
  const painter = {
    key: 'water', credit: 'Old shores: NOAA and old maps.',
    z: 1, prep(v) { const D = shown.filter(d => d.R.length); v.wet = { D, W: null, at: places(v, D), C: new Map() }; },
    lines(v, y) { const w = v.wet, key = w.D.map(d => shores(d, y).join()).join('/'); if (!w.C.has(key)) { if (w.C.size > 2) w.C.delete(w.C.keys().next().value); const c = canvas(v), g = c.getContext('2d'); /* a thin edge where made ground ends without a shore, at a pier for one */ w.D.forEach(d => { ground(g, v, d); g.lineJoin = 'round'; g.strokeStyle = 'rgb(11 47 107 / .7)'; g.lineWidth = 1.1 * v.dpr / v.k; d.R.forEach(r => { if (seen(v, d, r.b)) g.stroke(r.p); }); }); w.D.forEach(d => shores(d, y).forEach(e => shore(g, v, d, e))); w.at.forEach(l => { if (shores(l.d, y).includes(l.e)) write(g, v, l); }); w.C.set(key, c); } return w.C.get(key); },
    paint(g, v, T) {
      const u = v.dpr / v.k, w = v.wet, D = w.D, all = D.map(d => d.R.filter(r => seen(v, d, r.b)).map(r => [r, part(d, r, T)])); if (all.some(a => a.some(([, q]) => q < 1))) { g.drawImage(w.W ||= waves(v, D), 0, 0); }
      D.forEach((d, i) => { ground(g, v, d); g.lineJoin = g.lineCap = 'round';
        all[i].forEach(([r, q]) => { if (!q) return; const col = shade(d, r.t);
          if (q >= 1) { g.globalCompositeOperation = 'destination-out'; g.fill(r.p, 'evenodd'); g.globalCompositeOperation = 'source-over'; g.globalAlpha = .5; g.fillStyle = col; g.fill(r.p, 'evenodd'); g.globalAlpha = 1; return; }
          // growing: everything nearer to the old shore than the front is land by now
          const w = 2 * (r.lo + (r.hi - r.lo) * q), line = d.S[r.f].p; g.save(); g.clip(r.p, 'evenodd'); g.strokeStyle = NAVY; g.lineWidth = w + 7 * u; g.stroke(line); g.strokeStyle = '#fff'; g.lineWidth = w + 3 * u; g.stroke(line); g.globalCompositeOperation = 'destination-out'; g.lineWidth = w; g.stroke(line); g.globalCompositeOperation = 'source-over'; g.globalAlpha = .5; g.strokeStyle = col; g.stroke(line); g.restore(); });
      });
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.lines(v, T.a), 0, 0); if (T.f) { const more = D.map(d => shores(d, T.b).filter(e => !shores(d, T.a).includes(e))); g.globalAlpha = T.f; D.forEach((d, i) => more[i].forEach(e => shore(g, v, d, e))); w.at.forEach(l => { if (more[D.indexOf(l.d)]?.includes(l.e)) write(g, v, l); }); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; }
    },
    years(v) { return (v.wet?.D || []).filter(d => d.R.some(r => seen(v, d, r.b))).flatMap(d => d.Y.filter(y => y < END)); },
    // the years that bring new land get a little longer in Play
    more(a, b, v) { return v?.wet?.D.some(d => d.R.some(r => seen(v, d, r.b) && d.Y[r.t] > a && d.Y[r.t] <= b)) ? 1100 : 0; },
  };
  const cell = (la, lo) => Math.floor((la + 90) * 200) * 1e5 + Math.floor((lo + 180) * 200);
  const look = async () => {
    const my = ++job; if (!map._loaded) return; if (!IX) try { IX = await file('water/index.json'); IX.cells = Object.fromEntries(Object.entries(IX.cells).map(([k, a]) => { let n = 0; return [k, new Set(a.map(v => n += v))]; })); } catch { return; } if (my !== job) return;
    const b = map.getBounds().pad(-.06), s = b.getSouth(), n = b.getNorth(), w = b.getWest(), e = b.getEast(), near = IX.areas.filter(a => a[1] < n && a[3] > s && a[2] < e && a[4] > w).map(a => a[0]), any = near.filter(id => { for (let y = Math.floor((s + 90) * 200); y <= Math.floor((n + 90) * 200); y++) for (let x = Math.floor((w + 180) * 200); x <= Math.floor((e + 180) * 200); x++) if (IX.cells[id].has(y * 1e5 + x)) return true; return false; });
    here = any; const was = sw.hidden; sw.hidden = !any.length; sw.setAttribute('aria-pressed', on); if (was !== sw.hidden) fit();
    if (!on || !any.length) { shown = []; if (sheet) { sheet.remove(); sheet = null; } return; }
    const D = (await Promise.all(near.map(id => load(id).catch(() => null)))).filter(Boolean); if (my !== job || !on) return; if (!D.length) { tell('The old shores didn’t load.', 'Try again', look, 9000); return; }
    const same = D.length === shown.length && D.every((d, i) => d === shown[i]); shown = D; if (!sheet) { sheet = over.sheet(painter).addTo(map); say(); } else if (!same) sheet.again();
  };
  const say = () => { hear('Blue is land today that used to be water. The lines are old shores, with their years.'); if (told < 2) { told++; try { localStorage.setItem('water-told', told); } catch {} tell('Blue is land today that used to be water. Lines show where the shore was.', '', null, 7000); } };
  let auto = false; kit.sights.push(p => { if (p.sea) { if (!on) { auto = on = true; told = 9; look(); } } else if (auto) { auto = on = false; look(); } });
  sw.onclick = () => { auto = false; on = !on; try { localStorage.setItem('water', on ? 1 : 0); } catch {} look(); };
  // a tap on made land tells its story
  const has = (o, x, y) => { let r = false; for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) if ((o[i + 1] > y) !== (o[j + 1] > y) && x < (o[j] - o[i]) * (y - o[i + 1]) / (o[j + 1] - o[i + 1]) + o[i]) r = !r; return r; };
  const away = (Q, x, y) => { let best = [1e9, 0, 0]; Q.forEach(o => { for (let i = 0; i < o.length - 2; i += 2) { const ax = o[i], ay = o[i + 1], dx = o[i + 2] - ax, dy = o[i + 3] - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), X = ax + k * dx, Y = ay + k * dy, m = Math.hypot(X - x, Y - y); if (m < best[0]) best = [m, X - x, Y - y]; } }); return best; };
  const round = f => { const n = f < 95 ? 10 : f < 950 ? 50 : 100; return (Math.round(f / n) * n).toLocaleString('en-US'); }, way = (dx, dy) => ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'][Math.round(Math.atan2(dy, dx) / Math.PI * 4 + 8) % 8];
  const what = (la, lo) => { const X = lo / 180 * 20037508.342789244, Y = Math.asinh(Math.tan(la * Math.PI / 180)) * 6378137; for (const d of shown) { const x = X - d.o[0], y = d.o[1] - Y, r = d.R.find(r => x >= r.b[0] && x <= r.b[2] && y >= r.b[1] && y <= r.b[3] && r.R.reduce((k, o) => k !== has(o, x, y), false)); if (r) { const [m, dx, dy] = away(d.S[r.f].Q, x, y); return { d, r, feet: m * d.big / .3048, way: way(dx, dy) }; } } return null; };
  const inYear = n => /^\d+ to|s$/.test(n) ? `the ${n}` : n, era = n => /to/.test(n) ? `between ${n.replace(' to ', ' and ')}` : `in ${inYear(n)}`;
  over.taps.push(p => {
    const w = on && sheet && what(p.la, p.lo); if (!w) return null; const { d, r } = w, last = d.Y.length - 1, f = d.names[r.f], t = d.names[r.t], key = d.k?.[r.f];
    return { h: `This was water ${era(f)}`, p: `${r.t === last ? 'It was filled in some time after that.' : `By ${inYear(t)} it was land.`}${w.feet < 26000 && w.feet > 25 ? ` The shore was about ${round(w.feet)} feet to the ${w.way} then.` : ''}`,
      doors: [[A => key && A.find(s => s.key === key) || A.filter(s => over.year(s) <= d.y[r.f]).pop(), 'Still water'], [A => r.t === last ? null : A.find(s => over.year(s) >= d.y[r.t]), 'First land'], [(A, now) => r.t === last || !A.some(s => over.year(s) >= d.y[r.t]) ? now : null, 'Land']] };
  });
  notes.push(() => sheet && !sw.hidden ? `Blue marks open water on old maps and government shore surveys that is land today. Marsh that was filled isn’t counted. Old shores can be off by 50 feet or more. The surveys and today’s shore are from NOAA. Not for navigation or legal use.` : '');
  let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(look, 90); }; map.on('moveend', soon); addEventListener('online', soon); map.whenReady(soon);
  return { name: 'water', get on() { return !!sheet; }, get shown() { return shown.map(d => d.id); }, what, turn: v => { on = v; look(); }, painter };
});
