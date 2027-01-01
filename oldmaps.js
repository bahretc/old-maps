// Reads the old government topo maps straight from the free USGS file store, a small piece at a time, and draws them in the right place on a web map.
// Every file is a tiled GeoTIFF (512 px JPEG tiles, smaller copies inside). Nothing goes through a server of ours.
// This one file is both the page's part and, in a worker, the part that does the heavy work, so that the map stays smooth. Where a worker can't do it, the page does it all itself.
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
  const lat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / R, lon = (x, z) => x / 2 ** z * 360 - 180;
  const count = () => ({ heard: 0, requests: 0, bytes: 0, slow: 0, again: 0, mended: 0, kept: 0 }), LOW = (typeof navigator === 'object' && navigator.deviceMemory || 8) <= 2; // LOW: a phone with little memory

  // ================================================== the part that does the work =================================================
  // stats: what it counts. canvas(w, h, use): a canvas to work on; the same one may come back for the same use
  const reader = (stats, canvas) => {
    const START = 24576, RUN = 65536, GAP = 4096, AHEAD = 1500, OVERDUE = 1200, ROOM = LOW ? 12 : 24, TURNS = 2; // bytes: the start of a file, one read (more when many pieces wait), what may be read for nothing between two pieces; milliseconds of what the line can carry that may be under way at once; milliseconds before a silent read is suspect; decoded pieces kept; squares put together at once
    // --- pieces read before are kept on the phone itself (up to 60 MB, the oldest go first), so a place looked at again needs no network. If the phone won't have it, everything works without.
    const shelf = (() => {
      const MAX = LOW ? 20e6 : 60e6, MANY = 4000; let box = null, have = null, size = 0, off = false, bad = 0, late = 0, busy = false, wait = [], held = 0; const gone = new Set(); // gone: thrown away before the list of what is there had come
      const span = k => { const m = /\?(\d+)-(\d+)$/.exec(k); return m ? m[2] - m[1] + 1 : 0; }, soon = p => Promise.race([p, new Promise((_, no) => setTimeout(no, 2000, Error('slow')))]);
      const open = () => box ||= (async () => { const c = await caches.open('maps-1'); c.keys().then(l => { have = new Map(l.filter(q => !gone.has(q.url)).map(q => [q.url, span(q.url)])); have.forEach(n => { size += n; }); }).catch(() => {}); return c; })().catch(() => { off = true; return null; });
      // null: not there. A piece that isn't as long as it should be is thrown away
      const get = async (k, n) => {
        if (off || have && !have.has(k)) return null;
        try { const c = await soon(open()), r = c && await soon(c.match(k)), d = r && new Uint8Array(await soon(r.arrayBuffer())); if (d?.length === n) { late = 0; return d; } if (c && (r || have)) drop([k]); } catch (e) { if (e.message === 'slow' && ++late > 1) off = true; } return null;
      };
      const drop = keys => { keys.forEach(k => { if (!have) gone.add(k); else if (have.has(k)) { size -= have.get(k); have.delete(k); } }); return soon(open().then(c => c && Promise.all(keys.map(k => c.delete(k))))).catch(() => {}); };
      const put = (k, d) => { if (!off && !have?.has(k)) { wait.push([k, d]); held += d.length; if (held > 6e6) save(); while (held > 12e6) held -= wait.shift()[1].length; /* written slower than read */ } };
      // quiet(): no picture is being waited for
      const save = async (quiet = () => true) => {
        if (busy || off) return; busy = true;
        try {
          const c = await open(); while (c && wait.length && (quiet() || held > 3e6)) { const l = wait.splice(0, 6); l.forEach(q => { held -= q[1].length; }); await Promise.all(l.map(([k, d]) => c.put(k, new Response(d, { headers: { 'Content-Length': d.length } })).then(() => { if (have && !have.has(k)) { have.set(k, d.length); size += d.length; } bad = 0; }))); }
          while (have && (size > MAX || have.size > MANY) && quiet()) { const l = []; let n = 0; for (const [k, z] of have) { if (l.length > 24 || size - n <= MAX * .95 && have.size - l.length <= MANY * .95) break; l.push(k); n += z; } await drop(l); await new Promise(k => setTimeout(k, 50)); }
        } catch { if (++bad > 2) off = true; if (have) await drop([...have.keys()].slice(0, 50)); } // full: make some room, and stop trying if that doesn't help
        busy = false; if (off) { wait = []; held = 0; }
      };
      return { open, get, put, save, drop, has: k => !off && (!have || have.has(k)), forget: url => drop([...have?.keys() || []].filter(k => k.startsWith(url + '?'))) };
    })();
    // the last pieces read, as they came: 8 MB
    const mem = new Map(); let memSize = 0; const recall = k => { const d = mem.get(k); if (d) { mem.delete(k); mem.set(k, d); } return d; }, lose = k => { const d = mem.get(k); if (d) { mem.delete(k); memSize -= d.length; } };
    const remember = (k, d) => { lose(k); mem.set(k, d); memSize += d.length; while (memSize > (LOW ? 4e6 : 8e6)) lose(mem.keys().next().value); };

    // --- reading files: six requests at a time (a browser opens no more to this store), the most wanted first (who.at, see prepare), each piece asked for once. Pieces that lie side by side in the file and are wanted by anyone come in one request.
    // A read that falls silent is dropped and asked for again: after 12 seconds, or after 6 when others are waiting for its place, or as soon as later ones overtake it by far. One that nobody needs any more gives up its place at once.
    let line = [], tick = 0, soon = 0, order = 0; const reads = new Set(), coming = new Map(), first = [];
    // how fast the line is, from what comes in once an answer has begun. On a slow one only as much is asked for as it can carry in a moment, so that the squares in the middle come one after another instead of all of them at the very end
    let pace = [0, 0], came = 0; const flow = (n, t) => { if (t) { pace[0] += n; pace[1] += Math.min(t, 1000); if (pace[1] > 2000) pace = [pace[0] / 2, pace[1] / 2]; } }, room = () => pace[0] < 16384 || pace[1] < 20 ? Infinity : Math.max(1.5 * RUN, pace[0] / pace[1] * AHEAD);
    const fill = () => { const now = Date.now(); let on = 0; reads.forEach(r => { if (now - r.heard < 1000) on += r.size - r.n; }); while (reads.size < 6 && line.length && on < room()) { const l = pick(); on += l.at(-1).b - l[0].a; read(l); } };
    const unwanted = j => j.want.every(w => w.gone), rank = j => j.want.reduce((a, w) => w.gone ? a : Math.max(a, w.at), -Infinity), drop = (r, why) => { if (!r.why) { r.why = why; r.ctl.abort(); } };
    const end = (j, x, d) => { if (coming.get(j.key) === j) coming.delete(j.key); if (x) { x.read = true; j.no(x); } else j.ok(d); }, back = j => { j.n = ++order; line.push(j); tend(); };
    const tend = () => {
      clearTimeout(tick); soon = 0; const now = Date.now(), full = line.length > 0 && reads.size > 5, usual = first.length > 4 ? [...first].sort((a, b) => a - b)[first.length >> 1] : 1e9;
      reads.forEach(r => { const quiet = now - r.heard; if (line.length && r.left.every(unwanted)) drop(r, 'not needed'); else if (quiet > (full ? 6000 : 12000)) { stats.slow++; drop(r, 'slow'); } else if (quiet > Math.max(OVERDUE, 4 * usual) && r.passed > 1 && r.left.every(j => !j.twice)) { stats.slow++; r.left.forEach(j => { j.twice = true; }); drop(r, 'again'); } });
      line = line.filter(j => { if (!unwanted(j)) return true; end(j, Error('not needed')); return false; });
      fill();
      if (reads.size) tick = setTimeout(tend, 250);
    };
    const later = () => { soon ||= setTimeout(tend, 0); }; // squares are asked for in bunches: look at all of them before choosing
    const pick = () => {
      let j = line[0], p = rank(j); for (const q of line) { const s = rank(q); if (q.late !== j.late ? j.late : s > p || s === p && q.n < j.n) { j = q; p = s; } }
      let l = [j]; if (!j.solo && !j.apart) { const near = line.filter(q => q.url === j.url && !q.solo && !q.apart && q.late === j.late).sort((s, t) => s.a - t.a); let i = near.indexOf(j), k = i; const most = Math.max(RUN, Math.min(4 * RUN, room() / 3, near.reduce((a, q) => a + q.b - q.a, 0) / (6 - reads.size)));
        // first what is wanted just as much (the same square), then what comes after it in the file (anything before it would only delay it), as long as the read doesn't get too big
        for (const own of [true, false]) for (;;) { const q = near[k + 1], s = near[i - 1], fits = (t, gap, size) => t && gap >= 0 && gap < GAP && (own ? rank(t) >= p : size <= most); if (q && fits(q, q.a - near[k].b, q.b - near[i].a)) k++; else if (own && s && fits(s, near[i].a - s.b, near[k].b - s.a)) i--; else break; } l = near.slice(i, k + 1); }
      line = line.filter(q => !l.includes(q)); return l;
    };
    const read = async l => {
      const a = l[0].a, b = l.at(-1).b, r = { left: [...l], why: '', began: Date.now(), heard: Date.now(), passed: 0, size: b - a, n: 0, ctl: new AbortController() }; let x = null, n = 0; reads.add(r);
      try {
        const q = await fetch(l[0].url, { headers: { Range: `bytes=${a}-${b - 1}` }, cache: 'no-store', signal: r.ctl.signal }); if (q.status !== 206) throw Error('HTTP ' + q.status); stats.requests++; first.push(Date.now() - r.began); if (first.length > 20) first.shift(); reads.forEach(o => { if (o.heard < r.began) o.passed++; });
        const d = new Uint8Array(b - a), body = q.body.getReader(), alone = ![...reads].some(o => o !== r && o.n && o.n < o.size); if (alone) came = Date.now();
        for (;;) { r.heard = Date.now(); r.passed = 0; const p = await body.read(); if (p.done) break; const t = stats.heard = Date.now(); flow(n || !alone ? p.value.length : 0, t - came); came = t; d.set(p.value, n); r.n = n += p.value.length; stats.bytes += p.value.length; while (r.left.length && r.left[0].b - a <= n) { const j = r.left.shift(); keep(j, j.b - j.a === d.length ? d : d.slice(j.a - a, j.b - a)); } if (line.length) fill(); }
        if (r.left.length) { const j = r.left[0]; if (!j.solo || !n) throw Error('cut short'); r.left = []; end(j, null, d.slice(0, n)); }
      } catch (e) { x = e; }
      reads.delete(r); if (x) r.left.forEach(j => { const why = r.why; if (unwanted(j)) end(j, Error('not needed')); else if (why !== 'again' && why !== 'not needed' && ++j.tries > 2) end(j, why ? Error(why) : x); else { j.late = why === 'slow'; j.apart = !why; /* refused: ask piece by piece from now on, so that one bad piece doesn't take its neighbours with it */ if (why) back(j); else setTimeout(back, 400 * j.tries, j); } });
      tend();
    };
    const keep = (j, d) => { if (!j.solo) remember(j.key, d); shelf.put(j.key, d); end(j, null, d); };
    const nudge = loud => reads.forEach(r => { if (Date.now() - r.heard > (loud ? 1000 : 4000)) drop(r, 'again'); }); // the signal is back, or someone tapped Try again (loud): start over with whatever has been silent
    // bytes a up to b of a file: from memory, from the phone's storage, or from the network. fresh: only from the network. solo: a read of its own, and it may be shorter
    const bytes = (url, a, b, who, o = {}) => {
      const key = `${url}?${a}-${b - 1}`, j = coming.get(key); if (j && !o.fresh) { j.want.push(who); return j.p; }
      if (o.fresh) lose(key); else { const d = recall(key); if (d) return d; }
      const q = { url, a, b, key, want: [who], tries: 0, late: false, n: ++order, solo: o.solo }; q.p = new Promise((ok, no) => { q.ok = ok; q.no = no; }); coming.set(key, q);
      const ask = () => { if (unwanted(q)) return end(q, Error('not needed')); line.push(q); later(); };
      if (o.fresh) shelf.drop([key]).then(ask); else if (shelf.has(key)) shelf.get(key, b - a).then(d => { if (!d) return ask(); stats.kept++; remember(key, d); end(q, null, d); }); else ask();
      return q.p;
    };

    // --- the start of a file says where everything is. 24 KB hold it in every file seen; if one needs more, more is read, once
    const heads = new Map();
    const head = (path, who) => { let h = heads.get(path); if (h) { h.want?.push(who); return h; } const want = [who]; h = open(path, want).then(m => { h.want = null; return m; }, x => { heads.delete(path); throw x; }); h.want = want; heads.set(path, h); return h; };
    const all = want => ({ get gone() { return want.every(w => w.gone); }, get at() { return want.reduce((a, w) => w.gone ? a : Math.max(a, w.at), -Infinity); } }); // everyone in a list, as one
    const open = async (path, want) => {
      const url = new URL(STORE + path).href, who = all(want), b = await bytes(url, 0, START, who, { solo: true }); try { return parse(path, url, b); } catch (e) { if (!(e instanceof RangeError) || b.length < START) { shelf.forget(url); return parse(path, url, await bytes(url, 0, START, who, { solo: true, fresh: true })); } } // what was kept is no good: read it anew
      const c = await bytes(url, START, 4 * START, who, { solo: true }), d = new Uint8Array(START + c.length); d.set(b); d.set(c, START); try { return parse(path, url, d); } catch (e) { throw e instanceof RangeError ? Error('header too long') : e; }
    };
    const parse = (path, url, b) => {
      const v = new DataView(b.buffer, b.byteOffset, b.length); if (v.getUint16(0) !== 0x4949 || v.getUint16(2, true) !== 42) throw Error('not a map file');
      const size = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8, 16: 8 }, levels = []; let off = v.getUint32(4, true), geo = null;
      while (off) { const n = v.getUint16(off, true), t = {}; for (let i = 0; i < n; i++) { const p = off + 2 + 12 * i, ty = v.getUint16(p + 2, true), ct = v.getUint32(p + 4, true), z = size[ty] || 1; t[v.getUint16(p, true)] = [ty, ct, z * ct > 4 ? v.getUint32(p + 8, true) : p + 8]; }
        const arr = k => { if (!t[k]) return []; const [ty, ct, o] = t[k]; if (o + ct * size[ty] > b.length) throw new RangeError('more'); return Array.from({ length: ct }, (_, i) => ty === 3 ? v.getUint16(o + 2 * i, true) : ty === 4 ? v.getUint32(o + 4 * i, true) : ty === 12 ? v.getFloat64(o + 8 * i, true) : b[o + i]); };
        if (!((arr(254)[0] || 0) & 4)) { if (t[347][2] + t[347][1] > b.length) throw new RangeError('more'); levels.push({ w: arr(256)[0], h: arr(257)[0], tw: arr(322)[0], th: arr(323)[0], off: arr(324), len: arr(325), tables: b.slice(t[347][2], t[347][2] + t[347][1] - 2) }); }
        if (!geo) { const sc = arr(33550), tp = arr(33922), K = arr(34735), D = arr(34736), g = {}; for (let i = 4; i < K.length; i += 4) g[K[i]] = K[i + 1] === 34736 ? D[K[i + 3]] : K[i + 1] ? undefined : K[i + 3]; const f = project(g); geo = { old: g[2048] === 4267 || g[2048] === undefined, res: sc[0], px: (lat, lon) => { const [x, y] = f(lat, lon); return [tp[0] + (x - tp[3]) / sc[0], tp[1] + (tp[4] - y) / sc[1]]; } }; }
        off = v.getUint32(off + 2 + 12 * n, true); }
      levels.forEach(l => { l.s = levels[0].w / l.w; l.nx = Math.ceil(l.w / l.tw); }); return { path, url, levels, ...geo, at: (lat, lon) => geo.px(...(geo.old ? toOld(lat, lon) : [lat, lon])) };
    };

    // --- decoding
    const decode = (l, d) => createImageBitmap(new Blob([l.tables, d.subarray(2)], { type: 'image/jpeg' })).then(im => mend(im, l.s));
    // some scans came with thin white lines along the edges of their 512-pixel squares; fill those rows and columns from the ones beside them (judged only where both neighbours show the same flat tint, so ink is never mistaken for damage)
    // judge: which rows are such lines. y(r, t): how bright the spot t of row r is
    const judge = (len, lines, step, y) => { const out = []; for (let e = 0; e <= lines; e += step) { const up = e > 4 ? e - 5 : e + 8, dn = e + 5 < lines ? e + 5 : e - 8, bad = new Set(); for (let r = Math.max(0, e - 3); r < Math.min(lines, e + 4); r++) { let more = 0, sum = 0, n = 0, pale = 0; for (let t = 2; t < len; t += 4) { const u = y(up, t), v = y(dn, t), m = y(r, t); if (m > 708) pale++; if (Math.abs(u - v) > 30 || u + v > 1400) continue; n++; sum += m - (u + v) / 2; if (m - (u + v) / 2 > 20) more++; } if (sum > n * 24 && more > n * .8 && (n > len * .09 || (n > len / 60 && pale > len * .235))) bad.add(r); } if (bad.size) out.push(bad); } return out; };
    // only the strips along those edges are looked at (up to 8 pixels to either side); the whole piece is taken apart only when there is something to fill
    const strips = (im, len, lines, step, tall) => { const band = 17, n = Math.floor(lines / step) + 1, c = canvas(tall ? n * band : len, tall ? len : n * band, tall ? 'tall' : 'wide'), g = c.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, c.width, c.height); for (let i = 0; i < n; i++) { const from = Math.max(0, i * step - 8), h = Math.min(lines, i * step + 9) - from; tall ? g.drawImage(im, from, 0, h, len, i * band, 0, h, len) : g.drawImage(im, 0, from, len, h, 0, i * band, len, h); }
      const W = c.width, b = g.getImageData(0, 0, W, c.height).data; return judge(len, lines, step, (r, t) => { const i = Math.round(r / step), q = i * band + r - Math.max(0, i * step - 8), o = 4 * (tall ? t * W + q : q * W + t); return b[o] + b[o + 1] + b[o + 2]; }); };
    const mend = (im, s) => {
      const w = im.width, h = im.height, step = 512 / Math.round(s); if (step < 64 || !strips(im, w, h, step, false).length && !strips(im, h, w, step, true).length) return im;
      const c = canvas(w, h, 'mend'), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, w, h), b = d.data, p = new Uint32Array(b.buffer); let hits = 0;
      const pass = (len, lines, a, q) => judge(len, lines, step, (r, t) => { const o = 4 * (r * q + t * a); return b[o] + b[o + 1] + b[o + 2]; }).forEach(bad => { for (const r of bad) { let k = 1; while (k < 6 && (bad.has(r - k) || r - k < 0) && (bad.has(r + k) || r + k >= lines)) k++; const from = r - k >= 0 && !bad.has(r - k) ? r - k : r + k; if (from >= lines) continue; hits++; for (let t = 0; t < len; t++) p[r * q + t * a] = p[from * q + t * a]; } });
      pass(w, h, 1, w); pass(h, w, w, 1); if (!hits) return im; im.close?.(); stats.mended++; return createImageBitmap(d);
    };
    // decoded pieces, the last ones used: as many as a screen and a bit needs (each is 1 MB)
    const pieces = new Map(); let held = 0, busyPx = 0; // busyPx: of pieces someone is waiting for or drawing with
    const use = (m, l, i) => { const k = l.off[i] + m.url, q = pieces.get(k); if (q) { pieces.delete(k); pieces.set(k, q); if (!q.uses++) busyPx += q.px; } return q; };
    const image = (m, l, i, d, who) => {
      const k = l.off[i] + m.url, q = decode(l, d).catch(() => { stats.again++; return bytes(m.url, l.off[i], l.off[i] + l.len[i], who, { fresh: true }).then(d => decode(l, d)).catch(x => { if (!x.read) { heads.delete(m.path); shelf.forget(m.url); } throw x; }); }); // unreadable twice: nothing kept of this file is trusted any more
      q.px = l.tw * l.th; q.uses = 1; busyPx += q.px; held += q.px; pieces.set(k, q); q.catch(() => { if (pieces.get(k) === q) { pieces.delete(k); held -= q.px; } });
      while (held > ROOM * 512 * 512 && pieces.size > 1) { const f = pieces.keys().next().value, o = pieces.get(f); pieces.delete(f); held -= o.px; o.old = true; done(o, 0); } return q; };
    // a decoded piece is freed once it has left the cache and nobody is drawing with it
    const done = (q, n = 1) => { q.uses -= n; if (n && !q.uses) busyPx -= q.px; if (q.old && q.uses <= 0) q.then(im => im.close?.(), () => {}); };
    // squares whose pieces are all here are put together a few at a time, the most wanted first
    const ready = []; let making = 0; const turn = who => new Promise(ok => { ready.push({ who, ok }); call(); }), call = () => { while (making < TURNS && ready.length) { let b = 0; ready.forEach((q, i) => { if (q.who.at > ready[b].who.at) b = i; }); making++; ready.splice(b, 1)[0].ok(); } };

    // --- drawing: one sheet, cut at the edge of the map itself, onto a square of the web map (n = pixels; s.edge = [north, south, west, east], the printed corners of the sheet; s.off = how far the sheet has been moved, in degrees north and east)
    // finish(p) gets the pieces put together (p.o), how to lay them on the square (p.T, p.q, p.u, p.v) and the outline of the sheet there (p.cut), and must use them at once; it gets nothing when the sheet has nothing for the square
    let busy = 0; const make = async (n, z, x, y, s, who, finish) => {
      const [ou, ov] = s.off || [0, 0], m = await head(s.path, who), at = (a, b) => m.at(a - ou, b - ov), A = at(lat(y, z), lon(x, z)), B = at(lat(y, z), lon(x + 1, z)), C = at(lat(y + 1, z), lon(x, z)), D = at(lat(y + 1, z), lon(x + 1, z)), per = Math.hypot(B[0] - A[0], B[1] - A[1]) / n;
      let k = 0; while (k + 1 < m.levels.length && m.levels[k + 1].s <= per * 1.25) k++; const l = m.levels[k], q = l.s, xs = [A[0], B[0], C[0], D[0]], ys = [A[1], B[1], C[1], D[1]], cl = (v, a, b) => Math.max(a, Math.min(b, v));
      const [N, S, W, E] = s.edge, mx = (W + E) / 2, my = (N + S) / 2, cut = [[N, W], [N, mx], [N, E], [my, E], [S, E], [S, mx], [S, W], [my, W]].map(p => m.px(p[0] - ou, p[1] - ov));
      const x0 = Math.max(Math.min(...xs), Math.min(...cut.map(p => p[0]))) / q - 2, x1 = Math.min(Math.max(...xs), Math.max(...cut.map(p => p[0]))) / q + 2, y0 = Math.max(Math.min(...ys), Math.min(...cut.map(p => p[1]))) / q - 2, y1 = Math.min(Math.max(...ys), Math.max(...cut.map(p => p[1]))) / q + 2; if (x1 <= x0 || y1 <= y0) return finish(null);
      const c0 = cl(Math.floor(x0 / l.tw), 0, l.nx - 1), c1 = cl(Math.floor(x1 / l.tw), 0, l.nx - 1), ny = Math.ceil(l.h / l.th), r0 = cl(Math.floor(y0 / l.th), 0, ny - 1), r1 = cl(Math.floor(y1 / l.th), 0, ny - 1);
      const need = []; let mine = false, over = false;
      try {
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const i = r * l.nx + c; if (l.len[i]) need.push({ c, r, i, q: use(m, l, i) }); }
        // decoded as soon as it is here, unless too many lie decoded and waiting already
        need.forEach(p => { p.d = p.q ? null : Promise.resolve(bytes(m.url, l.off[p.i], l.off[p.i] + l.len[p.i], who)).then(d => { if (!over && !p.q && busyPx < ROOM * 512 * 512) p.q = use(m, l, p.i) || image(m, l, p.i, d, who); return d; }); });
        const there = await Promise.allSettled(need.map(p => p.d)), miss = there.find(p => p.status === 'rejected'); if (miss) throw miss.reason;
        await turn(who); mine = true; if (who.gone) throw Error('not needed');
        need.forEach((p, i) => { p.q ||= use(m, l, p.i) || image(m, l, p.i, there[i].value, who); }); const ims = await Promise.allSettled(need.map(p => p.q)), lost = ims.find(i => i.status === 'rejected'); if (lost) throw lost.reason;
        const o = canvas((c1 - c0 + 1) * l.tw, (r1 - r0 + 1) * l.th, 'sheet'), g = o.getContext('2d'); need.forEach((t, i) => g.drawImage(ims[i].value, (t.c - c0) * l.tw, (t.r - r0) * l.th));
        // sheet pixels -> square: solve from three corners (over one square the map is flat to well under a pixel)
        const ax = (B[0] - A[0]) / n, bx = (C[0] - A[0]) / n, ay = (B[1] - A[1]) / n, by = (C[1] - A[1]) / n, det = ax * by - bx * ay, T = [by / det, -ay / det, -bx / det, ax / det]; T.push(-(T[0] * A[0] + T[2] * A[1]), -(T[1] * A[0] + T[3] * A[1]));
        return finish({ o, T, q, u: c0 * l.tw * q, v: r0 * l.th * q, cut: cut.map(([u, v]) => [T[0] * u + T[2] * v + T[4], T[1] * u + T[3] * v + T[5]]) });
      } finally { over = true; need.forEach(p => { if (p.q) done(p.q); }); if (mine) { making--; call(); } }
    };
    const prepare = async (n, z, x, y, s, who, finish) => { busy++; try { return await make(n, z, x, y, s, who, finish).catch(e => { if (e.message === 'not needed' && !who.gone) return make(n, z, x, y, s, who, finish); throw e; }); } finally { if (!--busy) setTimeout(rest, 300); } };
    const rest = () => { if (!busy) shelf.save(() => !busy); };
    // out of sight for a while: what is only kept in case it is needed again is let go
    const shed = () => { [...pieces].forEach(([k, q]) => { pieces.delete(k); held -= q.px; q.old = true; done(q, 0); }); mem.clear(); memSize = 0; if (!busy) ['sheet', 'wide', 'tall', 'mend', 'square'].forEach(u => canvas(1, 1, u)); };
    return { prepare, head, sweep: tend, nudge, warm: shelf.open, save: () => shelf.save(), shed };
  };
  // lays the pieces on a square, cut along the edge of the sheet
  const lay = (ctx, p) => { ctx.save(); if (p.cut) { ctx.beginPath(); p.cut.forEach(([u, v], i) => ctx[i ? 'lineTo' : 'moveTo'](u, v)); ctx.closePath(); ctx.clip(); } ctx.imageSmoothingQuality = 'high'; ctx.transform(...p.T); ctx.transform(p.q, 0, 0, p.q, p.u, p.v); ctx.drawImage(p.o, 0, 0); ctx.restore(); };
  const scratch = make => { const have = {}; return (w, h, use) => { const c = have[use] ||= make(); if (use === 'sheet' || c.width !== w) c.width = w; if (c.height !== h) c.height = h; return c; }; };

  // ================================================== the worker ==================================================================
  // in:  { id, n, z, x, y, s, at } a square to make, { gone: [id] } not needed any more, { rank: [[id, at]] }, { nudge }, { save } write down what is waiting, { ping }
  // out: { ok, im } can this browser do it (and a tiny picture, to see that it can be handed over), { id, im } the finished picture, { id, im, p } the pieces of a square with the edge of the sheet in it, for the page to lay (cut in the worker, that edge would come out a shade different), { id, err, odd } (odd: it wasn't the line or the store, so the page should try), and with any of them { stats } what was counted since the last time
  if (typeof document === 'undefined' && typeof importScripts === 'function' && self.name === 'oldmaps') {
    let ok = false, tiny; try { tiny = new OffscreenCanvas(2, 2); tiny.getContext('2d').fillRect(0, 0, 1, 1); ok = typeof createImageBitmap === 'function' && !!tiny.transferToImageBitmap(); } catch {}
    const stats = count(), jobs = new Map(), say = (m, move) => { const d = {}; let any = false; for (const k in stats) if (stats[k]) { d[k] = stats[k]; stats[k] = 0; any = true; } if (any) m.stats = d; postMessage(m, move || []); }; let beat = 0;
    const canvas = scratch(() => new OffscreenCanvas(1, 1)), work = reader(stats, canvas);
    const covers = (cut, n) => { let way = 0; return cut.every((a, i) => { const b = cut[(i + 1) % cut.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return !l || [[0, 0], [n, 0], [0, n], [n, n]].every(p => { const d = (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / l; way ||= Math.sign(d); return d * way > 2; }); }); }; // the square lies well inside the sheet
    const go = async ({ id, n, z, x, y, s, at }) => {
      const who = { gone: false, at }; jobs.set(id, who); beat ||= setInterval(() => { if (stats.heard) say({}); }, 250); let m = { id }, move;
      try { await work.prepare(n, z, x, y, s, who, p => { if (!p) return; if (covers(p.cut, n)) { const c = canvas(n, n, 'square'); p.cut = null; lay(c.getContext('2d'), p); m.im = c.transferToImageBitmap(); } else { m.im = p.o.transferToImageBitmap(); p.o = null; m.p = p; } move = [m.im]; }); } catch (e) { m.err = e.message; m.odd = !e.read && e.message !== 'not needed'; }
      jobs.delete(id); if (!jobs.size) { clearInterval(beat); beat = 0; } try { say(m, move); } catch (e) { say({ id, err: e.message, odd: true }); }
    };
    onmessage = ({ data: m }) => { if (m.id) go(m); if (m.gone) { m.gone.forEach(id => { const w = jobs.get(id); if (w) w.gone = true; }); work.sweep(); } m.rank?.forEach(([id, at]) => { const w = jobs.get(id); if (w) w.at = at; }); if (m.nudge !== undefined) work.nudge(m.nudge); if (m.save) work.save(); if (m.shed) work.shed(); if (m.ping) say({}); };
    if (!ok) { say({ ok }); return null; }
    work.warm(); tiny.convertToBlob({ type: 'image/jpeg' }).then(createImageBitmap).then(im => say({ ok, im }, [im])).catch(() => say({ ok: false })); return null; // it must also be able to read a picture and to hand one over
  }

  // ================================================== the page's part =============================================================
  const stats = count(), page = () => document.createElement('canvas'), some = scratch(page); let here = null, hand = null, last = 0, quiet = 0, tick = 0, up = false, odd = 0, swept = null; // odd: squares the worker couldn't make, but the page could. swept: a hundred squares leave at once, one look at the end is enough
  const local = () => here ||= reader(stats, (w, h, use) => { if (use !== 'sheet') return some(w, h, use); const c = page(); c.width = w; c.height = h; return c; });
  const open = new Map(), given = new Set(), gone = () => Error('not needed');
  const alone = (n, z, x, y, s, who, from) => local().prepare(n, z, x, y, s, { get gone() { return who.gone; }, get at() { return who.at ?? from; } }, p => p ? ctx => { lay(ctx, p); p.o.width = 0; } : () => {});
  // The worker can't do it or has died: whatever it still had is done right here
  const lost = () => { if (!hand) return; hand.terminate(); hand = null; const l = [...open.values()]; open.clear(); l.forEach(j => j.who.gone ? j.no(gone()) : alone(...j.job, j.who, j.from).then(j.ok, j.no)); };
  const look = () => { // tells the worker what nobody needs any more, and what has become more or less wanted
    const off = [], at = []; open.forEach((j, id) => { if (j.who.gone) { off.push(id); open.delete(id); j.no(gone()); } else if (j.at !== (j.who.at ?? j.from)) at.push([id, j.at = j.who.at ?? j.from]); }); if (hand && (off.length || at.length)) hand.postMessage({ gone: off, rank: at });
    given.forEach(g => { if (g.who.gone) { g.im.close(); given.delete(g); } });
  };
  const watch = () => { tick = 0; look(); if (!hand || !open.size) return; if (++quiet > (up ? 5 : window.MAPSW ? 8 : 20)) return lost(); if (quiet > 1) hand.postMessage({ ping: 1 }); tick = setTimeout(watch, 1000); }; // it answers even when it has nothing new; silent for six seconds (twenty while it starts): it is gone
  const hear = ({ data: m }) => {
    quiet = 0; if (m.stats) for (const k in m.stats) stats[k] = k === 'heard' ? Math.max(stats[k], m.stats[k]) : stats[k] + m.stats[k]; if (m.ok === false) return lost(); up = true; if (!m.id) return m.im?.close();
    const j = open.get(m.id); open.delete(m.id); if (!j) return m.im?.close(); if (m.odd) return alone(...j.job, j.who, j.from).then(f => { if (++odd > 2) lost(); j.ok(f); }, j.no); if (m.err) return j.no(Error(m.err)); if (!m.im) return j.ok(() => {});
    const g = { who: j.who, im: m.im }; given.add(g); j.ok(ctx => { if (!given.delete(g)) return; if (m.p) lay(ctx, { ...m.p, o: m.im }); else ctx.drawImage(m.im, 0, 0); m.im.close(); });
  };
  // A picture of one sheet for one square: promises a function that paints it. who.gone: not needed any more. who.at: how much it is wanted, bigger is sooner; without it, the time of the call (as in Date.now())
  const prepare = (n, z, x, y, s, who) => {
    const from = Date.now(); if (!hand) return alone(n, z, x, y, s, who, from); if (who.gone) return Promise.reject(gone());
    return new Promise((ok, no) => { const id = ++last, j = { job: [n, z, x, y, s], who, from, at: who.at ?? from, ok, no }; open.set(id, j); if (!tick) { quiet = 0; tick = setTimeout(watch, 1000); } hand.postMessage({ id, n, z, x, y, s: { path: s.path, off: s.off, edge: s.edge }, at: j.at }); });
  };
  const draw = async (ctx, n, z, x, y, s) => (await prepare(n, z, x, y, s, {}))(ctx);
  if (typeof window !== 'undefined') {
    // the first of these maps needs a line to the store: open it now, while the page is still starting
    if (!window.CUT && document.head && !document.querySelector('link[rel="preconnect"][href^="https://prd-tnm"]')) { const l = document.createElement('link'); l.rel = 'preconnect'; l.crossOrigin = ''; l.href = new URL(STORE).origin; document.head.append(l); }
    const src = window.MAPSW || document.currentScript?.src; if (src && window.Worker && !window.CUT) try { hand = new Worker(src, { name: 'oldmaps' }); hand.onmessage = hear; hand.onerror = hand.onmessageerror = lost; } catch { hand = null; }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hand ? hand.postMessage({ save: 1 }) : here?.save(); });
  }
  return { prepare, draw, head: (path, who = {}) => local().head(path, { get gone() { return who.gone; }, at: who.at ?? Date.now() }), sweep: () => { swept ||= Promise.resolve().then(() => { swept = null; look(); here?.sweep(); }); }, nudge: loud => { hand?.postMessage({ nudge: !!loud }); here?.nudge(loud); }, shed: () => { hand?.postMessage({ shed: 1 }); here?.shed(); }, toOld, project, stats, tile: { lat, lon }, STORE };
})();
if (typeof module !== 'undefined') module.exports = OldMaps;
