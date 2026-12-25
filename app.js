// Old maps of where you are. The page draws straight from free government map servers; it has no server, account, ads or tracking of its own.
(() => {
  const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const RATIO = Math.min(2, Math.max(1, window.devicePixelRatio || 1)), CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, NOW = new Date().getFullYear();
  const CUT = window.CUT || null; // the preview: maps cut in advance for a few places, no map servers, no location, no search
  const PLACES = (window.PLACES || []).filter(p => !CUT || CUT[p.k]), STATES = [...new Set(PLACES.map(p => p.s))];
  let spot = null; // the place on screen (preview only)

  // --- the map ---------------------------------------------------------------------------------------------------------
  const map = L.map('map', { zoomControl: false, attributionControl: false, minZoom: 11, maxZoom: 19, zoomSnap: 0, zoomDelta: 1, wheelPxPerZoomLevel: 100, bounceAtZoomLimits: false, maxBounds: [[22, -128], [51.5, -64]], maxBoundsViscosity: .8 });
  if (matchMedia('(pointer: fine)').matches) L.control.zoom({ position: 'topright' }).addTo(map);
  map.createPane('names').style.zIndex = 350; map.getPane('names').style.pointerEvents = 'none';

  // --- which old maps exist (one small file per 2 x 2 degrees) ----------------------------------------------------------
  const cells = new Map(); let have = null;
  const cell = k => { if (!cells.has(k)) cells.set(k, (have ||= fetch('idx/cells.json').then(r => r.json())).then(h => h.includes(k) ? fetch(`idx/${k}.json`).then(r => { if (!r.ok) throw Error('index ' + r.status); return r.json(); }).then(d => d.r.map(r => Pick.sheet(d, r))) : []).catch(e => { cells.delete(k); have = null; throw e; })); return cells.get(k); };
  const sheets = async b => { const out = new Map(), jobs = []; for (let a = Math.floor(b[1] / 2) * 2; a < b[0]; a += 2) for (let o = Math.floor(b[2] / 2) * 2; o < b[3]; o += 2) jobs.push(cell(`${a}_${-o}`)); (await Promise.all(jobs)).forEach(l => l.forEach(s => out.set(s.id, s))); return [...out.values()]; };

  // --- layers: one per stop on the slider -------------------------------------------------------------------------------
  const T = OldMaps.tile;
  const boxOf = c => { const a = OldMaps.toOld(T.lat(c.y, c.z), T.lon(c.x, c.z)), b = OldMaps.toOld(T.lat(c.y + 1, c.z), T.lon(c.x + 1, c.z)); return [a[0], b[0], a[1], b[1]]; };
  const OldLayer = L.GridLayer.extend({
    options: { minZoom: 11, maxZoom: 19, maxNativeZoom: 16, tileSize: 256, keepBuffer: 1, updateWhenIdle: false, updateInterval: 250 },
    initialize(stop) { L.setOptions(this, {}); this.stop = stop; this.bad = 0; },
    createTile(c, done) {
      const t = document.createElement('canvas'), n = t.width = t.height = Math.round(256 * RATIO), who = t.who = { gone: false }, g = t.getContext('2d'), stop = this.stop;
      sheets(boxOf(c)).then(async list => {
        const L1 = Pick.fill(list, boxOf(c), stop), done1 = []; let err = null;
        await Promise.all(L1.map((s, i) => OldMaps.prepare(n, c.z, c.x, c.y, s, who).then(paint => { if (who.gone) return; g.globalCompositeOperation = done1.some(j => j > i) ? 'destination-over' : 'source-over'; paint(g); done1.push(i); }).catch(e => { if (who.gone) return; err = e; console.warn('old map', s.path, e.message); })));
        if (who.gone) return; if (err) { this.bad++; this.fire('trouble'); } done(err && !done1.length ? err : null, t);
      }).catch(e => { if (who.gone) return; this.bad++; this.fire('trouble'); done(e, t); });
      return t;
    },
  });
  const freeTile = e => { if (e.tile.who) { e.tile.who.gone = true; e.tile.width = 0; } };
  const M = 20037508.342789244, bbox = (c, size) => { const k = 2 * M / 2 ** c.z, x = -M + c.x * k, y = M - c.y * k; return [x, y - k, x + k, y].map(v => v.toFixed(2)).join(); };
  // a photo server that cuts a picture for any square it is asked for
  const Cut = L.TileLayer.extend({ options: { tileSize: 512, zoomOffset: -1, minZoom: 11, maxZoom: 19, maxNativeZoom: 17, keepBuffer: 0, crossOrigin: true, updateWhenIdle: true }, getTileUrl(c) { const z = this._getZoomForUrl(), n = Math.round(512 * Math.min(1.5, RATIO)); return `${this._url}/exportImage?bbox=${bbox({ x: c.x, y: c.y, z })}&bboxSR=3857&imageSR=3857&size=${n},${n}&format=jpgpng&f=image${this.options.rule ? '&mosaicRule=' + encodeURIComponent(this.options.rule) : ''}${this.options.gaps ? '&noData=0&noDataInterpretation=esriNoDataMatchAll' : ''}`; } });
  // these servers drop a square now and then, so ask again twice before leaving a gap
  const again = l => l.on('tileerror', e => { const t = e.tile, n = t.tries = (t.tries || 0) + 1; if (n > 2 || !l._map) return; setTimeout(() => { if (l._map && t.parentNode) { const u = l.getTileUrl(e.coords); t.src = u + (u.includes('?') ? '&' : '?') + 'try=' + n; } }, 500 * n); });
  const sharpPhoto = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer';
  const fine = { tileSize: RATIO > 1 ? 128 : 256, zoomOffset: RATIO > 1 ? 1 : 0, minZoom: 11, maxZoom: 19, keepBuffer: 1, crossOrigin: true };
  const picture = (src, b, o) => { const l = L.imageOverlay(src, [[b[1], b[2]], [b[0], b[3]]], { className: 'leaflet-layer', ...o }); l._loading = true; l.on('error', () => { l._loading = false; }); l.on('load', () => { const done = () => { l._loading = false; l.fire('drawn'); }; l._image.decode ? l._image.decode().then(done, done) : done(); }); // only show it once it is ready to paint, or it flashes blank
    l.redraw = () => { l._loading = true; l.setUrl(src + '?' + Date.now()); }; return l; };
  const makeLayer = s => s.src ? picture(s.src, spot.b, { pane: 'tilePane' }).on('error', function () { this.bad = 1; this.fire('trouble'); }) : s.kind === 'map' ? new OldLayer(s).on('tileunload', freeTile) : s.make();

  // --- photos: today everywhere, older ones where a state gives them away -------------------------------------------------
  const inside = (p, x, y) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [d, e] = p[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) r = !r; } return r; };
  const EXTRA = window.EXTRA || {};
  // a photo set with holes: look at a thumbnail of the spot first, and only offer the year where there really is a picture
  const peeks = new Map(), peek = (p, lat, lon) => {
    const a = +lat.toFixed(2), o = +lon.toFixed(2), k = p.url + a + o; if (peeks.has(k)) return peeks.get(k); peeks.set(k, false);
    const x = o / 180 * M, y = Math.asinh(Math.tan(a * Math.PI / 180)) / Math.PI * M, r = 900 / Math.cos(a * Math.PI / 180);
    (async () => { for (let i = 0; i < 2; i++) try { const b = await createImageBitmap(await (await fetch(`${p.url}/exportImage?bbox=${[x - r, y - r, x + r, y + r].map(v => v.toFixed(1)).join()}&bboxSR=3857&imageSR=3857&size=40,40&format=png32&f=image`)).blob()), c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, 40, 40).data; let n = 0; for (let j = 0; j < d.length; j += 4) if (d[j + 3] > 0 && d[j] + d[j + 1] + d[j + 2] > 12) n++; if (n > 1300) { peeks.set(k, true); if (!dragging) retune(); } return; } catch { } peeks.delete(k); })();
    return false;
  };
  const photos = (lat, lon) => {
    const x = Object.values(EXTRA).find(s => s.edge.some(r => inside(r, lon, lat))), out = (x ? x.old : []).filter(p => !p.peek || peek(p, lat, lon)).filter((p, i, a) => !p.peek || i === a.findIndex(q => q.peek)).map(p => ({ key: 'p' + p.year, kind: 'photo', year: p.year, name: p.name, say: p.say, from: p.who || x.who, credit: p.credit || x.credit, cut: p.url, rule: p.rule, gaps: p.gaps, tiles: p.tiles, max: p.max, make: () => p.tiles ? L.tileLayer(p.tiles, { ...fine, maxNativeZoom: p.max - fine.zoomOffset }) : new Cut(p.url, { rule: p.rule, gaps: p.gaps }) }));
    out.push({ key: x ? 'now-' + x.id : 'now', kind: 'today', year: NOW, say: x && x.now ? x.say : 'Recent aerial photo', from: x && x.now ? x.who : 'USGS and USDA', credit: x && x.now ? x.credit : 'USGS and USDA', cut: x && x.cut, tiles: x && x.now, max: x && x.max, sharp: sharpPhoto, make: () => {
      const usa = () => L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}', { ...fine, maxNativeZoom: 16 - fine.zoomOffset }), g = L.layerGroup();
      if (x && x.now) { g.main = L.tileLayer(x.now, { ...fine, maxNativeZoom: x.max - fine.zoomOffset }); g.parts = [usa(), g.main]; } // the state's sharper photo, with the national one under it past the state line and out at sea
      else { g.main = usa(); g.parts = [g.main, new Cut(sharpPhoto, { minZoom: 16 })]; } // the national photo, with sharper cuts on top when you zoom in
      g.parts.forEach(p => g.addLayer(p)); return g; } });
    return out;
  };

  // --- stops and slider ---------------------------------------------------------------------------------------------------
  let stops = [], pos = 0, goal = 0, live = new Map(), shown = null, ghost = null, dragging = false, anim = 0, wantYear = null, wantId = null, tidy = 0, ahead = 0, seq = 0;
  const cur = () => stops[Math.round(pos)], parts = l => l.parts || [l], main = l => l.main || l;
  const fade = (l, o) => parts(l).forEach(p => p.setOpacity(o)), order = (l, z) => parts(l).forEach((p, i) => p.setZIndex(z * 2 + i));
  const loading = l => { const p = main(l); return !!(p._map && p._loading); };
  const ensure = i => {
    const s = stops[i]; if (!s) return null; let l = live.get(s.key);
    if (!l) { l = makeLayer(s); live.set(s.key, l); fade(l, 0); if (!s.src && s.kind !== 'map') parts(l).forEach(again); parts(l).forEach(p => p.on('loading load trouble drawn', state)); main(l).on(s.src ? 'drawn' : 'load', () => { l.full = true; paint(); }); l.addTo(map); }
    order(l, i + 1); return l;
  };
  // show position p: stop i underneath, the next one fading in on top. Until stop i has arrived, the last picture that did arrive stays on screen.
  const paint = () => {
    const i = Math.min(stops.length - 1, Math.floor(pos + 1e-6)), f = Math.min(1, Math.max(0, pos - i)), a = live.get(stops[i]?.key), b = f > .001 ? live.get(stops[i + 1]?.key) : null, hold = !(a && a.full);
    live.forEach(l => fade(l, l === a ? 1 : l === b ? f : hold && l === shown ? 1 : 0));
    if (!hold) { shown = b && b.full && f > .5 ? b : a; if (ghost) { const g = ghost; ghost = null; fade(g, 0); setTimeout(() => map.removeLayer(g), 260); } }
  };
  const remove = l => { live.forEach((v, k) => v === l && live.delete(k)); if (shown === l) shown = null; map.removeLayer(l); };
  const clean = () => { const i = Math.round(pos), keep = new Set([i - 1, i, i + 1, stops.length - 1].map(k => live.get(stops[k]?.key))); live.forEach(l => { if (!keep.has(l) && l !== shown) remove(l); }); };
  // when the current picture is in, fetch its neighbours so the next drag is instant
  const settle = () => { clearTimeout(tidy); clearTimeout(ahead); tidy = setTimeout(clean, 900); const go = () => { const l = live.get(cur()?.key); if (dragging) return; if (l && loading(l)) { ahead = setTimeout(go, 300); return; } const i = Math.round(pos); if (!navigator.connection?.saveData) [i + 1, i - 1, stops.length - 1].forEach(k => ensure(k)); paint(); }; ahead = setTimeout(go, 350); };
  // towns were shaded, pink at first and gray by the 1990s, and their houses left off. Look at the middle of the map as drawn, shrunk to 12 x 12 dots, to see whether that needs saying.
  const shaded = (s, l) => {
    const m = s.sheet; if (!m || m.cls > 2 || m.y < 1942) return false; const R = $('#map').getBoundingClientRect(), z = map.getSize(), p = pin && map.latLngToContainerPoint(pin.getLatLng()), at = p && p.x > 40 && p.y > 40 && p.x < z.x - 40 && p.y < z.y - 40 ? p : { x: z.x / 2, y: z.y / 2 };
    const c = el('canvas'), k = 12 / 144; c.width = c.height = 12; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    (l._image ? [l._image] : [...l.getContainer().querySelectorAll('canvas')]).forEach(t => { const q = t.getBoundingClientRect(); if (t.width && q.width) g.drawImage(t, (q.left - R.left - at.x + 72) * k, (q.top - R.top - at.y + 72) * k, q.width * k, q.height * k); });
    let n = 0, all = 0; for (let d = g.getImageData(0, 0, 12, 12).data, i = 0; i < d.length; i += 4) { const [r, v, b, a] = [d[i], d[i + 1], d[i + 2], d[i + 3]]; if (a < 200) continue; all++; if (r >= 195 && r - v >= 15 && r - b >= 17 && v - b <= .55 * (r - b) || r >= 160 && r - v >= 55 && v - b <= .25 * (r - b) || m.y > 1979 && Math.max(r, v, b) - Math.min(r, v, b) <= 14 && r > 140 && r < 233) n++; } return all > 70 && n > all / 2;
  };
  // a survey year far older than the map is only about the heights, not the streets, so it stays off the screen
  const note = s => { const m = s.sheet; return live.get(s.key)?.shade ? 'Shaded means built up, with houses left off' : 'Government map' + (m.rev ? ` from ${m.y}, updated in ${m.rev}` : m.cls === 3 ? ', main roads and rivers only' : m.rough ? ', may be off by a few blocks' : m.sv && (m.y < 1945 || m.y - m.sv <= 5) ? `, surveyed in ${m.sv}` : ''); };
  const words = s => !s ? ['', '', ''] : s.kind === 'map' ? [s.year, 'map', note(s)] : s.kind === 'photo' ? [s.name || s.year, 'photo', s.say] : ['Today', 'photo', s.say];
  const label = () => { const s = cur(), [a, b, c] = words(s); $('#now b').textContent = a; $('#now span').textContent = b; $('#sub').textContent = c; const x = stops.length > 1 ? pos / (stops.length - 1) * 100 : 0; $('.grip').style.left = x + '%'; $$('#ticks button').forEach((t, i) => t.setAttribute('aria-current', i === Math.round(pos))); const bar = $('#bar'); bar.setAttribute('aria-valuemin', 0); bar.setAttribute('aria-valuemax', Math.max(0, stops.length - 1)); bar.setAttribute('aria-valuenow', Math.round(pos)); bar.setAttribute('aria-valuetext', `${a} ${b}`); };
  const move = p => { pos = Math.max(0, Math.min(stops.length - 1, p)); goal = Math.round(pos); [Math.floor(pos), Math.ceil(pos)].forEach(ensure); paint(); label(); };
  const glide = to => { cancelAnimationFrame(anim); if (said === 'load') hush(); to = goal = Math.max(0, Math.min(stops.length - 1, to)); wantYear = !stops[to] ? null : stops[to].kind === 'today' ? 9999 : stops[to].year; ensure(to); if (Math.abs(to - pos) > 1.01) { pos = to; paint(); } const a = pos, t0 = performance.now(), ms = CALM ? 1 : Math.min(700, 220 + 160 * Math.abs(to - a)), step = t => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; pos = a + (to - a) * e; if (k === 1) pos = to; paint(); label(); if (k < 1) anim = requestAnimationFrame(step); else { settle(); link(); state(); } }; anim = requestAnimationFrame(step); };
  const drawBar = () => { $('.low').classList.toggle('still', stops.length < 2); $('.segs').replaceChildren(...stops.slice(1).map(() => el('i'))); $('#ticks').replaceChildren(...stops.map((s, i) => { const b = el('button', s.kind === 'today' ? 'Today' : s.name || String(s.year)); b.type = 'button'; b.tabIndex = -1; b.style.left = (stops.length > 1 ? i / (stops.length - 1) * 100 : 0) + '%'; b.onclick = () => glide(i); return b; })); };

  // the preview knows its stops in advance
  const ready = () => { stops = spot.layers; const i = Math.max(0, stops.findIndex(s => s.year === wantYear)); pos = goal = i; drawBar(); ensure(i); paint(); label(); settle(); link(); state(); };
  const viewBox = () => { const b = map.getBounds(), a = OldMaps.toOld(b.getNorth(), b.getWest()), c = OldMaps.toOld(b.getSouth(), b.getEast()); return [a[0], c[0], a[1], c[1]]; };
  // the map moved: work out the stops for the new middle. If the pictures on screen would be the same, keep them.
  const retune = async () => {
    if (CUT) { if (!stops.length) ready(); return; }
    const my = ++seq, c = map.getCenter(), [la, lo] = OldMaps.toOld(c.lat, c.lng), vb = viewBox(); let list;
    try { list = await sheets(vb); } catch { if (my === seq) tell('The list of old maps didn’t load. Check your signal.', 'Try again', retune); return; }
    if (my !== seq || dragging) return;
    const ph = photos(c.lat, c.lng), old = Pick.stops(list, la, lo, 7 - ph.length, wantId).filter((s, i) => !i || s.id === wantId || !ph.some(q => q.kind === 'photo' && !q.name && Math.abs(q.year - s.year) < 5)).map(s => ({ key: 'm' + s.cls + '-' + s.year, kind: 'map', year: s.year, id: s.id, cls: s.cls, sheet: s })), next = [...old, ...ph].sort((p, q) => (p.kind === 'today') - (q.kind === 'today') || p.year - q.year);
    const same = (p, q) => { const a = Pick.fill(list, vb, p).map(s => s.id), b = Pick.fill(list, vb, q).map(s => s.id); return a.length === b.length && a.every((v, i) => v === b[i]); };
    if (next.map(s => s.key + (s.id || '')).join() !== stops.map(s => s.key + (s.id || '')).join()) {
      const was = cur(), left = new Map(live); live = new Map();
      next.forEach(s => { let k = left.has(s.key) && (s.kind !== 'map' || left.get(s.key).stop.id === s.id || same(left.get(s.key).stop, s)) ? s.key : null; if (!k && s.kind === 'map') k = [...left.keys()].find(k => left.get(k).stop && same(left.get(k).stop, s)); if (k) { const l = left.get(k); left.delete(k); if (l.stop) l.stop = s; live.set(s.key, l); } });
      const y = wantYear ?? (was ? (was.kind === 'today' ? 9999 : was.year) : null); stops = next;
      let i = wantId ? next.findIndex(s => s.id === wantId && (y === null || s.year === y)) : -1; if (i < 0) i = y === null ? Math.max(0, next.findIndex(s => s.kind !== 'map' || s.cls < 3)) : next.reduce((m, s, k) => { const d = Math.abs((s.kind === 'today' ? 9999 : s.year) - y); return d < m[0] ? [d, k] : m; }, [1e9, 0])[1];
      left.forEach(l => { if (l === shown && !ghost) { ghost = l; shown = null; order(l, 0); fade(l, 1); } else { if (l === shown) shown = null; map.removeLayer(l); } });
      cancelAnimationFrame(anim); pos = goal = i; drawBar(); ensure(i); paint(); label(); settle();
      if (!old.length) tell('No old maps here. They cover the lower 48 states.'); else if (said === 'none') hush();
    }
    link(); state();
  };

  // --- small things on screen ----------------------------------------------------------------------------------------------
  let said = '', sayT = 0; // said: '' nothing, 'none' no maps here, 'load' a map failed, 'x' anything else
  const tell = (text, act, fn, ms) => { said = text.startsWith('No old maps') ? 'none' : /didn’t load/.test(text) ? 'load' : 'x'; const p = $('#say'); p.replaceChildren(text); if (act) { const b = el('button', act); b.type = 'button'; b.onclick = () => { hush(); fn(); }; p.append(' ', b); } p.hidden = false; clearTimeout(sayT); if (ms) sayT = setTimeout(hush, ms); }, hush = () => { said = ''; $('#say').hidden = true; };
  let slow = 0;
  const state = () => { const s = cur(), l = s && live.get(s.key), on = !!(l && loading(l)); $('#busy').hidden = !on; clearTimeout(slow); if (l && s.kind === 'map' && !on && l.full) try { l.shade = shaded(s, l); } catch { l.shade = false; } if (on) slow = setTimeout(() => { const [a, b] = words(cur()); $('#sub').textContent = `Getting the ${String(a).toLowerCase() === 'today' ? 'latest photo' : a + ' ' + b}…`; }, 2500); else label(); if (l && l.bad && !on) { l.bad = 0; tell(`Part of the ${s.name || s.year} ${s.kind === "map" ? "map" : "photo"} didn’t load.`, 'Try again', () => { l.redraw && l.redraw(); }); } };
  const card = (h, p, intro) => { const c = $('#card'); c.querySelector('h2').textContent = h; c.querySelector('h2').hidden = !h; c.querySelector('p').textContent = p; c.querySelector('.row').hidden = !intro; c.hidden = false; c.querySelector('.text').scrollTop = 0; fit(); }, shut = () => { $('#card').hidden = true; fit(); };
  $('#card .x').onclick = () => shut();
  // short window or very large text: the map buttons make way for the card
  const fit = () => { const l = $('.low'), c = $('#card'); l.classList.remove('tight'); if (!c.hidden) l.classList.toggle('tight', $('.tools').offsetHeight + 20 + c.querySelector('.text').scrollHeight > l.clientHeight); }; new ResizeObserver(fit).observe($('.stage'));
  // the address bar stays plain, so copying it gives nobody's spot away. The spot is kept in this tab only, so a reload comes back to it.
  const where = marked => { const c = map.getCenter(), s = cur(), at = marked && pin && pin.getLatLng(); return `#${c.lat.toFixed(5)},${c.lng.toFixed(5)},${map.getZoom().toFixed(1)},${!s || s.kind === 'today' ? 'today' : s.year}${at ? `,${at.lat.toFixed(5)},${at.lng.toFixed(5)}` : ''}`; };
  const link = () => { const s = cur(); if (!s || CUT) return; if (s.kind !== 'today') back = s.key; try { sessionStorage.setItem('spot', where(true)); } catch {} };

  // --- dragging the slider ------------------------------------------------------------------------------------------------
  const bar = $('#bar'), at = e => { const r = $('.segs').getBoundingClientRect(); return (e.clientX - r.left) / r.width * (stops.length - 1); }; let off = 0; const drag = on => { dragging = on; document.body.classList.toggle('drag', on); };
  bar.addEventListener('pointerdown', e => { if (stops.length < 2) return; cancelAnimationFrame(anim); bar.setPointerCapture(e.pointerId); drag(true); const p = at(e), w = $('.segs').clientWidth / (stops.length - 1); off = Math.abs(p - pos) * w < 30 ? pos - p : 0; if (!off) glide(Math.round(p)); });
  let x0 = 0; bar.addEventListener('pointerdown', e => { x0 = e.clientX; }, true); bar.addEventListener('pointermove', e => { if (!dragging || (!off && Math.abs(e.clientX - x0) < 6)) return; cancelAnimationFrame(anim); move(at(e) + off); });
  const lift = () => { if (!dragging) return; drag(false); glide(Math.round(pos)); }; bar.addEventListener('pointerup', lift); bar.addEventListener('pointercancel', lift);
  bar.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d || e.key === 'Home' || e.key === 'End') { e.preventDefault(); glide(d ? goal + d : e.key === 'Home' ? 0 : stops.length - 1); } });

  // --- today's street names on top -----------------------------------------------------------------------------------------
  let names = null, nameJob = 0, nameT = 0;
  const street = () => { const on = $('#names').getAttribute('aria-pressed') === 'true', my = ++nameJob; if (!on) { names && map.removeLayer(names); names = null; return; } const v = map.getBounds(), C = map.options.crs, p = C.project(v.getSouthWest()), q = C.project(v.getNorthEast()), g = 2 ** Math.round(Math.log2((q.x - p.x) / 5)), sw = L.point(Math.floor(p.x / g) * g, Math.floor(p.y / g) * g), ne = L.point(Math.ceil(q.x / g) * g, Math.ceil(q.y / g) * g), b = L.latLngBounds(C.unproject(sw), C.unproject(ne)), px = map.getSize().x / (q.x - p.x), k = Math.min(RATIO, 2, 2000 / Math.max((ne.x - sw.x) * px, (ne.y - sw.y) * px)), w = Math.round((ne.x - sw.x) * px * k), h = Math.round((ne.y - sw.y) * px * k), im = L.imageOverlay(`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/export?bbox=${[sw.x, sw.y, ne.x, ne.y].map(v => v.toFixed(1)).join()}&bboxSR=3857&imageSR=3857&size=${w},${h}&dpi=${Math.round(96 * k)}&format=png32&transparent=true&f=image`, b, { pane: 'names', opacity: 0 }).addTo(map); im.once('load', () => { if (my !== nameJob) { map.removeLayer(im); return; } names && map.removeLayer(names); names = im; im.setOpacity(1); }); im.once('error', () => { map.removeLayer(im); if (my === nameJob) tell('Street names didn’t load.', 'Try again', street); }); };
  const street2 = () => { const on = $('#names').getAttribute('aria-pressed') === 'true'; if (names) { map.removeLayer(names); names = null; } if (on && spot.names) names = picture(spot.names, spot.b, { pane: 'names' }).addTo(map); };
  $('#names').onclick = () => { const b = $('#names'); b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); CUT ? street2() : street(); };

  // --- where you are ------------------------------------------------------------------------------------------------------
  let watch = null, dot = null, ring = null, follow = false, told = false;
  const meIcon = L.divIcon({ className: '', html: '<div class="dot"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
  const fix = p => { const { latitude: a, longitude: o, accuracy: r } = p.coords; if (a < 24 || a > 49.6 || o < -125 || o > -66.5) { tell('You’re outside the lower 48, so there are no old maps where you are. Pick a place instead.'); stopMe(); return; } if (!dot) { ring = L.circle([a, o], { radius: r, weight: 1, color: '#1a73e8', fillOpacity: .12, interactive: false }).addTo(map); dot = L.marker([a, o], { icon: meIcon, interactive: false, keyboard: false, zIndexOffset: 500 }).addTo(map); } dot.setLatLng([a, o]); ring.setLatLng([a, o]).setRadius(r); if (follow === 'first') { follow = 'going'; const my = ++going; close(a, o).then(z => { if (my !== going || watch === null) return; const c = dot.getLatLng(); wantId = null; wantYear = null; unpin(); wipe(); jump(c.lat, c.lng, z); follow = true; hush(); awake(true); if (!told) { told = true; tell('The map moves when you do. Try it next time you’re a passenger.', '', null, 9000); } }); } else if (follow === true) map.panTo([a, o], { animate: !CALM }); $('#me').classList.toggle('on', !!follow); };
  let lock = null; const awake = async on => { if (!on) { lock?.release().catch(() => {}); lock = null; return; } if (lock && !lock.released) return; try { const l = await navigator.wakeLock.request('screen'); if (watch === null) l.release(); else lock = l; } catch {} };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && watch !== null) awake(true); });
  const stopMe = () => { awake(false); if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; follow = false; $('#me').classList.remove('on'); };
  const noFix = e => { if (dot && e.code !== 1) return; stopMe(); tell(e.code === 1 ? 'Location is turned off for this page. You can type an address instead.' : 'Couldn’t find where you are. Try again outside, or type an address.', '', null, 9000); };
  const locate = () => { shut(); if (!navigator.geolocation || !isSecureContext) { tell('This browser can’t share your location here. Type an address instead.', '', null, 9000); return; } if (dot && watch !== null) { follow = true; const c = dot.getLatLng(); jump(c.lat, c.lng, Math.max(15, map.getZoom())); $('#me').classList.add('on'); return; } follow = 'first'; tell('Finding you…'); watch = navigator.geolocation.watchPosition(fix, noFix, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }); };
  $('#me').onclick = $('#here').onclick = locate; map.on('dragstart', () => { if (follow === true) { follow = false; $('#me').classList.remove('on'); } });

  const jump = (la, lo, z) => { map.stop(); if (map._animatingZoom) { map._animatingZoom = false; map._mapPane.classList.remove('leaflet-zoom-anim'); } if (!map._loaded || !map.getBounds().pad(1).contains([la, lo]) || Math.abs(map.getZoom() - z) > 2) wipe(); map.setView([la, lo], z, { animate: false }); }, wipe = () => { [...live.values()].forEach(remove); if (ghost) map.removeLayer(ghost); live = new Map(); shown = ghost = null; stops = []; };
  // --- finding an address or a place -----------------------------------------------------------------------------------------
  let pin = null, held = false, going = 0; // held: the pin came from a search or a link, so a stray tap on the map must not move it
  const pinIcon = L.divIcon({ className: 'pin', html: '<svg viewBox="0 0 34 44" aria-hidden="true"><path d="M17 42C17 42 31 26 31 16A14 14 0 1 0 3 16C3 26 17 42 17 42Z"/><circle cx="17" cy="16" r="4.5" style="fill:#fff;stroke:none"/></svg>', iconSize: [34, 44], iconAnchor: [17, 42] });
  const unpin = () => { if (pin) map.removeLayer(pin); pin = null; held = false; };
  const mark = (la, lo, hold) => { if (pin) pin.setLatLng([la, lo]); else { pin = L.marker([la, lo], { icon: pinIcon, keyboard: false }).addTo(map); pin.on('click', () => { const at = pin.getLatLng(), was = held; unpin(); link(); tell('Pin removed. Tap the map to drop a new one.', 'Undo', () => { mark(at.lat, at.lng, was); link(); }, 7000); }); } held = !!hold; };
  // start as close as the first map worth opening on stays readable: a 1:62,500 map is a brown blur at the zoom that suits a 1:24,000 one
  const close = async (la, lo, kind) => { let c = 1; try { const [a, o] = OldMaps.toOld(la, lo), l = Pick.stops(await sheets([a + 1e-6, a - 1e-6, o - 1e-6, o + 1e-6]), a, o, 7, null); c = (l.find(s => s.cls < 3) || l[0] || { cls: 1 }).cls; } catch {} return kind === 'county' ? 12 : { 1: 16.4, 2: 15, 3: 13.8 }[c] - ({ town: .8, zip: .8, road: .3 }[kind] || 0); };
  // the Census Bureau's geocoder answers only by script tag
  const ask = (path, ms) => new Promise((ok, no) => { const f = 'cb' + Math.random().toString(36).slice(2), s = el('script'), end = () => { delete window[f]; s.remove(); clearTimeout(t); }, t = setTimeout(() => { window[f] = () => {}; s.remove(); no(Error('slow')); }, ms); window[f] = d => { end(); ok(d); }; s.onerror = () => { end(); no(Error('census')); }; s.src = `https://geocoding.geo.census.gov/geocoder/${path}&format=jsonp&callback=${f}`; document.head.append(s); });
  const goTo = async r => { $('#hits').hidden = true; shut(); stopMe(); if (r.card) { visit(r.card); return; } const my = ++going, z = await close(r.lat, r.lon, r.kind); if (my !== going) return; wantId = null; wantYear = null; if (/town|zip|county/.test(r.kind)) unpin(); else mark(r.lat, r.lon, true); jump(r.lat, r.lon, z); };
  $('#find').onsubmit = async e => {
    e.preventDefault(); const q = $('#q').value.trim(); if (!q) { $('#q').focus(); return; } $('#q').blur(); $('#hits').hidden = true; tell('Looking…'); const my = ++going, c = dot ? dot.getLatLng() : map.getCenter(); let r; try { r = await Find.search(q, { near: [c.lat, c.lng], ask, cards: PLACES }); } catch (x) { console.warn('search', x.message); r = { list: [], fail: true }; } if (my !== going) return;
    if (!r.list.length) { tell(r.fail ? 'The search didn’t answer. Try again in a minute.' : 'Nothing found. Check the spelling, or add the town and state.', '', null, 9000); return; }
    hush(); if (r.direct) { goTo(r.list[0]); if (r.note) tell(r.note, '', null, 9000); return; }
    $('#hits').replaceChildren(...r.list.map(m => { const li = el('li'), b = el('button'); b.type = 'button'; b.append(el('b', m.title || m.name)); if (m.sub) b.append(el('span', m.sub)); b.onclick = () => goTo(m); li.append(b); return li; })); if (r.note) $('#hits').prepend(el('li', r.note, 'note')); $('#hits').hidden = false; $('#hits').scrollTop = 0; $('#hits button').focus({ preventScroll: true });
  };
  $('#q').addEventListener('focus', () => { setTimeout(() => $('#q').select(), 0); });
  $('#hits').addEventListener('keydown', e => { if (e.key === 'Escape') { $('#hits').hidden = true; $('#q').focus(); } });
  // a tap drops a pin or moves it, unless it was the first half of a double tap, or was only meant to close the search results
  let tapT = 0, closing = false; map.on('mousedown', () => { closing = !$('#hits').hidden; $('#hits').hidden = true; $('#q').blur(); });
  map.on('click', e => { clearTimeout(tapT); if (closing) { closing = false; return; } if (held || CUT || e.originalEvent.detail > 1) return; const { lat, lng } = e.latlng; tapT = setTimeout(() => { mark(lat, lng); link(); }, 300); }); map.on('dblclick zoomstart movestart', () => clearTimeout(tapT));

  // --- places worth a look ----------------------------------------------------------------------------------------------------
  const zoomFor = (w, la) => Math.log2(156543.034 * Math.cos(la * Math.PI / 180) * Math.min(map.getSize().x, 430) / w);
  // the preview: stay inside the piece that was cut
  // (set the limits directly: setMinZoom would start a zoom at the old place that ends after we have already left it)
  const frame = p => { spot = CUT[p.k]; const b = L.latLngBounds([spot.b[1], spot.b[2]], [spot.b[0], spot.b[3]]); map.options.minZoom = 1; map.options.maxBounds = b; map.options.maxBoundsViscosity = 1; map.options.minZoom = map.getBoundsZoom(b, true); };
  const visit = p => { going++; $('#list').close(); hush(); stopMe(); unpin(); wantYear = p.y; wantId = p.id; wipe(); if (CUT) { frame(p); street2(); } card(p.t, p.d); jump(p.la, p.lo, zoomFor(p.w, p.la)); };
  const shelf = st => { $$('#list nav button').forEach(b => { const on = b.textContent === st, n = b.parentNode; b.setAttribute('aria-pressed', on); if (on) n.scrollLeft = b.offsetLeft - n.offsetLeft - (n.clientWidth - b.offsetWidth) / 2; }); $('#list .body').replaceChildren(...PLACES.filter(p => p.s === st).map(p => { const b = el('button', '', 'place'), i = el('img'), d = el('div'); b.type = 'button'; i.src = p.img; i.alt = ''; i.loading = 'lazy'; i.width = i.height = 76; d.append(el('b', p.t), el('span', p.h), el('small', p.a)); b.append(i, d); b.onclick = () => visit(p); return b; })); $('#list .body').scrollTop = 0; };
  const browse = () => { const c = map.getCenter(), near = PLACES.length ? PLACES.reduce((m, p) => { const d = Math.hypot(p.la - c.lat, (p.lo - c.lng) * .8); return d < m[0] ? [d, p.s] : m; }, [1e9, ''])[1] : ''; $('#list nav').replaceChildren(...STATES.map(s => { const b = el('button', s); b.type = 'button'; b.onclick = () => shelf(s); return b; })); $('#list').showModal(); shelf(near); };
  $('#places').onclick = $('#browse').onclick = browse; if (!PLACES.length) $('#places').hidden = $('#browse').hidden = true;

  // --- about this map -----------------------------------------------------------------------------------------------------------
  // --- a then-and-now picture to send -----------------------------------------------------------------------------------------
  let back = null, made = ''; // the last old picture on screen, so Send works from today's photo too
  const box = b => { const la = y => Math.atan(Math.sinh(y / M * Math.PI)) * 180 / Math.PI, a = OldMaps.toOld(la(b[3]), b[0] / M * 180), c = OldMaps.toOld(la(b[1]), b[2] / M * 180); return [a[0], c[0], a[1], c[1]]; };
  const ST = { 'North Carolina': 'NC', Virginia: 'VA', 'Washington, DC': 'DC', California: 'CA', Florida: 'FL' };
  const called = async (la, lo, wide) => {
    const p = !pin && PLACES.find(p => map.distance([la, lo], [p.la, p.lo]) < Math.max(300, wide * .2)); if (p) return p.s === 'Washington, DC' ? `${p.t}, Washington, DC` : `${p.t}, ${p.a.split(',')[0]}, ${ST[p.s]}`;
    const g = (await ask(`geographies/coordinates?x=${lo.toFixed(3)}&y=${la.toFixed(3)}&benchmark=Public_AR_Current&vintage=Current_Current&layers=${encodeURIComponent('Incorporated Places,Census Designated Places,Counties,States')}`, 4000)).result?.geographies || {}, t = (g['Incorporated Places'] || g['Census Designated Places'] || [])[0], c = (g.Counties || [])[0], st = (g.States || [])[0];
    return st && (t || c) ? `${t ? t.BASENAME.split(/[/(]/)[0].replace(/ (metro|consolidated|unified|urban).*$/i, '').trim() : c.NAME}, ${st.STUSAB}` : '';
  };
  const HOME = /^(localhost|127\.)/.test(location.hostname) ? '' : location.host + location.pathname.replace(/(index\.html)?$/, '').replace(/\/$/, '');
  const send = async (marked = true) => {
    const s = cur(), now = stops.at(-1), old = !s ? null : s.kind !== 'today' ? s : stops.find(q => q.key === back) || stops.find(q => q.kind === 'map' && q.cls < 3) || stops.find(q => q.kind !== 'today');
    if (!old) { tell('There’s no older map or photo here to compare with.', '', null, 6000); return; }
    const pt = m => [m.getLatLng().lat, m.getLatLng().lng], at = pin && pt(pin), me = !at && dot && map.getBounds().contains(dot.getLatLng()) ? pt(dot) : null, what = at ? 'pin' : me ? 'dot' : '';
    const body = $('#send .body'), p = el('p', 'Making the picture…'), row = el('div', '', 'acts'), copy = el('button', navigator.share ? 'Send a link instead' : 'Copy a link instead'), my = send.n = (send.n || 0) + 1; copy.type = 'button';
    copy.onclick = async () => { const u = location.href.split('#')[0] + where(marked); try { if (navigator.share) await navigator.share({ title: document.title, url: u }); else { await navigator.clipboard.writeText(u); copy.textContent = 'Copied'; } } catch (e) { if (e.name !== 'AbortError') { const i = el('input'); i.value = u; i.readOnly = true; i.style.width = '100%'; copy.replaceWith(i); i.select(); } } };
    if (what) { const b = el('button', marked ? `Leave out the ${what}` : `Put the ${what} back`); b.type = 'button'; b.onclick = () => send(!marked); row.append(b); } row.append(copy);
    body.replaceChildren(p, row, el('p', `${!what || !marked ? '' : at ? 'The pin shows the exact spot. ' : 'The blue dot shows where you are. '}The link opens on this spot.`, 'fine')); if (!$('#send').open) $('#send').showModal();
    try {
      const c = map.getCenter(), wide = 156543.034 * Math.cos(c.lat * Math.PI / 180) / 2 ** map.getZoom() * Math.min(map.getSize().x, 700), list = old.kind === 'map' ? await sheets(viewBox()) : [];
      const credit = `${old.kind === 'map' ? `Map: USGS${old.sheet.rough ? ', may be off by a few blocks' : ''}. Photo: ${now.credit}` : old.credit === now.credit ? `Photos: ${now.credit}` : `Photos: ${old.credit}; ${now.credit}`}.`, title = await called(...(at || [c.lat, c.lng]), wide).catch(() => ''), pic = await Send.make({ old, now, lat: c.lat, lon: c.lng, wide, box, list, pin: marked && at, me: marked && me, names: $('#names').getAttribute('aria-pressed') === 'true', credit, title, home: HOME });
      const blob = await new Promise((ok, no) => pic.toBlob(b => b ? ok(b) : no(Error('picture')), 'image/jpeg', .9)); if (my !== send.n) return;
      const year = old.name || old.year, name = `then-and-now-${year}.jpg`, file = new File([blob], name, { type: 'image/jpeg' }), im = el('img', '', 'pic'); if (made) URL.revokeObjectURL(made); made = URL.createObjectURL(blob); im.src = made; im.alt = `${title ? title + ': ' : ''}${year} above, today below`; im.width = pic.width; im.height = pic.height; p.replaceWith(im);
      const text = HOME ? `Try your own street: https://${HOME}/` : ''; let sent = { files: [file], ...(text && { text }) }; if (navigator.canShare && !navigator.canShare(sent)) sent = { files: [file] };
      if (navigator.canShare && navigator.canShare(sent)) { const b = el('button', 'Send picture', 'main'); b.type = 'button'; b.onclick = () => navigator.share(sent).catch(() => {}); row.prepend(b); } else { const a = el('a', 'Save picture', 'main'); a.href = made; a.download = name; row.prepend(a); }
    } catch (e) { console.warn('send', e.message); if (my === send.n) p.textContent = 'The picture didn’t come together. Check your signal and try again.'; }
  };
  $('#sendb').onclick = () => send();
  const about = async () => {
    const s = cur(), out = [], P = t => { const p = el('p', t); out.push(p); return p; }, H = t => out.push(el('h3', t)); if (!s) return; $('#info h2').textContent = s.kind === 'map' ? `The ${s.year} map` : s.kind === 'photo' ? `The ${s.year} photo` : 'Today’s photo';
    if (s.kind === 'map') { const m = s.sheet; P(`${m.name} sheet, drawn at 1:${m.scale.toLocaleString('en-US')}. ${m.cls === 1 ? (m.y > 1941 ? 'That is close enough to show single houses, except where the map is shaded.' : 'That is close enough to show single houses.') : m.cls === 2 ? 'That shows roads, creeks and most houses in the country.' : 'That is a zoomed-out map: main roads, rivers and towns.'}`); if (m.rev) P(`It was drawn in ${m.y}. In ${m.rev} the changes since then were added from aerial photos, mostly in purple.`); if (m.late) P(`This copy was printed in ${m.late}, so a few things may have been added after ${m.y}.`);
      const all = CUT ? m.also || [] : Pick.fill(await sheets(viewBox()).catch(() => []), viewBox(), s).reverse(); if (all.length > 1) P(`On screen now: ${all.map(q => `${q.name} (${q.year})`).join(', ')}. Sheets next to each other were often drawn in different years.`);
      P('Small black squares are buildings. A cross on one means a church, a flag means a school. Green is woods, rows of green dots are orchards, and the brown lines show how steep the land is.'); if (m.y > 1941 && m.cls < 3) P('Shaded blocks, pink or gray, were built up. The mapmakers left single houses off there and drew only landmarks, so an empty shaded block was probably full of homes.'); if (m.mv) P(`This sheet sits about ${Math.round(Math.hypot(...m.mv) * 3.281 / 10) * 10} feet off in the government’s files, so this page moves it to match today’s roads.`);
      P(m.y < 1925 ? (m.mv ? 'Even so, a map this old can be off by a few hundred feet in places.' : 'Maps this old can be off by several hundred feet, so a spot may look like it’s on the wrong side of a road.') : 'Most maps from this time line up to within about 100 feet. Some are off by several hundred, so don’t use them to find a property line.'); }
    else P(`${s.say}. From ${s.from}.`);
    const a = el('div', '', 'acts');
    if (s.kind === 'map') { const d = el('a', 'Download the whole sheet'); d.href = OldMaps.STORE + (s.sheet.path || ''); if (!CUT) fetch(d.href, { method: 'HEAD' }).then(r => { const n = +r.headers.get('content-length'); if (n) d.textContent = `Download the whole sheet (${Math.max(1, Math.round(n / 1e6))} MB)`; }).catch(() => {}); d.target = '_blank'; d.rel = 'noopener'; a.append(d); out.push(a); }
    if (s.kind === 'map') P('These are scans of the original sheets, so some print place names that are offensive today.');
    H('About this page'); P('This is a rough test of an idea for a phone app. There are no ads and no accounts, and it doesn’t record what you do. Your phone works out where you are, and this page doesn’t send that point to anyone. The map servers can see which area is on your screen. Street addresses you type go to the Census Bureau. Everything else is looked up in lists that come with the page.'); if (CUT) out.pop(), P(`This is a preview of a rough test, with ${PLACES.length} ${PLACES.length === 1 ? 'place' : 'places'} cut out in advance. The full version finds any address in the lower 48, shows where you’re standing, and makes a then-and-now picture you can send.`);
    const by = [...new Set(Object.values(EXTRA).flatMap(x => [x.credit, ...x.old.map(o => o.credit)]).filter(Boolean))]; const c = P(`Old maps and place names: USGS. Photos: USGS and USDA, ${by.filter(x => !/^DC /.test(x)).join(', ')}, and `), cc = el('a', 'CC BY 4.0'); cc.href = 'https://creativecommons.org/licenses/by/4.0/'; cc.target = '_blank'; cc.rel = 'noopener'; c.append('the DC Office of the Chief Technology Officer (', cc, ', cropped and resized). Street names, addresses and towns: US Census Bureau. Map viewer: Leaflet.'); if (!CUT) P('This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau.');
    $('#info .body').replaceChildren(...out); $('#info').showModal(); $('#info .body').scrollTop = 0;
  };
  $('#about').onclick = about; $$('dialog').forEach(d => { d.querySelector('.x').onclick = () => d.close(); d.addEventListener('click', e => { if (e.target === d) d.close(); }); });

  // --- start ---------------------------------------------------------------------------------------------------------------------
  map.on('moveend', () => { if (said === 'load') hush(); retune(); clearTimeout(nameT); if (!CUT) nameT = setTimeout(street, 200); });
  addEventListener('online', () => { if (!$('#say').hidden) { hush(); live.forEach(l => parts(l).forEach(p => p.redraw())); retune(); } });
  const open = h => { const m = h.match(/^#(-?[\d.]+),(-?[\d.]+),([\d.]+),(\d{4}|today)(?:,(-?[\d.]+),(-?[\d.]+))?$/); if (!m) return false; wantId = null; wantYear = m[4] === 'today' ? 9999 : +m[4]; unpin(); if (m[5]) mark(+m[5], +m[6], true); jump(+m[1], +m[2], Math.max(11, Math.min(19, +m[3]))); return true; };
  const sent = () => { if (!open(location.hash)) return false; try { history.replaceState(null, '', location.pathname + location.search); } catch {} card('', 'This is the spot you were sent, on old government maps lined up with today. Drag the bar to go through the years.', true); return true; };
  let kept = ''; try { kept = sessionStorage.getItem('spot') || ''; } catch {}
  if (!CUT) addEventListener('hashchange', sent); else { document.body.classList.add('cut'); $('#here').remove(); }
  if (CUT || !sent() && !open(kept)) { const p = PLACES.find(p => p.open) || PLACES[0]; if (p) { wantYear = p.y; wantId = p.id; if (CUT) frame(p); jump(p.la, p.lo, zoomFor(p.w, p.la)); } else jump(35.4366, -83.5873, 15); card('', `Old government maps${CUT ? '' : ' of any spot in the lower 48'}, lined up with today. This is Bushnell, North Carolina, in 1936. Drag the bar to see what’s there now.`, true); }
  window.dbg = { map, sheets, photos, viewBox, get stops() { return stops; }, get pos() { return pos; }, live: () => [...live.keys()], glide, stats: OldMaps.stats };
})();
