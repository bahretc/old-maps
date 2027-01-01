// Used to be water: ground that is land today and was open water on an old map or survey. As the years go by, the land grows out from the old shore.
// water/index.json: { areas: [[id, south, west, north, east], ...], cells: { id: [...] } }, a cell = a 200th of a degree with made land in it
// water/ID.json: y = the years there is a shore for, last = today. r = pieces: [last seen as water, first seen as land, nearest and farthest meters from the old shore, rings]. s = the old shores. l = spots for their years.
// All lengths are web map meters from the corner o, rings and lines as steps from point to point.
// This one file is both the page's part and, in a helper of its own, the part that draws the lines on the water. They take a slow phone most of a second, and the map stays smooth meanwhile.
(() => {
const trace = (p, o, shut) => { p.moveTo(o[0], o[1]); for (let i = 2; i < o.length; i += 2) p.lineTo(o[i], o[i + 1]); if (shut) p.closePath(); };
const FAR = [3.5, 8, 13.5, 20, 27.5, 36, 45.5, 56, 67.5, 80, 93.5, 108], ground = (g, v, d) => g.setTransform(v.k, 0, 0, v.k, (d.o[0] - v.x) * v.k, (v.y - d.o[1]) * v.k);
const seen = (v, d, b) => { const x = (d.o[0] - v.x) * v.k, y = (v.y - d.o[1]) * v.k; return x + b[2] * v.k > 0 && y + b[3] * v.k > 0 && x + b[0] * v.k < v.w && y + b[1] * v.k < v.h; };
const wash = (g, v, d, near) => { ground(g, v, d); g.fillStyle = 'rgb(150 200 240 / .5)'; near.forEach(r => g.fill(r.p, 'evenodd')); };
// the look of open water: a wash, and lines that follow the shore and thin out away from it, the way old engraved maps have them. canvas(w, h) makes a canvas
// In a helper Chrome cuts with hard edges only (rough), and the edges would look a little different. There the lines are drawn everywhere first, and what lies outside the pieces is taken away at the end, which has smooth edges
const waves = (v, D, canvas, rough) => {
  const W = canvas(v.w, v.h), g = W.getContext('2d'), X = canvas(v.w, v.h), x = X.getContext('2d'), u = v.dpr / v.k; x.lineJoin = x.lineCap = 'round';
  D.forEach(d => { const near = d.R.filter(r => seen(v, d, r.b)); if (!near.length) return; wash(g, v, d, near);
    const sets = d.S.map((s, f) => near.filter(r => r.f === f && r.lo < 60 / d.big)).map((R, f) => [R, d.S[f].p]).concat(near.filter(r => r.lo >= 60 / d.big).map(r => [[r], r.p])).filter(([R]) => R.length);
    sets.forEach(([R, line]) => {
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, v.w, v.h); ground(x, v, d); x.save(); const c = new Path2D(); R.forEach(r => c.addPath(r.p)); if (!rough) x.clip(c, 'evenodd');
      for (let i = FAR.length - 1; i >= 0; i--) { x.globalCompositeOperation = 'source-over'; x.strokeStyle = `rgb(18 84 158 / ${.95 - i * .055})`; x.lineWidth = (FAR[i] * 2 + 1.1) * u; x.stroke(line); x.globalCompositeOperation = 'destination-out'; x.strokeStyle = '#000'; x.lineWidth = (FAR[i] * 2 - 1.1) * u; x.stroke(line); }
      if (rough) { x.globalCompositeOperation = 'destination-in'; x.fillStyle = '#000'; x.fill(c, 'evenodd'); } x.restore(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(X, 0, 0); ground(g, v, d); });
  }); X.width = X.height = 0; return W;
};

// ================================================== the helper ==================================================================
if (typeof document === 'undefined') {
  // It knows the pieces and shores of an area once it has been told, and does only the newest thing it was asked. K: the last picture. When the map was only pushed, what is new at its edges is drawn and the rest is moved over
  const know = new Map(), canvas = (w, h) => { const c = new OffscreenCanvas(w, h); c.getContext('2d', { willReadFrequently: true }); return c; }; let K = null, ask = null, busy = false;
  const draw = async j => {
    const { v, ids } = j, D = ids.map(id => know.get(id)), key = ids.join(), c = canvas(v.w, v.h), g = c.getContext('2d'); let todo = [[0, 0, v.w, v.h]];
    if (K && K.key === key && K.v.k === v.k && K.v.dpr === v.dpr) { const sx = (v.x - K.v.x) * v.k, sy = (K.v.y - v.y) * v.k, X = Math.round(sx), Y = Math.round(sy), l = Math.max(0, -X), t = Math.max(0, -Y), r = Math.min(v.w, K.v.w - X), b = Math.min(v.h, K.v.h - Y);
      if (Math.abs(sx - X) < .01 && Math.abs(sy - Y) < .01 && r - l > 60 && b - t > 60) { g.drawImage(K.c, l + X, t + Y, r - l, b - t, l, t, r - l, b - t); todo = [[0, 0, v.w, t], [0, b, v.w, v.h], [0, t, l, b], [r, t, v.w, b]].filter(q => q[2] > q[0] && q[3] > q[1]); } }
    todo.forEach(([l, t, r, b]) => { const w = waves({ ...v, x: v.x + l / v.k, y: v.y - t / v.k, w: r - l, h: b - t }, D, canvas, true); g.drawImage(w, l, t); w.width = w.height = 0; }); if (K) K.c.width = K.c.height = 0; K = { c, v, key };
    // only the part with water on it goes back to the page
    let q = [1e9, 1e9, -1e9, -1e9]; D.forEach(d => { const x = (d.o[0] - v.x) * v.k, y = (v.y - d.o[1]) * v.k; d.R.forEach(({ b }) => { if (seen(v, d, b)) q = [Math.min(q[0], x + b[0] * v.k), Math.min(q[1], y + b[1] * v.k), Math.max(q[2], x + b[2] * v.k), Math.max(q[3], y + b[3] * v.k)]; }); });
    const x = Math.max(0, Math.floor(q[0]) - 2), y = Math.max(0, Math.floor(q[1]) - 2), w = Math.min(v.w, Math.ceil(q[2]) + 2) - x, h = Math.min(v.h, Math.ceil(q[3]) + 2) - y; if (!(w > 0 && h > 0)) { postMessage({ id: j.id, im: null, x: 0, y: 0 }); return; } const im = await createImageBitmap(c, x, y, w, h); postMessage({ id: j.id, im, x, y }, [im]);
  };
  const run = async () => { if (busy) return; busy = true; while (ask) { const j = ask; ask = null; try { await draw(j); } catch (e) { postMessage({ id: j.id, err: String(e) }); } await new Promise(r => setTimeout(r, 0)); } busy = false; };
  onmessage = ({ data: m }) => { if (m.d) { const d = m.d, path = (Q, shut) => { const p = new Path2D(); Q.forEach(o => trace(p, o, shut)); return p; }; know.set(m.id, { o: d.o, big: d.big, R: d.R.map(([f, lo, b, Q]) => ({ f, lo, b, p: path(Q, true) })), S: d.S.map(Q => ({ p: path(Q) })) }); return; } if (m.forget) { m.forget.forEach(id => know.delete(id)); return; } ask = m; setTimeout(run, 0); };
  return;
}

// ================================================== the page =====================================================================
const SRC = document.currentScript?.src || 'water.js';
(window.EXTRAS ||= []).push(kit => {
  const { $, map, file, hear, tell, notes, fit } = kit, sw = $('#water'), over = map.over, END = over.END; let IX = null, on = false, here = [], shown = [], sheet = null, job = 0, told = 0;
  try { on = localStorage.getItem('water') === '1'; told = +localStorage.getItem('water-told') || 0; } catch {}
  const got = new Map(), load = id => { let p = got.get(id); if (p) got.delete(id); else { p = file(`water/${id}.json`).then(ready); p.catch(() => got.delete(id)); } got.set(id, p); if (got.size > 10) got.delete(got.keys().next().value); return p; }; // the ten used last. No screen has more on it
  const pts = a => { const o = new Float64Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { o[i] = x += a[i]; o[i + 1] = y += a[i + 1]; } return o; };
  const ready = d => {
    const last = d.y.length - 1; d.Y = d.y.map((y, i) => i === last ? END : y);
    d.R = d.r.map(([f, t, lo, hi, P]) => { const R = P.map(pts), p = new Path2D(); R.forEach(o => trace(p, o, true)); let b = [1e9, 1e9, -1e9, -1e9]; R.forEach(o => { for (let i = 0; i < o.length; i += 2) b = [Math.min(b[0], o[i]), Math.min(b[1], o[i + 1]), Math.max(b[2], o[i]), Math.max(b[3], o[i + 1])]; }); return { f, t, lo, hi: Math.max(hi, lo + 1), R, p, b }; });
    d.S = d.s.map(l => { const p = new Path2D(), Q = l.map(pts); Q.forEach(o => trace(p, o)); return { p, Q }; }); d.big = Math.cos((d.b[0] + d.b[2]) / 360 * Math.PI); d.r = d.s = null; return d;
  };
  // how much of a piece is land in a year: none while the last old map still shows water, all once a map shows land
  const part = (d, r, T) => { const y = d.Y[r.t], a = +(T.a >= y), b = +(T.b >= y); return a + (b - a) * T.f; };
  const NAVY = '#0b2f6b', shade = (d, t) => { const n = d.Y.length - 1, k = n > 1 ? (t - 1) / (n - 1) : 1, c = (a, b) => Math.round(a + (b - a) * k); return `rgb(${c(9, 70)} ${c(52, 168)} ${c(122, 240)})`; };
  // --- the helper that draws the lines on the water. It is started when they are first needed, and let go a while after they are switched off
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, asks = new Map(), sent = new Set(); let helper = typeof Worker === 'function' && typeof OffscreenCanvas === 'function' ? null : false, count = 0, rest = 0, heard = false;
  const fire = ok => { helper?.terminate(); helper = ok ? null : false; sent.clear(); const all = [...asks.values()]; asks.clear(); all.forEach(f => f(null)); };
  const hire = () => { clearTimeout(rest); if (helper !== null) return helper; heard = false; try { helper = new Worker(window.WORKERS?.water || SRC); } catch { return helper = false; } helper.onerror = e => { e.preventDefault?.(); fire(false); }; helper.onmessage = ({ data: m }) => { heard = true; const f = asks.get(m.id); asks.delete(m.id); asks.forEach((f, id) => { if (id < m.id) { asks.delete(id); f(null); } }); /* it only does the newest, the ones before that never get an answer */ if (m.err) { f?.(null); fire(false); } else if (f) f(m); else m.im?.close(); }; return helper; };
  // the lines for a view: w.W = { im, x, y } when they are in. Without a helper they are drawn right here, when they are needed
  const get = v => v.wet.job ||= new Promise(done => {
    if (!hire()) { done(); return; } const D = v.wet.D, id = ++count; D.forEach(d => { if (sent.has(d.id)) return; sent.add(d.id); helper.postMessage({ id: d.id, d: { o: d.o, big: d.big, R: d.R.map(r => [r.f, r.lo, r.b, r.R]), S: d.S.map(s => s.Q) } }); });
    if (sent.size > 12) { const old = [...sent].filter(id => !D.some(d => d.id === id)); old.forEach(id => sent.delete(id)); helper.postMessage({ forget: old }); }
    asks.set(id, m => { const w = v.wet; if (v.dead || !same(w.D, D)) m?.im?.close(); else { if (m) { shut(w.old); w.old = null; w.W = m; } else w.job = null; if (sheet?.view === v && open(v, over.now)) sheet.draw(); } done(); }); if (!heard) setTimeout(() => { if (!heard && asks.has(id)) fire(false); }, 6000); /* its file is stuck somewhere: then the page draws the lines */ const { w, h, dpr, k, x, y } = v; helper.postMessage({ id, ids: D.map(d => d.id), v: { w, h, dpr, k, x, y } });
  });
  const same = (A, B) => A.length === B.length && A.every((d, i) => d === B[i]);
  // where the years stand: the oldest first, none on top of another. Settled once for a view, so they stay put while the years play
  const places = (v, D) => { const P = [], k = v.dpr; D.forEach(d => { const L = d.l.map(([e, x, y, a]) => [e, (d.o[0] + x - v.x) * v.k, (v.y - d.o[1] + y) * v.k, a]).filter(([e, x, y]) => over.room(v, x, y)).sort((p, q) => p[0] - q[0]); const turn = d.Y.map((y, e) => L.filter(l => l[0] === e)); for (let n = 0; n < 40; n++) turn.forEach((T, e) => { const i = T.findIndex(([, x, y]) => P.every(p => Math.hypot(p.x - x, p.y - y) > (p.d === d && p.e === e ? 210 : 74) * k)); if (i >= 0) { const [, x, y, a] = T.splice(i, 1)[0]; P.push({ d, e, x, y, a, t: e === d.Y.length - 1 ? 'today' : d.names[e] }); } }); }); return P; };
  const shore = (g, v, d, e) => { const u = v.dpr / v.k, today = e === d.Y.length - 1; ground(g, v, d); g.lineJoin = 'round'; g.lineCap = today ? 'butt' : 'round'; g.setLineDash([]); g.strokeStyle = 'rgb(255 255 255 / .92)'; g.lineWidth = (today ? 5 : 4) * u; g.stroke(d.S[e].p); if (today) g.setLineDash([9 * u, 6 * u]); g.strokeStyle = NAVY; g.lineWidth = (today ? 2.5 : 1.8) * u; g.stroke(d.S[e].p); g.setLineDash([]); };
  const write = (g, v, l) => { g.setTransform(1, 0, 0, 1, 0, 0); g.translate(l.x, l.y); g.rotate(l.a * Math.PI / 180); g.font = `800 ${16 * v.dpr}px Overpass, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 5 * v.dpr; g.strokeText(l.t, 0, v.dpr); g.fillStyle = NAVY; g.fillText(l.t, 0, v.dpr); };
  // which shores show in a year: the ones it has behind it, and today's as a dashed line while it isn't today yet
  const shores = (d, y) => d.Y.map((q, e) => e).filter(e => e === d.Y.length - 1 ? y < END : d.Y[e] <= y || e === 0);
  // is any open water to be seen in this year, or on the way to the next?
  const open = (v, T) => v.wet.D.some((d, i) => v.wet.near[i].some(r => part(d, r, T) < 1)), shut = w => { if (!w) return; shut(w.old); const im = w.W?.im; if (im) { if (im.close) im.close(); else im.width = 0; } w.W = null; }; let later = 0;
  const painter = {
    key: 'water', credit: 'Old shores: NOAA and old maps.',
    z: 1,
    prep(v, was) {
      const D = shown.filter(d => d.R.length), o = was === v && v.wet && same(v.wet.D, D) ? v.wet : null; const old = v.wet && !o ? v.wet.W ? v.wet : v.wet.old : null; if (old) shut(old.old); const w = v.wet = { D, old: o?.old || old, /* the lines of the areas from before stay until all of them are in */ near: D.map(d => d.R.filter(r => seen(v, d, r.b))), W: o?.W || null, job: o?.job || null, at: places(v, D), C: new Map(), pair: null }; clearTimeout(later);
      if (v.now || w.W || !w.near.some(n => n.length)) return; if (open(v, over.now)) return get(v); later = setTimeout(() => { if (sheet?.view === v && helper !== false) get(v); }, 900); // no water to be seen in this year: the lines are drawn ahead, once the map has come to rest
    },
    // the picture changes only where a shore or a piece of land has a year between two
    word(v, T) { const at = y => v.wet.D.map(d => d.Y.reduce((n, q) => n + (q <= y), 0)).join(), a = at(T.a), b = T.f ? at(T.b) : a; return a === b ? a : `${a}>${b}:${T.f}`; },
    lines(v, y) { const w = v.wet, key = w.D.map(d => shores(d, y).join()).join('/'); if (!w.C.has(key)) { if (w.C.size > 1) { const k = w.C.keys().next().value; w.C.get(k).back(); w.C.delete(k); } const c = over.sketch(v), g = c.g; /* a thin edge where made ground ends without a shore, at a pier for one */ w.D.forEach((d, i) => { ground(g, v, d); g.lineJoin = 'round'; g.strokeStyle = 'rgb(11 47 107 / .7)'; g.lineWidth = 1.1 * v.dpr / v.k; w.near[i].forEach(r => g.stroke(r.p)); }); w.D.forEach(d => shores(d, y).forEach(e => shore(g, v, d, e))); w.at.forEach(l => { if (shores(l.d, y).includes(l.e)) write(g, v, l); }); w.C.set(key, c); } return w.C.get(key); },
    water(g, v) { const w = v.wet; if (!w.W && (v.now || helper === false)) { shut(w.old); w.old = null; w.W = { im: waves(v, w.D, canvas), x: 0, y: 0 }; } if (w.W) { g.setTransform(1, 0, 0, 1, 0, 0); if (w.W.im) g.drawImage(w.W.im, w.W.x, w.W.y); } else { get(v); if (w.old) { g.setTransform(1, 0, 0, 1, 0, 0); if (w.old.W.im) g.drawImage(w.old.W.im, w.old.W.x, w.old.W.y); } w.D.forEach((d, i) => { if (!w.old?.D.includes(d)) wash(g, v, d, w.near[i]); }); } }, // until the lines are in, the plain blue
    paint(g, v, T) {
      const u = v.dpr / v.k, w = v.wet, D = w.D, all = D.map((d, i) => w.near[i].map(r => [r, part(d, r, T)])), land = (g, d, r) => { g.globalCompositeOperation = 'destination-out'; g.fill(r.p, 'evenodd'); g.globalCompositeOperation = 'source-over'; g.globalAlpha = .5; g.fillStyle = shade(d, r.t); g.fill(r.p, 'evenodd'); g.globalAlpha = 1; };
      // what stands still between the two years is drawn once
      const under = g => { if (open(v, T)) this.water(g, v); D.forEach((d, i) => { ground(g, v, d); g.lineJoin = g.lineCap = 'round'; w.near[i].forEach(r => { if (d.Y[r.t] <= T.a && (!T.f || d.Y[r.t] <= T.b)) land(g, d, r); }); }); };
      if (!T.f) under(g); else { const key = `${T.a}/${T.b}/${!!w.W}`; if (w.pair?.key !== key) { w.pair?.back(); w.pair = over.sketch(v); w.pair.key = key; under(w.pair.g); } g.setTransform(1, 0, 0, 1, 0, 0); w.pair.lay(g); }
      D.forEach((d, i) => { ground(g, v, d); g.lineJoin = g.lineCap = 'round';
        all[i].forEach(([r, q]) => { if (!q || q >= 1) return; const col = shade(d, r.t);
          // growing: everything nearer to the old shore than the front is land by now
          const w = 2 * (r.lo + (r.hi - r.lo) * q), line = d.S[r.f].p; g.save(); g.clip(r.p, 'evenodd'); g.strokeStyle = NAVY; g.lineWidth = w + 7 * u; g.stroke(line); g.strokeStyle = '#fff'; g.lineWidth = w + 3 * u; g.stroke(line); g.globalCompositeOperation = 'destination-out'; g.lineWidth = w; g.stroke(line); g.globalCompositeOperation = 'source-over'; g.globalAlpha = .5; g.strokeStyle = col; g.stroke(line); g.restore(); });
      });
      g.setTransform(1, 0, 0, 1, 0, 0); this.lines(v, T.a).lay(g); if (T.f) { const more = D.map(d => shores(d, T.b).filter(e => !shores(d, T.a).includes(e))); g.globalAlpha = T.f; D.forEach((d, i) => more[i].forEach(e => shore(g, v, d, e))); w.at.forEach(l => { if (more[D.indexOf(l.d)]?.includes(l.e)) write(g, v, l); }); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; }
    },
    forget(v) { v.dead = true; if (v.wet) shut(v.wet); }, end() { clearTimeout(later); clearTimeout(rest); if (helper) rest = setTimeout(() => fire(true), 15000); },
    years(v) { return (v.wet?.D || []).filter((d, i) => v.wet.near[i].length).flatMap(d => d.Y.filter(y => y < END)); },
    // the years that bring new land get a little longer in Play
    more(a, b, v) { return v?.wet?.D.some((d, i) => v.wet.near[i].some(r => d.Y[r.t] > a && d.Y[r.t] <= b)) ? 1100 : 0; },
  };
  const cell = (la, lo) => Math.floor((la + 90) * 200) * 1e5 + Math.floor((lo + 180) * 200);
  let asked = false; const look = async () => { // which spots have any is only of interest once there is a map to look at, unless the switch is on
    const my = ++job; if (!map._loaded) return; if (!IX && !on && !over.calm) { if (!asked) { asked = true; over.quiet(look); } return; } if (!IX) try { IX = await file('water/index.json'); IX.cells = Object.fromEntries(Object.entries(IX.cells).map(([k, a]) => { let n = 0; return [k, new Set(a.map(v => n += v))]; })); } catch { return; } if (my !== job) return;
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
})();
