// A then-and-now picture to send: the year on screen above, today below, same ground, same scale. Made on the phone itself.
const Sends = (W, H) => {
  const M = 20037508.342789244, LIMIT = 30000, USGS = 'USGS and USDA', wait = ms => new Promise(k => setTimeout(k, ms));
  // One square of a photo. No photo of that spot (404) gives null and is fine. Anything else that goes wrong, or nine silent seconds, means asking again. job.who.gone: the picture was given up.
  const mute = url => /^https:\/\/s3\.wasabisys\.com\//.test(url) ? fetch(url, { method: 'HEAD', mode: 'no-cors' }).then(() => true, () => false) : Promise.resolve(false);
  const grab = async (url, job, tries = 4) => {
    for (let i = 1; ; i++) {
      const a = new AbortController(), from = Date.now(), T = setInterval(() => { if (job.who.gone || Date.now() - Math.max(from, job.heard) > 9000) a.abort(); }, 500);
      try {
        const r = await fetch(i > 1 ? `${url}${url.includes('?') ? '&' : '?'}try=${i}` : url, { signal: a.signal }); if (gone(r)) return null; if (!r.ok || broken(r)) throw Error('HTTP ' + r.status);
        const d = r.body.getReader(), out = []; for (let p; !(p = await d.read()).done;) { job.heard = Date.now(); out.push(p.value); } return await createImageBitmap(new Blob(out, { type: r.headers.get('content-type') || '' }));
      } catch (e) { if (e instanceof TypeError && await mute(url)) return null; if (i >= tries || job.who.gone) throw e; } finally { clearInterval(T); }
      await wait((/allmaps\.xyz/.test(url) ? 2500 : 400) * i);
    }
  };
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
    await Promise.all(jobs.map(async ([i, j]) => { const t = document.createElement('canvas'); t.width = t.height = n; const q = t.getContext('2d'); for (const s of fill) { (await OldMaps.prepare(n, z, (b[0] + M) / cell + i, (M - b[3]) / cell + j, s, job.who))(q); job.heard = Date.now(); } g.drawImage(t, i * n, j * n); })); return c; };
  let dull = 0; // the sharp photo server is slow or down at times; after a miss, leave it alone for five minutes
  const soon = (p, ms) => Promise.race([p, wait(ms).then(() => { throw Error('slow'); })]);
  // Photos come as a whole sheet or not at all, so a square that didn't come never ends up as a gap in the picture: ready-made squares where there are some, one cut where a server makes them to order
  const tiles = async (url, max, b, job) => { const [c, g] = sheet(true), px = W / (b[2] - b[0]), z = Math.min(max, Math.max(1, Math.round(Math.log2(2 * M * px / 256) + .2))), k = 2 * M / 2 ** z, jobs = []; for (let i = Math.floor((b[0] + M) / k); i * k - M < b[2]; i++) for (let j = Math.floor((M - b[3]) / k); M - j * k > b[1]; j++) jobs.push(grab(url.replace(/\{z(?:-(\d+))?\}/, (_, d) => z - (d || 0)).replace('{x}', i).replace('{y}', j), job).then(t => { if (t) g.drawImage(t, (i * k - M - b[0]) * px, (b[3] - M + j * k) * px, k * px + .6, k * px + .6); })); await Promise.all(jobs); return c; };
  const cut = async (p, b, job) => { const w = W / 3, h = H / 2, k = (b[2] - b[0]) / W, jobs = [], [c, q] = sheet(true); for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) jobs.push(grab(cutUrl(p.cut, p, [b[0] + i * w * k, b[3] - (j + 1) * h * k, b[0] + (i + 1) * w * k, b[3] - j * h * k].map(v => v.toFixed(2)).join(), w, h), job).then(t => { if (!t) throw Error('no photo'); q.drawImage(t, i * w, j * h, w, h); })); await Promise.all(jobs); return c; };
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
  const cutUrl = (url, o, box, w, h) => url.startsWith('wms:') ? `${url.slice(4)}&service=WMS&version=1.1.1&request=GetMap&styles=&srs=EPSG:3857&bbox=${box}&width=${w}&height=${h}&format=image/vnd.jpeg-png&transparent=true` : `${url}/${o.map ? 'export' : 'exportImage'}?bbox=${o.grid ? inFeet(box) : box}&bboxSR=${o.grid ? 4326 : 3857}&imageSR=${o.grid ? 4326 : 3857}&size=${w},${h}&format=${o.clear ? 'png32' : o.map ? 'jpg' : 'jpgpng'}&f=image${o.clear && o.map ? '&transparent=true' : ''}${o.layers ? '&layers=' + o.layers : ''}${o.rule ? '&mosaicRule=' + encodeURIComponent(o.rule) : ''}${o.bands ? '&bandIds=' + o.bands : ''}${o.paint ? '&renderingRule=' + encodeURIComponent(o.paint) : ''}${o.gaps ? '&noData=0&noDataInterpretation=esriNoDataMatchAll' : ''}`;
  const whole = c => { const t = document.createElement('canvas'); t.width = 90; t.height = 57; const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 90, 57); return g.getImageData(0, 0, 90, 57).data.every((v, i) => i % 4 < 3 || v > 200); }; // nothing to see through, but for the faint seams between squares
  // The photo, and whose it is (by). For today: the state's or the sharpest one if all of it came, over the national one where it has nothing; else the national one alone.
  const photo = async (s, b, job) => {
    const [c, g] = sheet(), lay = t => t && g.drawImage(t, 0, 0); if (s.kind !== 'today') { const t = await (s.draw ? s.draw(b, W, H, { grab: u => grab(u, job), job }) : s.tiles ? tiles(s.tiles, s.max, b, job) : cut(s, b, job)); if (s.look) g.filter = s.look; lay(t); g.filter = 'none'; return { c, by: [s.credit] }; }
    const usa = tiles('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}', 16, b, job).catch(() => null), fine = s.tiles ? soon(tiles(s.tiles, s.max, b, job), 15000) : s.map ? soon(cut({ cut: s.cut, map: true, clear: true }, b, job), 15000) : s.sharp && Date.now() > dull ? soon(cut({ cut: s.sharp }, b, job), 5000) : null;
    const top = fine && await fine.catch(() => { if (!s.tiles && !s.map) dull = Date.now() + 3e5; return null; }), all = top && whole(top), under = all ? null : await usa; if (!all && !under) throw Error('no photo');
    lay(under); lay(top); return { c, by: !top || !(s.tiles || s.map) ? [USGS] : all ? [s.own] : [s.own, USGS] };
  };
  const tag = (g, text, y) => { g.font = '750 58px Overpass, sans-serif'; const w = g.measureText(text).width + 48; g.fillStyle = '#fff'; g.fillRect(0, y, w, 84); g.fillStyle = '#111'; g.textBaseline = 'middle'; g.fillText(text, 24, y + 45); };
  // a scale bar in the style of the old maps
  const bar = (g, b, lat, y, big = 1, left = 0, up = 0) => { g.save(); g.translate(left + W * (1 - big), up + y * (1 - big)); g.scale(big, big); const m = (b[2] - b[0]) * Math.cos(lat * Math.PI / 180) / W, ft = [200, 500, 1000, 2000, 2640, 5280, 10560, 26400, 52800], f = ft.filter(f => f * .3048 / m < 300 * (big > 1 ? 1.2 : 1)).pop() || 200, w = f * .3048 / m, t = f < 2640 ? f.toLocaleString('en-US') + ' feet' : f === 2640 ? 'half a mile' : f === 5280 ? '1 mile' : f / 5280 + ' miles'; g.font = '600 34px Overpass, sans-serif'; const wide = Math.max(w, g.measureText(t).width), x = W - wide - 24; g.fillStyle = '#fff'; g.fillRect(x - 24, y - 84, wide + 48, 84); g.fillStyle = '#111'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y - 42); g.fillRect(x, y - 28, w, 10); g.fillStyle = '#fff'; g.fillRect(x + w / 2, y - 26, w / 2 - 2, 6); g.restore(); };
  const pinAt = (g, x, y) => { g.save(); g.translate(x, y); g.scale(1.9, 1.9); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(0, 0, 14, -16, 14, -26); g.arc(0, -26, 14, 0, Math.PI, true); g.bezierCurveTo(-14, -16, 0, 0, 0, 0); g.closePath(); g.fillStyle = '#c1121f'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.fill(); g.stroke(); g.beginPath(); g.arc(0, -26, 4.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); };
  const dotAt = (g, x, y) => { for (const [r, c] of [[23, 'rgb(0 0 0 / .35)'], [21, '#fff'], [15, '#1a73e8']]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); } };
  // today's street names, the same picture over both halves
  const streets = async (b, job) => { const dpi = Math.round(96 * 1.2 * W / 420); return grab(`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/export?bbox=${b.map(v => v.toFixed(1)).join()}&bboxSR=3857&imageSR=3857&size=${W},${H}&dpi=${dpi}&format=png32&transparent=true&f=image`, job, 2); };
  // b: the ground, from ground() above. credit(whose): the line at the bottom. who.gone = true stops it. It takes half a minute at most, and either all of it comes or none.
  const make = async ({ old, now, b, lat, list, box, credit, pin, me, names, title, home, who, drawn }) => {
    const job = { who, heard: Date.now() }; let T = 0, got; try { got = await Promise.race([Promise.all([old.sheet ? map(old, list, box, b, job).then(c => ({ c })) : photo(old, b, job), photo(now, b, job), names ? soon(streets(b, job), 8000).catch(() => null) : null, title, document.fonts?.load('750 58px Overpass').catch(() => {})]), new Promise((_, no) => { T = setTimeout(no, LIMIT, Error('late')); })]); } catch (e) { throw Object.assign(Error(e.message), { part: true }); } finally { clearTimeout(T); who.gone = true; }
    const [{ c: a }, { c, by }, over, name] = got, out = document.createElement('canvas'), low = 2 * H + 8, pen = document.createElement('canvas').getContext('2d'), face = (size, weight) => `${weight} ${size}px Overpass, sans-serif`;
    // The words under the pictures: [text, size, weight, color, height of its line]. A long credit goes onto more lines; it does not shrink.
    const rows = [], fit = (text, size, weight, least) => { do pen.font = face(size, weight); while (pen.measureText(text).width > W - 48 && --size > least); return size; };
    if (name) rows.push([name, fit(name, 48, 750, 34), 750, '#111', 60]);
    if (home) { const t = `Try your own street: ${home}`; rows.push([t, fit(t, 40, 600, 30), 600, '#111', 54]); }
    pen.font = face(32, 500); let cur = ''; for (const w of credit(by).split(' ')) { const t = cur ? cur + ' ' + w : w; if (cur && pen.measureText(t).width > W - 48) { rows.push([cur, 32, 500, '#444', 42]); cur = w; } else cur = t; } rows.push([cur, 32, 500, '#444', 42]);
    const foot = 20 + rows.reduce((n, r) => n + r[4], 0) + 16; out.width = W; out.height = low + foot; const g = out.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, out.height); g.drawImage(a, 0, 0); g.drawImage(c, 0, H + 8); if (drawn) { const k = W / (b[2] - b[0]), v = () => ({ w: W, h: H, dpr: 2.4, k, x: b[0], y: b[3], zoom: Math.log2(2 * M * k / 2.4 / 256) }); g.drawImage(drawn(v(), old), 0, 0); g.drawImage(drawn(v(), now), 0, H + 8); } if (over) { g.drawImage(over, 0, 0, W, H); g.drawImage(over, 0, H + 8, W, H); } tag(g, String(old.name || old.year), 0); tag(g, 'Today', H + 8); const spot = pin || me; if (spot) { const [p, q] = flat(...spot), x = (p - b[0]) / (b[2] - b[0]) * W, y = (b[3] - q) / (b[3] - b[1]) * H, put = pin ? pinAt : dotAt; if (x > 0 && x < W && y > (pin ? 60 : 0) && y < H) { put(g, x, y); put(g, x, y + H + 8); } } bar(g, b, lat, 2 * H + 8); g.textBaseline = 'middle';
    let y = low + 20; for (const [text, size, weight, color, h] of rows) { g.font = face(size, weight); g.fillStyle = color; g.fillText(text, 24, y + h / 2 + 2); y += h; }
    const t = document.createElement('canvas'); t.width = 60; t.height = 40; const q = t.getContext('2d', { willReadFrequently: true }); q.imageSmoothingEnabled = false; q.drawImage(a, 0, 0, 60, 40); let n = 0; const d = q.getImageData(0, 0, 60, 40).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128 && !(d[i] === 223 && d[i + 1] === 226 && d[i + 2] === 228)) n++;
    return { pic: out, title: name, full: n / 2400 }; // full: how much of the upper picture the old map or photo fills
  };
  // where a spot falls in a picture of box b
  const at = (lat, lon, b) => { const [p, q] = flat(lat, lon); return [(p - b[0]) / (b[2] - b[0]) * W, (b[3] - q) / (b[3] - b[1]) * H]; };
  return { make, ground, cutUrl, inFeet, gone, mute, broken, W, H, map, photo, bar, pinAt, at };
};
const Send = Sends(1080, 680);
