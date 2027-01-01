// Old town maps, straight from the libraries. A library shows a scan as a plain picture, and volunteers have lined it up with today: to lie on the map it only has to be stretched, turned and cut to its outline.
// The phone does that itself, from small squares of the library's own picture server, as sharp as the screen can show and no sharper. more/w/ has the numbers for each map, and more/t/ those for the sheets of a set (bake.py makes both).
// When a library doesn't answer, the map comes ready-made from allmaps.xyz instead, as it used to, and the library is asked again the next time the map is opened.
const Town = kit => {
  const { L, map, file, Squares, M } = kit, LOW = navigator.deviceMemory <= 2, gone = () => Error('no longer needed'), wait = ms => new Promise(k => setTimeout(k, ms));
  const AGAIN = 60000; // a library that failed is left alone for this long
  const WAIT = 6000; // this long without a sign of life from a library, and the map comes the other way

  // --- the libraries' servers. A few questions at a time each, in the order they came; what nobody waits for any more is dropped ---
  const hosts = new Map(), hostOf = u => { const k = u.split('/')[2]; if (!hosts.has(k)) hosts.set(k, { k, most: k === 'allmaps.xyz' ? 8 : /loc\.gov|davidrumsey/.test(k) ? 4 : 6, on: 0, line: [], heard: 0, bad: 0, off: 0, now: new Set() }); return hosts.get(k); };
  const idle = q => { for (const w of q.who) if (!w.gone) return false; return true; };
  const fail = h => { if (h.k === 'allmaps.xyz' || h.off) return; h.off = Date.now(); console.warn('old map', h.k, 'does not answer'); h.now.forEach(a => a.abort()); h.line.splice(0).forEach(j => j.no(Error('server'))); };
  const turn = h => { while (h.on < h.most && h.line.length) { const j = h.line.shift(); if (idle(j.q)) { j.no(gone()); continue; } h.on++; load(j.q, h).then(j.ok, j.no).finally(() => { h.on--; turn(h); }); } };
  const load = async (q, h) => {
    const a = new AbortController(), own = h.k !== 'allmaps.xyz'; let from = Date.now(), seen = from, tick = from, late = false; h.now.add(a);
    // silent: nothing at all from this server, or three times as long nothing for this one square. While other pictures are still pouring in, the line is just full: then it may take twice as long
    const T = setInterval(() => { const now = Date.now(); if (now - tick > 2000) from = seen = now; tick = now; /* the page slept, not the library */ const ms = (own ? WAIT : 20000) * (now - OldMaps.stats.heard < 1500 ? 2 : 1); if (idle(q)) a.abort(); else if (now - Math.max(from, h.heard) > ms || now - seen > 3 * ms) { late = true; a.abort(); } }, 250);
    try {
      const r = await fetch(q.u, { signal: a.signal }); if (!own && Send.gone(r)) return null; if (!r.ok || Send.broken(r)) throw Object.assign(Error('HTTP ' + r.status), { only: [400, 404, 410].includes(r.status) }); // only this picture is gone, the server is fine
      const d = r.body.getReader(), out = []; for (let p; !(p = await d.read()).done;) { h.heard = seen = Date.now(); out.push(p.value); } h.bad = 0; return new Blob(out, { type: own ? 'image/jpeg' : r.headers.get('content-type') || '' }); // one library calls its pictures something else
    } catch (e) { if (idle(q)) throw gone(); if (own && navigator.onLine !== false && !e.only && (late || ++h.bad >= 4)) fail(h); throw late ? Error('silent') : e; } finally { clearInterval(T); h.now.delete(a); }
  };

  // --- pictures. Neighbouring squares of the map share them. Kept opened up to 5 million dots (20 MB; 2 million on a phone with little memory), and as they came, which is a twentieth of that, longer ---
  const pics = new Map(), files = new Map(), DOTS = LOW ? 2e6 : 5e6, BYTES = LOW ? 3e6 : 12e6; let dots = 0, bytes = 0;
  const sweep = () => { for (const [u, q] of pics) { if (dots <= DOTS) break; if (q.use || !q.n) continue; pics.delete(u); dots -= q.n; q.im.close(); } for (const [u, b] of files) { if (bytes <= BYTES) break; files.delete(u); bytes -= b.size; } };
  const take = (u, who) => {
    let q = pics.get(u); if (q) pics.delete(u); else {
      q = { u, who: new Set([who]), use: 0, n: 0, im: null }; const h = hostOf(u);
      q.p = (async () => { let b = files.get(u); if (b) files.delete(u); else { b = await new Promise((ok, no) => { h.line.push({ q, ok, no }); turn(h); }); if (b) bytes += b.size; } if (!b) return null; files.set(u, b); try { q.im = await createImageBitmap(b); } catch (e) { if (files.delete(u)) bytes -= b.size; throw e; } q.n = q.im.width * q.im.height; dots += q.n; setTimeout(sweep, 50); return q.im; })();
      q.p.catch(() => { if (pics.get(u) === q) pics.delete(u); });
    }
    pics.set(u, q); q.who.add(who); q.use++; return q;
  };
  // all of these pictures, or an error. They stay open for a second, which is plenty to paint them, or, with who.hold, until the one who asked lets go of them
  const all = async (L, who) => { const Q = L.map(u => take(u, who)); try { return await Promise.all(Q.map(q => q.p)); } finally { const free = () => { Q.forEach(q => q.use--); sweep(); }; if (who.hold) who.hold.push(free); else setTimeout(free, 1000); } };

  // --- a map on the ground -----------------------------------------------------------------------------------------------------
  // d: u, v the picture's address and the version of the rules its server speaks. w, h its size. t the edge of a square. s the coarsest step. m from picture dots to web map metres. o its outline in picture dots, O several. R the same in metres
  const lay = d => { const [a, b, c, e, f, g] = d.m || [], at = (p, q) => [a + b * p + c * q, e + f * p + g * q]; d.at = at; d.k = Math.sqrt(Math.abs(b * g - c * f)); d.R ||= (d.O || [d.o]).map(a => ring(a).map(p => at(...p))); const x = d.R.flat().map(p => p[0]), y = d.R.flat().map(p => p[1]); d.B = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; return d; };
  const ring = a => { const out = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) out.push([x += a[i], y += a[i + 1]]); return out; };
  // does the outline run through this piece of ground? If not, there is nothing to cut
  const crossed = (R, b) => R.some(p => p.some(([x, y], i) => { const [v, w] = p[i ? i - 1 : p.length - 1]; let s = 0, e = 1; for (const [o, d, lo, hi] of [[v, x - v, b[0], b[2]], [w, y - w, b[1], b[3]]]) { if (!d) { if (o < lo || o > hi) return false; continue; } const m = (lo - o) / d, n = (hi - o) / d; s = Math.max(s, Math.min(m, n)); e = Math.min(e, Math.max(m, n)); } return s <= e; }));
  // the library's squares that lie on a piece of ground b (left, bottom, right, top in metres) drawn at px dots a metre: [address, left, top, width, height in picture dots]
  const squares = (d, b, px) => {
    const [a, k, c, e, f, g] = d.m, D = k * g - c * f, X = [], Y = []; for (const x of [Math.max(b[0], d.B[0]), Math.min(b[2], d.B[2])]) for (const y of [Math.max(b[1], d.B[1]), Math.min(b[3], d.B[3])]) { X.push((g * (x - a) - c * (y - e)) / D); Y.push((k * (y - e) - f * (x - a)) / D); }
    // Of a set there are many sheets on a screen, and it is the number of questions that takes the time: there the squares may be twice as wide
    // the step: every second dot, every fourth ... as long as there is still at least one for each dot on the screen
    let s = 1; while (s < d.s && 2 * s * d.k * px <= 1.001) s *= 2; const n = d.t * (d.O && s * d.k * px < .85 && !LOW ? 2 : 1) * s, out = [], x0 = Math.max(0, Math.min(...X)), x1 = Math.min(d.w, Math.max(...X)), y0 = Math.max(0, Math.min(...Y)), y1 = Math.min(d.h, Math.max(...Y));
    for (let j = Math.floor(y0 / n); j * n < y1; j++) for (let i = Math.floor(x0 / n); i * n < x1; i++) {
      const x = i * n, y = j * n, w = Math.min(n, d.w - x), h = Math.min(n, d.h - y); if (x && w < s || y && h < s) continue; // a sliver along the edge, thinner than one dot on the screen
      const P = [d.at(x, y), d.at(x + w, y), d.at(x, y + h), d.at(x + w, y + h)], u = P.map(p => p[0]), v = P.map(p => p[1]); if (Math.min(...u) >= b[2] || Math.max(...u) <= b[0] || Math.min(...v) >= b[3] || Math.max(...v) <= b[1]) continue; // a turned map: beside this piece of ground
      out.push([`${d.u}/${x},${y},${w},${h}/${Math.ceil(w / s)},${d.v > 2 ? Math.ceil(h / s) : ''}/0/default.jpg`, x, y, w, h, Math.ceil(w / s), Math.ceil(h / s), h * Math.ceil(w / s) / w]); // version 2 is told only the width. For a narrow strip some servers then make it a little taller: the last number
    }
    return out;
  };
  const cut = (g, R, b, px) => { g.beginPath(); for (const p of R) { p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x - b[0]) * px, (b[3] - y) * px)); g.closePath(); } g.clip('evenodd'); };
  // Turned pictures side by side leave a hairline between them, where each covers its last dot only in part. So each is also drawn a dot larger, under all of them
  const paint = (d, b, px, S, I, edge) => g => {
    const [a, k, c, e, f, q] = d.m, r = 1 / (px * d.k), under = g.globalCompositeOperation === 'destination-over'; g.save(); if (edge) cut(g, d.R, b, px); g.transform(k * px, -f * px, c * px, -q * px, (a - b[0]) * px, (b[3] - e) * px); g.imageSmoothingQuality = 'low';
    const big = () => { if (S.length > 1) S.forEach(([, x, y, w, h], i) => g.drawImage(I[i], x - r, y - r, w + 2 * r, h + 2 * r)); }, exact = () => S.forEach(([, x, y, w, h], i) => g.drawImage(I[i], x, y, w, h));
    if (under) { exact(); big(); } else { big(); exact(); } g.restore();
  };
  // the same piece of ground the way it used to come: squares of allmaps.xyz. d.old: { u: address, n: dots along a square, x: the deepest zoom it has, cut: true when the outline is ours to cut }
  const old = async (d, b, px, who) => {
    const o = d.old, z = Math.max(0, Math.min(o.x, Math.round(Math.log2(2 * M * px / o.n)))), k = 2 * M / 2 ** z, S = [], l = Math.max(b[0], d.B[0]), r = Math.min(b[2], d.B[2]), lo = Math.max(b[1], d.B[1]), hi = Math.min(b[3], d.B[3]);
    for (let i = Math.floor((l + M) / k + 1e-6); i * k - M < r - 1e-6; i++) for (let j = Math.floor((M - hi) / k + 1e-6); M - j * k > lo + 1e-6; j++) S.push([o.u.replace('{z}', z).replace('{x}', i).replace('{y}', j), i * k - M, M - j * k]);
    // it answers with a picture of an error message when the library behind it is busy: then ask again, a little later each time
    const I = await Promise.all(S.map(async ([u]) => { for (let i = 1; ; i++) try { return (await all([i > 1 ? `${u}${u.includes('?') ? '&' : '?'}try=${i}` : u], who))[0]; } catch (x) { if (who.gone || i > 2) throw x; await wait(2500 * i); } }));
    return g => { g.save(); if (o.cut) cut(g, d.R, b, px); S.forEach(([, x, y], i) => I[i] && g.drawImage(I[i], (x - b[0]) * px, (b[3] - y) * px, k * px, k * px)); g.restore(); };
  };
  // What a piece of ground needs of one map: nothing, or one function that gets who (who.gone: no longer needed) and promises another that paints it
  const jobs = (d, b, px) => {
    if (d.B[0] >= b[2] || d.B[2] <= b[0] || d.B[1] >= b[3] || d.B[3] <= b[1]) return [];
    const edge = crossed(d.R, b); if (!edge && d.R.filter(p => kit.inside(p, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2)).length % 2 === 0) return [];
    const S = d.m ? squares(d, b, px) : [], h = d.m && hostOf(d.u);
    return [async who => {
      for (let i = 0; h && i < 2 && !h.off && !d.off; i++) try {
        const I = await all(S.map(s => s[0]), who); if (I.some((m, i) => Math.abs(m.width - S[i][5]) > 2 || m.height < S[i][6] - 2 || m.height > S[i][7] + 2)) { d.off = Date.now(); break; } // another picture than the one that was lined up
        d.bad = 0; return paint(d, b, px, S, I, edge);
      } catch (e) { if (who.gone) throw e; d.bad = (d.bad || 0) + 1; if (d.bad > 3) d.off = Date.now(); else await wait(400); }
      try { return await old(d, b, px, who); } catch (e) { if (!who.gone) { d.off = 0; if (h) h.off = 0; } throw e; } // neither way: the next try starts with the library again
    }];
  };
  // opened anew: the library gets another chance
  const fresh = d => { const h = d.m && hostOf(d.u), now = Date.now(); if (d.off && now - d.off > AGAIN) d.off = d.bad = 0; if (h?.off && now - h.off > AGAIN) h.off = h.bad = 0; };

  // --- one layer for a map or a set of sheets. stop.town(): promises a list of maps on the ground, the bottom one first ---
  const ground = c => { const k = 2 * M / 2 ** c.z; return [c.x * k - M, M - (c.y + 1) * k, (c.x + 1) * k - M, M - c.y * k]; };
  const Layer = Squares.extend({
    async jobs(c, box, n) { const b = ground(c), D = await this.stop.town(); if (!this.said) { this.said = true; D.forEach(fresh); } return D.flatMap(d => jobs(d, b, n / (b[2] - b[0]))); },
    onAdd(m) { this.said = false; return Squares.prototype.onAdd.call(this, m); },
    createTile(c, done) { const t = Squares.prototype.createTile.call(this, c, done); t.style.mixBlendMode = 'plus-lighter'; return t; }, // two squares that share an edge add up to a full one, at any zoom
    // zoomed while squares were on their way: the ones for the old zoom are dropped, and nothing more is fetched for them
    _abortLoading() { for (const k in this._tiles) { const q = this._tiles[k]; if (q.coords.z === this._tileZoom || q.loaded) continue; if (q.el.who) q.el.who.gone = true; q.el.width = 0; q.el.remove(); delete this._tiles[k]; this.fire('tileabort', { tile: q.el, coords: q.coords }); } },
  });
  // a picture of W by H dots of the ground b, to send or to print. In strips, two at a time, so that not all of a large one has to be open at once
  const draw = async (D, b, W, H, who) => {
    const c = document.createElement('canvas'), g = c.getContext('2d'), px = W / (b[2] - b[0]), rows = []; c.width = W; c.height = H; for (let y = 0; y < H; y += 400) rows.push([y, Math.min(H, y + 400)]); D.forEach(fresh);
    const go = async () => {
      for (let r; r = rows.shift();) {
        const [y, e] = r, s = [b[0], b[3] - e / px, b[2], b[3] - y / px], w = { get gone() { return who.gone; }, hold: [] };
        try { const P = await Promise.all(D.flatMap(d => jobs(d, s, px)).map(j => j(w))); g.save(); g.beginPath(); g.rect(0, y, W, e - y); g.clip(); g.translate(0, y); P.forEach(p => p(g)); g.restore(); } finally { const h = w.hold; w.hold = null; h.forEach(f => f()); }
      }
    };
    await Promise.all([go(), go()]); return c;
  };
  const maps = new Map(), one = (i, old) => { if (!maps.has(i)) maps.set(i, file(`more/w/${i}.json`).then(d => lay(Object.assign(d, { old }))).catch(x => { maps.delete(i); throw x; })); return maps.get(i); };
  Town.stats = { hosts, get dots() { return dots; }, get bytes() { return bytes; }, get open() { return pics.size; } }; // for the tests
  return { Layer, jobs, draw, one, lay, ground };
};
