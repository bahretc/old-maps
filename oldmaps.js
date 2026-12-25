// Reads the old government topo maps straight from the free USGS file store, a small piece at a time, and draws them in the right place on a web map.
// Every file is a tiled GeoTIFF (512 px JPEG tiles, smaller copies inside). Nothing goes through a server of ours.
const OldMaps = (() => {
  const STORE = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Maps/HistoricalTopo/GeoTIFF/', R = Math.PI / 180;
  const EL = { nad27: [6378206.4, .006768657997291], wgs: [6378137, .006694379990141] };
  // --- where things are: GPS position (WGS84) -> old survey datum (NAD27), good to about 5 m in the lower 48
  const toOld = (lat, lon) => {
    const [a, e] = EL.wgs, p = lat * R, l = lon * R, s = Math.sin(p), c = Math.cos(p), n = a / Math.sqrt(1 - e * s * s), w = lon < -100;
    const X = n * c * Math.cos(l) + (w ? 8 : 9), Y = n * c * Math.sin(l) - (w ? 159 : 161), Z = n * (1 - e) * s - (w ? 175 : 179);
    const [A, E] = EL.nad27, q = Math.hypot(X, Y); let f = Math.atan2(Z, q * (1 - E)); for (let i = 0; i < 4; i++) { const k = Math.sin(f), N = A / Math.sqrt(1 - E * k * k); f = Math.atan2(Z + E * N * k, q); }
    return [f / R, Math.atan2(Y, X) / R];
  };
  const arc = (a, e, p) => a * ((1 - e / 4 - 3 * e * e / 64 - 5 * e ** 3 / 256) * p - (3 * e / 8 + 3 * e * e / 32 + 45 * e ** 3 / 1024) * Math.sin(2 * p) + (15 * e * e / 256 + 45 * e ** 3 / 1024) * Math.sin(4 * p) - 35 * e ** 3 / 3072 * Math.sin(6 * p));
  const project = g => {
    const [a, e] = g[2048] === 4267 || g[2048] === undefined ? EL.nad27 : EL.wgs, kind = g[3075], lat0 = (g[3081] ?? g[3085] ?? 0) * R, lon0 = (g[3080] ?? g[3084] ?? 0) * R, fe = g[3082] ?? g[3086] ?? 0, fn = g[3083] ?? g[3087] ?? 0;
    if (kind === 22) { const m0 = arc(a, e, lat0); return (lat, lon) => { const p = lat * R, s = Math.sin(p), n = a / Math.sqrt(1 - e * s * s), E = (lon * R - lon0) * s, cot = Math.cos(p) / s; return [fe + n * cot * Math.sin(E), fn + arc(a, e, p) - m0 + n * cot * (1 - Math.cos(E))]; }; }
    if (kind === 1) { const m0 = arc(a, e, lat0), k0 = g[3092] || 1, ep = e / (1 - e); return (lat, lon) => { const p = lat * R, s = Math.sin(p), c = Math.cos(p), n = a / Math.sqrt(1 - e * s * s), T = (s / c) ** 2, C = ep * c * c, A = (lon * R - lon0) * c;
      return [fe + k0 * n * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5 / 120), fn + k0 * (arc(a, e, p) - m0 + n * s / c * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6 / 720))]; }; }
    if (kind === 8) { const E = Math.sqrt(e), m = p => Math.cos(p) / Math.sqrt(1 - e * Math.sin(p) ** 2), t = p => Math.tan(Math.PI / 4 - p / 2) / ((1 - E * Math.sin(p)) / (1 + E * Math.sin(p))) ** (E / 2), p1 = g[3078] * R, p2 = g[3079] * R, n = Math.abs(p1 - p2) < 1e-9 ? Math.sin(p1) : Math.log(m(p1) / m(p2)) / Math.log(t(p1) / t(p2)), F = m(p1) / (n * t(p1) ** n), r = p => a * F * t(p) ** n, r0 = r(lat0);
      return (lat, lon) => { const q = r(lat * R), th = n * (lon * R - lon0); return [fe + q * Math.sin(th), fn + r0 - q * Math.cos(th)]; }; }
    throw Error('projection ' + kind);
  };
  // --- reading files: six requests at a time (a browser opens no more to this store), the newest first, each piece asked for once.
  // A read that falls silent is dropped and asked for again: after 12 seconds, or after 6 when others are waiting for its place. One that nobody needs any more gives up its place at once.
  const line = [], reads = new Set(); let tick = 0;
  const unwanted = j => j.want.every(w => w.gone), drop = (j, why) => { if (!j.why) { j.why = why; j.ctl.abort(); } };
  const tend = () => {
    clearTimeout(tick); const now = Date.now(), full = line.length > 0 && reads.size > 5;
    reads.forEach(j => { if (line.length && unwanted(j)) drop(j, 'not needed'); else if (now - j.heard > (full ? 6000 : 12000)) { OldMaps.stats.slow++; drop(j, 'slow'); } });
    while (reads.size < 6 && line.length) { const j = line.pop(); if (unwanted(j)) j.no(Error('not needed')); else read(j); }
    if (reads.size) tick = setTimeout(tend, 1000);
  };
  const read = async j => {
    let x = null; j.why = ''; j.heard = Date.now(); j.ctl = new AbortController(); reads.add(j);
    try {
      const r = await fetch(j.url, { headers: { Range: `bytes=${j.a}-${j.b}` }, cache: 'no-store', signal: j.ctl.signal }); if (r.status !== 206) throw Error('HTTP ' + r.status); OldMaps.stats.requests++;
      const d = new Uint8Array(j.b - j.a + 1), body = r.body.getReader(); let n = 0; for (;;) { j.heard = Date.now(); const p = await body.read(); if (p.done) break; OldMaps.stats.heard = Date.now(); d.set(p.value, n); n += p.value.length; }
      if (j.whole && n < d.length) throw Error('cut short'); OldMaps.stats.bytes += n; j.ok(n < d.length ? d.slice(0, n) : d);
    } catch (e) { x = e; }
    reads.delete(j); const why = j.why;
    if (x) { if (why === 'not needed' || unwanted(j)) j.no(Error('not needed')); else if (why !== 'again' && ++j.tries > 2) j.no(why ? Error(why) : x); else setTimeout(() => { why === 'slow' ? line.unshift(j) : line.push(j); tend(); }, why ? 0 : 400 * j.tries); }
    tend();
  };
  const nudge = loud => reads.forEach(j => { if (Date.now() - j.heard > (loud ? 1000 : 4000)) drop(j, 'again'); }); // the signal is back, or someone tapped Try again (loud): start over with whatever has been silent
  const range = (url, a, b, want, whole = true) => new Promise((ok, no) => { line.push({ url, a, b, want, whole, ok, no, tries: 0 }); tend(); });
  const heads = new Map(), pieces = new Map(); let held = 0;
  const head = (path, who = {}) => { let h = heads.get(path); if (h) { if (h.want) h.want.push(who); return h; } const want = [who]; h = open(path, want).then(m => { h.want = null; return m; }, x => { heads.delete(path); throw x; }); h.want = want; heads.set(path, h); return h; };
  const open = async (path, want) => {
    const url = STORE + path, b = await range(url, 0, 32767, want, false), v = new DataView(b.buffer); if (v.getUint16(0) !== 0x4949 || v.getUint16(2, true) !== 42) throw Error('not a map file');
    const size = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8, 16: 8 }, levels = []; let off = v.getUint32(4, true), geo = null;
    while (off) { const n = v.getUint16(off, true), t = {}; for (let i = 0; i < n; i++) { const p = off + 2 + 12 * i, ty = v.getUint16(p + 2, true), ct = v.getUint32(p + 4, true), z = size[ty] || 1; t[v.getUint16(p, true)] = [ty, ct, z * ct > 4 ? v.getUint32(p + 8, true) : p + 8]; }
      const arr = k => { if (!t[k]) return []; const [ty, ct, o] = t[k]; if (o + ct * size[ty] > b.length) throw Error('header too long'); return Array.from({ length: ct }, (_, i) => ty === 3 ? v.getUint16(o + 2 * i, true) : ty === 4 ? v.getUint32(o + 4 * i, true) : ty === 12 ? v.getFloat64(o + 8 * i, true) : b[o + i]); };
      if (!((arr(254)[0] || 0) & 4)) levels.push({ w: arr(256)[0], h: arr(257)[0], tw: arr(322)[0], th: arr(323)[0], off: arr(324), len: arr(325), tables: b.slice(t[347][2], t[347][2] + t[347][1] - 2) });
      if (!geo) { const sc = arr(33550), tp = arr(33922), K = arr(34735), D = arr(34736), g = {}; for (let i = 4; i < K.length; i += 4) g[K[i]] = K[i + 1] === 34736 ? D[K[i + 3]] : K[i + 1] ? undefined : K[i + 3]; const f = project(g); geo = { old: g[2048] === 4267 || g[2048] === undefined, res: sc[0], px: (lat, lon) => { const [x, y] = f(lat, lon); return [tp[0] + (x - tp[3]) / sc[0], tp[1] + (tp[4] - y) / sc[1]]; } }; }
      off = v.getUint32(off + 2 + 12 * n, true); }
    levels.forEach(l => { l.s = levels[0].w / l.w; l.nx = Math.ceil(l.w / l.tw); }); return { path, url, levels, ...geo, at: (lat, lon) => geo.px(...(geo.old ? toOld(lat, lon) : [lat, lon])) };
  };
  const decode = (l, d) => { const j = new Uint8Array(l.tables.length + d.length - 2); j.set(l.tables); j.set(d.subarray(2), l.tables.length); return createImageBitmap(new Blob([j], { type: 'image/jpeg' })).then(im => mend(im, l.s)); };
  // some scans came with thin white lines along the edges of their 512-pixel squares; fill those rows and columns from the ones beside them (judged only where both neighbours show the same flat tint, so ink is never mistaken for damage)
  const mend = (im, s) => {
    const w = im.width, h = im.height, step = 512 / Math.round(s); if (step < 64) return im;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, w, h), b = d.data, p = new Uint32Array(b.buffer), lum = i => b[i * 4] + b[i * 4 + 1] + b[i * 4 + 2]; let hits = 0;
    const pass = (len, lines, a, q) => { for (let e = 0; e <= lines; e += step) { const up = e > 4 ? e - 5 : e + 8, dn = e + 5 < lines ? e + 5 : e - 8, bad = new Set(); for (let r = Math.max(0, e - 3); r < Math.min(lines, e + 4); r++) { let more = 0, sum = 0, n = 0, pale = 0; for (let t = 2; t < len; t += 4) { const u = lum(up * q + t * a), v = lum(dn * q + t * a), y = lum(r * q + t * a); if (y > 708) pale++; if (Math.abs(u - v) > 30 || u + v > 1400) continue; n++; sum += y - (u + v) / 2; if (y - (u + v) / 2 > 20) more++; } if (sum > n * 24 && more > n * .8 && (n > len * .09 || (n > len / 60 && pale > len * .235))) bad.add(r); }
      for (const r of bad) { let k = 1; while (k < 6 && (bad.has(r - k) || r - k < 0) && (bad.has(r + k) || r + k >= lines)) k++; const from = r - k >= 0 && !bad.has(r - k) ? r - k : r + k; if (from >= lines) continue; hits++; for (let t = 0; t < len; t++) p[r * q + t * a] = p[from * q + t * a]; } } };
    pass(w, h, 1, w); pass(h, w, w, 1); if (hits) { g.putImageData(d, 0, 0); im.close?.(); OldMaps.stats.mended++; return createImageBitmap(c); } c.width = 0; return im;
  };
  // one row of neighbouring pieces in one request
  const row = (m, k, r, c0, c1, who) => { const l = m.levels[k], out = [], key = c => `${m.path}|${k}|${r * l.nx + c}`; let run = null; const flush = () => { if (!run) return; const { a, b, cs } = run; run = null; const want = [who], p = range(m.url, a, b - 1, want); cs.forEach(c => { const i = r * l.nx + c, o = l.off[i], q = p.then(d => decode(l, d.subarray(o - a, o - a + l.len[i])).catch(() => { OldMaps.stats.again++; return range(m.url, o, o + l.len[i] - 1, want).then(d => decode(l, d)); })).catch(x => { if (pieces.get(key(c)) === q) { pieces.delete(key(c)); held -= q.px; } throw x; }); q.want = want; q.px = l.tw * l.th; held += q.px; pieces.set(key(c), q); }); };
    for (let c = c0; c <= c1; c++) { const i = r * l.nx + c; if (!l.len[i]) continue; if (pieces.has(key(c))) { pieces.get(key(c)).want.push(who); flush(); continue; } if (run && l.off[i] - run.b < 4096 && l.off[i] >= run.b) { run.b = l.off[i] + l.len[i]; run.cs.push(c); } else { flush(); run = { a: l.off[i], b: l.off[i] + l.len[i], cs: [c] }; } } flush();
    for (let c = c0; c <= c1; c++) { const q = pieces.get(key(c)); if (q) { q.uses = (q.uses || 0) + 1; pieces.delete(key(c)); pieces.set(key(c), q); out.push({ c, r, q }); } }
    while (held > 90 * 512 * 512 && pieces.size > 8) { const f = pieces.keys().next().value, q = pieces.get(f); pieces.delete(f); held -= q.px; q.old = true; done(q, 0); } return out; };
  // a decoded piece is freed once it has left the cache and nobody is drawing with it
  const done = (q, n = 1) => { q.uses = (q.uses || 0) - n; if (q.old && q.uses <= 0) q.then(im => im.close && im.close(), () => {}); };
  // --- drawing: one sheet, cut at the edge of the map itself, onto a square of the web map (n = pixels; s.edge = [north, south, west, east], the printed corners of the sheet; s.off = how far the sheet has been moved, in degrees north and east)
  const lat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / R, lon = (x, z) => x / 2 ** z * 360 - 180;
  const prepare = (n, z, x, y, s, who) => ready(n, z, x, y, s, who).catch(e => { if (e.message === 'not needed' && !who.gone) return ready(n, z, x, y, s, who); throw e; });
  const ready = async (n, z, x, y, s, who) => {
    const [ou, ov] = s.off || [0, 0], m = await head(s.path, who), at = (a, b) => m.at(a - ou, b - ov), A = at(lat(y, z), lon(x, z)), B = at(lat(y, z), lon(x + 1, z)), C = at(lat(y + 1, z), lon(x, z)), D = at(lat(y + 1, z), lon(x + 1, z)), per = Math.hypot(B[0] - A[0], B[1] - A[1]) / n;
    let k = 0; while (k + 1 < m.levels.length && m.levels[k + 1].s <= per * 1.25) k++; const l = m.levels[k], q = l.s, xs = [A[0], B[0], C[0], D[0]], ys = [A[1], B[1], C[1], D[1]], cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const [N, S, W, E] = s.edge, mx = (W + E) / 2, my = (N + S) / 2, cut = [[N, W], [N, mx], [N, E], [my, E], [S, E], [S, mx], [S, W], [my, W]].map(p => m.px(p[0] - ou, p[1] - ov));
    const x0 = Math.max(Math.min(...xs), Math.min(...cut.map(p => p[0]))) / q - 2, x1 = Math.min(Math.max(...xs), Math.max(...cut.map(p => p[0]))) / q + 2, y0 = Math.max(Math.min(...ys), Math.min(...cut.map(p => p[1]))) / q - 2, y1 = Math.min(Math.max(...ys), Math.max(...cut.map(p => p[1]))) / q + 2; if (x1 <= x0 || y1 <= y0) return () => {};
    const c0 = cl(Math.floor(x0 / l.tw), 0, l.nx - 1), c1 = cl(Math.floor(x1 / l.tw), 0, l.nx - 1), ny = Math.ceil(l.h / l.th), r0 = cl(Math.floor(y0 / l.th), 0, ny - 1), r1 = cl(Math.floor(y1 / l.th), 0, ny - 1);
    const got = Array.from({ length: r1 - r0 + 1 }, (_, i) => row(m, k, r0 + i, c0, c1, who)).flat(), ims = await Promise.allSettled(got.map(g => g.q)), miss = ims.find(i => i.status === 'rejected'); if (miss) { got.forEach(g => done(g.q)); throw miss.reason; } const o = document.createElement('canvas'); o.width = (c1 - c0 + 1) * l.tw; o.height = (r1 - r0 + 1) * l.th; const g = o.getContext('2d'); got.forEach((t, i) => { g.drawImage(ims[i].value, (t.c - c0) * l.tw, (t.r - r0) * l.th); done(t.q); });
    // sheet pixels -> square: solve from three corners (over one square the map is flat to well under a pixel)
    const ax = (B[0] - A[0]) / n, bx = (C[0] - A[0]) / n, ay = (B[1] - A[1]) / n, by = (C[1] - A[1]) / n, det = ax * by - bx * ay, T = [by / det, -ay / det, -bx / det, ax / det]; T.push(-(T[0] * A[0] + T[2] * A[1]), -(T[1] * A[0] + T[3] * A[1]));
    return ctx => { ctx.save(); ctx.beginPath(); cut.forEach(([u, v], i) => ctx[i ? 'lineTo' : 'moveTo'](T[0] * u + T[2] * v + T[4], T[1] * u + T[3] * v + T[5])); ctx.closePath(); ctx.clip(); ctx.imageSmoothingQuality = 'high'; ctx.transform(...T); ctx.transform(q, 0, 0, q, c0 * l.tw * q, r0 * l.th * q); ctx.drawImage(o, 0, 0); ctx.restore(); o.width = 0; };
  };
  const draw = async (ctx, n, z, x, y, s) => (await prepare(n, z, x, y, s, {}))(ctx);
  return { prepare, draw, head, sweep: tend, nudge, toOld, project, stats: { heard: 0, requests: 0, bytes: 0, slow: 0, again: 0, mended: 0 }, tile: { lat, lon }, STORE };
})();
if (typeof module !== 'undefined') module.exports = OldMaps;
