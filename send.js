// A then-and-now picture to send: the year on screen above, today below, same ground, same scale. Made on the phone itself.
const Send = (() => {
  const M = 20037508.342789244, W = 1080, H = 680, SLIM = 62, TALL = 152, LIMIT = 30000, USGS = 'USGS and USDA', wait = ms => new Promise(k => setTimeout(k, ms));
  // One square of a photo. No photo of that spot (404) gives null and is fine. Anything else that goes wrong, or nine silent seconds, means asking again. job.who.gone: the picture was given up.
  const grab = async (url, job, tries = 4) => {
    for (let i = 1; ; i++) {
      const a = new AbortController(), from = Date.now(), T = setInterval(() => { if (job.who.gone || Date.now() - Math.max(from, job.heard) > 9000) a.abort(); }, 500);
      try {
        const r = await fetch(i > 1 ? `${url}${url.includes('?') ? '&' : '?'}try=${i}` : url, { signal: a.signal }); if (r.status === 404) return null; if (!r.ok) throw Error('HTTP ' + r.status);
        const d = r.body.getReader(), out = []; for (let p; !(p = await d.read()).done;) { job.heard = Date.now(); out.push(p.value); } return await createImageBitmap(new Blob(out, { type: r.headers.get('content-type') || '' }));
      } catch (e) { if (i >= tries || job.who.gone) throw e; } finally { clearInterval(T); }
      await wait(400 * i);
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
  const tiles = async (url, max, b, job) => { const [c, g] = sheet(true), px = W / (b[2] - b[0]), z = Math.min(max, Math.max(1, Math.round(Math.log2(2 * M * px / 256) + .2))), k = 2 * M / 2 ** z, jobs = []; for (let i = Math.floor((b[0] + M) / k); i * k - M < b[2]; i++) for (let j = Math.floor((M - b[3]) / k); M - j * k > b[1]; j++) jobs.push(grab(url.replace('{z}', z).replace('{x}', i).replace('{y}', j), job).then(t => { if (t) g.drawImage(t, (i * k - M - b[0]) * px, (b[3] - M + j * k) * px, k * px + .6, k * px + .6); })); await Promise.all(jobs); return c; };
  const cut = async (p, b, job) => { const w = W / 3, h = H / 2, k = (b[2] - b[0]) / W, jobs = [], [c, q] = sheet(true); for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) jobs.push(grab(`${p.cut}/exportImage?bbox=${[b[0] + i * w * k, b[3] - (j + 1) * h * k, b[0] + (i + 1) * w * k, b[3] - j * h * k].map(v => v.toFixed(2)).join()}&bboxSR=3857&imageSR=3857&size=${w},${h}&format=jpgpng&f=image${p.rule ? '&mosaicRule=' + encodeURIComponent(p.rule) : ''}${p.gaps ? '&noData=0&noDataInterpretation=esriNoDataMatchAll' : ''}`, job).then(t => { if (!t) throw Error('no photo'); q.drawImage(t, i * w, j * h, w, h); })); await Promise.all(jobs); return c; };
  const whole = c => { const t = document.createElement('canvas'); t.width = 90; t.height = 57; const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 90, 57); return g.getImageData(0, 0, 90, 57).data.every((v, i) => i % 4 < 3 || v > 200); }; // nothing to see through, but for the faint seams between squares
  // The photo, and whose it is (by). For today: the state's or the sharpest one if all of it came, over the national one where it has nothing; else the national one alone.
  const photo = async (s, b, job) => {
    const [c, g] = sheet(), lay = t => t && g.drawImage(t, 0, 0); if (s.kind !== 'today') { lay(await (s.tiles ? tiles(s.tiles, s.max, b, job) : cut(s, b, job))); return { c, by: [s.credit] }; }
    const usa = tiles('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}', 16, b, job).catch(() => null), fine = s.tiles ? soon(tiles(s.tiles, s.max, b, job), 15000) : s.sharp && Date.now() > dull ? soon(cut({ cut: s.sharp }, b, job), 5000) : null;
    const top = fine && await fine.catch(() => { if (!s.tiles) dull = Date.now() + 3e5; return null; }), all = top && whole(top), under = all ? null : await usa; if (!all && !under) throw Error('no photo');
    lay(under); lay(top); return { c, by: !top || !s.tiles ? [USGS] : all ? [s.own] : [s.own, USGS] };
  };
  const tag = (g, text, y) => { g.font = '750 58px Overpass, sans-serif'; const w = g.measureText(text).width + 48; g.fillStyle = '#fff'; g.fillRect(0, y, w, 84); g.fillStyle = '#111'; g.textBaseline = 'middle'; g.fillText(text, 24, y + 45); };
  // a scale bar in the style of the old maps
  const bar = (g, b, lat, y) => { const m = (b[2] - b[0]) * Math.cos(lat * Math.PI / 180) / W, ft = [200, 500, 1000, 2000, 2640, 5280, 10560, 26400, 52800], f = ft.filter(f => f * .3048 / m < 300).pop() || 200, w = f * .3048 / m, x = W - w - 24, t = f < 2640 ? f.toLocaleString('en-US') + ' feet' : f === 2640 ? 'half a mile' : f === 5280 ? '1 mile' : f / 5280 + ' miles'; g.fillStyle = '#fff'; g.fillRect(x - 24, y - 64, w + 48, 64); g.fillStyle = '#111'; g.font = '600 24px Overpass, sans-serif'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y - 34); g.fillRect(x, y - 24, w, 10); g.fillStyle = '#fff'; g.fillRect(x + w / 2, y - 22, w / 2 - 2, 6); };
  const pinAt = (g, x, y) => { g.save(); g.translate(x, y); g.scale(1.9, 1.9); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(0, 0, 14, -16, 14, -26); g.arc(0, -26, 14, 0, Math.PI, true); g.bezierCurveTo(-14, -16, 0, 0, 0, 0); g.closePath(); g.fillStyle = '#c1121f'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.fill(); g.stroke(); g.beginPath(); g.arc(0, -26, 4.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); };
  const dotAt = (g, x, y) => { for (const [r, c] of [[23, 'rgb(0 0 0 / .35)'], [21, '#fff'], [15, '#1a73e8']]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); } };
  // today's street names, the same picture over both halves
  const streets = async (b, job) => { const dpi = Math.round(96 * W / 420); return grab(`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/export?bbox=${b.map(v => v.toFixed(1)).join()}&bboxSR=3857&imageSR=3857&size=${W},${H}&dpi=${dpi}&format=png32&transparent=true&f=image`, job, 2); };
  // b: the ground, from ground() above. credit(whose): the line at the bottom. who.gone = true stops it. It takes half a minute at most, and either all of it comes or none.
  const make = async ({ old, now, b, lat, list, box, credit, pin, me, names, title, home, who }) => {
    const job = { who, heard: Date.now() }; let T = 0, got; try { got = await Promise.race([Promise.all([old.kind === 'map' ? map(old, list, box, b, job).then(c => ({ c })) : photo(old, b, job), photo(now, b, job), names ? soon(streets(b, job), 8000).catch(() => null) : null, title, document.fonts?.load('750 58px Overpass').catch(() => {})]), new Promise((_, no) => { T = setTimeout(no, LIMIT, Error('late')); })]); } catch (e) { throw Object.assign(Error(e.message), { part: true }); } finally { clearTimeout(T); who.gone = true; }
    const [{ c: a }, { c, by }, over, name] = got, out = document.createElement('canvas'), foot = name && home ? TALL : name || home ? 112 : SLIM, low = 2 * H + 8; out.width = W; out.height = low + foot; const g = out.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, out.height); g.drawImage(a, 0, 0); g.drawImage(c, 0, H + 8); if (over) { g.drawImage(over, 0, 0, W, H); g.drawImage(over, 0, H + 8, W, H); } tag(g, String(old.name || old.year), 0); tag(g, 'Today', H + 8); const spot = pin || me; if (spot) { const [p, q] = flat(...spot), x = (p - b[0]) / (b[2] - b[0]) * W, y = (b[3] - q) / (b[3] - b[1]) * H, put = pin ? pinAt : dotAt; if (x > 0 && x < W && y > (pin ? 60 : 0) && y < H) { put(g, x, y); put(g, x, y + H + 8); } } bar(g, b, lat, 2 * H + 8); g.textBaseline = 'middle';
    const line = (text, size, weight, color, y) => { do g.font = `${weight} ${size}px Overpass, sans-serif`; while (g.measureText(text).width > W - 48 && --size > 16); g.fillStyle = color; g.fillText(text, 24, low + y); };
    if (foot === SLIM) line(credit(by), 24, 500, '#444', 34);
    else { let y = 38; if (name) { line(name, 40, 750, '#111', y); y += 46; } if (home) { line(`Try your own street: ${home}`, 28, 600, '#111', y); y += 38; } line(credit(by), 22, 500, '#555', name && home ? 122 : 82); }
    return { pic: out, title: name };
  };
  return { make, ground, W, H };
})();
