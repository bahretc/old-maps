// More years, from counties, cities, universities and libraries: their own aerial photos, and town maps that were drawn for fire insurance.
// The lists are in more/, one per state, and cut into small squares of the earth in more/at/. Who made what is on sources.html. The pictures come straight from each office, but for two kinds of copies: the 42 old coast maps of Southern California (more/coast/), and photos and maps whose office's server fails now and then (more/own/, and a second folder of this project, old-maps-photos, for what doesn't fit here).
(window.YEARS ||= []).push(kit => {
  const { L, map, file, Tiles, Cut, Squares, cutUrl, fine, RATIO, M, within, changed } = kit, town = typeof Town === 'function' ? Town(kit) : null; // town.js: old maps that the phone lines up itself
  // rough boxes of the states, in the order they are looked at. us: the whole country, last
  const BOX = { nc: [-84.4, 33.7, -75.3, 36.7], va: [-83.8, 36.4, -75.1, 39.6], dc: [-77.2, 38.75, -76.85, 39.05], ca: [-124.6, 32.4, -114, 42.1], fl: [-87.8, 24.3, -79.8, 31.1], ny: [-79.8, 40.45, -71.8, 45.05], md: [-79.5, 37.85, -74.95, 39.75], sc: [-83.4, 32, -78.5, 35.25], ga: [-85.65, 30.3, -80.75, 35.05], pa: [-80.55, 39.7, -74.65, 42.3], tx: [-106.7, 25.8, -93.45, 36.55], us: [-125, 24, -66, 50] };
  // Only the lists for the ground around the spot are fetched. more/at/<latitude x 2>_<longitude x 2>.json has all there is in that half degree, and a crowded one comes in four quarters. split_more.py makes them and fills in these three:
  const HAVE = /* squares */ '-250 48,74,17 49,74,17 50,74,17 51,52,5,17,17 52,50,7,17,17 53,50,6,18,17 54,49,8,17,17 55,48,10,16,17 56,48,11,15,17 57,41,4,2,15,12,17 58,40,23,11,17 59,40,24,10,17 60,39,25,10,17 61,37,27,10,17 62,37,27,10,17 63,36,28,14,16 64,15,4,1,3,13,28,14,16 65,12,2,1,8,13,28,14,16 66,10,13,13,28,14,16 67,8,15,13,28,14,22 68,8,15,13,28,14,22 69,8,15,13,28,14,22 70,7,16,13,28,14,22 71,6,17,13,28,17,19 72,5,18,13,28,17,19 73,4,19,13,28,17,19 74,3,20,59,18 75,3,20,59,19 76,3,20,59,19 77,2,21,59,19 78,2,21,59,19 79,1,22,59,19 80,0,23,65,16 81,0,23,65,19 82,1,22,65,19 83,1,22,65,19 84,1,22,65,19 85,90,17 86,91,16 87,96,11 88,96,11 89,97,10 90,99,8' /* end */, CROWDED = /* crowded */ '55_-166 55_-165 56_-166 67_-237 67_-236 67_-169 68_-237 71_-158 75_-245 75_-156 75_-155 77_-155 77_-154 78_-154 78_-153 81_-149 81_-148' /* end */, US = /* us */ [{"i":"us-nhap","y":1980,"t":1988,"n":"1980s","s":"Aerial photo, plants look red","w":"the US Department of Agriculture, flown for the whole country in 1980 to 1988","c":"USDA-NRCS-NGCE & USDA-FSA-APFO","u":"https://apps.geo.fpac.usda.gov/nrcs-imagery/rest/services/ortho_imagery/nhap_1980_to_1987_75cm_colorbalance/ImageServer","a":"e","x":18,"p":1,"fly":1,"o":"It was taken on infrared film, which shows living plants in red."}] /* end */;
  const [WEST, ...ROWS] = HAVE.split(' '), row = new Map(ROWS.map(r => r.split(',').map(Number)).map(r => [r[0], r.slice(1)])), city = new Set(CROWDED.split(' '));
  const has = (i, j) => { const r = row.get(i) || []; let x = +WEST; for (let k = 0; k < r.length; k += 2) { if (j < (x += r[k])) return false; if (j < (x += r[k + 1])) return true; } return false; }; // a row: how many squares without a list, how many with one, in turn
  const square = (lat, lon) => { const [i, j, p, q] = [lat * 2, lon * 2, lat * 4, lon * 4].map(Math.floor); return !has(i, j) ? '' : city.has(`${i}_${j}`) ? `4/${p}_${q}` : `${i}_${j}`; };
  const lists = new Map(), list = k => { // a list that fails is asked for again. The last 40 squares are kept. now: someone waits for it
    let q = lists.get(k); if (q) { lists.delete(k); lists.set(k, q); return q; }
    const n = k[1] === '/' ? 4 : 2, [i, j] = k.slice(n === 4 ? 2 : 0).split('_').map(Number); lists.set(k, q = { x: j * 1e4 / n, y: i * 1e4 / n, l: null, now: false }); for (const [o, p] of lists) { if (lists.size <= 40) break; if (p.l) lists.delete(o); }
    q.come = new Promise(done => { const go = n => file(`more/at/${k}.json`).then(d => { for (const e of Object.values(d).flat()) for (const o of e.S ? e.E : [e]) if (o.v) o.v = o.v.map(v => v / 1e4); q.l = d; done(); if (q.now) changed(); }, () => { q.lost = true; setTimeout(go, [4000, 15000, 60000][Math.min(n, 2)], n + 1); }); go(0); }); return q;
  };
  const ring = (a, k, x = 0, y = 0) => { const out = []; for (let i = 0; i < a.length; i += 2) out.push([(x += a[i]) / k, (y += a[i + 1]) / k]); return out; };
  // is there something of this one at the spot? v: its box. F: its outline, as far as this square needs it, unpacked when a spot in its box is first asked for: every line of it to the right of the spot turns outside into inside and back. H: rows of small squares, each run of rows that are alike once
  const G = .0009, over = (e, x, y, q) => {
    if (x < e.v[0] || x > e.v[2] || y < e.v[1] || y > e.v[3]) return false;
    if (e.H) { const w = e.gc || G, H = e.H, c = Math.floor(x / w) - H[1]; let r = Math.floor(y / w) - H[0]; if (r < 0) return false; for (let i = 2; i < H.length; i += 2 + 2 * H[i + 1]) { if (r >= H[i]) { r -= H[i]; continue; } for (let k = i + 2, n = k + 2 * H[i + 1]; k < n; k += 2) if (c >= H[k] && c <= H[k + 1]) return true; return false; } return false; }
    if (!e.F) return true;
    const f = e.f ||= (([start, turns, ...lines]) => { let t = q.y; return { start, turns: turns.map(d => (t += d) / 1e4), lines: lines.map(a => ring(a, 1e4, q.x, q.y)) }; })(e.F); let r = !!f.start;
    for (const t of f.turns) if (t <= y) r = !r; for (const p of f.lines) for (let i = 1; i < p.length; i++) { const [a, b] = p[i], [d, o] = p[i - 1]; if ((b > y) !== (o > y) && x < (d - a) * (y - b) / (o - b) + a) r = !r; } return r;
  };
  // a set of a thousand sheets that differ only in their year, their name and the ground they cover comes as one entry. S: what they share, E: the outlines, R: one row a sheet
  const fill = (v, n) => typeof v === 'string' ? v.replace(/\{n\}/g, n).replace(/\{m\}/g, String(n).toLowerCase()) : v;
  const found = (L, x, y, q) => L.flatMap(e => { if (!e.S) return over(e, x, y, q) ? [e] : []; const on = e.E.map(o => over(o, x, y, q)); return e.R.filter(r => on[r[2]]).map(r => r.e ||= (([n, y, j, t]) => ({ ...Object.fromEntries(Object.entries(e.S).map(([k, v]) => [k, fill(v, n)])), y, ...(t && { t }), v: e.E[j].v }))(r)); });

  // --- is there a picture of this spot? Where only a rough box is known, get one small picture of the ground around it and remember which parts are filled. null: not known yet ---
  const merc = (lat, lon) => [lon / 180 * M, Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI * M], grids = new Map(), N = 64, CELL = 2000, dumb = new Map(); // dumb: how often in a row a server didn't give one
  const look = (e, lat, lon) => {
    const [x, y] = merc(lat, lon); let k, u, fx, fy;
    if (e.a === 't') { const z = Math.min(Math.max(15, e.mz || 0, e.k === 'p' && e.sm ? Math.floor(e.sm) : 0), e.x || 15), n = 2 ** z, tx = (x + M) / (2 * M) * n, ty = (M - y) / (2 * M) * n, X = Math.floor(tx), Y = Math.floor(ty); k = `${e.i} ${z}/${X}/${Y}`; fx = tx - X; fy = ty - Y; u = () => address(e).replace(/\{z(?:-(\d+))?\}/, (_, d) => z - (d || 0)).replace('{x}', X).replace('{y}', Y); }
    else { const X = Math.floor(x / CELL), Y = Math.floor(y / CELL); k = `${e.i} ${X}/${Y}`; fx = x / CELL - X; fy = 1 - (y / CELL - Y); u = () => cutUrl(e.u, { rule: e.r, layers: e.m, map: e.a === 'm', grid: e.G, bands: e.B, paint: e.R, clear: e.a === 'm', dpi: 12 }, [X * CELL, Y * CELL, (X + 1) * CELL, (Y + 1) * CELL].join(), 2 * N, 2 * N); }
    if (!grids.has(k)) {
      grids.set(k, null); for (const o of grids.keys()) { if (grids.size <= 400) break; if (grids.get(o) !== null) grids.delete(o); }
      const host = e.u.split('/')[2]; (async () => {
        for (let i = 0; i < 2; i++) try {
          const b = await within(15000, signal => fetch(u(), { signal }).then(a => Send.gone(a) ? null : a.ok && !Send.broken(a) ? a.blob() : Promise.reject(Error(a.status)))); if (!b) { grids.set(k, false); changed(); return; }
          const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(await createImageBitmap(b), 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, f = new Uint8Array(N * N);
          let clear = 0; for (let j = 0; j < f.length; j++) if (!d[4 * j + 3]) clear++; const paper = e.k === 'p' && clear > 0; /* see-through where there is nothing: then white is the map's own paper */
          const as = new Map(), hue = j => d[4 * j] << 16 | d[4 * j + 1] << 8 | d[4 * j + 2]; for (let j = 0; j < f.length; j++) if (d[4 * j + 3] > 0) as.set(hue(j), (as.get(hue(j)) || 0) + 1);
          /* one exact color over a fifth of the picture is no ground and no paper: it is what the server paints where it has nothing */
          for (let j = 0; j < f.length; j++) { const v = d[4 * j] + d[4 * j + 1] + d[4 * j + 2]; f[j] = d[4 * j + 3] > 0 && (paper || (v > 12 && v < 753 && (e.k === 'p' || as.get(hue(j)) * 5 < f.length))) ? 1 : 0; } grids.set(k, f); dumb.delete(host); changed(); return;
        } catch {} const t = dumb.get(host) || 0; dumb.set(host, t + 1); changed(); setTimeout(() => { grids.delete(k); changed(); }, Math.min(30000 * 2 ** t, 480000)); // asked again after half a minute, then less and less often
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
  const oim = u => u[0] === '!' ? `https://allmaps.xyz/{z}/{x}/{y}.webp?url=${FIX}${u.slice(1)}.json` : u.replace(/(\{y\})\.png\?/, '$1.webp?').replace(/^(https:\/\/allmaps\.xyz\/.+)\.png$/, '$1.webp'); // their server also draws WebP: a tenth of the size of PNG, and still see-through outside the sheet
  const TILE = /\/cog\/tiles\/WebMercatorQuad\/\{z\}\/\{x\}\/\{y\}\.\w+\?tilesize=\d+&/;
  const sets = new Map(), set = e => { if (!sets.has(e.q)) sets.set(e.q, file(`more/t/${e.q}.json`).then(d => d.s.map(([u, b, m, w]) => { const s = { u: u[0] === '!' ? `https://allmaps.xyz/{z}/{x}/{y}@2x.webp?url=${FIX}${u.slice(1)}.json` : oim(d.u + u + (d.v || '')), b: b.map(v => v / 1e5), m: m.map(a => ring(a, 1e5)) }, [l, dn] = merc(s.b[1], s.b[0]), [r, t] = merc(s.b[3], s.b[2]); s.B = [l, dn, r, t]; s.d = Math.max(r - l, t - dn); s.w = TILE.test(s.u); if (town && d.a) s.t = plate(s, w, d.a); return s; })).catch(x => { sets.delete(e.q); throw x; })); return sets.get(e.q); };
  // for town.js. A sheet: [name of its picture, width, height, where its first dot lies (cm from the corner of the sheet's box), four numbers in millionths of a metre, its outline in dots, which of the set's servers a]. Without them allmaps.xyz draws it
  const plate = (s, w, a) => { const o = { R: s.m.map(p => p.map(([lon, lat]) => merc(lat, lon))), old: { u: s.u, n: 512, x: 18, cut: true } }; if (!w) return town.lay(o); const [name, W, H, x, y, p, q, r, t, O, i] = w, v = a[i || 0]; let c = 1; while (c < 64 && Math.min(W, H) >= 128 * c) c *= 2; return town.lay({ old: o.old, O, u: v.u + name + (v.x || ''), v: v.v, w: W, h: H, t: 512, s: c, m: [s.B[0] + x / 100, p / 1e6, q / 1e6, s.B[1] + y / 100, r / 1e6, t / 1e6] }); };
  // the maps of an entry on the ground, the bottom one first. Its numbers don't come: allmaps.xyz knows them too
  const grounds = async e => { if (e.q) return (await set(e)).map(s => s.t); const old = { u: address(e), n: 256, x: e.x }; try { return [await town.one(e.i, old)]; } catch { const [a, b, c, d] = e.v, [l, m] = merc(b, a), [r, t] = merc(d, c); return [town.lay({ old, R: [[[l, m], [r, m], [r, t], [l, t]]] })]; } };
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
  const newest = e => { if (!e.j || now.has(e.j)) return Promise.resolve(); return kit.answer(`https://oldinsurancemaps.net/map/${e.j}/main-content/tilejson`, 8000).then(d => { if (/^https:\/\/tiles\.oldinsurancemaps\.net\//.test(d.tiles?.[0])) now.set(e.j, d.tiles[0]); }).catch(() => {}); };
  // own: of this one the page has a copy, in squares of 512 dots, down to this level. o2: the copy is in the second folder. It lies underneath and does until close up. From there the office's own, sharper picture goes on top when it comes, and if it doesn't, the copy stays. Where the copy is the sharper one, the office is not asked at all.
  // And the other way around: when a square of the copy doesn't come, or the copy says nothing for a while, or has nothing at all on this screen, the office is asked at every distance. Both stay on the map and both are asked again by themselves, so whichever is back first is seen
  const mine = e => `${e.o2 ? 'https://bahretc.github.io/old-maps-photos/' : 'more/own/'}${e.i}/{z}/{x}/{y}.webp?tilesize=512`, ill = [0, 0]; // ill: until when each of the two folders counts as down. Till then the next years ask the office at once
  const both = (e, own, top, near) => {
    const g = L.layerGroup(), n = e.o2 ? 1 : 0, o = top.options; let T = 0;
    const open = down => { if (down) ill[n] = Date.now() + 6e4; if (o.minZoom === 11) return; o.minZoom = 11; if (top._map) top._resetView(); };
    const look = () => { const S = kit.squares(own); if (S.some(s => s.t.bad)) open(true); else if (S.length && S.every(s => s.t.none)) open(); };
    const hush = () => clearTimeout(T), wait = () => { hush(); T = setTimeout(() => { if (kit.squares(own).some(s => s.t.wait)) g.opa ? open(true) : wait(); }, /2g|3g/.test(navigator.connection?.effectiveType) ? 15000 : 6000); };
    o.minZoom = Date.now() < ill[n] ? 11 : near; own.on('loading tileload', wait).on('load remove', hush).on('load tileerror', look);
    g.main = own; g.top = top; g.parts = [own, top]; g.parts.forEach(p => g.addLayer(p)); return g;
  };
  // Some sets have their closest squares only in parts, and a missing one would leave a gap. So the finest level that is there everywhere (e.xf) lies underneath, and every closer one on top of it where it has something
  const steps = (e, top, edge) => {
    const g = L.layerGroup(), at = z => z - fine.zoomOffset; g.parts = []; for (let z = e.xf; z < e.x; z++) g.parts.push(new Tiles(address(e), { ...fine, minZoom: z > e.xf ? at(z) - .5 : 11, maxNativeZoom: at(z), plain: !!e.pl, sure: sure(e), ...edge }));
    top.options.minZoom = at(e.x) - .5; g.parts.push(top); g.main = g.parts[0]; g.top = top; g.parts.forEach(p => { if (e.l) p.on('add', () => { p.getContainer().style.filter = e.l; }); g.addLayer(p); }); return g;
  };
  const sure = e => e.ok && address(e).replace('{z}', e.ok[0]).replace('{x}', e.ok[1]).replace('{y}', e.ok[2]); // ok: a square that this server surely has. It tells a spot without a picture from a server that is down, where a page may not ask why
  // lj: such a photo has a few dots of pure black or white, which its server takes for holes, so it sends heavy see-through squares. Well inside its outline a JPG does. b: left, bottom, right, top in web map metres
  const sound = (e, b) => { const [l, d, r, t] = b.split(',').map(Number); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = lonX(l + (r - l) * i / 4), y = latY(d + (t - d) * j / 4), k = square(y, x), q = k && lists.get(k), o = q?.l && Object.values(q.l).flat().find(o => o.i === e.i); if (!o || !over(o, x, y, q)) return false; } return true; };
  const make = e => { // edge: nothing is asked for outside the map's own box
    const edge = e.v && { bounds: L.latLngBounds([e.v[1], e.v[0]], [e.v[3], e.v[2]]) }, big = (u, x) => new Tiles(u, { tileSize: 256, minZoom: 11, maxZoom: 19, maxNativeZoom: Math.min(18, x), keepBuffer: 1, crossOrigin: true, ...edge });
    let l; if (e.A && town) l = new town.Layer(stop(e), { minZoom: e.q ? Math.max(11, e.z - 1) : 11, maxNativeZoom: e.A, bounds: L.latLngBounds([e.v[1], e.v[0]], [e.v[3], e.v[2]]) }); else if (e.q) l = new Sheets(stop(e), { minZoom: Math.max(11, e.z - 1) }); else if (e.a === 't') { l = /tilesize=512/.test(e.u) ? big(address(e), e.x) : new Tiles(address(e), { ...fine, maxNativeZoom: e.x - fine.zoomOffset, plain: !!e.pl, sure: sure(e), ...edge }); if (e.j && !now.has(e.j)) newest(e).then(() => { if (address(e) !== l._url) { l.setUrl(address(e)); l.quick?.setUrl(address(e)); } }); } else l = new Cut(e.u, { rule: e.r, layers: e.m, map: e.a === 'm', grid: e.G, bands: e.B, paint: e.R, gaps: e.b0, plain: !!e.pl, ...(e.nz && { maxNativeZoom: e.nz }), ...(e.lj && { lite: b => sound(e, b) }), ...(e.lm && { [e.lm % 2 ? 'mask' : 'small']: b => e.lm < 3 && sound(e, b) }) });
    if (e.own) return both(e, big(mine(e), e.own), l, Math.min(e.x - 1, e.a === 't' ? 99 : (e.nz || 17) + Math.log2(Math.min(1.5, RATIO))) < e.own + .3 ? 30 : e.own + .5); // 30: never, the copy is as sharp. And a half, or Leaflet asks for squares half a zoom earlier and drops them again
    if (e.xf) return steps(e, l, edge); if (e.l) l.on('add', () => { l.getContainer().style.filter = e.l; }); return l;
  };
  const flown = e => async c => { // the day a government photo was taken, from the list of its server
    const [x, y] = merc(c.lat, c.lng), d = await kit.answer(`${e.u}/query?geometry=${x.toFixed(0)},${y.toFixed(0)}&geometryType=esriGeometryPoint&inSR=3857&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json`, 8000);
    const t = (d.features || []).map(f => Object.entries(f.attributes).find(([k, v]) => /date/i.test(k) && v)).filter(Boolean).map(q => q[1])[0]; if (!t) return ''; const m = String(t).match(/^(\d{4})-?(\d\d)-?(\d\d)/), D = m ? new Date(Date.UTC(m[1], m[2] - 1, m[3])) : new Date(+t); return D.getUTCFullYear() > 1970 && D.getUTCFullYear() < 1995 ? `The photo in the middle of the screen was taken on ${D.toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })}.` : '';
  };
  const stops = new Map(), stop = e => { let s = stops.get(e.i); if (!s) stops.set(e.i, s = sort(e)); return s; }, sort = e => ({ np: !!(e.np || e.pl && !e.own), plain: !!e.pl && !e.own, // np: its owner’s rules don’t clearly allow a printed copy
   
    key: 'x-' + e.i, it: e, kind: e.k ? 'plan' : 'photo', year: e.y, name: e.n, say: e.s, from: e.w, credit: e.c, more: e.o, link: e.h, fire: !!e.b, less: e.d, near: e.q ? e.z : e.mz ? e.mz - fine.zoomOffset : 0, /* mz: its server has nothing for farther out */ small: e.sm || 0, wide: (w => w < 99 ? w : 0)(Math.min(e.a === 't' && !e.q && e.x <= 13 ? e.x : 99, e.wz ? e.wz - 1.3 : 99)), // wide: a map of a whole region, either coarse or far off, that is not worth a place on the bar when we are close
    look: e.l, flown: e.fly && flown(e), gap: e.p || !e.v ? null : (lat, lon) => { const k = square(lat, lon), q = k && lists.get(k); if (!q?.l) return false; const o = Object.values(q.l).flat().find(o => o.i === e.i); return !o || !over(o, lon, lat, q); }, // gap: nothing of it at this spot, as far as the list of that square is here
    cut: e.a !== 't' && e.u, map: e.a === 'm', grid: e.G, bands: e.B, paint: e.R, rule: e.r, layers: e.m, get tiles() { return e.a === 't' ? address(e) : null; }, max: e.x, low: e.xf, own: e.own ? [mine(e), e.own] : null, make: () => make(e),
    ...(e.q && { draw: async (b, W, H, { grab }) => { const c = document.createElement('canvas'), g = c.getContext('2d'), px = W / (b[2] - b[0]), z = Math.max(14, Math.min(18, Math.round(Math.log2(2 * M * px / 512) + .3))) + (e.zo || 0); c.width = W; c.height = H; const q = parts(await set(e), b, px, z), im = await Promise.all(q.map(c => grab(c.u))); q.forEach((c, i) => lay(g, c, im[i], b, px)); return c; } }),
    ...(e.A && town && { town: () => grounds(e), draw: async (b, W, H, { job }) => town.draw(await grounds(e), b, W, H, job.who) }),
  });
  // the squares just past the edge are fetched once the map rests, so that the next short move doesn't have to wait
  const NEAR = .04; let rest = 0; map.on('moveend', () => { clearTimeout(rest); if (!navigator.connection?.saveData) rest = setTimeout(() => { const c = map.getCenter(); [-NEAR, 0, NEAR].forEach(a => [-NEAR, 0, NEAR].forEach(o => { const k = square(c.lat + a, c.lng + o); if (k) list(k); })); }, 2500); });
  let last = []; // what the spot in the middle of the map had last. While the list of a new square is on its way, those whose box holds the new spot stay, so the years on the bar don't come and go
  const inBox = (k, x, y) => x >= BOX[k][0] && y >= BOX[k][1] && x <= BOX[k][2] && y <= BOX[k][3];
  kit.soon = (lat, lon) => { const k = square(lat, lon), q = k && list(k); return q && !q.l && !q.lost ? q.come : null; }; // asks for the list of a spot ahead of time. A promise that it is here, or null if it is already or if it didn't come
  return { due: (lat, lon) => { const k = square(lat, lon); return !!k && !lists.get(k)?.l; }, at(lat, lon) {
    const out = [], k = square(lat, lon), q = k && list(k), mid = map._loaded && map.getCenter(), own = mid && Math.abs(mid.lat - lat) + Math.abs(mid.lng - lon) < .1, here = !k ? [] : q.l ? Object.keys(BOX).flatMap(s => q.l[s] && inBox(s, lon, lat) ? found(q.l[s], lon, lat, q) : []) : own ? last.filter(e => over({ v: e.v }, lon, lat)) : []; if (q && !q.l) q.now = true; else if (own) last = here;
    for (const e of inBox('us', lon, lat) && !Object.keys(BOX).some(s => s !== 'us' && inBox(s, lon, lat)) ? here.concat(US) : here) { const s = stop(e); s.check = e.p ? list => look(e, lat, lon) ?? (list && dumb.get((e.u || '').split('/')[2]) ? false : null) : null; out.push(s); }
    // the same photos from two servers (the state's copy and a federal one) are one year, not two: the one that is known to be here and is sharper stays
    const one = new Map(), rank = s => (s.check || s.it.i === 'us-nhap' ? 100 : 0) - (s.it.x || 0); for (const s of out) { const k = `${s.kind} ${s.name || s.year} ${s.say}`, o = one.get(k); if (!o) { one.set(k, s); continue; } const [a, b] = rank(s) < rank(o) ? [s, o] : [o, s]; one.set(k, a.check && a.check() === false ? b : a); }
    return [...one.values()]; } };
});
