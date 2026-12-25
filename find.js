// Finds what someone typed. Towns, landmarks and ZIP codes come from lists that sit next to this page (public names from the USGS and the Census Bureau), so no search company sees them.
// Only house numbers and street names go out, to the Census Bureau, because nobody else gives those away.
const Find = (() => {
  const STATES = new Map('alabama AL|arizona AZ|arkansas AR|california CA|colorado CO|connecticut CT|delaware DE|district of columbia DC|florida FL|georgia GA|idaho ID|illinois IL|indiana IN|iowa IA|kansas KS|kentucky KY|louisiana LA|maine ME|maryland MD|massachusetts MA|michigan MI|minnesota MN|mississippi MS|missouri MO|montana MT|nebraska NE|nevada NV|new hampshire NH|new jersey NJ|new mexico NM|new york NY|north carolina NC|north dakota ND|ohio OH|oklahoma OK|oregon OR|pennsylvania PA|rhode island RI|south carolina SC|south dakota SD|tennessee TN|texas TX|utah UT|vermont VT|virginia VA|washington WA|west virginia WV|wisconsin WI|wyoming WY'.split('|').flatMap(x => { const a = x.slice(-2); return [[x.slice(0, -3), a], [a.toLowerCase(), a]]; }));
  const KINDS = { c: 'Church', s: 'School', g: 'Cemetery', l: 'Lake', m: 'Mountain', p: 'Park', d: 'Dam', n: 'Mine', a: 'Airport', i: 'Island', h: 'Hospital', b: 'Bay', w: 'Gap', q: 'Swamp', r: 'Bridge', f: 'Waterfall', e: 'Beach', o: 'Forest', u: 'Harbor', t: 'Trail', v: 'Tunnel' };
  const SAME = { saint: 'st', mount: 'mt', fort: 'ft', mountain: 'mtn', junior: 'jr', senior: 'sr', and: '' }; // must match build_names.py
  const plain = s => s.normalize('NFKD').replace(/[’'`.]/g, '').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const norm = s => plain(s).split(' ').map(w => SAME[w] ?? w).filter(Boolean).join(' '), key = s => norm(s).replace(/ /g, '');
  const km = (a, b, c, d) => Math.hypot(a - c, (b - d) * Math.cos(a * Math.PI / 180)) * 111.2;

  // --- the lists ------------------------------------------------------------------------------------------------------------
  const texts = new Map(), text = p => { if (!texts.has(p)) texts.set(p, fetch('names/' + p).then(r => { if (r.status === 404) return ''; if (!r.ok) throw Error('names ' + r.status); return r.text(); }).catch(e => { texts.delete(p); throw e; })); return texts.get(p); };
  const marks = async k => { const K = JSON.parse(await text('m/keys.json') || '[]'), up = K.filter(q => k.startsWith(q)), dn = up.length ? up : K.filter(q => q.startsWith(k)); return dn.length > 4 ? [] : Promise.all(dn.map(q => text(`m/${q}.txt`))); };
  const rows = (t, test, town) => { const out = []; for (const line of t.split('\n')) { const i = line.indexOf('|'), lv = i > 0 ? test(line.slice(0, i)) : 0; if (lv) for (const x of line.slice(i + 1).split(';')) { const [st, co, la, lo, k] = x.split(','), gone = k.endsWith('x'); out.push({ name: line.slice(0, i), st, co, lat: +la, lon: +lo, kind: town ? (k === 'c' ? 'county' : 'town') : 'mark', what: town ? '' : KINDS[k[0]] || '', pop: town ? (k === 'c' ? 13 : +k || 0) : 3, gone, lv }); } } return out; };
  // two words that differ by a slip of the finger
  const off = (a, b) => { const n = a.length, m = b.length; if (Math.abs(n - m) > 2) return 9; let p2 = null, p = Array.from({ length: m + 1 }, (_, i) => i); for (let i = 1; i <= n; i++) { const c = [i]; for (let j = 1; j <= m; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (p2 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); } p2 = p; p = c; } return p[m]; };
  const names = async (what, st, loose) => {
    const w = norm(what), k = w.replace(/ /g, ''), T = w.split(' '); if (k.length < 2) return [];
    const test = !loose ? n => key(n) === k ? 4 : 0 : n => { const q = norm(n), j = q.replace(/ /g, ''); if (j.startsWith(k)) return 3; const W = q.split(' '); return T.length > 1 && T.every(t => W.includes(t)) ? 2 : loose === 1 ? 0 : k.length > 4 && off(j, k) <= (k.length > 8 ? 2 : 1) ? 1 : 0; };
    const [a, ...b] = await Promise.all([text(k.slice(0, 2) + '.txt'), marks(k)]).then(([a, b]) => [a, ...b]);
    return [...rows(a, test, true), ...b.flatMap(t => rows(t, test, false))].filter(r => !st || r.st === st);
  };
  const LV = [0, 14, 20, 28, 40]; // a letter off, all the words, starts that way, exact
  const near1 = (list, near) => { const s = r => r.pop + LV[r.lv] - (r.gone ? 12 : 0) + (near ? Math.max(0, 12 - 2.2 * Math.log2(1 + km(near[0], near[1], r.lat, r.lon) / 20)) : 0); return list.map(r => ({ ...r, s: s(r) })).sort((p, q) => q.s - p.s).filter((r, i, a) => !a.slice(0, i).some(q => key(q.name) === key(r.name) && km(q.lat, q.lon, r.lat, r.lon) < 2)); };
  const townOf = async (words, st, near) => near1((await names(words, st)).filter(r => r.kind !== 'mark'), near)[0];
  const state = t => { for (const n of [3, 2, 1]) { const w = t.slice(-n).join(' '); if (t.length >= n && STATES.has(w)) return [t.slice(0, -n), STATES.get(w)]; } return [t, '']; };
  const county = r => /\(city\)/.test(r.co) ? r.co.replace(/ *\(city\)/, '') : r.st === 'DC' ? 'Washington' : !r.co ? '' : r.co + (r.st === 'LA' ? ' Parish' : ' County');

  // --- streets and house numbers ----------------------------------------------------------------------------------------------
  const TYPES = { street: 'st', road: 'rd', avenue: 'ave', av: 'ave', boulevard: 'blvd', drive: 'dr', lane: 'ln', court: 'ct', circle: 'cir', place: 'pl', parkway: 'pkwy', highway: 'hwy', terrace: 'ter', trail: 'trl', square: 'sq', crossing: 'xing', expressway: 'expy', freeway: 'fwy', turnpike: 'tpke', plaza: 'plz', alley: 'aly', way: 'way', pike: 'pike', loop: 'loop', run: 'run', row: 'row', path: 'path', cove: 'cv', point: 'pt', ridge: 'rdg' }, SHORT = new Set(Object.values(TYPES));
  const DIRS = { north: 'n', south: 's', east: 'e', west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw' }, SIDES = new Set(Object.values(DIRS));
  const type = w => TYPES[w] || (SHORT.has(w) ? w : ''), side = w => DIRS[w] || (SIDES.has(w) ? w : '');
  // where the street name ends in "w hargett street raleigh": after the last street word (and the "nw" behind it)
  const street = t => { let e = -1; t.forEach((w, i) => { if (i && type(w) && !(i + 1 < t.length && type(t[i + 1]))) e = e < 0 ? i : e; }); if (e < 0) return null; if (side(t[e + 1] || '') && (t[e + 1].length < 3 || !t[e + 2])) e++; return [t.slice(0, e + 1), t.slice(e + 1)]; };
  const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/';
  const query = async (layer, where, c, r) => { const u = `${TIGER}${layer}/query?${new URLSearchParams({ where, geometry: [c[1] - r * 1.2, c[0] - r, c[1] + r * 1.2, c[0] + r].map(v => v.toFixed(2)).join(), geometryType: 'esriGeometryEnvelope', inSR: 4326, outSR: 4326, outFields: 'NAME', returnGeometry: true, geometryPrecision: 5, maxAllowableOffset: .0005, resultRecordCount: 80, f: 'json' })}`, a = new AbortController(), t = setTimeout(() => a.abort(), 7000); try { const d = await (await fetch(u, { signal: a.signal })).json(); if (d.error) throw Error('roads'); return d.features || []; } finally { clearTimeout(t); } };
  const roads = async (t, c, r = .16) => {
    const hw = t.join(' ').match(/^(?:(us|i|interstate|[a-z]{2}|state|county)? ?)(?:hwy|highway|route|rte|rt|road|rd)? ?(\d{1,4}[a-z]?)$/); let where, layers, ok = () => true;
    if (hw) { const p = hw[1] || ''; where = `UPPER(BASENAME)='${hw[2].toUpperCase()}'`; layers = [6, 2]; ok = n => p === 'us' ? /^US/.test(n) : p[0] === 'i' && p !== 'ia' && p !== 'il' && p !== 'in' && p !== 'id' ? /^I-/.test(n) : p ? !/^(US|I-)/.test(n) : true; }
    else { let b = t.slice(), d = '', y = '', e = ''; if (b.length > 1 && side(b[0]) && !(b.length === 2 && type(b[1]))) d = side(b.shift()); if (b.length > 1 && side(b.at(-1))) e = side(b.pop()); if (b.length > 1 && type(b.at(-1))) y = type(b.pop()); const v = new Set([b.join(' ')]); b.forEach((w, i) => Object.entries({ saint: 'st', mount: 'mt', fort: 'ft', doctor: 'dr' }).forEach(([l, s]) => { if (w === l || w === s) [l, s].forEach(z => v.add([...b.slice(0, i), z, ...b.slice(i + 1)].join(' '))); }));
      where = `UPPER(BASENAME) IN (${[...v].map(x => `'${x.toUpperCase()}'`).join()})`; layers = [8, 6]; ok = n => { const w = plain(n).split(' '); return (!y || w.includes(y)) && (!d || w[0] === d) && (!e || w.at(-1) === e); }; }
    const all = (await Promise.all(layers.map(l => query(l, where, c, r)))).flat(), by = new Map(); let L = all.filter(f => ok(f.attributes.NAME) && !/ Rmp$/.test(f.attributes.NAME)); if (!L.length && !hw) L = all.filter(f => !/ Rmp$/.test(f.attributes.NAME));
    for (const f of L) for (const p of f.geometry?.paths || []) for (const [x, z] of p) { const m = km(c[0], c[1], z, x), n = f.attributes.NAME, o = by.get(n); if (!o || m < o.m) by.set(n, { name: n.replace(/^I- /, 'I-'), lat: z, lon: x, m, kind: 'road', what: 'Street' }); }
    return [...by.values()].sort((p, q) => p.m - q.m).slice(0, 5);
  };
  const tidy = a => a.toLowerCase().replace(/(^|[\s,])([a-z])/g, (_, b, c) => b + c.toUpperCase()).replace(/, ([A-Z][a-z]), /, (_, s) => `, ${s.toUpperCase()} `);
  const inside = r => r.lat > 24 && r.lat < 49.6 && r.lon > -125 && r.lon < -66.5;

  // --- one search: { list, note, direct } --------------------------------------------------------------------------------------
  // near = a spot to prefer, never sent anywhere; ask = the Census Bureau's address lookup; cards = the page's own places
  const search = async (raw, { near, ask, cards = [] }) => {
    const ll = raw.match(/^\s*(-?\d{2}(?:\.\d+)?)[\s,]+(-\d{2,3}(?:\.\d+)?)\s*$/); if (ll) return { list: [{ name: raw.trim(), lat: +ll[1], lon: +ll[2], kind: 'spot' }], direct: true };
    const zip = raw.trim().match(/^(\d{5})(?:-\d{4})?$/); if (zip) { const l = (await text(`z/${zip[1].slice(0, 2)}.txt`)).split('\n').find(l => l.startsWith(zip[1])); if (!l) return { list: [] }; const [n, a, o] = l.split('|'); return { list: [{ name: n, lat: +a, lon: +o, kind: 'zip' }], direct: true }; }
    const parts = raw.split(',').map(plain).filter(Boolean); if (!parts.length) return { list: [] };
    let [t, st] = parts.length > 1 ? state(parts.slice(1).join(' ').replace(/ ?\b\d{5}( \d{4})?$/, '').split(' ').filter(Boolean)) : [[], '']; const head = parts[0].replace(/(\D) \d{5}$/, '$1').split(' '), town = t.join(' ');

    // a house number: ask the Census Bureau, then settle for the street, then the town
    if (/^\d+[a-z]?$/.test(head[0]) && head.length > 1) {
      let list = [], fail = false; try { list = ((await ask(`locations/onelineaddress?benchmark=Public_AR_Current&address=${encodeURIComponent(raw)}`, 9000)).result?.addressMatches || []).slice(0, 5).map(m => ({ name: tidy(m.matchedAddress), lat: m.coordinates.y, lon: m.coordinates.x, kind: 'address' })).filter(inside); } catch { fail = true; }
      if (list.length) return { list, direct: list.length === 1 };
      let rest = head.slice(1), place = town; if (!town) { let s2; [rest, s2] = state(rest.join(' ').replace(/ ?\b\d{5}$/, '').split(' ')); st ||= s2; } const cut = street(rest); if (cut) { rest = cut[0]; if (!place) place = cut[1].join(' '); }
      const c = place ? await townOf(place, st, near).catch(() => null) : null, at = c ? [c.lat, c.lon] : near, r = at ? await roads(rest, at).catch(() => []) : [];
      if (r.length) return { list: r.map(x => ({ ...x, sub: c ? `${c.name}, ${c.st}` : 'Near where the map is now' })), direct: r.length === 1, note: fail ? 'The address search isn’t answering, so here’s the street.' : 'That house number isn’t on the Census list, so here’s the street.' };
      if (c) return { list: [label(c)], direct: true, note: fail ? 'The address search isn’t answering, so here’s the town.' : 'Couldn’t find that address, so here’s the town.' };
      return { list: [], fail };
    }

    // everything else, read in the likeliest ways: "pullen park", "raleigh nc", "pullen park raleigh nc"
    const ways = [], add = (w, tn, s) => { if (w.length) ways.push([w.join(' '), tn, s]); };
    if (parts.length > 1) add(head, town, st); else { add(head, '', ''); const [h, s] = state(head); if (s) add(h, '', s); st = s; for (let i = h.length - 1; i > 0 && i >= h.length - 3; i--) add(h.slice(0, i), h.slice(i).join(' '), s); }
    const flat = norm(raw).split(' ').filter(w => !/^(the|of|at|in|on|a)$/.test(w)), mine = cards.filter(p => { const w = norm(`${p.t} ${p.q || ''}`).split(' '); return flat.length && flat.join('').length > 2 && flat.every(x => w.includes(x)); }).map(p => ({ card: p, name: p.t, sub: p.h, lat: p.la, lon: p.lo, kind: 'card' }));
    const looks = w => { const q = w.split(' '); return q.length > 1 && !!type(q.at(-1)) || q.length > 2 && !!side(q.at(-1)) && !!type(q.at(-2)) || /^(us|i|interstate|state|[a-z]{2}|route|rt|rte|hwy|highway)( (hwy|highway|route|rte|rt))? \d{1,4}[a-z]?$/.test(w); };
    let trouble = null; const safe = p => p.catch(e => { trouble = e; return []; });
    for (const [w, tn, s] of ways) {
      const c = tn ? (await safe(townOf(tn, s, near).then(x => x ? [x] : [])))[0] : null; if (tn && !c) continue;
      let r = await safe(names(w, c ? '' : s)); if (r.length && !r.some(x => x.kind !== 'mark' && !x.gone)) r = r.concat((await safe(names(w, c ? '' : s, 1))).filter(x => x.lv === 3 && (x.kind === 'mark' ? c : x.pop > 7))); if (c) { const far = c.kind === 'county' ? 60 : 40; r = r.filter(x => (!s || x.st === s) && km(c.lat, c.lon, x.lat, x.lon) < far); }
      r = near1(r, c ? [c.lat, c.lon] : near); const towns = r.some(x => x.kind !== 'mark');
      if (!towns && looks(w)) { const at = c ? [c.lat, c.lon] : near, q = at ? await safe(roads(w.split(' '), at)) : []; if (q.length) return { list: [...q.map(x => ({ ...x, sub: c ? `${c.name}, ${c.st}` : 'Near where the map is now' })), ...r.map(label)].slice(0, 8), direct: q.length === 1 && !r.length }; }
      if (r.length || mine.length) { const all = r.map(label).filter(x => x.kind !== 'mark' || !mine.some(m => km(m.lat, m.lon, x.lat, x.lon) < 1)), big = all.filter(x => x.kind !== 'mark' && x.lv === 4 && !x.gone).slice(0, 4), list = [...big, ...mine, ...all.filter(x => !big.includes(x))].slice(0, 8); return { list, direct: list.length === 1 || r.length > 1 && r[0].kind === 'town' && r[0].pop > 15 && r[0].s - r[1].s >= 7 }; }
    }
    // no such name: names that start that way, have all those words, or are a letter off
    for (const [w, tn, s] of ways.length > 1 ? ways.slice(1, 2).concat(ways.slice(0, 1)) : ways) { const c = tn ? (await safe(townOf(tn, s, near).then(x => x ? [x] : [])))[0] : null, r = near1(await safe(names(w, s, true)), c ? [c.lat, c.lon] : near).slice(0, 8); if (r.length) return { list: r.map(label), direct: false, close: true }; }
    if (town || parts.length > 1) { const c = (await safe(townOf(town || head.join(' '), st, near).then(x => x ? [x] : [])))[0]; if (c) return { list: [label(c)], direct: true, note: `Couldn’t find that, so here’s ${c.name}.` }; }
    return { list: [], fail: !!trouble };
  };
  const label = r => ({ ...r, title: r.kind === 'county' ? `${r.name}, ${r.st}` : r.kind === 'town' ? `${r.name}, ${r.st}` : r.name, sub: r.kind === 'county' ? '' : (r.kind === 'town' ? [county(r) === r.name ? '' : county(r), r.gone ? 'no longer there' : ''] : [`${r.what ? r.what + ' in ' : ''}${county(r)}, ${r.st}`, r.gone ? 'no longer there' : '']).filter(Boolean).join(', ') });
  return { search, norm, roads, street };
})();
if (typeof module !== 'undefined') module.exports = Find;
