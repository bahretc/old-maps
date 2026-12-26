// Old maps of where you are. The page draws straight from free government map servers; it has no server, account, ads or tracking of its own.
(() => {
  const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const RATIO = Math.min(2, Math.max(1, window.devicePixelRatio || 1)), CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, NOW = new Date().getFullYear();
  const CUT = window.CUT || null; // the preview: maps cut in advance for a few places, no map servers, no location, no search
  const PLACES = (window.PLACES || []).filter(p => !CUT || CUT[p.k]), STATES = [...new Set(PLACES.map(p => p.s))];
  let spot = null; // the place on screen (preview only)

  // --- the map ---------------------------------------------------------------------------------------------------------
  const map = L.map('map', { zoomControl: false, attributionControl: false, minZoom: 11, maxZoom: 19, zoomSnap: 0, zoomDelta: 1, wheelPxPerZoomLevel: 100, bounceAtZoomLimits: false, maxBounds: [[22, -128], [51.5, -64]], maxBoundsViscosity: .8 });
  map.createPane('names').style.zIndex = 350; map.getPane('names').style.pointerEvents = 'none';

  // --- which old maps exist (one small file per 2 x 2 degrees) ----------------------------------------------------------
  // a small file of our own. It is given up after 20 silent seconds, not 20 seconds in all, so a slow link still gets there
  const files = new Set(), file = async u => { for (;;) { const a = new AbortController(), j = { at: Date.now(), again: false, stop: () => a.abort() }, T = setInterval(() => { if (Date.now() - j.at > 20000) a.abort(); }, 1000); files.add(j); try { const r = await fetch(u, { signal: a.signal }); if (!r.ok) throw Error(`${u} ${r.status}`); const d = r.body.getReader(), out = []; for (let p; !(p = await d.read()).done;) { j.at = Date.now(); out.push(p.value); } return JSON.parse(await new Blob(out).text()); } catch (e) { if (!j.again) throw e; } finally { clearInterval(T); files.delete(j); } } };
  const cells = new Map(); let have = null;
  const cell = k => { if (!cells.has(k)) cells.set(k, (have ||= file('idx/cells.json')).then(h => h.includes(k) ? file(`idx/${k}.json`).then(d => d.r.map(r => Pick.sheet(d, r))) : []).catch(e => { cells.delete(k); have = null; throw e; })); return cells.get(k); };
  const sheets = async b => { const out = new Map(), jobs = []; for (let a = Math.floor(b[1] / 2) * 2; a < b[0]; a += 2) for (let o = Math.floor(b[2] / 2) * 2; o < b[3]; o += 2) jobs.push(cell(`${a}_${-o}`)); (await Promise.all(jobs)).forEach(l => l.forEach(s => out.set(s.id, s))); return [...out.values()]; };

  // --- layers: one per stop on the slider -------------------------------------------------------------------------------
  // Every square of a picture knows how it is doing. wait: still on its way. bad: it didn't come. none: there is no picture of that spot.
  // again() asks once more for one that didn't come: loud, as if for the first time, or quietly, while the message about it stays up. nudge() starts over with one that has been silent for a while.
  const LIMIT = [20, 40, 80]; let heard = 0; // seconds for each try, counted from the last sign of life on the line (heard) but for three times as long at most: a dead request is given up, and a slow link still gets there
  const within = (ms, go) => { const a = new AbortController(), t = setTimeout(() => a.abort(), ms); return go(a.signal).finally(() => clearTimeout(t)); };
  // some photo servers answer 404 where they have no photo, out at sea or past the state line. That is not a failure
  const nothing = url => within(8000, signal => fetch(url, { method: 'HEAD', signal })).then(Send.gone, () => false);
  const chase = (q, url, set, end, look) => {
    let n = 0, left = 2, T = 0, at = 0, out = false;
    const go = () => { at = Date.now(); out = true; late(LIMIT[n % 3] * 1000); n++; set(n > 1 ? `${url}${url.includes('?') ? '&' : '?'}try=${n}` : url); };
    const late = ms => { const now = Date.now(), quiet = now - Math.max(at, heard, OldMaps.stats.heard); if (quiet < ms && now - at < 3 * ms) T = setTimeout(late, Math.min(ms - quiet, 3 * ms - now + at), ms); else miss(); };
    const miss = () => { clearTimeout(T); out = false; if (left) { T = setTimeout(go, (q.slow || 500) * (3 - left)); left--; } else { q.wait = false; q.bad = true; end(Error('it didn’t come')); } };
    q.wait = true; q.bad = q.none = q.gone = false;
    q.got = () => { heard = Date.now(); if (q.gone || !(q.wait || q.bad)) return; clearTimeout(T); q.wait = q.bad = false; end(); };
    q.lost = async () => { if (q.gone || !out) return; const my = n; clearTimeout(T); if (look && !q.sure && await nothing(url)) { if (q.gone || my !== n) return; q.wait = q.bad = false; q.none = true; end(Error('nothing there')); } else if (!q.gone && my === n && out) miss(); };
    q.again = loud => { if (q.gone || !q.bad) return; if (loud) { q.bad = false; left = 2; } if (q.wait) return; if (!loud) left = 0; q.wait = true; go(); };
    q.nudge = loud => { if (!q.gone && q.wait && Date.now() - at > (loud ? 1000 : 4000)) { clearTimeout(T); go(); } };
    q.quit = () => { q.gone = true; clearTimeout(T); };
    go();
  };
  const T = OldMaps.tile;
  const boxOf = c => { const a = OldMaps.toOld(T.lat(c.y, c.z), T.lon(c.x, c.z)), b = OldMaps.toOld(T.lat(c.y + 1, c.z), T.lon(c.x + 1, c.z)); return [a[0], b[0], a[1], b[1]]; };
  // squares put together from several pictures. jobs(c, box, n) gives a list of functions, the bottom picture first; each gets who (who.gone: no longer needed) and promises a function that paints it on the square
  const Squares = L.GridLayer.extend({
    options: { minZoom: 11, maxZoom: 19, maxNativeZoom: 16, tileSize: 256, keepBuffer: 1, updateWhenIdle: false, updateInterval: 250 },
    initialize(stop, o) { L.setOptions(this, o || {}); this.stop = stop; this.on('tileunload', freeTile); },
    createTile(c, done) {
      const t = document.createElement('canvas'), n = t.width = t.height = Math.round(256 * RATIO), g = t.getContext('2d'), box = boxOf(c), done1 = []; let L1 = null, up = false;
      // asked again, only the sheets that are missing are fetched; what is painted stays
      const run = async () => {
        const who = t.who = { gone: false }; let err = null; t.wait = true;
        try {
          L1 ||= await this.jobs(c, box, n);
          await Promise.all(L1.map((go, i) => done1.includes(i) || go(who).then(paint => { if (who.gone) return; g.globalCompositeOperation = done1.some(j => j > i) ? 'destination-over' : 'source-over'; paint(g); done1.push(i); t.some = true; }).catch(e => { if (who.gone) return; err = e; console.warn('old map', this.stop.key, e.message); })));
        } catch (e) { err = e; }
        if (who.gone) return; t.wait = false; t.bad = !!err; if (up) this.fire(err ? 'trouble' : 'drawn'); else { up = !err || !!t.some; done(up ? null : err, t); }
      };
      t.bad = false; t.again = loud => { if (t.who.gone || !t.bad) return; if (loud) t.bad = false; if (!t.wait) run(); }; t.nudge = () => {}; run(); return t;
    },
  }), OldLayer = Squares.extend({ async jobs(c, box, n) { return Pick.fill(await sheets(box), box, this.stop).map(s => who => OldMaps.prepare(n, c.z, c.x, c.y, s, who)); } });
  const freeTile = e => { if (e.tile.who) { e.tile.who.gone = true; e.tile.width = 0; OldMaps.sweep(); } };
  const M = 20037508.342789244, bbox = (c, size) => { const k = 2 * M / 2 ** c.z, x = -M + c.x * k, y = M - c.y * k; return [x, y - k, x + k, y].map(v => v.toFixed(2)).join(); };
  // photos that lie ready in squares
  // squares that can be a picture of an error message: fetched and looked at before they are shown
  const careful = (t, u) => {
    t.stop?.abort(); const a = t.stop = new AbortController(); t.sure = false;
    fetch(u, { signal: a.signal }).then(r => { if (r.ok && !Send.broken(r)) return r.blob(); t.sure = r.ok; throw Error(r.status); }).then(b => { if (a.signal.aborted) return; const o = URL.createObjectURL(b); t.addEventListener('load', () => URL.revokeObjectURL(o), { once: true }); t.src = o; }).catch(() => { if (!a.signal.aborted) t.lost(); });
  };
  const Tiles = L.TileLayer.extend({
    look: true,
    initialize(u, o) { L.TileLayer.prototype.initialize.call(this, u, o); this.on('tileunload', e => e.tile.quit()); },
    createTile(c, done) { const t = el('img'); t.alt = ''; t.crossOrigin = ''; t.addEventListener('load', () => t.got()); t.addEventListener('error', () => t.lost()); const u = this.getTileUrl(c), care = /^https:\/\/allmaps\.xyz\//.test(u); if (care) t.slow = 3000; chase(t, u, care ? u => careful(t, u) : u => { t.src = u; }, e => done(e, t), this.look); if (care) { const quit = t.quit; t.quit = () => { t.stop?.abort(); quit(); }; } return t; },
    // zoomed while squares were on their way: the ones for the old zoom are dropped, timers and all
    _abortLoading() { for (const k in this._tiles) { const q = this._tiles[k]; if (q.coords.z === this._tileZoom || q.loaded) continue; q.el.quit(); q.el.src = L.Util.emptyImageUrl; q.el.remove(); delete this._tiles[k]; this.fire('tileabort', { tile: q.el, coords: q.coords }); } },
  });
  const cutUrl = Send.cutUrl;
  const Cut = Tiles.extend({ look: false, options: { tileSize: 512, zoomOffset: -1, minZoom: 11, maxZoom: 19, maxNativeZoom: 17, keepBuffer: 0, crossOrigin: true, updateWhenIdle: true }, getTileUrl(c) { const z = this._getZoomForUrl(), n = Math.round(512 * Math.min(1.5, RATIO)); return cutUrl(this._url, this.options, bbox({ x: c.x, y: c.y, z }), n, n); } });
  const sharpPhoto = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer';
  const fine = { tileSize: RATIO > 1 ? 128 : 256, zoomOffset: RATIO > 1 ? 1 : 0, minZoom: 11, maxZoom: 19, keepBuffer: 1, crossOrigin: true };
  const picture = (src, b, o) => { // a picture cut in advance (preview only)
    const l = L.imageOverlay(src, [[b[1], b[2]], [b[0], b[3]]], { className: 'leaflet-layer', ...o }); l.on('add', () => chase(l, src, u => { if (u !== src) l.setUrl(u); }, e => l.fire(e ? 'trouble' : 'drawn')));
    l.on('load', () => { const im = l._image, done = () => { if (im.complete && im.naturalWidth) l.got(); }; im.decode ? im.decode().then(done, done) : done(); }).on('error', () => l.lost()).on('remove', () => l.quit()); return l; }; // only show it once it is ready to paint, or it flashes blank
  const makeLayer = s => s.src ? picture(s.src, spot.b, { pane: 'tilePane' }) : s.kind === 'map' ? new OldLayer(s) : s.make();

  // --- photos: today everywhere, older ones where a state gives them away -------------------------------------------------
  const inside = (p, x, y) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [d, e] = p[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) r = !r; } return r; };
  const EXTRA = window.EXTRA || {};
  // a photo set with holes: look at a thumbnail of the spot first, and only offer the year where there really is a picture. Not known yet (null): the year stays if it was there before the map moved.
  let missed = false; const offered = p => stops.some(s => s.key === 'p' + p.year), peeks = new Map(), peek = (p, lat, lon) => {
    const a = +lat.toFixed(2), o = +lon.toFixed(2), k = p.url + a + o; if (peeks.has(k)) return peeks.get(k); peeks.set(k, null);
    const x = o / 180 * M, y = Math.asinh(Math.tan(a * Math.PI / 180)) / Math.PI * M, r = 900 / Math.cos(a * Math.PI / 180);
    (async () => { for (let i = 0; i < 2; i++) try { const b = await createImageBitmap(await within(15000, signal => fetch(`${p.url}/exportImage?bbox=${[x - r, y - r, x + r, y + r].map(v => v.toFixed(1)).join()}&bboxSR=3857&imageSR=3857&size=40,40&format=png32&f=image`, { signal }).then(a => a.blob()))), c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, 40, 40).data; let n = 0; for (let j = 0; j < d.length; j += 4) if (d[j + 3] > 0 && d[j] + d[j + 1] + d[j + 2] > 12) n++; const yes = n > 1300; peeks.set(k, yes); if (yes || offered(p)) { if (dragging) stale = true; else retune(); } return; } catch { } peeks.delete(k); missed = true; })();
    return null;
  };
  const photos = (lat, lon) => {
    const x = Object.values(EXTRA).find(s => s.edge.some(r => inside(r, lon, lat))), out = (x ? x.old : []).filter(p => !p.peek || (peek(p, lat, lon) ?? offered(p))).filter((p, i, a) => !p.peek || i === a.findIndex(q => q.peek)).map(p => ({ key: 'p' + p.year, kind: 'photo', year: p.year, name: p.name, say: p.say, from: p.who || x.who, credit: p.credit || x.credit, cut: p.url, rule: p.rule, gaps: p.gaps, tiles: p.tiles, max: p.max, make: () => p.tiles ? new Tiles(p.tiles, { ...fine, maxNativeZoom: p.max - fine.zoomOffset }) : new Cut(p.url, { rule: p.rule, gaps: p.gaps }) }));
    // where the state's own photo has nothing to show, the national one is on screen, so the words and the credit are for that one
    const own = x && x.now, key = x ? 'now-' + x.id : 'now', by = () => { const l = own && live.get(key), q = l ? squares(l.main) : []; return own && !(q.length && q.every(q => q.t.bad || q.t.none)) ? x : { say: 'Recent aerial photo', who: 'USGS and USDA', credit: 'USGS and USDA' }; };
    out.push({ key, kind: 'today', year: NOW, get say() { return by().say; }, get from() { return by().who; }, get credit() { return by().credit; }, own: own ? x.credit : '', cut: x && x.cut, tiles: own, max: x && x.max, sharp: sharpPhoto, make: () => {
      const usa = () => new Tiles('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}', { ...fine, maxNativeZoom: 16 - fine.zoomOffset }), g = L.layerGroup();
      if (own) { g.main = new Tiles(own, { ...fine, maxNativeZoom: x.max - fine.zoomOffset }); g.parts = [usa(), g.main]; } // the state's sharper photo, with the national one under it past the state line and out at sea
      else { g.main = usa(); g.parts = [g.main, new Cut(sharpPhoto, { minZoom: 16 })]; } // the national photo, with sharper cuts on top when you zoom in
      g.parts.forEach(p => g.addLayer(p)); return g; } });
    return out;
  };

  // --- years from the plug-ins (more.js, film.js): each says what it has for a spot ----------------------------------------
  const again = () => { if (CUT) return; if (dragging) stale = true; else { retune(); if ($('#years').open) years(); } }, kit = { L, map, el, file, chase, Tiles, Cut, Squares, cutUrl, fine, RATIO, M, inside, within, changed: again }, WATCH = [], NOTES = [], YEARS = CUT ? [] : (window.YEARS || []).map(f => f(kit)), others = (la, lo) => YEARS.flatMap(p => p.at(la, lo));
  // There are more years than fit on the bar. Today, the year picked and the first close map always have a place. Then, one by one, the year farthest from all of those, so the bar covers as much time as it can. The rest are in the list.
  // check: a set with holes looks first whether there is a picture of this spot (null: not known yet)
  const ROOM = 8, yr = s => s.kind === 'today' ? NOW : s.year, tiny = s => !!s.small && map.getZoom() < s.small - .3, far = s => (!!s.near && map.getZoom() < s.near - .3) || (!!s.wide && map.getZoom() > s.wide + 2.3), suits = s => s.near && map.getZoom() < s.near - .3 ? s.near : Math.max(11, s.wide + 1);
  // a map of a whole region is shown from farther out. The zoom from before comes back with the next close-up year, unless the map was zoomed by hand since
  let zoomedFrom = null; const blurs = (s, z) => !!s.wide && z > s.wide + 2.3, nearer = s => { if (!zoomedFrom) return 0; if (Math.abs(map.getZoom() - zoomedFrom.to) >= .3) { zoomedFrom = null; return 0; } if (!s || blurs(s, zoomedFrom.z)) return 0; const z = zoomedFrom.z; zoomedFrom = null; return z; }; // far: a town map in many sheets, and we are too far out to get them all; or a map of a whole region, and we are so close that it would be a blur. suits: the zoom to see it at
  const spread = all => {
    const on = [], here = cur(), put = s => { if (s && !on.includes(s) && !far(s)) on.push(s); }, was = s => stops.some(q => q.key === s.key), no = new Set(), sure = s => { const r = s.check ? s.check() : true; return r ?? was(s); }, key = k => k && all.find(s => s.key === k);
    put(all.find(s => s.kind === 'today')); put(wantId && all.find(s => s.id === wantId)); put(key(stay)); put(key(wantKey)); if (!wantKey && wantYear && !on.some(s => s.year === wantYear && (!wantKind || s.kind === wantKind))) put(all.find(s => s.year === wantYear && s.kind === wantKind) || all.find(s => s.year === wantYear && s.kind !== 'today'));
    if (here) put(key(here.key)); put(all.find(s => s.kind === 'map' && s.cls < 3) || all.find(s => s.kind === 'map'));
    while (on.length < ROOM) {
      let best = null, top = 0; all.forEach(s => { if (on.includes(s) || no.has(s) || far(s) || tiny(s)) return; const d = Math.min(...on.map(q => Math.abs(yr(q) - yr(s)))); if (d < 5) return; const v = d + (s.kind === 'photo' ? .5 : 0) + (was(s) ? 3 : 0) - (s.cls === 3 ? 12 : 0) - (s.less || 0); if (v > top) { top = v; best = s; } });
      if (!best) break; if (sure(best)) on.push(best); else no.add(best);
    }
    return all.filter(s => on.includes(s));
  };

  // --- stops and slider ---------------------------------------------------------------------------------------------------
  let stops = [], pos = 0, goal = 0, live = new Map(), shown = null, ghost = null, dragging = false, anim = 0, wantYear = null, wantKind = null, wantKey = null, wantId = null, stay = null, tidy = 0, ahead = 0, seq = 0;
  const cur = () => stops[Math.round(pos)], parts = l => l.parts || [l], main = l => l.main || l;
  // the squares of a layer that are on screen now, and where each lies in the world (0 to 256)
  const squares = p => { if (p._image) return [{ t: p, r: [0, 0, 256, 256] }]; if (!p._map || !p._tiles || p._tileZoom === undefined) return []; const R = p._pxBoundsToTileRange(p._getTiledPixelBounds(map.getCenter())), k = p.getTileSize().x / 2 ** p._tileZoom; return Object.values(p._tiles).filter(q => q.coords.z === p._tileZoom && R.contains(q.coords)).map(q => ({ t: q.el, r: [q.coords.x * k, q.coords.y * k, (q.coords.x + 1) * k, (q.coords.y + 1) * k] })); };
  // How a year is doing on this screen. Where two photos lie on top of each other, one of them is enough.
  // coming: spots with nothing to see yet. holes: spots whose picture didn't come. bare: nothing came at all. thin: the sharper photo on top has gaps. busy: something is still on its way.
  const health = l => {
    const here = q => !q.t.wait && !q.t.bad && !q.t.none, due = q => q.t.wait && !q.t.bad, P = parts(l).map(squares).filter(p => p.length), top = squares(main(l)); let open = (P[0] || []).filter(q => !here(q)).map(q => [q]);
    P.slice(1).forEach(p => { const no = p.filter(q => !here(q)); open = open.flatMap(o => no.filter(q => q.r[0] < o[0].r[2] && q.r[2] > o[0].r[0] && q.r[1] < o[0].r[3] && q.r[3] > o[0].r[1]).map(q => [...o, q])); });
    const coming = open.filter(o => o.some(due)).length, holes = open.filter(o => !o.some(due) && o.some(q => q.t.bad)).length;
    return { coming, holes, bare: holes > 0 && P.flat().every(q => !here(q) && !q.t.some), thin: top.some(q => q.t.bad), busy: coming > 0 || top.some(due) };
  };
  const show = (l, o, z) => { if (l.opa !== o) { l.opa = o; parts(l).forEach(p => p.setOpacity(o)); } if (l.lev !== z) { l.lev = z; parts(l).forEach((p, i) => p.setZIndex(z * 2 + i)); } };
  let newsT = 0; const news = () => { newsT ||= setTimeout(() => { newsT = 0; paint(); state(); }, 30); }; // something came, or didn't
  const ensure = i => {
    const s = stops[i]; if (!s) return null; let l = live.get(s.key); if (l) return l;
    l = makeLayer(s); live.set(s.key, l); show(l, 0, 0); parts(l).forEach(p => p.on('loading load tileload tileerror drawn trouble', e => { if (e.type === 'tileload' || e.type === 'drawn') l.heard = performance.now(); news(); })); l.addTo(map); return l;
  };
  // What is on screen: the year at the grip or just left of it, and the next one fading in on top.
  // While that year is still on its way, the last picture that was whole stays underneath: at full strength for a moment, then washed out, so nobody takes it for the new year. It goes once the new one is in, or has come as far as it will.
  let paintT = 0, pair = null, turned = false, pace = 0; // pace: how long the last picture took that wasn't there in advance
  const paint = () => {
    clearTimeout(paintT); const now = performance.now(), i = Math.min(stops.length - 1, Math.floor(pos + 1e-6)), f = Math.min(1, Math.max(0, pos - i)), a = live.get(stops[i]?.key), b = f > .001 && live.get(stops[i + 1]?.key) || null, aim = live.get(stops[goal]?.key); if (!a) return;
    const A = !health(a).coming, B = !!b && !health(b).coming; let next = 1e9, w = 1;
    // sliding back to a year that isn't in yet: its squares fade in over the one we come from. Which of the two lies on top is settled once per pair, so nothing jumps when squares arrive
    if (pair !== (b && a)) { pair = b && a; turned = !!b && !A && a !== shown && (B || b === shown); }
    const under = turned ? b : A || a === shown ? null : ghost || (shown !== b ? shown : null);
    if (under && !A) { a.asked ||= now; const left = 400 - (now - a.asked); if (left <= 0 || under.pale) w = .3; else next = left; }
    [...live.values(), ...ghost ? [ghost] : []].forEach(l => {
      let o = l === under ? turned ? A ? 1 : Math.max(f, w) : w : l === a ? turned ? 1 - f : 1 : l === b ? f : 0; l.pale = l === under && w < 1; if (l !== a && l !== b && l !== aim) l.asked = 0;
      if (o || !l.opa || dragging) l.until = 0; else { l.until ||= now + 260; if (now < l.until) { o = l.opa; next = Math.min(next, l.until - now); } } // a picture that leaves waits until the new one above it has faded in
      show(l, o, l === under ? 0 : l === a ? 2 : l === b ? 3 : 1);
    });
    if (A) { if (a.asked && !a.full) pace = now - a.asked; a.asked = 0; a.full = true; shown = B && f > .5 ? b : a; } else if (turned && B) shown = b; if (B) { b.asked = 0; b.full = true; }
    if (ghost && ghost !== under && !ghost.opa) { map.removeLayer(ghost); ghost = null; }
    if (next < 1e9) paintT = setTimeout(paint, next + 10);
  };
  const remove = l => { live.forEach((v, k) => v === l && live.delete(k)); if (shown === l) shown = null; map.removeLayer(l); };
  const clean = () => { const i = Math.round(pos), keep = new Set([i - 1, i, i + 1, stops.length - 1].map(k => live.get(stops[k]?.key))); live.forEach(l => { if (!keep.has(l) && l !== shown) remove(l); }); };
  // when the current picture is in, fetch its neighbours so the next drag is instant. Not on a slow link, where they would only hold up the year that is tapped next
  const settle = () => { clearTimeout(tidy); clearTimeout(ahead); tidy = setTimeout(clean, 900); let n = 0; const go = () => { if (dragging) return; const l = live.get(cur()?.key), h = l && health(l); if (h && (h.coming || h.holes || h.busy && ++n < 20)) { ahead = setTimeout(go, 300); return; } const i = Math.round(pos); if (!navigator.connection?.saveData && pace < 6000) [i + 1, i - 1, stops.length - 1].filter(k => !stops[k]?.bare).forEach(k => { const l = ensure(k); if (l) parts(l).flatMap(squares).forEach(q => q.t.again()); }); paint(); }; ahead = setTimeout(go, 350); };
  // towns were shaded, pink at first and gray by the 1990s, and their houses left off. Look at the middle of the map as drawn, shrunk to 12 x 12 dots, to see whether that needs saying.
  const shaded = (s, l) => {
    const m = s.sheet; if (!m || m.cls > 2 || m.y < 1942) return false; const R = $('#map').getBoundingClientRect(), z = map.getSize(), p = pin && map.latLngToContainerPoint(pin.getLatLng()), at = p && p.x > 40 && p.y > 40 && p.x < z.x - 40 && p.y < z.y - 40 ? p : { x: z.x / 2, y: z.y / 2 };
    const c = el('canvas'), k = 12 / 144; c.width = c.height = 12; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    (l._image ? [l._image] : [...l.getContainer().querySelectorAll('canvas')]).forEach(t => { const q = t.getBoundingClientRect(); if (t.width && q.width) g.drawImage(t, (q.left - R.left - at.x + 72) * k, (q.top - R.top - at.y + 72) * k, q.width * k, q.height * k); });
    let n = 0, all = 0; for (let d = g.getImageData(0, 0, 12, 12).data, i = 0; i < d.length; i += 4) { const [r, v, b, a] = [d[i], d[i + 1], d[i + 2], d[i + 3]]; if (a < 200) continue; all++; if (r >= 195 && r - v >= 15 && r - b >= 17 && v - b <= .55 * (r - b) || r >= 160 && r - v >= 55 && v - b <= .25 * (r - b) || r >= 140 && r - v >= 33 && v - b <= .36 * (r - b) || m.y > 1979 && Math.max(r, v, b) - Math.min(r, v, b) <= 14 && r > 140 && r < 233) n++; } return all > 70 && n > all / 2;
  };
  // a survey year far older than the map is only about the heights, not the streets, so it stays off the screen
  const shaky = m => m.y < 1925 || !!m.rough && m.y < 1940; // the maps cut for the preview can carry an older idea of rough
  const note = s => { const m = s.sheet, o = other(s), two = o && [o[0], s.year].sort(); return live.get(s.key)?.shade ? 'Shaded means built up, with houses left off'
    : o ? (shaky(m) || o[1] ? `${two[0]} and ${two[1]} maps, may be off a few hundred feet` : `Government maps from ${two[0]} and ${two[1]}`)
    : shaky(m) ? `${m.cls === 3 ? 'Main roads only' : 'Government map'}, may be off by a few hundred feet`
    : 'Government map' + (m.rev ? ` from ${m.y}, updated in ${m.rev}` : m.cls === 3 ? ', main roads and rivers only' : m.sv && (m.y < 1945 || m.y - m.sv <= 5) ? `, surveyed in ${m.sv}` : ''); };
  // the next sheet over can be from another time: [year, may be far off] when it fills over a tenth of the screen. Worked out once for each view, from map lists that are already here
  const other = s => { if (CUT) return s.sheet.mix || null; const b = viewBox(), k = b.map(v => v.toFixed(4)).join(); if (s.view !== k) { s.view = k; sheets(b).then(l => { if (s.view !== k) return; const o = Pick.mix(l, b, s); if (`${o || ''}` !== `${s.mix || ''}`) { s.mix = o; if (s === cur()) label(); } }, () => {}); } return s.mix || null; };
  const words = s => !s ? ['', '', ''] : s.kind === 'map' ? [s.year, 'map', note(s)] : s.kind === 'today' ? ['Today', 'photo', s.say] : [s.name || s.year, s.noun ?? (s.kind === 'plan' ? 'map' : 'photo'), s.kind === 'photo' && live.get(s.key)?.holed ? `${s.say}, parts missing` : s.say];
  const what = s => s.kind === 'today' ? 'today’s photo' : s.bare ? 'the bare ground' : `the ${s.name || s.year} ${s.kind === 'photo' ? 'photo' : 'map'}`, cap = t => t[0].toUpperCase() + t.slice(1);
  // many years or large text: the labels under the bar would run into each other. The year on screen, the last and the first always show, the others where there is room
  let now = -1; const thin = i => { const T = $$('#ticks button'), w = $('#ticks').clientWidth, n = T.length - 1; if (n < 1 || !w) return; const box = k => { const h = T[k].offsetWidth / 2 - 2; return [k / n * w - h, k / n * w + h]; }, on = []; [i, n, 0, ...T.keys()].forEach(k => { if (!T[k] || on.some(q => q[2] === k)) return; const [a, b] = box(k), free = on.every(q => b <= q[0] || a >= q[1]); T[k].classList.toggle('out', !free); if (free) on.push([a, b, k]); }); };
  let title = '', seenKey = '', landed = null; const speak = s => { const [a, b, c] = words(s); return `${[a, b].filter(Boolean).join(' ')}. ${s.sheet ? s.sheet.name + ' sheet. ' : ''}${c}.`; }, step = d => { const s = stops[goal + d]; if (s) { glide(goal + d); hear(speak(s)); } else hear(d < 0 ? 'This is the oldest one here.' : 'This is the newest one here.'); };
  const PUSH = 2500, FIRST = 400; // how long before the line under the year says it is still getting something: only the edges are missing after a push, or the whole picture
  const label = () => { const s = cur(), l = s && live.get(s.key), [a, b, c] = words(s), late = l ? l.asked && performance.now() - l.asked > (l === shown ? PUSH : FIRST) : listing && performance.now() - listing > FIRST; $('#now b').textContent = a; $('#now').classList.toggle('long', String(a).length > 8); $('#now span').textContent = b; $('#sub').textContent = !late ? c : s ? `Getting ${what(s)}…` : 'Getting the list of old maps…'; const x = stops.length > 1 ? pos / (stops.length - 1) * 100 : 0; $('.grip').style.left = x + '%'; $$('#ticks button').forEach((t, i) => t.setAttribute('aria-current', i === Math.round(pos))); const bar = $('#bar'); bar.setAttribute('aria-valuemin', 0); bar.setAttribute('aria-valuemax', Math.max(0, stops.length - 1)); bar.setAttribute('aria-valuenow', Math.round(pos)); bar.setAttribute('aria-valuetext', s ? `${a} ${b}` : 'No years yet'); const i = Math.round(pos); $('#older').setAttribute('aria-disabled', goal <= 0); $('#newer').setAttribute('aria-disabled', goal >= stops.length - 1); document.body.dataset.kind = s && !/map|plan/.test(s.kind) ? 'photo' : 'map'; const t = s ? speak(s) : 'Old maps'; if (now !== i) thin(now = i); if (seenKey !== (s ? s.key + (s.sheet?.rev || "") : "")) { seenKey = s ? s.key + (s.sheet?.rev || "") : ""; WATCH.forEach(f => f(s)); } if (t !== title) $('#map').setAttribute('aria-label', title = t); };
  const move = p => { const was = goal; pos = Math.max(0, Math.min(stops.length - 1, p)); goal = Math.round(pos); [Math.floor(pos), Math.ceil(pos)].forEach(ensure); paint(); goal === was ? label() : state(); };
  const glide = to => { if (!stops.length) return; cancelAnimationFrame(anim); clearTimeout(healT); healT = heals = 0; to = goal = Math.max(0, Math.min(stops.length - 1, to)); wantYear = !stops[to] ? null : stops[to].kind === 'today' ? 9999 : stops[to].year; wantKind = stops[to]?.kind; wantKey = /photo|plan/.test(wantKind) ? stops[to].key : null; const home = nearer(stops[to]); if (home) { pos = to; paint(); label(); map.setZoom(home, { animate: !CALM }); return; } const l = ensure(to); l.heard = performance.now(); parts(l).flatMap(squares).forEach(q => q.t.again(true)); if (health(l).coming) l.asked ||= l.heard; state(); if (Math.abs(to - pos) > 1.01) { pos = to; paint(); } const a = pos, t0 = performance.now(), ms = CALM ? 1 : Math.min(700, 220 + 160 * Math.abs(to - a)), step = t => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; pos = a + (to - a) * e; if (k === 1) pos = to; paint(); label(); if (k < 1) anim = requestAnimationFrame(step); else { settle(); link(); state(); } }; anim = requestAnimationFrame(step); };
  const drawBar = () => { $('.panel').classList.toggle('still', stops.length < 2); $('.segs').replaceChildren(...stops.slice(1).map(() => el('i'))); $('#ticks').replaceChildren(...stops.map((s, i) => { const b = el('button', s.kind === 'today' ? 'Today' : s.tag || s.name || String(s.year)); b.type = 'button'; b.tabIndex = -1; b.setAttribute('aria-label', words(s).slice(0, 2).join(' ').trim()); b.style.left = (stops.length > 1 ? i / (stops.length - 1) * 100 : 0) + '%'; b.onclick = () => { glide(i); hear(speak(s)); }; return b; })); now = -1; };

  // the preview knows its stops in advance
  const ready = () => { stops = spot.layers; const i = Math.max(0, stops.findIndex(s => s.year === wantYear)); pos = goal = i; drawBar(); ensure(i); paint(); label(); settle(); link(); state(); };
  const viewBox = () => { const b = map.getBounds(), a = OldMaps.toOld(b.getNorth(), b.getWest()), c = OldMaps.toOld(b.getSouth(), b.getEast()); return [a[0], c[0], a[1], c[1]]; };
  // the map moved: work out the stops for the new middle. If the pictures on screen would be the same, keep them.
  let listing = 0, noList = false, stale = false; // listing: since when we have been waiting for the list of maps
  const aired = (list, la, lo) => Pick.airs(list, la, lo).map(s => ({ key: 'u' + s.year, kind: 'photo', year: s.year, id: s.id, cls: s.cls, air: s.air, sheet: s, say: s.air === 3 ? 'Government photo, infrared: plants look red' : 'Government photo, printed as a map sheet', from: 'the US Geological Survey', credit: 'USGS', more: 'The government laid this photo out as a map sheet and printed it, so there are thin grid lines, and sometimes a name or a road number, on top. You can make out roads, fields and houses, but not cars.', make() { return new OldLayer(this); } }));
  const retune = async () => {
    if (CUT) { if (!stops.length) ready(); return; }
    const my = ++seq, c = map.getCenter(), [la, lo] = OldMaps.toOld(c.lat, c.lng), vb = viewBox(); let list; listing ||= performance.now(); if (!stops.length) state();
    try { list = await sheets(vb); } catch { if (my === seq) { listing = 0; noList = true; state(); } return; }
    if (my !== seq) return; listing = 0; noList = false; if (dragging) { stale = true; return; }
    const old = Pick.stops(list, la, lo, 12, wantId).map(s => ({ key: 'm' + s.cls + '-' + s.year, kind: 'map', year: s.year, id: s.id, cls: s.cls, sheet: s })), next = spread([...old, ...aired(list, la, lo), ...photos(c.lat, c.lng), ...others(c.lat, c.lng)].sort((p, q) => (p.kind === 'today') - (q.kind === 'today') || p.year - q.year));
    const same = (p, q) => { const a = Pick.fill(list, vb, p).map(s => s.id), b = Pick.fill(list, vb, q).map(s => s.id); return a.length === b.length && a.every((v, i) => v === b[i]); };
    if (next.map(s => s.key + (s.id || '')).join() !== stops.map(s => s.key + (s.id || '')).join()) {
      const was = cur(), left = new Map(live); live = new Map();
      next.forEach(s => { let k = left.has(s.key) && (s.kind !== 'map' || left.get(s.key).stop.id === s.id || same(left.get(s.key).stop, s)) ? s.key : null; if (!k && s.kind === 'map') k = [...left.keys()].find(k => left.get(k).stop?.kind === 'map' && same(left.get(k).stop, s)); if (k) { const l = left.get(k); left.delete(k); if (l.stop) l.stop = s; live.set(s.key, l); } });
      const y = wantYear ?? (was ? (was.kind === 'today' ? 9999 : was.year) : null); stops = next;
      const hold = wantKey || !wantYear && was && was.kind !== 'map' && was.key; let i = hold ? next.findIndex(s => s.key === hold) : wantId && (!wantKind || wantKind === 'map') ? next.findIndex(s => s.id === wantId && (y === null || s.year === y)) : -1; if (i < 0) i = y === null ? Math.max(0, next.findIndex(s => s.kind !== 'plan' && (s.kind !== 'map' || s.cls < 3))) : next.reduce((m, s, k) => { const d = Math.abs((s.kind === 'today' ? 9999 : s.year) - y) + (wantKind && s.kind !== wantKind ? .5 : 0); return d < m[0] ? [d, k] : m; }, [1e9, 0])[1];
      left.forEach(l => { if (l === shown) { if (ghost) map.removeLayer(ghost); ghost = l; shown = null; } else map.removeLayer(l); });
      cancelAnimationFrame(anim); pos = goal = i; drawBar(); ensure(i); paint(); label(); settle();
      if (landed !== null) { hear([landed, speak(cur())].filter(Boolean).join('. ')); landed = null; }
      if (!old.length) tell('No old maps here. They cover the lower 48 states.', '', null, 0, 'none'); else if (said === 'none') hush();
    }
    link(); state();
  };

  // --- small things on screen ----------------------------------------------------------------------------------------------
  let spoke = 0, lines = []; const hear = t => { lines.push(t); clearTimeout(spoke); $('#hear').textContent = ''; spoke = setTimeout(() => { $('#hear').textContent = lines.join(' '); lines = []; spoke = setTimeout(() => { $('#hear').textContent = ''; }, 15000); }, 120); }; // emptied first, so the same words are spoken again
  // a photo with holes says so: how much of the view is see-through, read from the pictures on screen. Worked out once for each view
  const holed = l => {
    const R = $('#map').getBoundingClientRect(), T = parts(l).flatMap(p => [...(p.getContainer?.()?.querySelectorAll('img, canvas') || [])]).filter(t => t.tagName === 'CANVAS' ? t.width : t.complete && t.naturalWidth), k = [map.getZoom(), map.getCenter(), T.length].join(); if (l.holeKey === k || !T.length || !R.width) return l.holed; l.holeKey = k;
    const c = el('canvas'), w = c.width = 48, h = c.height = Math.round(w * R.height / R.width), g = c.getContext('2d', { willReadFrequently: true }), f = w / R.width; T.forEach(t => { const q = t.getBoundingClientRect(); g.drawImage(t, (q.left - R.left) * f, (q.top - R.top) * f, q.width * f, q.height * f); });
    const d = g.getImageData(0, 0, w, h).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) n++; return n > w * h * .04;
  };
  let said = '', sayT = 0; // said: '' nothing, 'none' no maps here, 'load' something didn't come, 'x' anything else
  const tell = (text, act, fn, ms, kind = 'x') => { said = kind; const p = $('#say'); p.replaceChildren(text); if (act) { const b = el('button', act); b.type = 'button'; b.onclick = () => { hush(); fn(); }; p.append(' ', b); } p.hidden = false; hear(act ? `${text} ${act}, button.` : text); clearTimeout(sayT); if (ms) sayT = setTimeout(hush, ms); }, hush = () => { said = ''; clearTimeout(sayT); $('#say').hidden = true; news(); };
  let slow = 0, healT = 0, heals = 0, noNames = false;
  // One place decides what to say about pictures that are late or missing, and when to ask for them again.
  // Whatever is missing is asked for again by itself after 5, 10 and 20 seconds, then every 30, and at once when the signal comes back. The message stays up meanwhile and goes when the gap is filled.
  const state = () => {
    clearTimeout(slow); const now = performance.now(), s = cur(), l = s && live.get(s.key), h = l ? health(l) : null, calm = !dragging && pos === goal; let next = 1e9, t = '';
    $('#busy').hidden = !(h ? h.busy : listing);
    if (h && h.coming) { l.asked ||= now; const since = now - l.asked, due = l === shown ? PUSH : FIRST, still = now - Math.max(l.asked, l.heard || 0); if (since <= due) next = due - since; if (still < 15000) next = Math.min(next, 15000 - still); else if (calm) t = `${cap(what(s))} is slow to arrive.`; }
    else if (h) { l.asked = 0; if (h.holes && calm) t = `${h.bare ? cap(what(s)) : 'Part of ' + what(s)} didn’t load.`; if (s.kind === 'map' && !s.sheet.air && l.full) try { l.shade = shaded(s, l); } catch { l.shade = false; } if (s.kind === 'photo' && !h.holes && !h.busy) try { l.holed = holed(l); } catch { l.holed = false; } }
    else if (listing && now - listing <= FIRST) next = FIRST - (now - listing);
    label(); if (noList) t = 'The list of old maps didn’t load. Check your signal.'; else if (!t && noNames) t = 'Street names didn’t load.';
    if (t) { if (!said || said === 'load' && $('#say').firstChild.data !== t) tell(t, 'Try again', retry, 0, 'load'); } else if (said === 'load') { said = ''; $('#say').hidden = true; }
    const lost = noList || noNames || !!h && h.holes > 0, dim = !!h && h.thin; if (!lost && !dim) heals = 0;
    if (lost || dim && heals < 4) healT ||= setTimeout(() => { healT = 0; heals++; if (document.visibilityState !== 'hidden') heal(); state(); }, [5, 10, 20, 30][Math.min(heals, 3)] * 1000); else { clearTimeout(healT); healT = 0; }
    if (next < 1e9) slow = setTimeout(state, next + 10);
  };
  const heal = () => { const l = live.get(cur()?.key); if (noList || missed) { missed = false; retune(); } if (l) parts(l).flatMap(squares).forEach(q => q.t.again()); if (noNames) CUT ? names?.again() : street(); };
  const retry = () => { const l = live.get(cur()?.key); clearTimeout(healT); healT = heals = 0; OldMaps.nudge(true); if (l) { l.heard = performance.now(); parts(l).flatMap(squares).forEach(({ t }) => t.bad ? t.again(true) : t.nudge(true)); } if (noList) { noList = false; retune(); } if (noNames) { noNames = false; CUT ? names?.again(true) : street(); } };
  // the signal is back, or the page is looked at again
  let away = 0; const wake = () => { if (document.visibilityState === 'hidden') { away ||= Date.now(); return; } const long = !away || Date.now() - away > 5000; away = 0; clearTimeout(healT); healT = heals = 0; if (long) { OldMaps.nudge(); files.forEach(j => { if (Date.now() - j.at > 4000) { j.again = true; j.stop(); } }); live.forEach(l => parts(l).flatMap(squares).forEach(({ t }) => t.nudge())); } heal(); state(); };
  let ended = null, unfolded = false, folds = false; $('#layers').onclick = () => { unfolded = !unfolded; fit(); }; const card = (h, p, intro, extra = [], end = null) => { const c = $('#card'), was = ended; ended = null; was?.(); ended = end; c.classList.toggle('spot', !intro); c.querySelector('.more').replaceChildren(...extra); c.querySelector('.text > p').hidden = !p; c.querySelector('h2').textContent = h; c.querySelector('h2').hidden = !h; c.querySelector('p').textContent = p; c.querySelector('.text > .row').hidden = !intro; c.hidden = false; hear([h, p, ...extra.filter(e => e.tagName === 'P' && e.className !== 'fine').map(e => e.textContent)].filter(Boolean).map(t => t.replace(/\.$/, '')).join('. ') + '.'); c.querySelector('.text').scrollTop = 0; fit(); }, shut = () => { $('#card').hidden = true; const was = ended; ended = null; was?.(); fit(); };
  $('#card .x').onclick = () => shut();
  // short window or very large text: the map buttons make way for the card
  /* a card about a spot leaves the spot in view: some map stays free above it, long words scroll inside it, and its buttons stick to its lower edge */ const fit = () => {
    const l = $('.low'), c = $('#card'), text = c.querySelector('.text'), rows = [...c.querySelectorAll('.row')], spot = !c.hidden && c.classList.contains('spot'), room = spot ? 120 : 0; if (spot !== folds) { folds = spot; unfolded = false; } const fold = on => { $('#layers').hidden = !on || !!CUT; $('#layers').setAttribute('aria-expanded', unfolded); $('.left').classList.toggle('fold', on && !unfolded && !CUT); }; fold(spot); l.classList.remove('tight', 'snug'); $('.left').style.maxHeight = ''; if (c.hidden && $('.tools').offsetHeight > l.clientHeight) { fold(true); $('.left').style.maxHeight = `${l.clientHeight - 10}px`; } c.style.maxHeight = ''; rows.forEach(r => r.classList.remove('stick'));
    const left = () => l.clientHeight - $('.tools').offsetHeight - 20 - room, over = () => (c.hidden ? 0 : text.scrollHeight) > left(); if (over()) l.classList.add('snug'); if (c.hidden || !over()) return;
    if (!room || left() < 200) l.classList.add('tight'); if (room) c.style.maxHeight = `${Math.max(left(), Math.min(150, l.clientHeight - 10))}px`; rows.forEach(r => r.classList.toggle('stick', r.offsetHeight > 0 && r.offsetHeight < text.clientHeight * .36));
  }, fits = () => { fit(); const t = $('#card .text'); if (!$('#card').hidden && t.scrollHeight > t.clientHeight + 1) t.tabIndex = 0; else t.removeAttribute('tabindex'); }; new ResizeObserver(fits).observe($('.stage')); [$('#card'), $('.left')].forEach(e => new ResizeObserver(fits).observe(e)); new ResizeObserver(() => thin(Math.round(pos))).observe($('#ticks')); document.fonts?.ready.then(() => thin(Math.round(pos)));
  // the address bar stays plain, so copying it gives nobody's spot away. The spot is kept in this tab only, so a reload comes back to it.
  const where = marked => { const c = map.getCenter(), s = cur(), at = marked && pin && pin.getLatLng(); return `#${c.lat.toFixed(5)},${c.lng.toFixed(5)},${map.getZoom().toFixed(1)},${!s || s.kind === 'today' ? 'today' : s.bare ? 'ground' : s.year + ({ photo: 'p', plan: 't' }[s.kind] || '')}${at ? `,${at.lat.toFixed(5)},${at.lng.toFixed(5)}` : ''}`; };
  const link = () => { const s = cur(); if (!s || CUT) return; if (s.kind !== 'today') back = s.key; try { sessionStorage.setItem('spot', where(true)); } catch {} };

  // --- dragging the slider ------------------------------------------------------------------------------------------------
  const bar = $('#bar'), at = e => { const r = $('.segs').getBoundingClientRect(); return (e.clientX - r.left) / r.width * (stops.length - 1); }; let off = 0; const drag = on => { dragging = on; document.body.classList.toggle('drag', on); };
  bar.addEventListener('pointerdown', e => { if (stops.length < 2) return; cancelAnimationFrame(anim); bar.setPointerCapture(e.pointerId); drag(true); const p = at(e), w = $('.segs').clientWidth / (stops.length - 1); off = Math.abs(p - pos) * w < 30 ? pos - p : 0; if (!off) glide(Math.round(p)); });
  let x0 = 0; bar.addEventListener('pointerdown', e => { x0 = e.clientX; }, true); bar.addEventListener('pointermove', e => { if (!dragging || (!off && Math.abs(e.clientX - x0) < 6)) return; cancelAnimationFrame(anim); move(at(e) + off); });
  const lift = () => { if (!dragging) return; drag(false); glide(Math.round(pos)); if (stale) { stale = false; retune(); } }; bar.addEventListener('pointerup', lift); bar.addEventListener('pointercancel', lift);
  bar.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d || e.key === 'Home' || e.key === 'End') { e.preventDefault(); glide(d ? goal + d : e.key === 'Home' ? 0 : stops.length - 1); } });

  $('#older').onclick = () => step(-1); $('#newer').onclick = () => step(1);
  $('#zin').onclick = () => map.zoomIn(1, { animate: !CALM }); $('#zout').onclick = () => map.zoomOut(1, { animate: !CALM }); const ends = () => { $('#zin').setAttribute('aria-disabled', map.getZoom() >= map.getMaxZoom() - .01); $('#zout').setAttribute('aria-disabled', map.getZoom() <= map.getMinZoom() + .01); }; map.on('zoomend', ends);

  // --- today's street names on top -----------------------------------------------------------------------------------------
  let names = null, nameJob = 0, nameT = 0, nameTry = 0; // nameTry: how often they failed. It goes into the address, or the browser would hand out the same stuck request again
  const street = () => { const on = $('#names').getAttribute('aria-pressed') === 'true', my = ++nameJob; if (!on) { names && map.removeLayer(names); names = null; noNames = false; news(); return; } const v = map.getBounds(), C = map.options.crs, p = C.project(v.getSouthWest()), q = C.project(v.getNorthEast()), g = 2 ** Math.round(Math.log2((q.x - p.x) / 5)), sw = L.point(Math.floor(p.x / g) * g, Math.floor(p.y / g) * g), ne = L.point(Math.ceil(q.x / g) * g, Math.ceil(q.y / g) * g), b = L.latLngBounds(C.unproject(sw), C.unproject(ne)), px = map.getSize().x / (q.x - p.x), k = Math.min(RATIO, 2, 2000 / Math.max((ne.x - sw.x) * px, (ne.y - sw.y) * px)), w = Math.round((ne.x - sw.x) * px * k), h = Math.round((ne.y - sw.y) * px * k), im = L.imageOverlay(`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/export?bbox=${[sw.x, sw.y, ne.x, ne.y].map(v => v.toFixed(1)).join()}&bboxSR=3857&imageSR=3857&size=${w},${h}&dpi=${Math.round(96 * 1.2 * k)}&format=png32&transparent=true&f=image${nameTry ? '&try=' + nameTry : ''}`, b, { pane: 'names', opacity: 0 }).addTo(map); let over = false; const end = ok => { if (over) return; over = true; clearTimeout(T); if (my !== nameJob || !ok) { const i = im._image; map.removeLayer(im); if (!ok) { nameTry++; if (i) i.src = L.Util.emptyImageUrl; } } if (my !== nameJob) return; noNames = !ok; if (ok) { names && map.removeLayer(names); names = im; im.setOpacity(1); } news(); }, T = setTimeout(() => end(false), 20000); im.once('load', () => end(true)); im.once('error', () => end(false)); };
  const street2 = () => { const on = $('#names').getAttribute('aria-pressed') === 'true'; if (names) { map.removeLayer(names); names = null; } noNames = false; if (on && spot.names) names = picture(spot.names, spot.b, { pane: 'names' }).on('drawn trouble', e => { noNames = e.type === 'trouble'; news(); }).addTo(map); };
  $('#names').onclick = () => { const b = $('#names'); b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); CUT ? street2() : street(); };

  // --- where you are ------------------------------------------------------------------------------------------------------
  const lit = on => { $('#me').classList.toggle('on', on); $('#me').setAttribute('aria-pressed', on); };
  let watch = null, dot = null, ring = null, follow = false, told = false;
  const meIcon = L.divIcon({ className: '', html: '<div class="dot"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
  const fix = p => { const { latitude: a, longitude: o, accuracy: r } = p.coords; if (a < 24 || a > 49.6 || o < -125 || o > -66.5) { tell('You’re outside the lower 48, so there are no old maps where you are. Pick a place instead.'); stopMe(); return; } if (!dot) { ring = L.circle([a, o], { radius: r, weight: 1, color: '#1a73e8', fillOpacity: .12, interactive: false }).addTo(map); dot = L.marker([a, o], { icon: meIcon, interactive: false, keyboard: false, zIndexOffset: 500 }).addTo(map); } dot.setLatLng([a, o]); ring.setLatLng([a, o]).setRadius(r); if (follow === 'first') { follow = 'going'; const my = ++going; close(a, o).then(z => { if (my !== going || watch === null) return; const c = dot.getLatLng(); wantId = wantKey = wantKind = stay = null; wantYear = null; unpin(); wipe(); landed = 'This is where you are'; jump(c.lat, c.lng, z); follow = true; hush(); awake(true); if (!told) { told = true; tell('The map moves when you do. Try it next time you’re a passenger.', '', null, 9000); } }); } else if (follow === true) map.panTo([a, o], { animate: !CALM }); lit(!!follow); };
  let lock = null; const awake = async on => { if (!on) { lock?.release().catch(() => {}); lock = null; return; } if (lock && !lock.released) return; try { const l = await navigator.wakeLock.request('screen'); if (watch === null) l.release(); else lock = l; } catch {} };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && watch !== null) awake(true); });
  const stopMe = () => { awake(false); if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; follow = false; lit(false); };
  const noFix = e => { if (dot && e.code !== 1) return; stopMe(); tell(e.code === 1 ? 'Location is turned off for this page. You can type an address instead.' : 'Couldn’t find where you are. Try again outside, or type an address.', '', null, 9000); };
  const locate = () => { shut(); if (!navigator.geolocation || !isSecureContext) { tell('This browser can’t share your location here. Type an address instead.', '', null, 9000); return; } if (dot && watch !== null) { follow = true; const c = dot.getLatLng(); jump(c.lat, c.lng, Math.max(15, map.getZoom())); lit(true); return; } follow = 'first'; tell('Finding you…'); watch = navigator.geolocation.watchPosition(fix, noFix, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }); };
  $('#me').onclick = $('#here').onclick = locate; map.on('dragstart', () => { if (follow === true) { follow = false; lit(false); } });

  const jump = (la, lo, z) => { map.stop(); if (map._animatingZoom) { map._animatingZoom = false; map._mapPane.classList.remove('leaflet-zoom-anim'); } if (!map._loaded || !map.getBounds().pad(1).contains([la, lo]) || Math.abs(map.getZoom() - z) > 2) wipe(); map.setView([la, lo], z, { animate: false }); }, wipe = () => { [...live.values()].forEach(remove); if (ghost) map.removeLayer(ghost); live = new Map(); shown = ghost = null; stops = []; cancelAnimationFrame(anim); pos = goal = 0; noList = false; drawBar(); state(); };
  // --- finding an address or a place -----------------------------------------------------------------------------------------
  const PINS = []; let pin = null, held = false, going = 0; // held: the pin came from a search or a link, so a stray tap on the map must not move it
  const pinIcon = L.divIcon({ className: 'pin', html: '<svg viewBox="0 0 34 44" aria-hidden="true"><path d="M17 42C17 42 31 26 31 16A14 14 0 1 0 3 16C3 26 17 42 17 42Z"/><circle cx="17" cy="16" r="4.5" style="fill:#fff;stroke:none"/></svg>', iconSize: [34, 44], iconAnchor: [17, 42] });
  const unpin = () => { if (pin) map.removeLayer(pin); pin = null; held = false; PINS.forEach(f => f()); };
  const mark = (la, lo, hold) => { if (pin) pin.setLatLng([la, lo]); else { pin = L.marker([la, lo], { icon: pinIcon, keyboard: false }).addTo(map); pin.on('click', () => { const at = pin.getLatLng(), was = held; unpin(); link(); tell('Pin removed. Tap the map to drop a new one.', 'Undo', () => { mark(at.lat, at.lng, was); link(); }, 20000); }); } held = !!hold; PINS.forEach(f => f()); };
  // start as close as the first map worth opening on stays readable: a 1:62,500 map is a brown blur at the zoom that suits a 1:24,000 one
  const close = async (la, lo, kind) => { let c = 1; try { const [a, o] = OldMaps.toOld(la, lo), l = Pick.stops(await Promise.race([sheets([a + 1e-6, a - 1e-6, o - 1e-6, o + 1e-6]), new Promise((_, no) => setTimeout(no, 3000, Error('slow')))]), a, o, 7, null); c = (l.find(s => s.cls < 3) || l[0] || { cls: 1 }).cls; } catch {} return kind === 'county' ? 12 : { 1: 16.4, 2: 15, 3: 13.8 }[c] - ({ town: .8, zip: .8, road: .3 }[kind] || 0); };
  // the Census Bureau's geocoder answers only by script tag
  const ask = (path, ms) => new Promise((ok, no) => { const f = 'cb' + Math.random().toString(36).slice(2), s = el('script'), end = () => { delete window[f]; s.remove(); clearTimeout(t); }, t = setTimeout(() => { window[f] = () => {}; s.remove(); no(Error('slow')); }, ms); window[f] = d => { end(); ok(d); }; s.onerror = () => { end(); no(Error('census')); }; s.src = `https://geocoding.geo.census.gov/geocoder/${path}&format=jsonp&callback=${f}`; document.head.append(s); });
  const goTo = async r => { $('#hits').hidden = true; shut(); stopMe(); if (r.card) { visit(r.card); return; } const my = ++going, z = await close(r.lat, r.lon, r.kind); if (my !== going) return; wantId = wantKey = wantKind = stay = null; wantYear = null; if (/town|zip|county/.test(r.kind)) unpin(); else mark(r.lat, r.lon, true); landed = r.title || r.name || ''; jump(r.lat, r.lon, z); };
  $('#find').onsubmit = async e => {
    e.preventDefault(); const q = $('#q').value.trim(); if (!q) { $('#q').focus(); return; } $('#q').blur(); $('#hits').hidden = true; tell('Looking…'); const my = ++going, c = dot ? dot.getLatLng() : map.getCenter(); let r; try { r = await Find.search(q, { near: [c.lat, c.lng], ask, cards: PLACES }); } catch (x) { console.warn('search', x.message); r = { list: [], fail: true }; } if (my !== going) return;
    if (!r.list.length) { tell(r.fail ? 'The search didn’t answer. Try again in a minute.' : r.note || 'Nothing found. Check the spelling, or add the town and state.', '', null, 9000); return; }
    hush(); if (r.direct) { goTo(r.list[0]); if (r.note) tell(r.note, '', null, 9000); return; }
    $('#hits').replaceChildren(...r.list.map(m => { const li = el('li'), b = el('button'); b.type = 'button'; b.append(el('b', m.title || m.name)); if (m.sub) b.append(el('span', m.sub)); b.onclick = () => goTo(m); li.append(b); return li; })); if (r.note) $('#hits').prepend(el('li', r.note, 'note')); $('#hits').hidden = false; $('#hits').scrollTop = 0; $('#hits button').focus({ preventScroll: true });
  };
  $('#q').addEventListener('focus', () => { setTimeout(() => $('#q').select(), 0); });
  $('#card').addEventListener('keydown', e => { if (e.key === 'Escape') $('#card .x').click(); });
  $('#hits').addEventListener('keydown', e => { if (e.key === 'Escape') { $('#hits').hidden = true; $('#q').focus(); } });
  // a tap drops a pin or moves it, unless it was the first half of a double tap, or was only meant to close the search results
  let tapT = 0, closing = false; map.on('mousedown', () => { closing = !$('#hits').hidden; $('#hits').hidden = true; $('#q').blur(); });
  map.on('click', e => { clearTimeout(tapT); if (closing) { closing = false; return; } if (held || CUT || e.originalEvent.detail > 1) return; const { lat, lng } = e.latlng; tapT = setTimeout(() => { mark(lat, lng); link(); const p = map.latLngToContainerPoint([lat, lng]), z = map.getSize(), far = (v, n) => v < n * .2 || v > n * .8; if (follow !== true && (far(p.x, z.x) || far(p.y, z.y))) map.panTo([lat, lng], { animate: !CALM }); }, 300); }); $('#map').addEventListener('keydown', e => { if (e.key !== 'Enter' || e.target !== $('#map') || CUT) return; const c = map.getCenter(); if (pin && map.latLngToContainerPoint(pin.getLatLng()).distanceTo(map.getSize().divideBy(2)) < 12) { unpin(); link(); hear('Pin removed.'); } else { mark(c.lat, c.lng); link(); hear('Pin in the middle of the map.'); } }); map.on('dblclick zoomstart movestart', () => clearTimeout(tapT));

  // --- places worth a look ----------------------------------------------------------------------------------------------------
  const zoomFor = (w, la) => Math.log2(156543.034 * Math.cos(la * Math.PI / 180) * Math.min(map.getSize().x, 430) / w);
  // the preview: stay inside the piece that was cut
  // (set the limits directly: setMinZoom would start a zoom at the old place that ends after we have already left it)
  const frame = p => { spot = CUT[p.k]; const b = L.latLngBounds([spot.b[1], spot.b[2]], [spot.b[0], spot.b[3]]); map.options.minZoom = 1; map.options.maxBounds = b; map.options.maxBoundsViscosity = 1; map.options.minZoom = map.getBoundsZoom(b, true); };
  ['#me', '#here'].forEach(k => $(k).addEventListener('click', () => { $('#q').value = ''; })); const visit = p => { going++; $('#q').value = ''; $('#list').close(); hush(); stopMe(); unpin(); wantYear = p.y; wantId = p.id; wantKey = stay = p.key || null; wantKind = p.kind || null; wipe(); if (CUT) { frame(p); street2(); } card(p.t, p.d); jump(p.la, p.lo, zoomFor(p.w, p.la)); };
  const LAKES = 'Under the lakes', shelf = st => { $$('#list nav button').forEach(b => { const on = b.textContent === st, n = b.parentNode; b.setAttribute('aria-pressed', on); if (on) n.scrollLeft = b.offsetLeft - n.offsetLeft - (n.clientWidth - b.offsetWidth) / 2; }); $('#list .body').replaceChildren(...(st === LAKES ? [el('p', 'What was there before each dam. The dashed line is today’s shore. These maps don’t show water depth, so don’t use them for boating.')] : []), ...PLACES.filter(p => st === LAKES ? p.lake : p.s === st).map(p => { const b = el('button', '', 'place'), i = el('img'), d = el('div'); b.type = 'button'; i.src = p.img; i.alt = ''; i.loading = 'lazy'; i.width = i.height = 76; d.append(el('b', p.t), el('span', p.h), el('small', p.a)); b.append(i, d); b.onclick = () => visit(p); return b; })); $('#list .body').scrollTop = 0; };
  const browse = () => { const c = map.getCenter(), near = PLACES.length ? PLACES.reduce((m, p) => { const d = Math.hypot(p.la - c.lat, (p.lo - c.lng) * .8); return d < m[0] ? [d, p.s] : m; }, [1e9, ''])[1] : ''; $('#list nav').replaceChildren(...(PLACES.some(p => p.lake) ? [LAKES] : []).concat(STATES).map(s => { const b = el('button', s); b.type = 'button'; b.onclick = () => shelf(s); return b; })); $('#list').showModal(); shelf(near); };
  $('#places').onclick = $('#browse').onclick = browse; if (!PLACES.length) $('#places').hidden = $('#browse').hidden = true;

  // --- every year here, in a list -----------------------------------------------------------------------------------------------
  const years = async () => {
    const my = years.n = (years.n || 0) + 1, c = map.getCenter(), [la, lo] = OldMaps.toOld(c.lat, c.lng), here = cur(), found = CUT ? stops.filter(s => s.kind !== 'map') : [...photos(c.lat, c.lng), ...others(c.lat, c.lng)].filter(s => !s.check || s.check(true) !== false), pics = found.filter(s => s.kind !== 'plan'), plans = found.filter(s => s.kind === 'plan'), D = $('#years');
    const row = s => { const b = el('button'), on = here && (s.kind === 'map' ? s.id === here.id && s.year === here.year : s.key === here.key); b.type = 'button'; if (on) b.setAttribute('aria-current', 'true'); b.append(el('b', s.kind === 'today' ? 'Today' : s.name || String(s.year)), ' ', el('span', s.kind === 'map' ? `${s.sheet.name} sheet, ${['close up', 'a bit farther out', 'main roads and rivers only'][s.cls - 1]}${s.sheet.rough ? ', may be off by a few blocks' : ''}${Pick.again(s.sheet) ? `, printed in ${s.sheet.late}` : ''}` : s.say + (tiny(s) ? ', zooms in' : s.kind === 'plan' && far(s) ? s.wide ? ', zooms out' : ', zooms in' : ''))); b.onclick = () => { D.close(); pickYear(s); }; return b; };
    const put = (maps, note) => { const out = [], had = D.open && D.querySelector('.body').contains(document.activeElement), part = (h, l) => out.push(el('h3', h), ...l.sort((p, q) => (p.kind === 'today') - (q.kind === 'today') || p.year - q.year).map(row)); if (maps.length || note) part('Government maps', maps); if (note) out.push(el('p', note)); if (plans.length) part('More old maps', plans); const land = pics.filter(s => s.bare), air = pics.filter(s => !s.bare); if (air.length) part('Photos from the air', air); if (land.length) part('Without trees and buildings', land); const B = D.querySelector('.body'), was = D.open && B.childElementCount > 2, top = B.scrollTop, same = (a, b) => a.outerHTML === b.outerHTML; if (was && B.childElementCount === out.length && out.every((e, i) => same(e, B.children[i]))) { out.forEach((e, i) => { if (e.onclick) B.children[i].onclick = e.onclick; }); return; } const kept = was && had && document.activeElement.textContent; B.replaceChildren(...out); if (!D.open) D.showModal(); if (was) { B.scrollTop = top; const f = kept && [...B.querySelectorAll('button')].find(b => b.textContent === kept); if (f) f.focus({ preventScroll: true }); return; } const on = D.querySelector('[aria-current]'); if (on) { on.scrollIntoView({ block: 'nearest' }); if (had || document.activeElement === D.querySelector('.x')) on.focus({ preventScroll: true }); } };
    if (CUT) { put(stops.filter(s => s.kind === 'map'), ''); return; } let done = false; setTimeout(() => { if (!done && my === years.n) put([], 'Getting the list of old maps…'); }, 150); let list = null; try { list = await sheets(viewBox()); } catch {} done = true; if (my !== years.n) return;
    const by = new Map(); pics.push(...aired(list || [], la, lo)); (list || []).filter(s => !Pick.isAir(s) && Pick.over(s, la, lo)).forEach(s => { const k = s.year + '-' + s.cls, o = by.get(k); if (!o || s.scale < o.scale || s.scale === o.scale && Pick.again(o) && !Pick.again(s)) by.set(k, s); }); const maps = [...by.values()].map(s => ({ kind: 'map', year: s.year, id: s.id, cls: s.cls, sheet: s }));
    put(maps, !list ? 'The list of old maps didn’t load. Check your signal.' : maps.length ? '' : 'No old maps here. They cover the lower 48 states.');
  };
  const pickYear = s => { const i = stops.findIndex(q => s.kind === 'map' ? q.id === s.id && q.year === s.year : q.key === s.key); home = nearer(s); hear(speak(s)); if (i >= 0 && !home) { glide(i); return; } if (s.kind === 'map') { wantId = s.id; wantKey = null; } else wantKey = s.kind === 'today' ? null : stay = s.key; wantKind = s.kind; wantYear = s.kind === 'today' ? 9999 : s.year; if (home) map.setZoom(home, { animate: !CALM }); else if (tiny(s) || far(s)) { const to = tiny(s) ? s.small : suits(s), z = map.getZoom(); if (blurs(s, z) && to < z) zoomedFrom = { z: zoomedFrom ? zoomedFrom.z : z, to }; map.setZoom(to, { animate: !CALM }); } else retune(); };
  // every map and photo there is of one spot, on the bar or not
  const every = async (la, lo) => { const [a, o] = OldMaps.toOld(la, lo), by = new Map(), list = await sheets([a + 1e-6, a - 1e-6, o - 1e-6, o + 1e-6]); list.filter(s => !Pick.isAir(s) && Pick.over(s, a, o)).forEach(s => { const k = s.year + '-' + s.cls, q = by.get(k); if (!q || s.scale < q.scale) by.set(k, s); }); return [...[...by.values()].map(s => ({ kind: 'map', year: s.year, id: s.id, cls: s.cls, sheet: s })), ...aired(list, a, o), ...[...photos(la, lo), ...others(la, lo)].filter(s => !s.check || s.check(true) !== false)]; };
  const go = (s, place) => { place(); pickYear(s); };
  $('#now').onclick = years;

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
    const s = cur(), now = stops.at(-1); if (!s) return; const old = s.kind !== 'today' ? s : stops.find(q => q.key === back) || stops.find(q => q.kind === 'map' && q.cls < 3) || stops.find(q => q.kind !== 'today');
    if (!old) { tell('There’s no older map or photo here to compare with.', '', null, 6000); return; }
    const on = m => m && map.getBounds().contains(m.getLatLng()) ? [m.getLatLng().lat, m.getLatLng().lng] : null, at = on(pin), me = !at && on(dot), what = at ? 'pin' : me ? 'dot' : ''; // only what is on the screen gets into the picture or the link
    const body = $('#send .body'), p = el('p', 'Making the picture…'), row = el('div', '', 'acts'), copy = el('button', navigator.share ? 'Send a link instead' : 'Copy a link instead'), my = send.n = (send.n || 0) + 1; copy.type = 'button';
    copy.onclick = async () => { const u = location.href.split('#')[0] + where(marked && at); try { if (navigator.share) await navigator.share({ title: document.title, url: u }); else { await navigator.clipboard.writeText(u); copy.textContent = 'Copied'; } } catch (e) { if (e.name !== 'AbortError') { const i = el('input'); i.value = u; i.readOnly = true; i.style.width = '100%'; copy.replaceWith(i); i.select(); } } };
    if (what) { const b = el('button', marked ? `Leave out the ${what}` : `Put the ${what} back`); b.type = 'button'; b.onclick = () => send(!marked); row.append(b); } row.append(copy);
    body.replaceChildren(p, row, el('p', `${!what || !marked ? '' : at ? 'The pin shows the exact spot. ' : 'The blue dot shows where you are. '}The link opens on this spot.`, 'fine')); if (!$('#send').open) $('#send').showModal();
    if (send.who) send.who.gone = true; const who = send.who = { gone: false }; try {
      const c = map.getCenter(), wide = 156543.034 * Math.cos(c.lat * Math.PI / 180) / 2 ** map.getZoom() * Math.min(map.getSize().x, 700), b = Send.ground(c.lat, c.lng, wide, marked && (at || me), !!at);
      const credit = by => old.kind === 'map' ? `Map: USGS${shaky(old.sheet) ? ', may be off by a few hundred feet' : ''}. Photo: ${by.join('; ')}.` : old.kind === 'plan' ? `Map: ${old.credit}. Photo: ${by.join('; ')}.` : `Photos: ${[...new Set([old.credit, ...by])].join('; ')}.`, { pic, title, full } = await Send.make({ old, now, b, lat: c.lat, box: box(b), list: old.sheet ? sheets(box(b)) : [], pin: marked && at, me: marked && me, names: $('#names').getAttribute('aria-pressed') === 'true', credit, title: called(...(at || [c.lat, c.lng]), wide).catch(() => ''), home: HOME, who });
      const blob = await new Promise((ok, no) => pic.toBlob(b => b ? ok(b) : no(Error('picture')), 'image/jpeg', .9)); if (my !== send.n) return;
      const year = old.name || old.year, name = `then-and-now-${String(year).toLowerCase().replace(/ /g, '-')}.jpg`, file = new File([blob], name, { type: 'image/jpeg' }), im = el('img', '', 'pic'); if (made) URL.revokeObjectURL(made); made = URL.createObjectURL(blob); im.src = made; im.alt = `${title ? title + ': ' : ''}${year} above, today below`; im.width = pic.width; im.height = pic.height; p.replaceWith(im); if (full < .6) im.after(el('p', `${cap(what(old))} covers only part of this view. Zoom in for a fuller picture.`, 'fine'));
      const text = HOME ? `Try your own street: https://${HOME}/` : ''; let sent = { files: [file], ...(text && { text }) }; if (navigator.canShare && !navigator.canShare(sent)) sent = { files: [file] };
      if (navigator.canShare && navigator.canShare(sent)) { const b = el('button', 'Send picture', 'main'); b.type = 'button'; b.onclick = () => navigator.share(sent).catch(() => {}); row.prepend(b); } else { const a = el('a', 'Save picture', 'main'); a.href = made; a.download = name; row.prepend(a); }
    } catch (e) { console.warn('send', e.message); if (my !== send.n) return; p.textContent = e.part ? 'Part of the picture didn’t load.' : 'The picture didn’t come together.'; const b = el('button', 'Try again', 'main'); b.type = 'button'; b.onclick = () => send(marked); row.prepend(b); }
  };
  $('#sendb').onclick = () => send(); $('#send').addEventListener('close', () => { send.n++; if (send.who) send.who.gone = true; });
  const about = async () => {
    const s = cur(), out = [], P = t => { const p = el('p', t); out.push(p); return p; }, H = t => out.push(el('h3', t)); if (!s) return; $('#info h2').textContent = s.kind === 'today' ? 'Today’s photo' : cap(what(s));
    if (s.kind === 'map') { const m = s.sheet; P(`${m.name} sheet, drawn at 1:${m.scale.toLocaleString('en-US')}. ${m.cls === 1 ? (m.y > 1941 ? 'That is close enough to show single houses, except where the map is shaded.' : 'That is close enough to show single houses.') : m.cls === 2 ? 'That shows roads, creeks and most houses in the country.' : 'That is a zoomed-out map: main roads, rivers and towns.'}`); if (m.rev) P(`It was drawn in ${m.y}. In ${m.rev} the changes since then were added from aerial photos, mostly in purple.`); if (m.late) P(`This copy was printed in ${m.late}, so a few things may have been added after ${m.y}.`);
      const all = CUT ? m.also || [] : Pick.fill(await sheets(viewBox()).catch(() => []), viewBox(), s).filter(q => !q.under).reverse(); if (all.length > 1) P(`On screen now: ${all.map(q => `${q.name} (${q.year})`).join(', ')}. Sheets next to each other were often drawn in different years.`);
      if (m.air) P('This map was printed in color on top of an aerial photo, so woods, marsh and sand look the way they did from the air.'); else P('Small black squares are buildings. A cross on one means a church, a flag means a school. A flat green tint is woods, and rows of dots are orchards. The thin wavy lines, printed in brown, show how steep the land is: the closer together, the steeper.'); if (m.y > 1941 && m.cls < 3) P('Shaded blocks, pink or gray, were built up. The mapmakers left single houses off there and drew only landmarks, so an empty shaded block was probably full of homes.'); if (m.mv) P(`This sheet sits about ${Math.round(Math.hypot(...m.mv) * 3.281 / 10) * 10} feet off in the government’s files, so this page moves it to match today’s roads.`);
      const o = other(s), wrong = 'can be off by a few hundred feet, so a spot may look like it’s on the wrong side of a road.';
      P(shaky(m) ? (m.mv ? 'Even so, parts of a map this old can be off by a few hundred feet.' : m.y < 1925 ? `Maps this old ${wrong}` : `It was redrawn from a survey made in ${m.sv}, and maps that old ${wrong}`)
        : m.cls === 3 ? 'This map is zoomed out, so a spot can look off by a couple hundred feet.'
        : m.y >= 1940 ? 'Maps from this time usually line up to within about 100 feet. Don’t use them to find a property line.'
        : m.mv ? 'After that, most of it should line up to within about 100 feet. Don’t use it to find a property line.'
        : 'The maps from around 1930 that were checked for this page were typically about 120 feet off, and hardly any were off by more than 300. Don’t use them to find a property line.');
      if (o && o[1] && !shaky(m)) P(`The ${o[0]} map next to it is older, and can be off by a few hundred feet.`); }
    else { P(`${s.say}. From ${s.from}.`); if (s.more) P(s.more); if (s.flown) { const p = P(''); p.hidden = true; s.flown(map.getCenter()).then(t => { if (t) { p.textContent = t; p.hidden = false; } }).catch(() => {}); } if (s.kind === 'plan' && s.fire) P('These maps were drawn for fire insurance companies, every building to scale. D means a house, S a store, and the small numbers are floors. The colors show what a building was made of: pink for brick, yellow for wood, blue for stone, gray for metal.'); if (s.link) { const p = P(''), a = el('a', s.link[0]); a.href = s.link[1]; a.target = '_blank'; a.rel = 'noopener'; p.append(a); } }
    const a = el('div', '', 'acts');
    if (s.sheet) { const d = el('a', 'Download the whole sheet (PDF)'), tif = OldMaps.STORE + (s.sheet.path || ''), file = tif.split('/').pop(); // phones open a PDF, few open a TIFF. Every sheet has both, and the PDF sits in the folder its own name starts with
      d.href = `${OldMaps.STORE.replace(/GeoTIFF\/$/, 'PDF/')}${file.slice(0, 2)}/${s.sheet.scale}/${file.replace(/\.tif$/, '.pdf')}`;
      const size = (u, kind) => fetch(u, { method: 'HEAD' }).then(r => { const n = r.ok ? +r.headers.get('content-length') : 0; if (r.ok) { d.href = u; d.textContent = `Download the whole sheet (${kind}${n ? `, ${Math.max(1, Math.round(n / 1e6))} MB` : ''})`; } else if (kind === 'PDF') return size(tif, 'TIFF'); });
      if (!CUT) size(d.href, 'PDF').catch(() => {}); d.target = '_blank'; d.rel = 'noopener'; a.append(d); out.push(a); }
    NOTES.forEach(f => { const t = f(); if (t) P(t); }); if (s.kind === 'map') P('These are scans of the original sheets, so some print place names that are offensive today.');
    H('Easier to see'); const strong = el('button', '', 'check'); strong.type = 'button'; strong.setAttribute('aria-pressed', document.body.classList.contains('bold')); strong.append(el('i'), 'Black and white, stronger lines'); strong.onclick = () => { const on = document.body.classList.toggle('bold'); strong.setAttribute('aria-pressed', on); try { localStorage.setItem('bold', on ? 1 : 0); } catch {} }; out.push(strong);
    H('About this page'); P('This is a rough test of an idea for a phone app. There are no ads and no accounts, and it doesn’t record what you do. Your phone works out where you are, and this page doesn’t send that point to anyone. The map servers can see which area is on your screen. Street addresses you type go to the Census Bureau. Everything else is looked up in lists that come with the page. GitHub, which hosts the page, keeps a log of visitors’ IP addresses for security.'); if (CUT) out.pop(), P(`This is a preview of a rough test, with ${PLACES.length} ${PLACES.length === 1 ? 'place' : 'places'} cut out in advance. The full version finds any address in the lower 48, shows where you’re standing, and makes a then-and-now picture you can send.`);
    const by = [...new Set(Object.values(EXTRA).flatMap(x => [x.credit, ...x.old.map(o => o.credit)]).filter(Boolean))]; const c = P(`Old maps and place names: USGS. Photos: USGS and USDA, ${by.filter(x => !/^DC /.test(x)).join(', ')}, and `), cc = el('a', 'CC BY 4.0'); cc.href = 'https://creativecommons.org/licenses/by/4.0/'; cc.target = '_blank'; cc.rel = 'noopener'; c.append('the DC Office of the Chief Technology Officer (', cc, ', cropped and resized). Street names, addresses and towns: US Census Bureau. Map viewer: Leaflet.'); if (!CUT) { const p = P('County and city photos and town maps come from more than a hundred offices, libraries and volunteers. '), a = el('a', 'See the whole list'); a.href = 'sources.html'; p.append(a, '.'); } if (!CUT) P('This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau.');
    $('#info .body').replaceChildren(...out); $('#info').showModal(); $('#info .body').scrollTop = 0;
  };
  $('#about').onclick = about; $$('dialog').forEach(d => { d.querySelector('.x').onclick = () => d.close(); d.addEventListener('click', e => { if (e.target === d) d.close(); }); });

  try { const b = localStorage.getItem('bold'); document.body.classList.toggle('bold', b ? b === '1' : matchMedia('(prefers-contrast: more)').matches); } catch {}
  const PLUG = CUT ? [] : (window.EXTRAS || []).map(f => f({ ...kit, $, $$, hear, tell, hush, card, shut, fit, every, go, CALM, watch: WATCH, notes: NOTES, pins: PINS, pin: () => pin && { la: pin.getLatLng().lat, lo: pin.getLatLng().lng, held }, loose: () => { held = false; }, drop: k => { if (stay === k) stay = null; } }));
  // --- start ---------------------------------------------------------------------------------------------------------------------
  map.on('moveend', () => { retune(); news(); clearTimeout(nameT); if (!CUT) nameT = setTimeout(street, 200); });
  addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
  const open = h => { const m = h.match(/^#(-?[\d.]+),(-?[\d.]+),([\d.]+),(\d{4}|today|ground)([pt]?)(?:,(-?[\d.]+),(-?[\d.]+))?$/); if (!m) return false; wantId = null; wantKey = stay = m[4] === 'ground' ? 'x-ground' : null; wantYear = +m[4] || 9999; wantKind = { p: 'photo', t: 'plan' }[m[5]] || { today: 'today', ground: 'photo' }[m[4]] || 'map'; unpin(); wipe(); if (m[6]) mark(+m[6], +m[7], true); jump(+m[1], +m[2], Math.max(11, Math.min(19, +m[3]))); return true; };
  const sent = () => { if (!open(location.hash)) return false; try { history.replaceState(null, '', location.pathname + location.search); } catch {} card('', 'This is the spot you were sent, on old government maps lined up with today. Drag the bar or tap the arrows to go through the years.', true); return true; };
  let kept = ''; try { kept = sessionStorage.getItem('spot') || ''; } catch {}
  if (!CUT) addEventListener('hashchange', sent); else { document.body.classList.add('cut'); $('#here').remove(); }
  if (CUT || !sent() && !open(kept)) { const p = PLACES.find(p => p.open) || PLACES[0]; if (p) { wantYear = p.y; wantId = p.id; if (CUT) frame(p); jump(p.la, p.lo, zoomFor(p.w, p.la)); } else jump(35.4366, -83.5873, 15); card('', `Old government maps${CUT ? '' : ' of any spot in the lower 48'}, lined up with today. This is Bushnell, North Carolina, in 1936. Drag the bar or tap the arrows to see what’s there now.`, true); }
  if (window.early && !CUT && $('#q').value.trim()) $('#find').onsubmit({ preventDefault() {} }); // someone typed a search before the page was ready
  window.dbg = { map, PLUG, sheets, photos, viewBox, get stops() { return stops; }, get pos() { return pos; }, health: () => { const l = live.get(cur()?.key); return l ? health(l) : null; }, live: () => [...live.keys()], glide, stats: OldMaps.stats };
})();
