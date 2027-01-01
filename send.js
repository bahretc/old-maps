// A then-and-now picture to send: the year on screen above, today below, same ground, same scale. Made on the phone itself.
const Sends = (W, H) => {
  const M = 20037508.342789244, LIMIT = 30000, USGS = 'USGS and USDA', wait = ms => new Promise(k => setTimeout(k, ms));
  // One square of a photo. No photo of that spot (404) gives null and is fine. Anything else that goes wrong, or nine silent seconds, means asking again. job.who.gone: the picture was given up.
  const mute = url => /^https:\/\/s3\.wasabisys\.com\//.test(url) ? fetch(url, { method: 'HEAD', mode: 'no-cors' }).then(() => true, () => false) : Promise.resolve(false);
  // A server that has answered most of the others but stays silent on this one is asked a second time beside the first (now.often, now.slow: how many it was asked for, and how long the slowest answer took). The quicker one counts.
  const once = async (url, job, signal) => {
    const r = await fetch(url, { signal }); if (gone(r)) return null; if (!r.ok || broken(r)) throw Error('HTTP ' + r.status);
    const d = r.body.getReader(), out = []; for (let p; !(p = await d.read()).done;) { job.heard = Date.now(); out.push(p.value); } return createImageBitmap(new Blob(out, { type: r.headers.get('content-type') || '' }));
  };
  const grab = async (url, job, tries = 4) => {
    const host = url.split('/')[2], now = ((job.hosts ||= {})[host] ||= { often: 0, got: 0, slow: 0 }), again = i => i > 1 ? `${url}${url.includes('?') ? '&' : '?'}try=${i}` : url; now.often++;
    for (let i = 1; ; i++) {
      const from = Date.now(), all = []; let T = 0;
      try {
        const t = await new Promise((ok, no) => {
          let left = 0; const go = n => { const a = new AbortController(); all.push(a); left++; once(again(n), job, a.signal).then(ok, e => { if (!--left) no(e); }); }; go(i);
          T = setInterval(() => { const t = Date.now(); if (job.who.gone || t - Math.max(from, job.heard) > 9000) all.forEach(a => a.abort()); else if (all.length < 2 && now.got * 2 >= now.often && t - from > Math.max(1500, now.slow * 3)) go(i + 1); }, 250);
        });
        now.got++; now.slow = Math.max(now.slow, Date.now() - from); return t;
      } catch (e) { if (e instanceof TypeError && await mute(url)) return null; if (i >= tries || job.who.gone) throw e; } finally { clearInterval(T); all.forEach(a => a.abort()); }
      await wait((/allmaps\.xyz/.test(url) ? 2500 : 400) * i);
    }
  };
  let busy = 0; const breath = async () => { while (performance.now() - busy > 10) { await wait(0); if (performance.now() - busy > 10) { busy = performance.now(); return; } } }; // lets the page answer a tap when 10 ms have gone by
  const sheet = clear => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (!clear) { g.fillStyle = '#dfe2e4'; g.fillRect(0, 0, W, H); } return [c, g]; };
  // The ground the picture covers, in web map metres: [left, bottom, right, top]. It is the middle of the screen, moved just enough to hold the pin or the dot with room around it.
  // It sits on a grid, so the middle of what the photo servers are asked for is never the exact spot someone stands on.
  const flat = (lat, lon) => [lon / 180 * M, Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI * M];
  const ground = (lat, lon, wide, spot, tall) => {
    let [x, y] = flat(lat, lon); const w = wide / Math.cos(lat * Math.PI / 180), h = w * H / W, g = w / 20, k = w / W;
    if (spot) { const [p, q] = flat(...spot), hold = (v, a, b) => Math.max(a, Math.min(b, v)); x = hold(x, p + 140 * k - w / 2, p - 140 * k + w / 2); y = hold(y, q + (tall ? 200 : 150) * k - h / 2, q - 130 * k + h / 2); }
    const X = Math.round(x / g) * g, Y = Math.round(y / g) * g; return [X - w / 2, Y - h / 2, X + w / 2, Y + h / 2];
  };
  // old maps come from the page's own reader, drawn square by square straight at the size we need
  const map = async (stop, list, box, b, job) => { const [c, g] = sheet(), n = 270, cell = (b[2] - b[0]) / (W / n), z = Math.log2(2 * M / cell), fill = Pick.fill(await list, box, stop), jobs = []; for (let j = 0; j * n < H; j++) for (let i = 0; i * n < W; i++) jobs.push([i, j]);
    await Promise.all(jobs.map(async ([i, j]) => { const t = document.createElement('canvas'); t.width = t.height = n; const q = t.getContext('2d'); for (const s of fill) { const paint = await OldMaps.prepare(n, z, (b[0] + M) / cell + i, (M - b[3]) / cell + j, s, job.who); await breath(); paint(q); job.heard = Date.now(); } g.drawImage(t, i * n, j * n); })); return c; };
  let dull = 0; // the sharp photo server is slow or down at times; after a miss, leave it alone for five minutes
  const soon = (p, ms) => Promise.race([p, wait(ms).then(() => { throw Error('slow'); })]);
  // job.held: the squares the page has on screen already, by address. They are the very same ones, so they are not asked for again.
  // low: the finest level that is there everywhere, where the closer ones are there only in parts. From there up, each level lies on top of the one before. All of the lowest has to come. Closer squares that fail, or aren't there six seconds after it, are left out
  // Photos come as a whole sheet or not at all, so a square that didn't come never ends up as a gap in the picture: ready-made squares where there are some, one cut where a server makes them to order
  const tiles = async (url, max, b, job, low) => {
    const px = W / (b[2] - b[0]), top = Math.min(max, Math.max(1, Math.round(Math.log2(2 * M * px / 256) + .2))), level = (z, job) => { const [c, g] = sheet(true), k = 2 * M / 2 ** z, jobs = []; for (let i = Math.floor((b[0] + M) / k); i * k - M < b[2]; i++) for (let j = Math.floor((M - b[3]) / k); M - j * k > b[1]; j++) { const u = url.replace(/\{z(?:-(\d+))?\}/, (_, d) => z - (d || 0)).replace('{x}', i).replace('{y}', j); const h = job.held?.get(u); jobs.push((h ? breath().then(() => h.src === u ? h : grab(u, job)) : grab(u, job)).then(t => { if (t) g.drawImage(t, (i * k - M - b[0]) * px, (b[3] - M + j * k) * px, k * px + .6, k * px + .6); })); } return [c, jobs]; };
    if (!low || top <= low) { const [c, jobs] = level(top, job); await Promise.all(jobs); return c; }
    let over = false; const extra = { held: job.held, who: { get gone() { return over || job.who.gone; } }, get heard() { return job.heard; }, set heard(t) { job.heard = t; }, get hosts() { return job.hosts; }, set hosts(h) { job.hosts = h; } };
    const L = []; for (let z = low; z <= top; z++) L.push(level(z, z > low ? extra : job)); const more = Promise.allSettled(L.slice(1).flatMap(q => q[1]));
    try { await Promise.all(L[0][1]); await Promise.race([more, wait(6000)]); return pile(L.map(q => q[0])); } finally { over = true; }
  };
  const cut = async (p, b, job) => { const w = W / 3, h = H / 2, k = (b[2] - b[0]) / W, jobs = [], [c, q] = sheet(true); for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) jobs.push(grab(cutUrl(p.cut, p, [b[0] + i * w * k, b[3] - (j + 1) * h * k, b[0] + (i + 1) * w * k, b[3] - j * h * k].map(v => v.toFixed(2)).join(), w, h), job).then(t => { if (!t) throw Error('no photo'); q.drawImage(t, i * w, j * h, w, h); })); await Promise.all(jobs); return c; };
  // Of some photos the page has its own copy (s.own: its address and finest level). Where that is about as sharp as this picture can show, it does. Else the office's own goes on top if it comes in time: ten seconds when some of it is on the screen already, so its server answers, four when not.
  // A copy that says nothing for six seconds is not waited for any longer. And where neither was in time, the first of the two that comes is taken
  // A copy with nothing on it is none: its squares are gone. One with gaps gets the office's own underneath, in case those squares are missing only here
  const spare = async (s, b, job, live) => {
    const own = tiles(...s.own, b, job).then(c => { if (bare(c)) throw Error('no copy'); return c; }); let L = null; const office = () => { L ||= live(); L.catch(() => {}); return L; };
    const from = s.cut || s.tiles.split('{')[0], ms = [...(job.held?.keys() || [])].some(u => u.startsWith(from)) ? 10000 : 4000, timely = soon(own, 6000).catch(() => null), either = () => new Promise((ok, no) => { let n = 0; [own, office()].forEach(p => p.then(ok, e => { if (n++) no(e); })); });
    if (2 * M / 2 ** s.own[1] / 512 <= (b[2] - b[0]) / W * 1.35) { const c = await timely; return !c ? either() : whole(c) ? c : soon(office(), ms).then(t => pile([t, c]), () => c); }
    const l = (await Promise.all([timely, soon(office(), ms).catch(() => null)])).filter(Boolean); return l.length ? pile(l) : either();
  };
  // one picture from a server that cuts photos to order. o.map: it is a map service, which is asked in its own way. o.rule, o.layers: which of its photos. o.clear: see-through where there is nothing
  // Lee County, NC keeps its 1938 photo in the state's own grid of feet, but its server thinks they are degrees and can't turn them into anything else.
  // So ask in feet. This close to the middle of the state's grid, its north is within a fifth of a degree of ours, so a square of ground stays a square.
  const feet = (() => { const R = Math.PI / 180, A = 6378137, E = Math.sqrt(.00669438002290), m = p => Math.cos(p) / Math.sqrt(1 - (E * Math.sin(p)) ** 2), t = p => Math.tan(Math.PI / 4 - p / 2) / ((1 - E * Math.sin(p)) / (1 + E * Math.sin(p))) ** (E / 2);
    const p1 = (34 + 1 / 3) * R, p2 = (36 + 1 / 6) * R, n = Math.log(m(p1) / m(p2)) / Math.log(t(p1) / t(p2)), F = A * m(p1) / (n * t(p1) ** n), r0 = F * t(33.75 * R) ** n;
    return (x, y) => { const r = F * t(Math.atan(Math.sinh(y / A))) ** n, a = n * (x / A + 79 * R); return [(609601.2192024384 + r * Math.sin(a)) * 3937 / 1200, (r0 - r * Math.cos(a)) * 3937 / 1200]; }; })();
  const inFeet = box => { const [l, b, r, t] = box.split(',').map(Number), [p, q, u, v] = [feet(l, b), feet(r, b), feet(l, t), feet(r, t)]; return [p[0] + u[0], p[1] + q[1], q[0] + v[0], u[1] + v[1]].map(k => (k / 2).toFixed(2)).join(); };
  // Allmaps answers with a picture of an error message when the library behind it is busy, and calls it fine
  const broken = r => /^https:\/\/allmaps\.xyz\//.test(r.url) && /no-store/.test(r.headers.get('cache-control') || '');
  const gone = r => r.status === 404 || r.status === 204 || (r.status === 403 && /\.amazonaws\.com\//.test(r.url)); // there is no picture of that spot, and that is fine
  const cutUrl = (url, o, box, w, h) => url.startsWith('wms:') ? `${url.slice(4)}&service=WMS&version=1.1.1&request=GetMap&styles=&srs=EPSG:3857&bbox=${box}&width=${w}&height=${h}&format=image/${o.jpg ? 'jpeg' : (o.clear ? 'png' : 'vnd.jpeg-png') + '&transparent=true'}` : `${url}/${o.map ? 'export' : 'exportImage'}?bbox=${o.grid ? inFeet(box) : box}&bboxSR=${o.grid ? 4326 : 3857}&imageSR=${o.grid ? 4326 : 3857}&size=${w},${h}&format=${o.clear ? 'png32' : o.map || o.jpg ? 'jpg' : 'jpgpng'}&f=image${o.clear && o.map ? '&transparent=true' : ''}${o.dpi && o.map ? '&dpi=' + o.dpi : ''}${o.layers ? '&layers=' + o.layers : ''}${o.rule ? '&mosaicRule=' + encodeURIComponent(o.rule) : ''}${o.bands ? '&bandIds=' + o.bands : ''}${o.paint ? '&renderingRule=' + encodeURIComponent(o.paint) : ''}${o.gaps ? '&noData=0&noDataInterpretation=esriNoDataMatchAll' : ''}`;
  const pile = L => { const [c, g] = sheet(true); L.forEach(t => g.drawImage(t, 0, 0)); return c; };
  const small = c => { const t = document.createElement('canvas'); t.width = 90; t.height = 57; const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 90, 57); return g.getImageData(0, 0, 90, 57).data; };
  const whole = c => small(c).every((v, i) => i % 4 < 3 || v > 200), bare = c => small(c).every((v, i) => i % 4 < 3 || !v); // whole: nothing to see through, but for the faint seams between squares. bare: nothing on it
  // The photo, and whose it is (by). For today: the state's or the sharpest one if all of it came, over the national one where it has nothing; else the national one alone.
  // o.seen(): today's photo as the page shows it already, [canvas of the national one, canvas of the one on top], where that is at least as sharp as the national one. o.first(photo): gets what can be shown while the sharper one is still on its way
  const photo = async (s, b, job, o = {}) => {
    const lay = (...L) => { const [c, g] = sheet(); L.forEach(t => t && g.drawImage(t, 0, 0)); return c; }; if (s.kind !== 'today') { const [c, g] = sheet(), t = await (s.draw ? s.draw(b, W, H, { grab: u => grab(u, job), job }) : s.own ? spare(s, b, job, () => s.tiles ? tiles(s.tiles, s.max, b, job, s.low) : cut(s, b, job)) : s.tiles ? tiles(s.tiles, s.max, b, job, s.low) : cut(s, b, job)); if (s.look) g.filter = s.look; if (t) g.drawImage(t, 0, 0); g.filter = 'none'; return { c, by: [s.credit] }; }
    const usa = tiles('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}', 16, b, job).catch(() => null), own = s.tiles || s.map, fine = s.tiles ? soon(tiles(s.tiles, s.max, b, job), 15000) : s.map ? soon(cut({ cut: s.cut, map: true, clear: true }, b, job), 15000) : s.sharp && Date.now() > dull ? soon(cut({ cut: s.sharp }, b, job), o.first ? 8500 : 5000) : null;
    fine?.catch(() => {}); if (o.seen) await wait(60); // the window opens first
    const now = o.seen?.(); if (now) await breath(); const seen = now && whole(pile(now)) ? { c: lay(...now), by: !own || bare(now[1]) ? [USGS] : whole(now[1]) ? [s.own] : [s.own, USGS] } : null, plain = t => seen || t && { c: lay(t), by: [USGS] }; if (fine && o.first) usa.then(t => { t = plain(t); if (t) o.first(t); });
    const top = fine && await fine.catch(() => { if (!own && !job.who.gone) dull = Date.now() + 3e5; return null; }), all = top && whole(top), under = all ? null : await usa; if (!top) { const t = plain(under); if (t) return t; } if (!all && !under) throw Error('no photo');
    return { c: lay(under, top), by: !own ? [USGS] : all ? [s.own] : [s.own, USGS] };
  };
  const tag = (g, text, y) => { g.font = '750 58px Overpass, sans-serif'; const w = g.measureText(text).width + 48; g.fillStyle = '#fff'; g.fillRect(0, y, w, 84); g.fillStyle = '#111'; g.textBaseline = 'middle'; g.fillText(text, 24, y + 45); };
  // a scale bar in the style of the old maps
  const bar = (g, b, lat, y, big = 1, left = 0, up = 0) => { g.save(); g.translate(left + W * (1 - big), up + y * (1 - big)); g.scale(big, big); const m = (b[2] - b[0]) * Math.cos(lat * Math.PI / 180) / W, ft = [200, 500, 1000, 2000, 2640, 5280, 10560, 26400, 52800], f = ft.filter(f => f * .3048 / m < 300 * (big > 1 ? 1.2 : 1)).pop() || 200, w = f * .3048 / m, t = f < 2640 ? f.toLocaleString('en-US') + ' feet' : f === 2640 ? 'half a mile' : f === 5280 ? '1 mile' : f / 5280 + ' miles'; g.font = '600 34px Overpass, sans-serif'; const wide = Math.max(w, g.measureText(t).width), x = W - wide - 24; g.fillStyle = '#fff'; g.fillRect(x - 24, y - 84, wide + 48, 84); g.fillStyle = '#111'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y - 42); g.fillRect(x, y - 28, w, 10); g.fillStyle = '#fff'; g.fillRect(x + w / 2, y - 26, w / 2 - 2, 6); g.restore(); };
  const pinAt = (g, x, y) => { g.save(); g.translate(x, y); g.scale(1.9, 1.9); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(0, 0, 14, -16, 14, -26); g.arc(0, -26, 14, 0, Math.PI, true); g.bezierCurveTo(-14, -16, 0, 0, 0, 0); g.closePath(); g.fillStyle = '#c1121f'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.fill(); g.stroke(); g.beginPath(); g.arc(0, -26, 4.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); };
  const dotAt = (g, x, y) => { for (const [r, c] of [[23, 'rgb(0 0 0 / .35)'], [21, '#fff'], [15, '#1a73e8']]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); } };
  // today's street names, the same picture over both halves
  const streets = async (b, job) => { const dpi = Math.round(96 * 1.2 * W / 420); return grab(`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/export?bbox=${b.map(v => v.toFixed(1)).join()}&bboxSR=3857&imageSR=3857&size=${W},${H}&dpi=${dpi}&format=png32&transparent=true&f=image`, job, 2); };
  // b: the ground, from ground() above. credit(whose): the line at the bottom. who.gone = true stops it. It takes half a minute at most, and either all of it comes or none.
  // early(picture): gets one that is whole and right, but that a sharper photo of today, or the name of the place, may still be added to. What comes back in the end is the last one.
  const make = async ({ old, now, b, lat, list, box, credit, pin, me, names, title, home, who, drawn, early, seen, held }) => {
    writer(); // gets it going meanwhile
    const job = { who, held, heard: Date.now() }; let T = 0, got, some = null, over = false, first; const quick = new Promise(k => { first = k; });
    const P = [old.sheet ? map(old, list, box, b, job).then(c => ({ c })) : photo(old, b, job), photo(now, b, job, early && { first, seen }), names ? soon(streets(b, job), 8000).catch(() => null) : null, title, document.fonts?.load('750 58px Overpass').catch(() => {})], put = got => draw(got, { old, now, b, lat, credit, pin, me, home, drawn });
    // the state's own photo gets a moment longer than the national sharp one, whose server is often slow: it changes the credit too
    if (early) { const rest = Promise.all([P[0], P[2], P[4]]), after = (p, ms, v) => Promise.race([p, rest.then(() => wait(ms)).then(() => v)]); Promise.all([P[0], Promise.race([P[1], Promise.all([quick, rest]).then(async ([t]) => { if (now.tiles || now.map) await wait(1500); return t; })]), P[2], after(title, 600, '')]).then(async got => { await wait(0); if (over || who.gone) return; some = await put(got); if (!over && !who.gone) early(some); }).catch(() => {}); }
    try { got = await Promise.race([Promise.all(P), new Promise((_, no) => { T = setTimeout(no, LIMIT, Error('late')); })]); } catch (e) { if (some) return some; throw Object.assign(Error(e.message), { part: true }); } finally { over = true; clearTimeout(T); who.gone = true; }
    return put(got);
  };
  // the sheet itself. Between its steps the page gets a moment to breathe
  const draw = async ([{ c: a }, { c, by }, over, name], { old, now, b, lat, credit, pin, me, home, drawn }) => {
    const out = document.createElement('canvas'), low = 2 * H + 8, pen = document.createElement('canvas').getContext('2d'), face = (size, weight) => `${weight} ${size}px Overpass, sans-serif`;
    // The words under the pictures: [text, size, weight, color, height of its line]. A long credit goes onto more lines; it does not shrink.
    const rows = [], fit = (text, size, weight, least) => { do pen.font = face(size, weight); while (pen.measureText(text).width > W - 48 && --size > least); return size; };
    if (name) rows.push([name, fit(name, 48, 750, 34), 750, '#111', 60]);
    if (home) { const t = `Try your own street: ${home}`; rows.push([t, fit(t, 40, 600, 30), 600, '#111', 54]); }
    pen.font = face(32, 500); let cur = ''; for (const w of credit(by).split(' ')) { const t = cur ? cur + ' ' + w : w; if (cur && pen.measureText(t).width > W - 48) { rows.push([cur, 32, 500, '#444', 42]); cur = w; } else cur = t; } rows.push([cur, 32, 500, '#444', 42]);
    const foot = 20 + rows.reduce((n, r) => n + r[4], 0) + 16; out.width = W; out.height = low + foot; const g = out.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, out.height); g.drawImage(a, 0, 0); g.drawImage(c, 0, H + 8); await wait(0); if (drawn) { const k = W / (b[2] - b[0]), v = () => ({ w: W, h: H, dpr: 2.4, k, x: b[0], y: b[3], zoom: Math.log2(2 * M * k / 2.4 / 256) }); g.drawImage(drawn(v(), old), 0, 0); g.drawImage(drawn(v(), now), 0, H + 8); } if (over) { g.drawImage(over, 0, 0, W, H); g.drawImage(over, 0, H + 8, W, H); } tag(g, String(old.name || old.year), 0); tag(g, 'Today', H + 8); const spot = pin || me; if (spot) { const [p, q] = flat(...spot), x = (p - b[0]) / (b[2] - b[0]) * W, y = (b[3] - q) / (b[3] - b[1]) * H, put = pin ? pinAt : dotAt; if (x > 0 && x < W && y > (pin ? 60 : 0) && y < H) { put(g, x, y); put(g, x, y + H + 8); } } bar(g, b, lat, 2 * H + 8); g.textBaseline = 'middle';
    let y = low + 20; for (const [text, size, weight, color, h] of rows) { g.font = face(size, weight); g.fillStyle = color; g.fillText(text, 24, y + h / 2 + 2); y += h; }
    await wait(0); const t = document.createElement('canvas'); t.width = 60; t.height = 40; const q = t.getContext('2d', { willReadFrequently: true }); q.imageSmoothingEnabled = false; q.drawImage(a, 0, 0, 60, 40); let n = 0; const d = q.getImageData(0, 0, 60, 40).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128 && !(d[i] === 223 && d[i + 1] === 226 && d[i + 2] === 228)) n++;
    return { pic: out, title: name, full: n / 2400 }; // full: how much of the upper picture the old map or photo fills
  };
  // The picture as a JPEG file, written off to the side: on the page's own thread the browser only works on it in spare moments, and that takes a second on a slow phone. Older browsers do it the old way.
  let pen = null; const writer = () => { if (pen === null) try { pen = false; if (!OffscreenCanvas.prototype.convertToBlob) return pen; const u = URL.createObjectURL(new Blob(["onmessage = async e => { const [n, im] = e.data; try { const c = new OffscreenCanvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0); im.close(); postMessage([n, await c.convertToBlob({ type: 'image/jpeg', quality: .9 })]); } catch { postMessage([n]); } };"], { type: 'text/javascript' })), w = new Worker(u), ask = new Map(); let n = 0; w.onmessage = e => { ask.get(e.data[0])?.(e.data[1]); ask.delete(e.data[0]); }; w.onerror = () => { pen = false; ask.forEach(f => f()); ask.clear(); }; pen = im => new Promise(k => { ask.set(++n, k); w.postMessage([n, im], [im]); }); } catch { pen = false; } return pen; };
  const jpeg = async c => { const w = writer(), b = w && await Promise.race([createImageBitmap(c).then(w), wait(4000)]).catch(() => null); return b?.type === 'image/jpeg' ? b : new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('picture')), 'image/jpeg', .9)); };
  // where a spot falls in a picture of box b
  const at = (lat, lon, b) => { const [p, q] = flat(lat, lon); return [(p - b[0]) / (b[2] - b[0]) * W, (b[3] - q) / (b[3] - b[1]) * H]; };
  return { make, jpeg, ground, cutUrl, inFeet, gone, mute, broken, W, H, map, photo, bar, pinAt, at };
};
const Send = Sends(1080, 680);
