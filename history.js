// History on top of the map: roadside signs and the real places they are about, battlefields, trails, wrecks, and buildings that are gone.
// The lists are in hist/, cut into small squares, and only the squares on screen are fetched. Who made which list is on sources.html.
// split_hist.py keeps them light: what a symbol and its row in the list need comes first, and the long parts (words, links, outlines) come in pieces when something is opened or a line is drawn.
(window.EXTRAS ||= []).push(kit => {
  const { $, el, map, L, file, hear, tell, hush, card, shut, every, go, CALM } = kit, NM = 5280;
  const sw = $('#hist'), gw = $('#gone'), more = $('#near'), D = $('#facts');
  map.createPane('lines').style.zIndex = 360; map.createPane('facts').style.zIndex = 590; ['lines', 'facts'].forEach(p => map.getPane(p).setAttribute('aria-hidden', 'true')); // everything on the map is in the list too, and that is the way in for keys and screen readers

  // --- symbols: told apart by their shape, never by color alone. A dashed frame with a stroke through it: gone --------------------
  const ART = {
    sign: '<path d="M5 5h18v11H5zM14 16v8"/>', war: '<path d="M7 6l14 15M21 6L7 21M6 17l5 5M22 17l-5 5"/>', old: '<path d="M5 13l9-8 9 8M7.5 11.5V22h13V11.5M12 22v-6h4v6"/>',
    church: '<path d="M14 3v7M11 5.5h6M8 22V13l6-4 6 4v9zM12.5 22v-4h3v4"/>', school: '<path d="M6 22V12h16v10zM14 12V4h6l-2 2 2 2h-6M12.5 22v-5h3v5"/>', town: '<circle cx="14" cy="14" r="8.5"/><circle cx="14" cy="14" r="2.5" class="f"/>',
    work: '<circle cx="14" cy="14" r="5"/><path d="M14 4v5M14 19v5M4 14h5M19 14h5M7 7l3.5 3.5M17.5 17.5L21 21M21 7l-3.5 3.5M10.500 17.500L7 21"/>', water: '<circle cx="14" cy="6.500" r="2.500"/><path d="M14 9v14M9 12.500h10M5.500 16c1 5 5 7 8.500 7s7.500-2 8.500-7"/>',
    rail: '<path d="M10 4v20M18 4v20M6.500 8h15M6.500 14h15M6.500 20h15"/>', road: '<path d="M9 24L12 4M19 24L16 4M14 6v3M14 12.500v3M14 19v3"/>', grave: '<path d="M8 23V11a6 6 0 0 1 12 0v12zM5 23h18M14 10v7M11.500 12.500h5"/>',
    photo: '<path d="M4 9h5l2-3h6l2 3h5v13H4z"/><circle cx="14" cy="15" r="4"/>', trail: '<path d="M7 24c0-6 14-4 14-10S7 11 7 4" stroke-dasharray="4 3.500"/>',
  };
  const art = it => `<svg viewBox="0 0 28 28" aria-hidden="true" class="sym${it.G ? ' gone' : ''}"><rect x="1" y="1" width="26" height="26" rx="3" class="plate"/>${ART[it.k] || ART.old}${it.G ? '<path d="M3 25L25 3" class="cut"/>' : ''}</svg>`;
  const GROUPS = [['all', 'Everything', () => true], ['sign', 'Signs', it => it.k === 'sign'], ['gone', 'Gone', it => !!it.G || !!it.M], ['war', 'War', it => it.k === 'war'], ['photo', 'Old photos', it => it.k === 'photo'], ['old', 'Old buildings', it => !it.G && !it.M && /old|church|school|work|town|grave/.test(it.k)], ['way', 'Trails, rails, water', it => /trail|rail|road|water/.test(it.k)]];

  // What's gone: a switch of its own, without wars, graves, signs and trails
  const OUT = /\b(burials?|mounds?|archaeolog\w*|cemeter\w*|graves? ?yards?|graveyards?|battle\w*|rancherias?|middens?|rock ?shelters?|shelter|petroglyphs?|village site)\b|^(camp|fort) /i, NOT = /^(Old mine|Old trail|Old cemetery|Old name|Land tract|Former camp)/;
  const lost = it => !!(it.G || it.M) && /^(old|church|school|town|work|road|water|rail)$/.test(it.k) && !OUT.test(it.t) && !NOT.test(it.n || '');
  const GONE = [['all', 'Everything', () => true], ['work', 'Mills and works', it => it.k === 'work'], ['road', 'Bridges and roads', it => it.k === 'road'], ['water', 'Ferries and water', it => it.k === 'water'], ['rail', 'Railroads', it => it.k === 'rail'], ['school', 'Schools', it => it.k === 'school'], ['town', 'Towns', it => it.k === 'town'], ['old', 'Houses, stores, churches', it => it.k === 'old' || it.k === 'church']];

  // --- the lists ----------------------------------------------------------------------------------------------------------------
  let on = false, only = false, group = 'all', part = 'all', job = 0, src = [], late = 0, here = [], sel = null, count = 0;
  const got = new Map(), get = k => { if (!got.has(k)) { const p = file(`hist/${k}.json`); got.set(k, p); p.catch(() => got.delete(k)); } return got.get(k); };
  // W: the number of the piece that has the rest of an entry. pieces: what is not here yet. full: fetches the rest and puts it in
  const pieces = new WeakMap(), renewed = new Set(), full = it => { const p = pieces.get(it); return p ? p.got ||= file(`hist/w/${p.k}_${p.n}.json`).then(d => {
    if (p.z && d[p.all.length] !== p.z) { if (!renewed.has(p.k)) { renewed.add(p.k); got.delete(p.k); got.delete('light ' + p.k); draw(); } throw Error('from a newer list'); } // the lists were made anew while the page was open: get the list again, or a place would show the words of another one
    p.all.forEach((q, i) => { Object.assign(q, d[i]); pieces.delete(q); });
  }).catch(e => { p.got = null; throw e; }) : Promise.resolve(); };
  const later = (k, L) => { const by = {}; for (const it of L) if (it.W !== undefined) { const p = by[it.W] ||= { k, n: it.W, z: it.Z, all: [], got: null }; p.all.push(it); pieces.set(it, p); } return L; }, light = k => { const key = 'light ' + k; if (!got.has(key)) { const p = get(k).then(L => later(k, L)); got.set(key, p); p.catch(() => got.delete(key)); } return got.get(key); };
  // the squares that have a list come as short text: the column farthest west, then for each row its number and how many without a list, how many with one, in turn
  const unpack = t => { const [west, ...rows] = t.split(' '), out = new Set(); for (const r of rows) { const [i, ...n] = r.split(',').map(Number); let j = +west; n.forEach((v, k) => { if (k % 2) for (let e = j + v; j < e; j++) out.add(`${i}_${j}`); else j += v; }); } return out; };
  const ring = a => { const out = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) out.push([(y += a[i + 1]) / 5e4, (x += a[i]) / 5e4]); return out; };
  const squares = (b, n) => { const out = []; for (let i = Math.floor(b.getSouth() * n); i <= Math.floor(b.getNorth() * n); i++) for (let j = Math.floor(b.getWest() * n); j <= Math.floor(b.getEast() * n); j++) out.push(`${i}_${j}`); return out; };
  const STATE = { nc: [-84.4, 33.7, -75.3, 36.7], va: [-83.8, 36.4, -75.1, 39.6], dc: [-77.2, 38.75, -76.85, 39.05], ca: [-124.6, 32.4, -114, 42.1], fl: [-87.8, 24.3, -79.8, 31.1], ny: [-79.8, 40.45, -71.8, 45.05], md: [-79.5, 37.85, -74.95, 39.75], sc: [-83.4, 32, -78.5, 35.25], ga: [-85.65, 30.3, -80.75, 35.05], pa: [-80.55, 39.7, -74.65, 42.3], tx: [-106.7, 25.8, -93.45, 36.55] };
  // signs the page reads from the office's own map, a square of one degree at a time, because their words may not be copied. What we worked out ourselves (where the real place is) comes from our own file
  const ask = u => kit.answer(u, 20000);
  const live = (st, q, k) => {
    const key = `live ${st} ${k}`; if (got.has(key)) return got.get(key); const [i, j] = k.split('_').map(Number), [id, name, no, words] = q.f;
    const p = Promise.all([get(st), ask(`${q.u}/query?where=1%3D1&geometry=${j},${i},${j + 1},${i + 1}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outSR=4326&outFields=${id},${name},${no}&geometryPrecision=5&f=json`)]).then(([own, d]) => d.features.filter(f => f.geometry && Math.floor(f.geometry.y) === i && Math.floor(f.geometry.x) === j && own[f.attributes[id]]?.x !== 0)
      .map(f => ({ ...own[f.attributes[id]], i: `${st}:${f.attributes[id]}`, k: 'sign', t: String(f.attributes[name] || 'State roadside sign').trim(), n: `${q.n} ${f.attributes[no] || ''}`.trim(), a: [f.geometry.y, f.geometry.x], s: q.s, o1: 1, far: `${q.u}/query?where=${id}%3D${f.attributes[id]}&outFields=${words}&returnGeometry=false&f=json`, word: words })));
    got.set(key, p); p.catch(() => got.delete(key)); return p;
  };
  const load = async b => {
    get('src').catch(() => {}); const c = await get('index'); if (!c.has) c.has = { m: unpack(c.m), r: unpack(c.r) };
    const want = squares(b, 1).filter(k => c.has.m.has(k)).map(k => 'm/' + k); if (map.getZoom() >= 12.5) { const near = squares(b, 8); want.push(...near.filter(k => c.has.r.has(k)).map(k => 'r/' + k)); if (c.q && near.some(k => c.q[k])) squares(b, 32).forEach(k => { const [i, j] = k.split('_').map(Number), a = Math.floor(i / 4), o = Math.floor(j / 4), big = `${a}_${o}`, q = `${i - a * 4}${j - o * 4}`; if (c.q[big]?.includes(q)) want.push(`r/${big}_${q}`); }); }
    const lines = c.l.filter(k => { const q = STATE[k]; return q && b.getWest() < q[2] && b.getEast() > q[0] && b.getSouth() < q[3] && b.getNorth() > q[1]; }).map(k => 'l/' + k);
    const asked = Object.entries(c.live || {}).filter(([k]) => { const q = STATE[k]; return b.getWest() < q[2] && b.getEast() > q[0] && b.getSouth() < q[3] && b.getNorth() > q[1]; }).flatMap(([k, q]) => squares(b, 1).filter(s => { const [i, j] = s.split('_').map(Number), t = STATE[k]; return j < t[2] && j + 1 > t[0] && i < t[3] && i + 1 > t[1]; }).map(s => live(k, q, s)));
    let bad = 0; const all = (await Promise.all([...[...want, ...lines].map(light), ...asked].map(p => p.catch(() => { bad++; return []; })))).flat(); return { all, bad };
  };

  // --- on the map ---------------------------------------------------------------------------------------------------------------
  let extra = null, ways = [], asking = 0, ahead = 0; const marks = new Map(), drawn = new Map(), GAP = 50; // GAP: symbols keep this far apart, so each can be tapped. The ones without room show up when zoomed in, and are in the list
  const icon = it => L.divIcon({ className: 'fact' + (it === sel ? ' sel' : ''), html: art(it), iconSize: [44, 44], iconAnchor: [22, 22] });
  const line = (it, slim) => {
    const area = it.A, g = L.layerGroup(), P = it.l.map(ring), o = { pane: 'lines', interactive: false, lineCap: 'butt', lineJoin: 'round' };
    if (area) { g.addLayer(L.polygon(P, { ...o, color: '#fff', weight: 6, opacity: .85, fill: false })); g.addLayer(L.polygon(P, { ...o, color: '#111', weight: 2.5, dashArray: '10 6', fillColor: '#111', fillOpacity: .07 })); if (it.c) g.addLayer(L.polygon(it.c.map(ring), { ...o, color: '#111', weight: 1.5, dashArray: '2 5', fill: false })); return g; }
    const dash = { trail: ['12 7', 3.5], rail: ['3 9', 9], water: [null, 2.5], road: ['3 6', 3.5] }[it.k] || ['12 7', 3];
    g.addLayer(L.polyline(P, { ...o, color: '#fff', weight: slim ? 5 : it.k === 'rail' ? 12 : 8, opacity: .85 })); if (it.k === 'rail') g.addLayer(L.polyline(P, { ...o, color: '#111', weight: slim ? 1.5 : 2 })); g.addLayer(L.polyline(P, { ...o, color: '#111', weight: slim ? dash[1] / 2 + .5 : dash[1], dashArray: slim && it.k === 'rail' ? '2 12' : dash[0] })); g.slim = slim;
    const tap = L.polyline(P, { pane: 'lines', color: '#000', opacity: 0, weight: 28, bubblingMouseEvents: false }); tap.on('click', e => open(it, e.latlng)); g.addLayer(tap); return g;
  };
  const hidden = (it, z) => !!it.f && z > it.f, meets = (it, b) => it.v && it.v[0] < b.getEast() && it.v[2] > b.getWest() && it.v[1] < b.getNorth() && it.v[3] > b.getSouth();
  const clear = () => { marks.forEach(m => m.remove()); marks.clear(); drawn.forEach(g => g.remove()); drawn.clear(); here = []; };
  const draw = async say => {
    const my = ++job; if (!on) { clear(); return; } if (!map._loaded) return; // remembered as on: the first move of the map draws it
    const b = map.getBounds().pad(.12); let r; clearTimeout(late); if (!marks.size) late = setTimeout(() => { more.textContent = 'Loading…'; more.hidden = false; }, 500);
    try { r = await load(b); } catch { r = { all: [], bad: 1 }; } clearTimeout(late); if (my !== job) return;
    const pick = only ? it => lost(it) && GONE.find(g => g[0] === part)[2](it) : GROUPS.find(g => g[0] === group)[2], z = map.getZoom(), view = map.getBounds(), all = r.all.filter(pick), dots = all.filter(it => it.a), spots = new Map(), put = new Set();
    dots.sort((p, q) => (q === sel) - (p === sel) || (p.o1 || 2) - (q.o1 || 2)); // the one picked always has a place, then signs, then the rest
    for (const it of dots) { const p = map.project(it.a, z), i = Math.floor(p.x / GAP), j = Math.floor(p.y / GAP); let free = true; for (let a = -1; a < 2 && free; a++) for (let c = -1; c < 2 && free; c++) for (const q of spots.get(`${i + a}_${j + c}`) || []) if (Math.abs(q.x - p.x) < GAP && Math.abs(q.y - p.y) < GAP) { free = false; break; } if (!free) continue; const k = `${i}_${j}`; spots.has(k) ? spots.get(k).push(p) : spots.set(k, [p]); if (b.contains(it.a)) put.add(it); }
    marks.forEach((m, it) => { if (!put.has(it)) { m.remove(); marks.delete(it); } }); put.forEach(it => { if (!marks.has(it)) { const m = L.marker(it.a, { icon: icon(it), pane: 'facts', keyboard: false, riseOnHover: true }).addTo(map); m.on('click', () => open(it)); marks.set(it, m); } });
    const wide = 256 * 2 ** z / 360, own = all.filter(it => (it.L || it.l) && !it.e && meets(it, b) && !(it.h && z < it.h) && Math.max(it.v[2] - it.v[0], it.v[3] - it.v[1]) * wide > 14); ways = own; /* e: an outline that shows only when its place is opened. A line smaller than a symbol says nothing */ const slim = own.reduce((n, it) => n + (it.A ? 0 : it.L || it.l.length), 0) > 12, shown = own.filter(it => !hidden(it, z)), lay = () => shown.forEach(it => { if (!drawn.has(it) && it.l) drawn.set(it, line(it, slim).addTo(map)); }); drawn.forEach((g, it) => { if (!shown.includes(it) || !it.A && g.slim !== slim) { g.remove(); drawn.delete(it); } }); lay();
    const lines = new Map(); shown.filter(it => !it.a || !view.contains(it.a)).forEach(it => { const k = it.s + it.t; if (!lines.has(k)) lines.set(k, it); }); here = [...dots.filter(it => view.contains(it.a)), ...lines.values()]; count = here.length; more.hidden = false; more.textContent = count ? `List (${count})` : 'List';
    const gap = () => tell('Part of the history places didn’t load.', 'Try again', () => draw(true), 0); if (r.bad) gap(); if (say && only && z < 12.5) tell('Zoom in to see what’s gone.', 'Zoom in', () => map.setZoom(14), 9000); else if (say) hear(count ? `${count} ${only ? 'gone' : 'history'} ${count === 1 ? 'place' : 'places'} on this map. The List button above goes through them.` : only ? 'Nothing on the lists here. Zoom out or move the map.' : 'No history places in view. Zoom out or move the map.'); if (D.open) rows();
    // what the symbols don't need comes after them: the names of the sources and the courses of the lines
    Promise.allSettled([get('src').then(s => { if (src === s) return; src = s; if (!D.open) return; const at = [...D.querySelectorAll('button')].indexOf(document.activeElement); rows(); D.querySelectorAll('button')[at]?.focus(); }), ...shown.map(full)]).then(rest => {
      if (my !== job) return; lay(); if (!r.bad && rest.some(q => q.status === 'rejected')) gap();
      if (sel?.l && !sel.e && !sel.a && extra) { extra.remove(); extra = bold(sel).addTo(map); } // pieces that came into view
      clearTimeout(ahead); ahead = setTimeout(early, 1200);
    });
  };

  // the words of what is on screen, so that a tap opens at once: the three pieces that most symbols need, those in the middle first
  const early = () => { if (!on || navigator.connection?.saveData) return; const n = new Map(), s = map.getSize(), c = s.divideBy(2); marks.forEach((m, it) => { const p = pieces.get(it), q = p && map.latLngToContainerPoint(it.a); if (p && q.x > 0 && q.y > 0 && q.x < s.x && q.y < s.y) n.set(p, (n.get(p) || 0) + 1 / (.1 + q.distanceTo(c) / s.x)); }); [...n].sort((p, q) => q[1] - p[1]).slice(0, 3).forEach(([p]) => full(p.all[0]).catch(() => {})); };

  // --- how far, and which way ------------------------------------------------------------------------------------------------------
  const DIR = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'], WORD = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' }, way = d => WORD[d] || (d ? `${WORD[d[0]]}-${WORD[d.slice(1)]}` : '');
  const feet = ft => ft < 950 ? `${Math.max(50, Math.round(ft / 50) * 50)} feet` : ft < 1.05 * NM ? (m => m === '1.0' ? '1 mile' : `${m} mile`)((ft / NM).toFixed(1)) : `${+(ft / NM).toFixed(ft < 10 * NM ? 1 : 0)} miles`;
  const from = (a, b) => { const y = b[0] - a[0], x = (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180); return { ft: map.distance(a, b) * 3.2808, d: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(Math.atan2(x, y) / Math.PI * 4 + 8) % 8] }; };
  const off = (a, ft, d) => { const w = DIR.indexOf(d) * Math.PI / 8, m = ft / 3.2808; return [a[0] + m * Math.cos(w) / 110900, a[1] + m * Math.sin(w) / (111320 * Math.cos(a[0] * Math.PI / 180))]; };

  // --- one place ----------------------------------------------------------------------------------------------------------------
  const wipe = () => { extra?.remove(); extra = null; };
  const target = L.divIcon({ className: 'aim', html: '<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="14" class="w"/><path d="M22 2v12M22 30v12M2 22h12M30 22h12" class="w"/><circle cx="22" cy="22" r="14"/><path d="M22 2v12M22 30v12M2 22h12M30 22h12"/></svg>', iconSize: [44, 44], iconAnchor: [22, 22] });
  // where the thing itself was: the exact spot when an office has it, else a wide circle worked out from the words on the sign
  const real = it => it.r ? { at: it.r.slice(0, 2), exact: true } : it.at?.f && it.at.d ? { at: off(it.a, it.at.f, it.at.d), r: (300 + it.at.f / 2) / 3.2808 } : null;
  // the map above the card is what can be seen, so the spot goes into the middle of that
  const aim = (p, z) => { const s = map.getSize(), c = $('#card'), low = s.y - (c.hidden ? 0 : c.offsetHeight + 10), free = low - $('.tools').offsetHeight - 12, y = ((free > 112 ? free : low) + 62) / 2, q = map.project(p, z).subtract([0, y - s.y / 2]); map.setView(map.unproject(q, z), z, { animate: false }); };
  const both = (a, b) => { const s = map.getSize(), c = $('#card'), low = c.hidden ? 20 : c.offsetHeight + 30; map.fitBounds(L.latLngBounds([a, b]).pad(.15), { paddingTopLeft: [40, 100], paddingBottomRight: [70, Math.min(low + $('.tools').offsetHeight, s.y - 220)], maxZoom: Math.max(map.getZoom(), 17), animate: false }); };
  // which year shows it best. Gone: the last photo from before it went, or the oldest one when nobody noted a date. Otherwise the first map or photo after the year the words speak of
  const best = (all, it) => {
    const c = all.filter(s => s.kind !== 'today' && !s.bare && !(s.kind === 'map' && s.cls === 3) && !s.wide); if (!c.length) return null; const by = (l, f) => l.reduce((m, s) => m === null || f(s) < f(m) ? s : m, null);
    if (it.G || it.M) { const lo = it.y || 0, stood = it.b ?? (it.z ? it.z - 1 : null), fit = c.filter(s => s.year >= lo && (stood === null || s.year <= stood)), pics = fit.filter(s => s.kind === 'photo'), l = pics.length ? pics : fit; return l.length ? by(l, s => it.b ? -s.year : s.year) : null; }
    if (!it.y) return null; const after = c.filter(s => s.year >= it.y); return after.length ? by(after, s => s.year + (s.kind === 'photo' ? .5 : 0)) : by(c, s => -s.year);
  };
  const pickOut = it => { const was = sel; sel = it; [was, it].forEach(q => q && marks.get(q)?.setIcon(icon(q))); }, done = () => { if ($('#card').contains(document.activeElement)) more.focus({ preventScroll: true }); wipe(); pickOut(null); };
  // long stories: the first sentences, and a button for the rest, so the map stays in view
  const SHORT = /\b(?:Gen|Lt|Maj|Col|Capt|Brig|Sgt|Cpl|Pvt|Adm|Cmdr|Comdr|Gov|Sen|Rep|Rev|Dr|Mrs?|Ms|Jr|Sr|Sts?|Ste|Mt|Ft|Cos?|Nos?|Jan|Feb|Mar|Apr|Aug|Sept?|Oct|Nov|Dec|Ave|Blvd|Rd|Hwy|Rte|vs|ca|cir|Inc|Ltd|Bros|Prof|Hon|Pres|Supt|Messrs|Wm|Geo|Chas|Thos|Jas|Jos|Robt|Benj|Edw|Va|Pa|Md|Ga|Tenn|Ky|Tex|Ala|Miss|Fla|Cal|Calif|Penn|Conn|Mass|[A-Z])\.$/; // a dot after one of these does not end a sentence
  const brief = t => { if (!t || t.length < 380) return t; const c = t.slice(0, 300); let e = 0; for (const m of c.matchAll(/[.!?][”")’]*(?= )/g)) if (m[0][0] !== '.' || !SHORT.test(c.slice(0, m.index + 1))) e = m.index + m[0].length; return e > 120 ? c.slice(0, e) : c.slice(0, c.lastIndexOf(' ')) + ' …'; };
  // the real place: a small card, so the sign and the place both fit on the map above it
  const showReal = (it, R, see) => {
    const back = el('button', 'Back to the sign'), row = el('div', '', 'row'); back.type = 'button'; back.onclick = () => open(it, null, true); row.append(back); if (see && !see.hidden) row.append(see);
    card(it.t, R.exact ? 'The cross marks the real place, and the line runs to it from the sign.' : 'Going by the words on the sign, it was somewhere in the circle.', false, [row], done); pickOut(it);
    extra = L.layerGroup().addTo(map); const two = (f, o) => { f({ ...o, color: '#fff', weight: 7, opacity: .85, dashArray: null }).addTo(extra); f({ ...o, color: '#111', weight: 3 }).addTo(extra); };
    two(o => L.polyline([it.a, R.at], o), { pane: 'lines', interactive: false }); if (R.exact) L.marker(R.at, { icon: target, pane: 'facts', interactive: false, keyboard: false }).addTo(extra); else two(o => L.circle(R.at, { ...o, radius: R.r }), { pane: 'lines', interactive: false, fillColor: '#111', fillOpacity: .06 });
    both(it.a, R.exact ? R.at : off(R.at, R.r * 3.2808, it.at.d)); back.focus({ preventScroll: true });
  };
  // a line picked from the list or by a tap: drawn bold and solid, and its point closest to the middle of the map is the spot
  const like = it => ways.filter(q => q !== it && !hidden(q, map.getZoom()) && q.s === it.s && q.t === it.t), kin = it => [it, ...like(it).filter(q => q.l)]; // the lists cut one railroad or trail into many pieces
  const bold = it => { const g = L.layerGroup(), K = kin(it); [['#fff', 13], ['#111', 7]].forEach(([color, weight]) => K.forEach(q => g.addLayer((q.A ? L.polygon : L.polyline)(q.l.map(ring), { pane: 'lines', interactive: false, lineJoin: 'round', fill: false, color, weight, opacity: 1 })))); return g; };
  const nearest = (it, at) => { const k = Math.cos(at[0] * Math.PI / 180); let best = at, d = 1e9; kin(it).flatMap(q => q.l.map(ring)).forEach(P => P.forEach((b, i) => { const a = P[i - 1] || b, x = (b[1] - a[1]) * k, y = b[0] - a[0], q = x * x + y * y, t = q ? Math.max(0, Math.min(1, ((at[1] - a[1]) * k * x + (at[0] - a[0]) * y) / q)) : 0, p = [a[0] + t * y, a[1] + t * (b[1] - a[1])], e = Math.hypot((p[1] - at[1]) * k, p[0] - at[0]); if (e < d) { d = e; best = p; } })); return best; };
  // off to the year that shows it best: the card shrinks, so the map can be seen
  const there = (it, y, spot, at) => {
    const back = el('button', 'Back to the details'), row = el('div', '', 'row'); back.type = 'button'; back.onclick = () => open(it, at, true); row.append(back);
    card(it.t, `${it.a ? 'The symbol marks the spot. ' : ''}Drag the bar to see it in other years.`, false, [row], done); pickOut(it); if (it.l) extra = (it.e ? line(it) : bold(it)).addTo(map);
    go(y, () => aim(spot, Math.max(map.getZoom(), 15))); back.focus({ preventScroll: true });
  };
  let wait = 0; const waited = () => { clearTimeout(wait); if ($('#say').textContent === 'Loading…') hush(); };
  const open = async (it, at, keys) => {
    const my = ++asking, miss = [it, ...(it.L && !it.a ? like(it) : [])].filter(q => pieces.has(q)); waited();
    if (miss.length || !src.length) { // its words are still to come. Whoever has closed the card, switched History off or gone elsewhere meanwhile is left alone
      const seen = map.getBounds(); let ok = true; pickOut(it); wait = setTimeout(() => tell('Loading…', '', null, 0), 700); try { [src] = await Promise.all([get('src'), ...miss.map(full)]); } catch { ok = false; }
      if (my !== asking) return; waited(); if (!on || sel !== it || !map.getBounds().intersects(seen)) { if (sel === it) pickOut(null); return; }
      if (!ok) { pickOut(null); tell('Part of the history places didn’t load.', 'Try again', () => open(here.includes(it) ? it : here.find(q => q.t === it.t && `${q.a}` === `${it.a}`) || it, at, keys), 0); return; }
    }
    wipe(); const S = src[it.s] || {}, P = [], para = (t, c) => { if (!t) return; const p = el('p', t, c); P.push(p); return p; };
    const spot = it.a || (at ? it.l ? nearest(it, [at.lat, at.lng]) : [at.lat, at.lng] : null), R = real(it);
    para(it.n || S.n, 'kind'); const write = p => { const s = brief(it.x); p.textContent = s; if (s === it.x) return; const b = el('button', 'Read all of it', 'all'); b.type = 'button'; b.onclick = () => { p.textContent = it.x; p.tabIndex = -1; p.focus({ preventScroll: true }); b.remove(); kit.fit(); }; p.after(b); };
    if (it.far && !it.x) { const p = para('Reading the words on the sign…'); p.setAttribute('aria-live', 'polite'); ask(it.far).then(d => { it.x = String(d.features?.[0]?.attributes[it.word] || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); if (!it.x) throw Error('no words'); if (p.isConnected) { write(p); kit.fit(); } }).catch(() => { p.textContent = 'The words on this sign didn’t load. Close this and tap the sign to try again.'; }); }
    { const s = brief(it.x), p = para(s); if (p && s !== it.x) { const b = el('button', 'Read all of it', 'all'); b.type = 'button'; b.onclick = () => { p.textContent = it.x; p.tabIndex = -1; p.focus({ preventScroll: true }); b.remove(); kit.fit(); }; P.push(b); } } if (it.d || it.R) para([it.d, it.R].filter(Boolean).join('. ') + '.');
    if (it.g) para(/[.!?]$/.test(it.g) ? it.g : it.g + '.'); else if (it.G && !it.x) para(it.z ? `Gone by ${it.z}.` : 'Listed as gone. Nobody noted when.'); else if (it.M && !S.e) para('It may be gone. The office isn’t sure.');
    if (it.k === 'sign' && spot) { const a = it.at || {}; if (it.r) { const w = from(it.a, it.r.slice(0, 2)); para(`The real place is ${feet(w.ft)} ${way(w.d)} of this sign${it.r[3] ? ', and the building is gone' : ''}.`); } else if (a.f && a.d) para(`Going by the sign, the real place is about ${feet(a.f)} ${way(a.d)}.`); else if (a.m) para('It was moved to this spot.'); else if (a.h) para('The sign says it was right here.'); else if (it.o) para('The sign only says it was near here.'); }
    if (it.e) para('The outline is on the map.'); if (it.p) para('This is a private home. Look from the street.'); if (it.q && !/spot is/i.test(it.x || '')) para('The spot is approximate.'); if (S.e) para(S.e);
    const acts = el('div', '', 'row'); P.push(acts);
    const see = el('button', ''); see.type = 'button'; see.hidden = true; acts.append(see);
    if (R) { const b = el('button', 'Show the real place'); b.type = 'button'; b.onclick = () => showReal(it, R, see); acts.append(b); }
    if (it.u && /^https?:\/\//.test(it.u)) { const a = el('a', it.v ? 'The photo then' : it.k === 'photo' ? 'See the photo' : /\.(jpe?g|png)$|\/attachments\/\d+$|\/items\/\w+\/data$/i.test(it.u) ? 'See a picture' : /nps\.gov|\.nc\.gov|dc\.gov|ca\.gov|virginia\.gov|loc\.gov/.test(it.u) ? 'Official page' : 'Read more'); a.href = it.u; a.target = '_blank'; a.rel = 'noopener'; acts.append(a); }
    if (it.v && /^https:\/\//.test(it.v)) { const a = el('a', 'The same view later'); a.href = it.v; a.target = '_blank'; a.rel = 'noopener'; acts.append(a); }
    if (S.c) para(`From: ${S.c}.`.replace(/\.\.$/, '.'), 'fine'); card(it.t, '', false, P, done); pickOut(it);
    if (it.l && !it.e && !it.a) extra = bold(it).addTo(map);
    if (it.e) { extra = line(it).addTo(map); const B = L.latLngBounds(it.l.flatMap(ring)); if (!map.getBounds().pad(-.1).contains(B)) both(B.getSouthWest(), B.getNorthEast()); }
    if (keys) $('#card').focus({ preventScroll: true });
    if (spot) { const p = map.latLngToContainerPoint(spot), s = map.getSize(), c = $('#card').offsetHeight; if (keys || p.y > s.y - c - 40 || p.y < 90 || p.x < 20 || p.x > s.x - 20) aim(spot, map.getZoom()); if (!marks.has(it) && it.a) draw();
      const [la, lo] = it.a ? (R && R.exact ? R.at : it.a) : spot; // the list of years for that spot may still be on its way: then the button says what is known, and is put right when it is here
      let said = '', used = false; const offer = y => { const t = `${y.kind} ${y.year} ${y.name || ''}`; if (t === said) return; said = t; see.textContent = it.G || it.M ? `Look for it on the ${y.name || y.year} ${y.kind === 'photo' ? 'photo' : 'map'}` : `Go to the ${y.name || y.year} ${y.kind === 'photo' ? 'photo' : 'map'}`; see.hidden = false; kit.fit(); see.onclick = () => { used = true; if (!(extra && R)) { there(it, y, spot, at); return; } $('#card').focus({ preventScroll: true }); see.hidden = true; kit.fit(); go(y, () => aim(R.at, Math.max(map.getZoom(), 15))); }; };
      const late = kit.soon?.(la, lo); for (const again of late ? [0, 1] : [0]) { if (again) await Promise.race([late, new Promise(k => setTimeout(k, 5000))]); let y; try { y = best(await every(la, lo), it); } catch {} if (sel !== it || used || !see.isConnected) return; if (y) offer(y); }
    }
  };

  // --- the list -----------------------------------------------------------------------------------------------------------------
  const rows = () => {
    const c = map.getCenter(), mid = [c.lat, c.lng], L1 = here.map(it => ({ it, w: it.a ? from(mid, it.a) : null })).sort((p, q) => (p.w ? p.w.ft : 1e9) - (q.w ? q.w.ft : 1e9)), cap = 60;
    D.querySelector('h2').textContent = only ? 'What’s gone here' : 'History on this map'; D.setAttribute('aria-label', D.querySelector('h2').textContent); D.querySelector('nav').replaceChildren(...(only ? GONE : GROUPS).map(([k, t]) => { const b = el('button', t); b.type = 'button'; b.setAttribute('aria-pressed', k === (only ? part : group)); b.onclick = () => { if (only) part = k; else group = k; try { localStorage.setItem(only ? 'gone-part' : 'hist-group', k); } catch {} shut(); draw().then(() => D.querySelector('nav [aria-pressed=true]')?.focus()); }; return b; }));
    const out = L1.slice(0, cap).map(({ it, w }) => { const b = el('button'), d = el('div'), i = el('i'); b.type = 'button'; i.innerHTML = art(it); d.append(el('b', it.t), ' ', el('span', [it.n || src[it.s]?.n, w ? w.ft < 100 ? 'in the middle of the map' : `${feet(w.ft)} ${way(w.d)}` : 'crosses this map'].filter(Boolean).join(', '))); b.append(i, d); b.onclick = () => { D.close(); open(it, c, true); }; return b; });
    if (!out.length) out.push(el('p', (only ? part : group) === 'all' ? 'Nothing in view. Zoom out or move the map.' : 'None of these in view. Zoom out, move the map, or pick Everything.')); else if (L1.length > cap) out.push(el('p', `These are the ${cap} closest to the middle of the map. Zoom in or move the map for the rest.`));
    if (map.getZoom() < 12.5) out.push(el('p', 'Zoom in for old buildings and places that are gone.')); D.querySelector('.body').replaceChildren(...out);
  };
  more.onclick = () => { early(); rows(); D.showModal(); D.querySelector('.body').scrollTop = 0; };
  const turn = (v, say, just = false) => { on = v; only = v && just; sw.setAttribute('aria-pressed', v && !just); gw.setAttribute('aria-pressed', only); more.hidden = !v; try { localStorage.setItem('hist', v && !just ? 1 : 0); localStorage.setItem('gone', only ? 1 : 0); } catch {} asking++; waited(); if (sel) { shut(); pickOut(null); } draw(say); kit.fit(); };
  sw.onclick = () => turn(!on || only, true); gw.onclick = () => turn(!only, true, true); map.on('moveend', () => draw()); addEventListener('online', () => draw());
  try { const g = localStorage.getItem('hist-group'); if (GROUPS.some(q => q[0] === g)) group = g; const p = localStorage.getItem('gone-part'); if (GONE.some(q => q[0] === p)) part = p; if (localStorage.getItem('hist') === '1') turn(true); else if (localStorage.getItem('gone') === '1') turn(true, false, true); } catch {}
  return { open, draw, get marks() { return marks; }, get here() { return here; }, get src() { return src; } };
});
