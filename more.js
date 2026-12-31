// More years, from counties, cities, universities and libraries: their own aerial photos, and town maps that were drawn for fire insurance.
// The lists are in more/, one per state. Who made what is on sources.html. Nothing is copied: the pictures come straight from each office.
(window.YEARS ||= []).push(kit => {
  const { L, map, file, Tiles, Cut, Squares, cutUrl, fine, M, inside, within, changed } = kit;
  // rough boxes: which list to get. us: the whole country, looked at last
  const BOX = { nc: [-84.4, 33.7, -75.3, 36.7], va: [-83.8, 36.4, -75.1, 39.6], dc: [-77.2, 38.75, -76.85, 39.05], ca: [-124.6, 32.4, -114, 42.1], fl: [-87.8, 24.3, -79.8, 31.1], ny: [-79.8, 40.45, -71.8, 45.05], md: [-79.5, 37.85, -74.95, 39.75], sc: [-83.4, 32, -78.5, 35.25], ga: [-85.65, 30.3, -80.75, 35.05], pa: [-80.55, 39.7, -74.65, 42.3], tx: [-106.7, 25.8, -93.45, 36.55], us: [-125, 24, -66, 50] };
  const lists = new Map(), list = k => { if (!lists.has(k)) { lists.set(k, null); const go = n => file(`more/${k}.json`).then(d => { lists.set(k, d.flatMap(rows)); changed(); }, () => setTimeout(go, [4000, 15000, 60000][Math.min(n, 2)], n + 1)); go(0); } return lists.get(k) || []; };
  const ring = (a, k) => { const out = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) out.push([(x += a[i]) / k, (y += a[i + 1]) / k]); return out; };
  const open = e => { if (e.f) { e.f = e.f.map(a => ring(a, 1e4)); const p = e.f.flat(), x = p.map(q => q[0]), y = p.map(q => q[1]); e.v = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; } else if (e.v) e.v = e.v.map(v => v / 1e4); if (e.g) e.g = new Map(e.g.map(r => [r[0], r.slice(1)])); return e; };
  // a set of a thousand sheets that differ only in their year, their name and the ground they cover comes as one entry. S: what they share, E: the outlines, R: one row a sheet
  const rows = e => { if (!e.S) return [open(e)]; const F = e.E.map(f => open({ f: e.K ? f.map(q => q.map(v => v * e.K)) : f })), fill = (v, n) => typeof v === 'string' ? v.replace(/\{n\}/g, n).replace(/\{m\}/g, String(n).toLowerCase()) : v; return e.R.map(([n, y, j, t]) => ({ ...Object.fromEntries(Object.entries(e.S).map(([k, v]) => [k, fill(v, n)])), y, ...(t && { t }), f: F[j].f, v: F[j].v })); };
  const G = .0009, over = (e, x, y) => { // is there something of this one at the spot? f: its outlines (a hole is an outline inside an outline). g: rows of small squares
    if (e.v && (x < e.v[0] || x > e.v[2] || y < e.v[1] || y > e.v[3])) return false;
    if (e.g) { const w = e.gc || G, r = e.g.get(Math.floor(y / w)), c = Math.floor(x / w); if (!r) return false; for (let i = 0; i < r.length; i += 2) if (c >= r[i] && c <= r[i + 1]) return true; return false; }
    return !e.f || e.f.filter(p => inside(p, x, y)).length % 2 > 0;
  };

  // --- is there a picture of this spot? Where only a rough box is known, get one small picture of the ground around it and remember which parts are filled. null: not known yet ---
  const merc = (lat, lon) => [lon / 180 * M, Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI * M], grids = new Map(), N = 64, CELL = 2000;
  const look = (e, lat, lon) => {
    const [x, y] = merc(lat, lon); let k, u, fx, fy;
    if (e.a === 't') { const z = Math.min(Math.max(15, e.mz || 0, e.k === 'p' && e.sm ? Math.floor(e.sm) : 0), e.x || 15), n = 2 ** z, tx = (x + M) / (2 * M) * n, ty = (M - y) / (2 * M) * n, X = Math.floor(tx), Y = Math.floor(ty); k = `${e.i} ${z}/${X}/${Y}`; fx = tx - X; fy = ty - Y; u = () => address(e).replace(/\{z(?:-(\d+))?\}/, (_, d) => z - (d || 0)).replace('{x}', X).replace('{y}', Y); }
    else { const X = Math.floor(x / CELL), Y = Math.floor(y / CELL); k = `${e.i} ${X}/${Y}`; fx = x / CELL - X; fy = 1 - (y / CELL - Y); u = () => cutUrl(e.u, { rule: e.r, layers: e.m, map: e.a === 'm', grid: e.G, bands: e.B, paint: e.R, clear: true }, [X * CELL, Y * CELL, (X + 1) * CELL, (Y + 1) * CELL].join(), 2 * N, 2 * N); }
    if (!grids.has(k)) {
      grids.set(k, null); for (const o of grids.keys()) { if (grids.size <= 400) break; if (grids.get(o) !== null) grids.delete(o); }
      (async () => {
        for (let i = 0; i < 2; i++) try {
          const b = await within(15000, signal => fetch(u(), { signal }).then(a => Send.gone(a) ? null : a.ok && !Send.broken(a) ? a.blob() : Promise.reject(Error(a.status)))); if (!b) { grids.set(k, false); changed(); return; }
          const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(await createImageBitmap(b), 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, f = new Uint8Array(N * N);
          let clear = 0; for (let j = 0; j < f.length; j++) if (!d[4 * j + 3]) clear++; const paper = e.k === 'p' && clear > 0; /* see-through where there is nothing: then white is the map's own paper */
          const as = new Map(), hue = j => d[4 * j] << 16 | d[4 * j + 1] << 8 | d[4 * j + 2]; for (let j = 0; j < f.length; j++) if (d[4 * j + 3] > 0) as.set(hue(j), (as.get(hue(j)) || 0) + 1);
          /* one exact color over a fifth of the picture is no ground and no paper: it is what the server paints where it has nothing */
          for (let j = 0; j < f.length; j++) { const v = d[4 * j] + d[4 * j + 1] + d[4 * j + 2]; f[j] = d[4 * j + 3] > 0 && (paper || (v > 12 && v < 753 && (e.k === 'p' || as.get(hue(j)) * 5 < f.length))) ? 1 : 0; } grids.set(k, f); changed(); return;
        } catch {} setTimeout(() => { grids.delete(k); changed(); }, 30000);
      })();
    }
    const f = grids.get(k); if (!f) return f === false ? false : null;
    // filled within about 200 feet of the spot? A map is mostly white paper: there, some ink within about 600 feet is enough
    const px = Math.min(N - 1, Math.floor(fx * N)), py = Math.min(N - 1, Math.floor(fy * N)), R = e.k === 'p' ? 9 : 3; let n = 0, t = 0;
    for (let j = Math.max(0, py - R); j <= Math.min(N - 1, py + R); j++) for (let i = Math.max(0, px - R); i <= Math.min(N - 1, px + R); i++) { t++; n += f[j * N + i]; }
    return n * (e.k === 'p' ? 20 : 2) >= t;
  };

  // --- town maps that are still in separate sheets: every sheet is cut to its own outline, or its margins would cover the next one ----
  const FIX = 'https://bahretc.github.io/old-maps/more/fix/'; // corrected records, which the map server reads from here: 30 atlas pages whose outline crossed itself, and single maps that had been lined up with the wrong places
  const oim = u => u[0] === '!' ? `https://allmaps.xyz/{z}/{x}/{y}.webp?url=${FIX}${u.slice(1)}.json` : u.replace(/(\{y\})\.png\?/, '$1.webp?'); // their server also draws WebP: a tenth of the size of PNG, and still see-through outside the sheet
  const TILE = /\/cog\/tiles\/WebMercatorQuad\/\{z\}\/\{x\}\/\{y\}\.\w+\?tilesize=\d+&/;
  const sets = new Map(), set = e => { if (!sets.has(e.q)) sets.set(e.q, file(`more/t/${e.q}.json`).then(d => d.s.map(([u, b, m]) => { const s = { u: u[0] === '!' ? `https://allmaps.xyz/{z}/{x}/{y}@2x.png?url=${FIX}${u.slice(1)}.json` : oim(d.u + u + (d.v || '')), b: b.map(v => v / 1e5), m: m.map(a => ring(a, 1e5)) }, [l, dn] = merc(s.b[1], s.b[0]), [r, t] = merc(s.b[3], s.b[2]); s.B = [l, dn, r, t]; s.d = Math.max(r - l, t - dn); s.w = TILE.test(s.u); return s; })).catch(x => { sets.delete(e.q); throw x; })); return sets.get(e.q); };
  // far out, one small picture of the whole sheet does for every square it touches: one request a sheet, not one for each square of each sheet
  const whole = (s, need) => s.u.replace(TILE, `/cog/preview.webp?max_size=${need <= 150 ? 128 : need <= 300 ? 256 : need <= 620 ? 512 : 1024}&`);
  const parts = (S, b, px, z) => { const far = [], close = []; for (const s of S) { if (s.B[0] >= b[2] || s.B[2] <= b[0] || s.B[1] >= b[3] || s.B[3] <= b[1]) continue; (s.w && s.d * px <= 1300 ? far : close).push(s); } return far.map(s => ({ s, u: whole(s, s.d * px), b: s.B })).concat(cuts(close, b, z)); };
  // pictures already fetched, newest last. Kept to about 24 million dots (100 MB) so that a phone does not run out of memory
  const pics = new Map(); let held = 0;
  const pic = u => {
    let o = pics.get(u); if (o) { pics.delete(u); pics.set(u, o); return o.p; } o = { n: 0 };
    o.p = (async () => { for (let i = 1; ; i++) try { const b = await within(20000 * i, signal => fetch(i > 1 ? `${u}${u.includes('?') ? '&' : '?'}try=${i}` : u, { signal }).then(r => Send.gone(r) ? null : r.ok && !Send.broken(r) ? r.blob() : Promise.reject(Error('HTTP ' + r.status)))), im = b && await createImageBitmap(b); if (im && pics.get(u) === o) { held += o.n = im.width * im.height; for (const [k, q] of pics) { if (held <= 24e6 || q === o) break; if (!q.n) continue; held -= q.n; pics.delete(k); } } return im; } catch (x) { if (i > 2) throw x; await new Promise(k => setTimeout(k, 500 * i)); } })();
    pics.set(u, o); o.p.catch(() => { if (pics.get(u) === o) pics.delete(u); }); return o.p;
  };
  const lonX = x => x / M * 180, latY = y => Math.atan(Math.sinh(y / M * Math.PI)) * 180 / Math.PI;
  // the sheets on a piece of ground (b: left, bottom, right, top in web map metres), as the server's squares of 512 dots
  const cuts = (S, b, z) => { const w = [lonX(b[0]), latY(b[1]), lonX(b[2]), latY(b[3])], k = 2 * M / 2 ** z, out = []; S.forEach(s => { if (s.b[0] >= w[2] || s.b[2] <= w[0] || s.b[1] >= w[3] || s.b[3] <= w[1]) return; const [l, d] = merc(Math.max(s.b[1], w[1]), Math.max(s.b[0], w[0])), [r, t] = merc(Math.min(s.b[3], w[3]), Math.min(s.b[2], w[2])); for (let i = Math.floor((l + M) / k + 1e-6); i * k - M < r - 1e-6; i++) for (let j = Math.floor((M - t) / k + 1e-6); M - j * k > d + 1e-6; j++) out.push({ s, u: s.u.replace('{z}', z).replace('{x}', i).replace('{y}', j), b: [i * k - M, M - (j + 1) * k, (i + 1) * k - M, M - j * k] }); }); return out; };
  const lay = (g, c, im, b, px) => { if (!im) return; const X = x => (x - b[0]) * px, Y = y => (b[3] - y) * px; g.save(); g.beginPath(); c.s.m.forEach(p => { p.forEach(([lon, lat], i) => { const [x, y] = merc(lat, lon); g[i ? 'lineTo' : 'moveTo'](X(x), Y(y)); }); g.closePath(); }); g.clip('evenodd'); g.drawImage(im, X(c.b[0]), Y(c.b[3]), (c.b[2] - c.b[0]) * px, (c.b[3] - c.b[1]) * px); g.restore(); };
  const Sheets = Squares.extend({ options: { maxNativeZoom: 18 }, async jobs(c, box, n) { const k = 2 * M / 2 ** c.z, b = [c.x * k - M, M - (c.y + 1) * k, (c.x + 1) * k - M, M - c.y * k]; return parts(await set(this.stop.it), b, n / k, c.z + (this.stop.it.zo || 0)).map(q => () => pic(q.u).then(im => g => lay(g, q, im, b, n / k))); } });

  // --- a source as a stop on the bar ---------------------------------------------------------------------------------------------
  const now = new Map(), address = e => oim(now.get(e.j) || e.u); // a joined town map gets a new address whenever the volunteers improve it. Theirs tells which one is the newest
  const newest = e => { if (!e.j || now.has(e.j)) return Promise.resolve(); return within(8000, signal => fetch(`https://oldinsurancemaps.net/map/${e.j}/main-content/tilejson`, { signal }).then(r => r.json())).then(d => { if (/^https:\/\/tiles\.oldinsurancemaps\.net\//.test(d.tiles?.[0])) now.set(e.j, d.tiles[0]); }).catch(() => {}); };
  const make = e => { // edge: nothing is asked for outside the map's own box
    let l; if (e.q) l = new Sheets(e.s_, { minZoom: Math.max(11, e.z - 1) }); else if (e.a === 't') { const big = /tilesize=512/.test(e.u); const edge = e.v && { bounds: L.latLngBounds([e.v[1], e.v[0]], [e.v[3], e.v[2]]) }; l = new Tiles(address(e), big ? { tileSize: 256, minZoom: 11, maxZoom: 19, maxNativeZoom: Math.min(18, e.x), keepBuffer: 1, crossOrigin: true, ...edge } : { ...fine, maxNativeZoom: e.x - fine.zoomOffset, plain: !!e.pl, ...edge }); if (e.j && !now.has(e.j)) newest(e).then(() => { if (address(e) !== l._url) l.setUrl(address(e)); }); } else l = new Cut(e.u, { rule: e.r, layers: e.m, map: e.a === 'm', grid: e.G, bands: e.B, paint: e.R, gaps: e.b0, plain: !!e.pl, ...(e.nz && { maxNativeZoom: e.nz }) });
    if (e.l) l.on('add', () => { l.getContainer().style.filter = e.l; }); return l;
  };
  const flown = e => async c => { // the day a government photo was taken, from the list of its server
    const [x, y] = merc(c.lat, c.lng), d = await within(8000, signal => fetch(`${e.u}/query?geometry=${x.toFixed(0)},${y.toFixed(0)}&geometryType=esriGeometryPoint&inSR=3857&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json`, { signal }).then(r => r.json()));
    const t = (d.features || []).map(f => Object.entries(f.attributes).find(([k, v]) => /date/i.test(k) && v)).filter(Boolean).map(q => q[1])[0]; if (!t) return ''; const m = String(t).match(/^(\d{4})-?(\d\d)-?(\d\d)/), D = m ? new Date(Date.UTC(m[1], m[2] - 1, m[3])) : new Date(+t); return D.getUTCFullYear() > 1970 && D.getUTCFullYear() < 1995 ? `The photo in the middle of the screen was taken on ${D.toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })}.` : '';
  };
  const stop = e => e.s_ ||= { np: !!(e.np || e.pl), plain: !!e.pl, // np: its owner’s rules don’t clearly allow a printed copy
   
    key: 'x-' + e.i, it: e, kind: e.k ? 'plan' : 'photo', year: e.y, name: e.n, say: e.s, from: e.w, credit: e.c, more: e.o, link: e.h, fire: !!e.b, less: e.d, near: e.q ? e.z : e.mz ? e.mz - fine.zoomOffset : 0, /* mz: its server has nothing for farther out */ small: e.sm || 0, wide: (w => w < 99 ? w : 0)(Math.min(e.a === 't' && !e.q && e.x <= 13 ? e.x : 99, e.wz ? e.wz - 1.3 : 99)), // wide: a map of a whole region, either coarse or far off, that is not worth a place on the bar when we are close
    look: e.l, flown: e.fly && flown(e),
    cut: e.a !== 't' && e.u, map: e.a === 'm', grid: e.G, bands: e.B, paint: e.R, rule: e.r, layers: e.m, get tiles() { return e.a === 't' ? address(e) : null; }, max: e.x, make: () => make(e),
    ...(e.q && { draw: async (b, W, H, { grab }) => { const c = document.createElement('canvas'), g = c.getContext('2d'), px = W / (b[2] - b[0]), z = Math.max(14, Math.min(18, Math.round(Math.log2(2 * M * px / 512) + .3))); c.width = W; c.height = H; const q = parts(await set(e), b, px, z), im = await Promise.all(q.map(c => grab(c.u))); q.forEach((c, i) => lay(g, c, im[i], b, px)); return c; } }),
  };
  return { due: (lat, lon) => Object.entries(BOX).some(([k, b]) => lon >= b[0] && lat >= b[1] && lon <= b[2] && lat <= b[3] && !lists.get(k)), at(lat, lon) { const out = []; for (const k in BOX) { const b = BOX[k]; if (lon < b[0] || lat < b[1] || lon > b[2] || lat > b[3]) continue; for (const e of list(k)) if (over(e, lon, lat)) { const s = stop(e); if (e.p) s.check = () => look(e, lat, lon); out.push(s); } }
    // the same photos from two servers (the state's copy and a federal one) are one year, not two: the one that is known to be here and is sharper stays
    const one = new Map(), rank = s => (s.it.p ? 100 : 0) - (s.it.x || 0); for (const s of out) { const k = `${s.kind} ${s.name || s.year} ${s.say}`, o = one.get(k); if (!o) { one.set(k, s); continue; } const [a, b] = rank(s) < rank(o) ? [s, o] : [o, s]; one.set(k, a.check && a.check() === false ? b : a); }
    return [...one.values()]; } };
});
