// The bare ground, as lasers in airplanes measured it, with the trees, buildings and bridges taken off. Old roadbeds, railroad grades and ditches show, even under woods.
// Read straight from the elevation files of the US Geological Survey, a small piece at a time, and shaded right here. Nothing goes through a server of ours.
// This one file is both the page's part and, in a worker, the part that does the heavy work, so that the map stays smooth.
(() => {
  const R = Math.PI / 180, A = 6378137, E2 = .006694380022900787, E = Math.sqrt(E2), STORE = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/';
  const deg = (x, y) => [Math.atan(Math.sinh(y / A)) / R, x / A / R]; // web map metres to degrees
  // --- the two grids the files are cut on: one for the whole country, and UTM. GPS and these differ by a yard or two
  const albers = (() => {
    const q = p => { const s = Math.sin(p), e = E * s; return (1 - E2) * (s / (1 - e * e) - Math.log((1 - e) / (1 + e)) / (2 * E)); }, m = p => Math.cos(p) / Math.sqrt(1 - E2 * Math.sin(p) ** 2);
    const a = 29.5 * R, b = 45.5 * R, n = (m(a) ** 2 - m(b) ** 2) / (q(b) - q(a)), C = m(a) ** 2 + n * q(a), r = p => A * Math.sqrt(C - n * q(p)) / n, r0 = r(23 * R);
    return (lat, lon) => { const t = n * (lon + 96) * R, d = r(lat * R); return [d * Math.sin(t), r0 - d * Math.cos(t)]; };
  })();
  const utm = (z, lat, lon) => {
    const p = lat * R, s = Math.sin(p), c = Math.cos(p), e = E2, ep = e / (1 - e), n = A / Math.sqrt(1 - e * s * s), T = (s / c) ** 2, C = ep * c * c, a = (lon - 6 * z + 183) * R * c;
    const m = A * ((1 - e / 4 - 3 * e * e / 64 - 5 * e ** 3 / 256) * p - (3 * e / 8 + 3 * e * e / 32 + 45 * e ** 3 / 1024) * Math.sin(2 * p) + (15 * e * e / 256 + 45 * e ** 3 / 1024) * Math.sin(4 * p) - 35 * e ** 3 / 3072 * Math.sin(6 * p));
    return [5e5 + .9996 * n * (a + (1 - T + C) * a ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep) * a ** 5 / 120), .9996 * (m + n * s / c * (a * a / 2 + (5 - T + 9 * C + 4 * C * C) * a ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep) * a ** 6 / 720))];
  };
  const spotOf = (zone, lat, lon) => zone ? utm(zone, lat, lon) : albers(lat, lon);

  // --- which file holds a spot: squares of 10 km. First the seamless set for the whole country, else a single survey -------------
  const at = (rows, r, c) => { const l = rows[r]; if (l) for (let i = 0; i < l.length; i += 2) if (c >= l[i] && c < l[i] + l[i + 1].length) return l[i + 1][c - l[i]]; return -1; };
  const pad = (v, n) => String(v).padStart(n, '0');
  const sea = (n, e, day) => { const w = e < 0 ? 'w' : 'e', k = Math.abs(e), big = `n${pad(Math.floor(n / 10), 2)}${w}${pad(Math.floor(k / 10), 2)}`, own = `n${pad(n * 10, 4)}${w}${pad(k * 10, 4)}`; return `S1M/${big}/${own}/S1M_${own}_${day}.tif`; };
  const one = (z, x, y, p) => { const [name, kind] = Array.isArray(p) ? p : [p, 0]; return `1m/Projects/${name}/TIFF/${kind === 1 ? 'USGS_one_meter' : kind === 2 ? 'USGS_1m' : `USGS_1M_${z}`}_x${x}y${y}_${name}.tif`; };
  const find = (ix, lat, lon) => {
    const [x, y] = albers(lat, lon), n = Math.ceil(y / 1e4), e = Math.floor(x / 1e4), d = at(ix.s, n, e); if (d >= 0) return [sea(n, e, ix.d[d]), 0];
    const z = Math.floor((lon + 180) / 6) + 1; for (const k of [z, lon < 6 * z - 183 ? z - 1 : z + 1]) { if (!ix.z[k]) continue; const [X, Y] = utm(k, lat, lon), r = Math.ceil(Y / 1e4), c = Math.floor(X / 1e4), p = at(ix.z[k], r, c); if (p >= 0) return [one(k, c, r, ix.p[p]), k]; }
    return null;
  };
  if (typeof module !== 'undefined') { module.exports = { find, albers, utm, sea, one }; return; }

  // ================================================== the worker ==================================================================
  // It is given one picture after another to work out and answers with post(answer, what to hand over). Where no worker can start, the page runs it itself
  const reader = postMessage => {
    // --- reading: six pieces at a time, the newest first. A piece nobody waits for any more is dropped, a silent one is asked for again
    const line = [], going = new Set(), stopped = new Set(); let beat = 0;
    const heard = j => { j.at = Date.now(); if (j.at - beat > 400) { beat = j.at; postMessage({ heard: 1 }); } };
    const next = () => { while (going.size < 6 && line.length) { const j = line.pop(); if (!j.ids.size) j.no(Error('not needed')); else read(j); } };
    const read = async j => {
      going.add(j); j.ctl = new AbortController(); j.at = Date.now(); const T = setInterval(() => { if (Date.now() - j.at > 12000) j.ctl.abort(); }, 1000);
      try {
        const r = await fetch(STORE + j.path, { headers: { Range: `bytes=${j.a}-${j.b}` }, cache: 'no-store', signal: j.ctl.signal }); if (r.status !== 206) throw Error('HTTP ' + r.status);
        const d = new Uint8Array(j.b - j.a + 1), body = r.body.getReader(); let n = 0; for (;;) { const p = await body.read(); if (p.done) break; heard(j); d.set(p.value, n); n += p.value.length; }
        if (n < d.length && !j.head) throw Error('cut short'); j.ok(d);
      } catch (e) { if (!j.ids.size) j.no(Error('not needed')); else if (++j.tries > 2) j.no(e); else setTimeout(() => { line.push(j); next(); }, 500 * j.tries); }
      clearInterval(T); going.delete(j); next();
    };
    const pull = (path, a, b, ids, head) => { const j = { path, a, b, ids, head, tries: 0 }; j.done = new Promise((ok, no) => { j.ok = ok; j.no = no; }); line.push(j); setTimeout(next, 0); return j; };
    const quit = id => { stopped.add(id); [...line, ...going].forEach(j => { if (j.ids.delete(id) && !j.ids.size && j.ctl) j.ctl.abort(); }); for (const t of tiles.values()) t.ids.delete(id); };

    // --- a file: its smaller copies, and where their squares lie
    const heads = new Map(), head = (path, id) => {
      let h = heads.get(path); if (h) { h.j.ids.add(id); return h.p; } const j = pull(path, 0, /USGS_1M_|^S1M/.test(path) ? 16383 : 32767, new Set([id]), true);
      h = { j, p: j.done.then(b => {
        const v = new DataView(b.buffer), size = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 }; if (v.getUint16(0) !== 0x4949 || v.getUint16(2, true) !== 42) throw Error('not an elevation file'); const L = []; let o = v.getUint32(4, true), g = null;
        while (o) {
          const n = v.getUint16(o, true), t = {}; for (let i = 0; i < n; i++) { const p = o + 2 + 12 * i, ty = v.getUint16(p + 2, true), ct = v.getUint32(p + 4, true); t[v.getUint16(p, true)] = [ty, ct, (size[ty] || 1) * ct > 4 ? v.getUint32(p + 8, true) : p + 8]; }
          const arr = k => { if (!t[k]) return []; const [ty, ct, q] = t[k]; if (q + ct * size[ty] > b.length) throw Error('header too long'); return Array.from({ length: ct }, (_, i) => ty === 3 ? v.getUint16(q + 2 * i, true) : ty === 12 ? v.getFloat64(q + 8 * i, true) : v.getUint32(q + 4 * i, true)); };
          g ||= { res: arr(33550)[0], x: arr(33922)[3], y: arr(33922)[4] }; L.push({ w: arr(256)[0], h: arr(257)[0], tw: arr(322)[0], th: arr(323)[0], how: arr(259)[0], pre: arr(317)[0] || 1, off: arr(324), len: arr(325) }); o = v.getUint32(o + 2 + 12 * n, true);
        }
        L.forEach((l, i) => { l.i = i; l.res = g.res * Math.round(L[0].w / l.w); l.nx = Math.ceil(l.w / l.tw); if (l.how !== 5) throw Error('packed another way'); }); return { path, L, x: g.x, y: g.y };
      }) }; heads.set(path, h); h.p.catch(() => heads.delete(path)); return h.p;
    };

    // --- unpacking: LZW, as TIFF files use it, then the numbers put back together from their differences
    const from = new Int32Array(4100), long = new Int32Array(4100);
    const lzw = (d, size) => {
      const out = new Uint8Array(size); let p = 0, n = 0, bits = 9, next = 258, s0 = -1, l0 = 0; const end = d.length * 8 - 9;
      while (p <= end && n < size) {
        const b = p >> 3, code = (d[b] << 16 | (d[b + 1] || 0) << 8 | (d[b + 2] || 0)) >> 24 - bits - (p & 7) & (1 << bits) - 1; p += bits;
        if (code === 256) { bits = 9; next = 258; s0 = -1; continue; } if (code === 257) break;
        const s = n; let l = 1;
        if (code < 256) out[n++] = code; else { let q; if (code < next) { q = from[code]; l = long[code]; } else { if (s0 < 0) throw Error('damaged'); q = s0; l = l0 + 1; } if (n + l > size) l = size - n; for (let i = 0; i < l; i++) out[n + i] = out[q + i]; n += l; }
        if (s0 >= 0 && next < 4096) { from[next] = s0; long[next++] = l0 + 1; if (next === (1 << bits) - 1 && bits < 12) bits++; } s0 = s; l0 = l;
      }
      return out;
    };
    const heights = (d, l) => {
      const { tw: w, th: h } = l, raw = lzw(d, w * h * 4); if (l.pre === 1) return new Float32Array(raw.buffer); if (l.pre !== 3) throw Error('packed another way');
      const out = new Uint32Array(w * h); for (let y = 0; y < h; y++) { const o = y * w * 4; for (let i = o + 1, e = o + 4 * w; i < e; i++) raw[i] += raw[i - 1]; for (let x = 0; x < w; x++) { const i = o + x; out[y * w + x] = raw[i] << 24 | raw[i + w] << 16 | raw[i + 2 * w] << 8 | raw[i + 3 * w]; } } return new Float32Array(out.buffer);
    };
    // squares of heights, newest last, kept to about 48 MB. Neighbors in the file are read in one piece
    const tiles = new Map(); let held = 0;
    const want = (f, l, list, id) => {
      const fresh = [], out = list.map(i => { const k = `${f.path} ${l.i} ${i}`; let t = tiles.get(k); if (t) { tiles.delete(k); tiles.set(k, t); t.ids.add(id); t.run?.ids.add(id); } else { t = { k, ids: new Set([id]), n: 0 }; tiles.set(k, t); if (l.len[i]) fresh.push([i, t]); else t.p = Promise.resolve(null); } return [i, t]; });
      fresh.sort((a, b) => l.off[a[0]] - l.off[b[0]]);
      for (let a = 0, b; a < fresh.length; a = b) {
        const at = l.off[fresh[a][0]], to = i => l.off[fresh[i][0]] + l.len[fresh[i][0]]; b = a + 1; while (b < fresh.length && l.off[fresh[b][0]] - to(b - 1) < 4096 && to(b) - at < 2.5e6) b++;
        const j = pull(f.path, at, to(b - 1) - 1, new Set([id])); fresh.slice(a, b).forEach(([i, t]) => {
          t.run = j; t.p = j.done.then(d => { const v = heights(d.subarray(l.off[i] - at, l.off[i] - at + l.len[i]), l); t.run = null; if (tiles.get(t.k) === t) { held += t.n = v.length; for (const [k, q] of tiles) { if (held <= 12e6) break; if (!q.n || q.ids.size) continue; held -= q.n; tiles.delete(k); } } return v; });
          t.p.catch(() => { if (tiles.get(t.k) === t) tiles.delete(t.k); });
        });
      }
      return out;
    };

    // --- one picture: the heights at every dot (and one dot around it), then the light on them
    const STEP = 32, work = async j => {
      const { id, b, w, h } = j, N = w + 2, H = h + 2, dx = (b[2] - b[0]) / w, dy = (b[3] - b[1]) / h, px = dx * Math.cos(deg(0, (b[1] + b[3]) / 2)[0] * R), nx = Math.ceil(N / STEP) + 1, ny = Math.ceil(H / STEP) + 1;
      const parts = await Promise.all(j.files.map(async ([path, zone]) => {
        const f = await head(path, id), l = f.L.filter(l => l.res <= 1.45 * px).pop() || f.L[0], C = new Float64Array(nx * ny), Q = new Float64Array(nx * ny); if (stopped.has(id)) throw Error('not needed');
        let c0 = 1e9, c1 = -1e9, r0 = 1e9, r1 = -1e9; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const [la, lo] = deg(b[0] + (x * STEP - .5) * dx, b[3] - (y * STEP - .5) * dy), [X, Y] = spotOf(zone, la, lo), c = C[y * nx + x] = (X - f.x) / l.res - .5, r = Q[y * nx + x] = (f.y - Y) / l.res - .5; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
        c0 = Math.max(0, Math.floor(c0)); r0 = Math.max(0, Math.floor(r0)); c1 = Math.min(l.w - 1, Math.ceil(c1) + 1); r1 = Math.min(l.h - 1, Math.ceil(r1) + 1); if (c0 > c1 || r0 > r1) return null;
        const list = []; for (let r = Math.floor(r0 / l.th); r <= Math.floor(r1 / l.th); r++) for (let c = Math.floor(c0 / l.tw); c <= Math.floor(c1 / l.tw); c++) list.push(r * l.nx + c);
        const cw = c1 - c0 + 1, V = new Float32Array(cw * (r1 - r0 + 1)).fill(NaN);
        await Promise.all(want(f, l, list, id).map(async ([i, t]) => { const v = await t.p; if (!v) return; const tx = i % l.nx * l.tw, ty = Math.floor(i / l.nx) * l.th, x0 = Math.max(c0, tx), x1 = Math.min(c1, tx + l.tw - 1), y1 = Math.min(r1, ty + l.th - 1); for (let y = Math.max(r0, ty); y <= y1; y++) V.set(v.subarray((y - ty) * l.tw + x0 - tx, (y - ty) * l.tw + x1 - tx + 1), (y - r0) * cw + x0 - c0); }));
        for (let i = 0; i < V.length; i++) if (V[i] < -9000) V[i] = NaN; return { V, C, Q, c0, r0, c1, r1, cw };
      }));
      if (stopped.has(id)) throw Error('not needed'); const Z = new Float32Array(N * H).fill(NaN);
      for (const p of parts) { if (!p) continue; const { V, C, Q, c0, r0, c1, r1, cw } = p; let gaps = 0;
        for (let y = 0; y < H; y++) { const a = Math.floor(y / STEP), v = y / STEP - a; for (let x = 0; x < N; x++) { const i = y * N + x; if (Z[i] === Z[i]) continue; const k = Math.floor(x / STEP), u = x / STEP - k, n = a * nx + k, m = n + nx, mix = K => (K[n] * (1 - u) + K[n + 1] * u) * (1 - v) + (K[m] * (1 - u) + K[m + 1] * u) * v; let c = mix(C), r = mix(Q); if (c < c0 - 1 || c > c1 + 1 || r < r0 - 1 || r > r1 + 1) { gaps++; continue; }
          c = Math.min(c1, Math.max(c0, c)); r = Math.min(r1, Math.max(r0, r)); const ci = Math.min(c1 - 1, Math.floor(c)), ri = Math.min(r1 - 1, Math.floor(r)), s = c - ci, t = r - ri, q = (ri - r0) * cw + ci - c0; const z = (V[q] * (1 - s) + V[q + 1] * s) * (1 - t) + (V[q + cw] * (1 - s) + V[q + cw + 1] * s) * t; if (z === z) Z[i] = z; else gaps++; } } if (!gaps) break; }
      const out = light(Z, N, H, px); postMessage({ id, out }, [out]);
    };
    // Small steps in the ground are drawn stronger than big ones, so an old roadbed shows on flat land and a mountainside doesn't turn black. Light from the northwest, with some from the sides; edges and ditches get a little extra
    const light = (Z, N, H, px) => {
      const w = N - 2, h = H - 2, out = new Uint32Array(w * h), k = 1 / (2 * px), S = Math.SQRT1_2;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y + 1) * N + x + 1, z = Z[i]; if (z !== z) continue; const l = Z[i - 1], r = Z[i + 1], u = Z[i - N], d = Z[i + N], L = l === l ? l : z, Rr = r === r ? r : z, U = u === u ? u : z, D = d === d ? d : z;
        const gx = (Rr - L) * k, gy = (U - D) * k, s = Math.sqrt(gx * gx + gy * gy), f = 7 / (1 + 4.5 * s), X = gx * f, Y = gy * f, q = S / Math.sqrt(1 + X * X + Y * Y);
        const a = 1 + (X - Y) * S, b = 1 - Y, c = 1 + X, e = 1 - (X + Y) * S, m = (.55 * (a > 0 ? a : 0) + .18 * (b > 0 ? b : 0) + .18 * (c > 0 ? c : 0) + .09 * (e > 0 ? e : 0)) * q / S;
        const v = (4 * z - L - Rr - U - D) / (px * Math.sqrt(px)) * .5, t = Math.max(22, Math.min(252, 38 + 168 * Math.pow(m, 1.15) + Math.max(-34, Math.min(30, v * 60)))) | 0; out[y * w + x] = 0xff000000 | t << 16 | t << 8 | t;
      }
      return out.buffer;
    };
    return j => { if (j.stop) { quit(j.id); return; } work(j).catch(e => postMessage({ id: j.id, err: e.message })).then(() => { for (const t of tiles.values()) t.ids.delete(j.id); stopped.delete(j.id); }); };
  };
  if (typeof document === 'undefined') { const go = reader((m, give) => postMessage(m, give || [])); onmessage = e => go(e.data); return; }

  // ================================================== the page =====================================================================
  const KEY = 'x-ground', SRC = document.currentScript?.src || 'ground.js'; let ix = null, getting = null, made = null, early = !!window.BARE || location.hash.includes('ground'), load = () => {}; try { early ||= !location.hash && /,ground/.test(sessionStorage.getItem('spot')); } catch {}
  const index = file => getting ||= file('ground/index.json').then(d => (ix = d), e => { getting = null; throw e; });
  // --- handing work to the worker
  // the worker starts with the first picture, and goes half a minute after the last one is no longer on screen: it holds on to a lot of heights
  let hand = null, count = 0, tick = 0, rest = 0, shown = false; const open = new Map();
  const heard = m => { if (m.heard) { OldMaps.stats.heard = Date.now(); return; } const j = open.get(m.id); if (!j) return; open.delete(m.id); m.err ? j.no(Error(m.err)) : j.ok(new ImageData(new Uint8ClampedArray(m.out), j.w, j.h)); };
  const alone = () => { const go = reader(m => setTimeout(heard, 0, m)); hand = { postMessage: go, terminate() {} }; };
  const hire = () => {
    let w, first = true; const mine = []; try { w = new Worker(window.WORKERS?.ground || SRC); } catch { alone(); return; }
    // one that never said a word couldn't be loaded: then the page does the work. One that breaks down later is replaced with the next picture
    w.onmessage = e => { first = false; heard(e.data); }; w.onerror = () => { w.terminate(); if (hand !== me) return; if (first) { alone(); mine.forEach(j => hand.postMessage(j)); return; } const all = [...open.values()]; open.clear(); hand = null; all.forEach(j => j.no(Error('the ground reader stopped'))); };
    const me = hand = { postMessage(j) { if (first) mine.push(j); w.postMessage(j); }, terminate: () => w.terminate() };
  };
  const leave = () => { clearTimeout(rest); if (hand && !shown) rest = setTimeout(() => { if (open.size) return leave(); hand?.terminate(); hand = null; }, 30000); };
  const ask = (b, w, h, who) => new Promise((ok, no) => {
    const pts = new Map(); for (let i = 0; i < 9; i++) for (let k = 0; k < 9; k++) { const f = find(ix, ...deg(b[0] + (b[2] - b[0]) * i / 8, b[1] + (b[3] - b[1]) * k / 8)); if (f) pts.set(f[0], f); }
    if (!pts.size) { ok(null); return; }
    if (!hand) hire(); if (!shown) leave();
    const id = ++count; open.set(id, { ok, no, who, w, h }); hand.postMessage({ id, b, w, h, files: [...pts.values()].sort((p, q) => !!p[1] - !!q[1]) });
    tick ||= setInterval(() => { open.forEach((j, id) => { if (j.who?.gone) { open.delete(id); hand?.postMessage({ id, stop: 1 }); j.no(Error('not needed')); } }); if (!open.size) { clearInterval(tick); tick = 0; } }, 250);
  });
  const stopOf = kit => made ||= (() => {
    const { Squares, M, RATIO } = kit, Ground = Squares.extend({ options: { maxNativeZoom: 17 }, async jobs(c, box, n) { const k = 2 * M / 2 ** c.z, b = [c.x * k - M, M - (c.y + 1) * k, (c.x + 1) * k - M, M - c.y * k]; return [who => ask(b, n, n, who).then(im => g => { if (im) g.putImageData(im, 0, 0); })]; } });
    return { key: KEY, kind: 'photo', bare: true, year: new Date().getFullYear() - 1, name: 'Bare ground', tag: 'Ground', noun: '', say: 'No trees or buildings, just the shape of the land', from: 'the US Geological Survey', credit: 'USGS 3D Elevation Program', less: 999, near: 13, small: 0, wide: 0,
      more: 'Airplanes measured the ground with a laser, most of it since 2010, and the trees, buildings and bridges were taken off by computer. Old roads, railroad beds, ditches and earthworks can show up, even under woods. The light comes from the northwest, and small steps are drawn stronger than they are.',
      make() { return new Ground(this); }, async draw(b, W, H, { job }) { const im = await ask(b, W, H, job.who), c = document.createElement('canvas'); c.width = W; c.height = H; if (im) c.getContext('2d').putImageData(im, 0, 0); return c; } };
  })();
  // --- a year on the bar, once it is asked for, and in the list of every year
  // The list of files is not small, so it comes when it is needed: for a link to the bare ground, the Layers panel, or the list of every year
  (window.YEARS ||= []).push(kit => { load = () => { if (!ix) index(kit.file).then(kit.changed, () => {}); }; return { at(lat, lon) { if (!ix) { if (early) load(); return []; } return find(ix, lat, lon) ? [stopOf(kit)] : []; } }; });
  // --- and a switch of its own
  (window.EXTRAS ||= []).push(kit => {
    const { $, map, tell, hear, go, watch } = kit, sw = $('#ground'); let last = null, now = null;
    watch.push(s => { now = s; if (s && s.key !== KEY) last = s; sw.setAttribute('aria-pressed', s?.key === KEY); if (shown !== (s?.key === KEY)) { shown = !shown; leave(); } });
    for (const q of ['#now', '#layers']) for (const e of ['pointerdown', 'click']) $(q).addEventListener(e, load, { passive: true }); addEventListener('hashchange', e => { early ||= /,ground/.test(e.newURL); });
    sw.onclick = async () => {
      if (now?.key === KEY) { kit.drop(KEY); if (last) go(last, () => {}); setTimeout(kit.changed, 700); return; }
      try { await index(kit.file); } catch { tell('The list of ground pictures didn’t load.', 'Try again', () => sw.click(), 0); return; }
      const c = map.getCenter(); if (!find(ix, c.lat, c.lng)) { tell('No picture of the bare ground here yet.', '', null, 6000); return; } go(stopOf(kit), () => {});
    };
    return { key: KEY, find: (la, lo) => ix && find(ix, la, lo) };
  });
})();
