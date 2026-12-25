// Finds what someone typed. Towns, landmarks and ZIP codes come from lists that sit next to this page (public names from the USGS and the Census Bureau), so no search company sees them.
// Only house numbers and street names go out, to the Census Bureau, because nobody else gives those away.
const Find = (() => {
  const STATES = new Map('alabama AL|arizona AZ|arkansas AR|california CA|colorado CO|connecticut CT|delaware DE|district of columbia DC|florida FL|georgia GA|idaho ID|illinois IL|indiana IN|iowa IA|kansas KS|kentucky KY|louisiana LA|maine ME|maryland MD|massachusetts MA|michigan MI|minnesota MN|mississippi MS|missouri MO|montana MT|nebraska NE|nevada NV|new hampshire NH|new jersey NJ|new mexico NM|new york NY|north carolina NC|north dakota ND|ohio OH|oklahoma OK|oregon OR|pennsylvania PA|rhode island RI|south carolina SC|south dakota SD|tennessee TN|texas TX|utah UT|vermont VT|virginia VA|washington WA|west virginia WV|wisconsin WI|wyoming WY'.split('|').flatMap(x => { const a = x.slice(-2); return [[x.slice(0, -3), a], [a.toLowerCase(), a]]; }));
  const KINDS = { c: 'Church', s: 'School', g: 'Cemetery', l: 'Lake', m: 'Mountain', p: 'Park', d: 'Dam', n: 'Mine', a: 'Airport', i: 'Island', h: 'Hospital', b: 'Bay', w: 'Gap', q: 'Swamp', r: 'Bridge', f: 'Waterfall', e: 'Beach', o: 'Forest', u: 'Harbor', t: 'Trail', v: 'Tunnel' };
  const SAME = { saint: 'st', mount: 'mt', fort: 'ft', mountain: 'mtn', junior: 'jr', senior: 'sr', and: '' }; // must match build_names.py
  const plain = s => s.normalize('NFKD').replace(/[’'`.]/g, '').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const norm = s => plain(s).split(' ').map(w => SAME[w] ?? w).filter(Boolean).join(' '), key = s => norm(s).replace(/ /g, '');
  const km = (a, b, c, d) => Math.hypot(a - c, (b - d) * Math.cos(a * Math.PI / 180)) * 111.2;

  // short names people type that the government lists don't have, or have under a longer name. With numbers: places missing from the lists altogether
  const ALSO = new Map(('atl>hartsfield jackson atlanta international airport GA|avl>asheville regional airport NC|bwi>baltimore washington international airport thurgood marshall MD|clt>charlotte douglas international airport NC|fll>fort lauderdale hollywood international airport FL|gso>piedmont triad international airport NC|ilm>wilmington international airport NC|jfk>john f kennedy international airport NY|lax>los angeles international airport CA|mco>orlando international airport FL|mia>miami international airport FL|orf>norfolk international airport VA|pbi>palm beach international airport FL|rdu>raleigh durham international airport NC|ric>richmond international airport VA|rsw>southwest florida international airport FL|sjc>norman y mineta san jose international airport CA|smf>sacramento international airport CA|sna>john wayne orange county airport CA|tpa>tampa international airport FL'
    + '|unc>university of north carolina NC|unc chapel hill>university of north carolina NC|nccu>north carolina central university NC|app state>appalachian state university NC|duke>duke university NC|peace college>william peace university NC|ucla>university of california los angeles CA|usc>university of southern california CA|ucsd>university of california san diego CA|ucsb>university of california santa barbara CA|uva>university of virginia VA|vcu>virginia commonwealth university VA|virginia tech>virginia polytechnic institute and state university VA|jmu>james madison university VA|odu>old dominion university VA|gmu>george mason university fairfax campus VA|george mason university>george mason university fairfax campus VA|gwu>george washington university foggy bottom campus DC|george washington university>george washington university foggy bottom campus DC|fsu>florida state university FL|ucf>university of central florida FL|usf>university of south florida FL'
    + '|nyc>new york NY|la>los angeles CA|sf>san francisco CA|dc>washington DC|vegas>las vegas NV|philly>philadelphia PA|venice beach>venice CA|jordan lake>b everett jordan lake NC|umstead>william b umstead state park NC|umstead park>william b umstead state park NC|umstead state park>william b umstead state park NC'
    + '|nc state>NC State University,Wake,35.786,-78.663,s NC|ncsu>NC State University,Wake,35.786,-78.663,s NC|nc state university>NC State University,Wake,35.786,-78.663,s NC|north carolina state university>NC State University,Wake,35.786,-78.663,s NC|epcot>Epcot,Orange,28.375,-81.549, FL|universal studios orlando>Universal Studios Florida,Orange,28.475,-81.463, FL|universal studios florida>Universal Studios Florida,Orange,28.475,-81.463, FL|santa monica pier>Santa Monica Pier,Los Angeles,34.009,-118.498, CA|hollywood sign>Hollywood Sign,Los Angeles,34.134,-118.321, CA').split('|').map(x => { const [k, v] = x.split('>'); return [k, [v.slice(0, -3), v.slice(-2)]]; }));
  const also = w => ALSO.get(w) || (/^uc [a-z]/.test(w) ? [w.replace('uc', 'university of california'), 'CA'] : null);
  const KNOWN = { hollywoodCA: 16, veniceCA: 15, georgetownDC: 15 }; // parts of big cities that everybody knows, which the lists hold without a head count

  // --- the lists ------------------------------------------------------------------------------------------------------------
  let by = Infinity; const left = most => Math.max(500, Math.min(most, by - Date.now() - 400)); // by: when the running search has to be over
  const get = p => { const a = new AbortController(), t = setTimeout(() => a.abort(), 30000); return fetch('names/' + p, { signal: a.signal }).finally(() => clearTimeout(t)); };
  const texts = new Map(), text = p => { if (!texts.has(p)) texts.set(p, get(p).then(r => { if (r.status === 404) return ''; if (!r.ok) throw Error('names ' + r.status); return r.text(); }).catch(e => { texts.delete(p); throw e; })); return texts.get(p); };
  const marks = async k => { const K = JSON.parse(await text('m/keys.json') || '[]'), up = K.filter(q => k.startsWith(q)), dn = up.length ? up : K.filter(q => q.startsWith(k)); return dn.length > 4 ? [] : Promise.all(dn.map(q => text(`m/${q}.txt`))); };
  const rows = (t, test, town) => { const out = []; for (const line of t.split('\n')) { const i = line.indexOf('|'), lv = i > 0 ? test(line.slice(0, i)) : 0; if (lv) for (const x of line.slice(i + 1).split(';')) { const [st, co, la, lo, k] = x.split(','), gone = k.endsWith('x'); out.push({ name: line.slice(0, i), st, co, lat: +la, lon: +lo, kind: town ? (k === 'c' ? 'county' : 'town') : 'mark', what: town ? '' : KINDS[k[0]] || '', pop: town ? (k === 'c' ? 13 : +k || 0) : 3, gone, lv }); } } return out; };
  // two words that differ by a slip of the finger
  const off = (a, b) => { const n = a.length, m = b.length; if (Math.abs(n - m) > 2) return 9; let p2 = null, p = Array.from({ length: m + 1 }, (_, i) => i); for (let i = 1; i <= n; i++) { const c = [i]; for (let j = 1; j <= m; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (p2 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); } p2 = p; p = c; } return p[m]; };
  const names = async (what, st, loose) => {
    const w = norm(what), k = w.replace(/ /g, ''), T = w.split(' '), A = also(w); if (k.length < (loose ? 3 : 2)) return [];
    if (A && (!st || st === A[1])) { const [n, co, la, lo, c] = A[0].split(','), r = lo ? [{ name: n, st: A[1], co, lat: +la, lon: +lo, kind: 'mark', what: KINDS[c] || '', pop: 3, gone: false, lv: 4 }] : await names(A[0], A[1]); if (r.length) return r; }
    const test = !loose ? n => key(n) === k ? 4 : 0 : n => { const q = norm(n), j = q.replace(/ /g, ''); if (j.startsWith(k)) return 3; const W = q.split(' '); return T.length > 1 && T.every(t => W.includes(t)) ? 2 : loose === 1 ? 0 : k.length > 4 && off(j, k) <= (k.length > 8 ? 2 : 1) ? 1 : 0; };
    const [a, ...b] = await Promise.all([text(k.slice(0, 2) + '.txt'), marks(k)]).then(([a, b]) => [a, ...b]);
    return [...rows(a, test, true), ...b.flatMap(t => rows(t, test, false))]      .filter(r => !st || r.st === st).map(r => ({ ...r, pop: r.kind === 'town' && r.pop < 9 && KNOWN[key(r.name) + r.st] || r.pop, more: Math.max(0, norm(r.name).split(' ').length - T.length) - (r.what && T.includes(r.what.toLowerCase()) ? /International/.test(r.name) ? 9 : 6 : 0) }));
  };
  const LV = [0, 14, 20, 28, 40]; // a letter off, all the words, starts that way, exact
  const near1 = (list, near) => { const s = r => r.pop + LV[r.lv] - (r.gone ? 12 : 0) - Math.min(6, r.more || 0) + (near ? Math.max(0, 12 - 2.2 * Math.log2(1 + km(near[0], near[1], r.lat, r.lon) / 20)) : 0); return list.map(r => ({ ...r, s: s(r) })).sort((p, q) => q.s - p.s).filter((r, i, a) => !a.slice(0, i).some(q => key(q.name) === key(r.name) && km(q.lat, q.lon, r.lat, r.lon) < 2)); };
  const townOf = async (words, st, near) => near1((await names(words, st)).filter(r => r.kind !== 'mark'), near)[0];
  const townLike = async (words, st, near) => await townOf(words, st, near) || near1((await names(words, st, true)).filter(r => r.kind === 'town' && !r.gone && r.pop > 7 && r.lv !== 2), near)[0]; // or a letter off
  const zipAt = async z => { const l = (await text(`z/${z.slice(0, 2)}.txt`)).split('\n').find(l => l.startsWith(z)); if (!l) return null; const [n, a, o] = l.split('|'); return { name: n, st: '', lat: +a, lon: +o, kind: 'zip', pop: 14 }; };
  const reach = c => c.kind === 'county' ? 60 : Math.max(8, .023 * 2 ** (c.pop / 2)); // about how far a town of that size goes, in km
  const state = t => { for (const n of [3, 2, 1]) { const w = t.slice(-n).join(' '); if (t.length >= n && STATES.has(w)) return [t.slice(0, -n), STATES.get(w)]; } return [t, '']; };
  const county = r => /\(city\)/.test(r.co) ? r.co.replace(/ *\(city\)/, '') : r.st === 'DC' ? 'Washington' : !r.co ? '' : r.co + (r.st === 'LA' ? ' Parish' : ' County');

  // --- streets and house numbers ----------------------------------------------------------------------------------------------
  const TYPES = { street: 'st', road: 'rd', avenue: 'ave', av: 'ave', boulevard: 'blvd', drive: 'dr', lane: 'ln', court: 'ct', circle: 'cir', place: 'pl', parkway: 'pkwy', highway: 'hwy', terrace: 'ter', trail: 'trl', square: 'sq', crossing: 'xing', expressway: 'expy', freeway: 'fwy', turnpike: 'tpke', plaza: 'plz', alley: 'aly', way: 'way', pike: 'pike', loop: 'loop', run: 'run', row: 'row', path: 'path', cove: 'cv', point: 'pt', ridge: 'rdg' }, SHORT = new Set(Object.values(TYPES));
  const DIRS = { north: 'n', south: 's', east: 'e', west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw' }, SIDES = new Set(Object.values(DIRS));
  const type = w => TYPES[w] || (SHORT.has(w) ? w : ''), side = w => DIRS[w] || (SIDES.has(w) ? w : '');
  // where the street name ends in "w hargett street raleigh": after the last street word (and the "nw" behind it)
  const street = t => { let e = -1; t.forEach((w, i) => { if (i && type(w) && !(i + 1 < t.length && type(t[i + 1]))) e = e < 0 ? i : e; }); if (e < 0) return null; if (side(t[e + 1] || '') && (t[e + 1].length < 3 || !t[e + 2])) e++; return [t.slice(0, e + 1), t.slice(e + 1)]; };
  // on a weak signal the first try can get lost: after an error, or 3 seconds without an answer, it asks once more. Both tries are over after `most` milliseconds
  const twice = (go, most) => new Promise((ok, no) => { const end = Date.now() + most; let tries = 2, open = 0; const send = e => { const ms = end - Date.now(); if (!tries || ms < 900) { if (!open) no(e || Error('slow')); return; } tries--; open++; go(ms).then(d => { tries = 0; ok(d); }, e => { open--; send(e); }); }; send(); setTimeout(send, 3000); });
  const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/';
  const query = (...q) => twice(ms => query1(ms, ...q), left(7000)), query1 = async (ms, layer, where, at, r) => { const c = at.map(v => Math.round(v * 10) / 10); /* so the box never says exactly where someone is */ const u = `${TIGER}${layer}/query?${new URLSearchParams({ where, geometry: [c[1] - r * 1.2, c[0] - r, c[1] + r * 1.2, c[0] + r].map(v => v.toFixed(2)).join(), geometryType: 'esriGeometryEnvelope', inSR: 4326, outSR: 4326, outFields: 'NAME', returnGeometry: true, geometryPrecision: 5, maxAllowableOffset: .0005, resultRecordCount: 160, f: 'json' })}`, a = new AbortController(), t = setTimeout(() => a.abort(), ms); try { const d = await (await fetch(u, { signal: a.signal })).json(); if (d.error) throw Error('roads'); return d.features || []; } finally { clearTimeout(t); } };
  const roads = async (t, c, r = .2) => {
    const hw = t.join(' ').match(/^(?:(us|i|interstate|[a-z]{2}|state|county)? ?)(?:hwy|highway|route|rte|rt|road|rd)? ?(\d{1,4}[a-z]?|a1a)$/); let where, layers, ok = () => true;
    if (hw) { const p = hw[1] || ''; where = `UPPER(BASENAME)='${hw[2].toUpperCase()}'`; layers = [6, 2]; ok = n => p === 'us' ? /^US/.test(n) : p[0] === 'i' && p !== 'ia' && p !== 'il' && p !== 'in' && p !== 'id' ? /^I-/.test(n) : p ? !/^(US|I-)/.test(n) : true; }
    else { let b = t.slice(), d = '', y = '', e = ''; if (b.length > 1 && side(b[0]) && !(b.length === 2 && type(b[1]))) d = side(b.shift()); if (b.length > 1 && side(b.at(-1))) e = side(b.pop()); if (b.length > 1 && type(b.at(-1))) y = type(b.pop()); const v = new Set([b.join(' ')]); b.forEach((w, i) => Object.entries({ saint: 'st', mount: 'mt', fort: 'ft', doctor: 'dr' }).forEach(([l, s]) => { if (w === l || w === s) [l, s].forEach(z => v.add([...b.slice(0, i), z, ...b.slice(i + 1)].join(' '))); }));
      where = `UPPER(BASENAME) IN (${[...v].map(x => `'${x.toUpperCase()}'`).join()})`; layers = [8, 6]; ok = n => { const w = plain(n).split(' '); return (!y || w.includes(y)) && (!d || w[0] === d) && (!e || w.at(-1) === e); }; }
    const all = (await Promise.all(layers.map(l => query(l, where, c, r)))).flat(), by = new Map(); let L = all.filter(f => ok(f.attributes.NAME) && !/ Rmp$/.test(f.attributes.NAME)); if (!L.length && !hw) L = all.filter(f => !/ Rmp$/.test(f.attributes.NAME));
    for (const f of L) for (const p of f.geometry?.paths || []) for (const [x, z] of p) { const m = km(c[0], c[1], z, x), n = f.attributes.NAME, o = by.get(n); if (!o || m < o.m) by.set(n, { name: n.replace(/^I- /, 'I-'), lat: z, lon: x, m, kind: 'road', what: 'Street' }); }
    return [...by.values()].sort((p, q) => p.m - q.m).slice(0, 5);
  };
  const tidy = a => a.toLowerCase().replace(/(^|[\s,])([a-z])/g, (_, b, c) => b + c.toUpperCase()).replace(/, ([A-Z][a-z]), /, (_, s) => `, ${s.toUpperCase()} `).replace(/\b(Ne|Nw|Se|Sw|Us)\b(?= Hwy|,)/g, x => x.toUpperCase());
  const inside = r => r.lat > 24 && r.lat < 49.6 && r.lon > -125 && r.lon < -66.5;

  // --- one search: { list, note, direct } --------------------------------------------------------------------------------------
  // It is over after 10 seconds, with whatever was found by then: 6.5 for the address, the rest for the street and the town behind it.
  const search = (raw, o) => { by = Date.now() + 10000; return Promise.race([look(raw, o), new Promise((_, no) => setTimeout(no, 10000, Error('slow')))]); };
  // near = a spot to prefer, never sent anywhere; ask = the Census Bureau's address lookup; cards = the page's own places
  const look = async (raw, { near, ask, cards = [] }) => {
    const ll = raw.match(/^\s*(-?\d{2}(?:\.\d+)?)[\s,]+(-\d{2,3}(?:\.\d+)?)\s*$/); if (ll) return { list: [{ name: raw.trim(), lat: +ll[1], lon: +ll[2], kind: 'spot' }], direct: true };
    const zip = raw.trim().match(/^(\d{5})(?:-\d{4})?$/); if (zip) { const z = await zipAt(zip[1]); return z ? { list: [z], direct: true } : { list: [] }; }
    const parts = raw.split(',').map(plain).filter(Boolean); if (!parts.length) return { list: [] };
    let [t, st] = parts.length > 1 ? state(parts.slice(1).join(' ').replace(/ ?\b\d{5}( \d{4})?$/, '').split(' ').filter(Boolean)) : [[], '']; const head = parts[0].replace(/(\D) \d{5}$/, '$1').split(' '), town = t.join(' ');

    // a house number: ask the Census Bureau, then settle for the street, then the town
    if (/^\d+[a-z]?$/.test(head[0]) && head.length > 1) {
      const zip5 = (raw.match(/\b(\d{5})(-\d{4})?\s*$/) || [])[1] || ''; let rest = head.slice(1), place = town; if (!town) { let s2; [rest, s2] = state(rest.join(' ').replace(/ ?\b\d{5}$/, '').split(' ')); st ||= s2; } const cut = street(rest); if (cut) { rest = cut[0]; if (!place) place = cut[1].join(' '); }
      const asked = (q, most) => twice(ms => ask(`locations/onelineaddress?benchmark=Public_AR_Current&address=${encodeURIComponent(q)}`, ms), left(most)).then(d => (d.result?.addressMatches || []).slice(0, 5)), first = asked(raw, 6500).then(l => [l, false], () => [[], true]);
      const c = await (place ? townLike(place, st, near) : zip5 ? zipAt(zip5) : Promise.resolve(null)).catch(() => null), whole = ` ${norm(raw)} `;
      // the Census Bureau guesses: "200 N Spring St" alone gives a Northspring Dr in Georgia. Only an answer in the town, state and direction that were typed is taken at its word
      const two = rest.length === 2 && type(rest[1]), typed = [two ? '' : side(rest[0]), rest.length > 1 ? side(rest.at(-1)) : ''].filter(Boolean), base = rest.filter((w, i) => !(i ? type(w) && i > rest.length - 3 || i === rest.length - 1 && side(w) : side(w) && !two)).join('');
      const right = m => { const a = m.addressComponents || {}, y = m.coordinates.y, x = m.coordinates.x, city = norm(a.city || ''), got = [a.preDirection, a.suffixDirection].filter(Boolean).map(v => v.toLowerCase()), n = key(a.streetName || ''), b = norm(base).replace(/ /g, ''), num = b.match(/\d+/);
        return (city && whole.includes(` ${city} `) || !!zip5 && a.zip === zip5 || !!c && km(c.lat, c.lon, y, x) < Math.max(25, reach(c))) && (!st || a.state === st) && (!typed.length || !got.length || typed.some(d => got.includes(d))) && (num ? n.includes(num[0]) : !n || b.startsWith(n) || n.startsWith(b) || off(b, n) < 3); };
      let [list, fail] = await first; if (!list.length && !fail && c && c.kind === 'town' && key(c.name) !== key(place)) list = await asked(`${head[0]} ${rest.join(' ')}, ${c.name}, ${c.st}`, 4000).catch(() => []); // the town with its spelling put right
      list = list.map(m => ({ name: tidy(m.matchedAddress), lat: m.coordinates.y, lon: m.coordinates.x, kind: 'address', ok: right(m) })).filter(inside);
      const good = list.filter(m => m.ok); if (good.length) return { list: good, direct: good.length === 1 };
      const at = c ? [c.lat, c.lon] : place ? null : near, r = (at ? await roads(rest, at).catch(() => []) : []).map(x => ({ ...x, sub: !c ? 'Near where the map is now' : c.kind === 'zip' ? `Near ${c.name}` : `${c.name}, ${c.st}` }));
      if (!c || c.kind === 'zip' && list.length) { const all = [...r, ...list].slice(0, 8); return all.length ? { list: all, direct: false, note: c ? 'Is it one of these?' : place ? 'Couldn’t find that town. Is it one of these?' : 'Add the town to get the right house.' } : { list: [], fail }; }
      if (r.length) return { list: r, direct: r.length === 1, note: fail ? 'The address search isn’t answering, so here’s the street.' : 'That house number isn’t on the Census list, so here’s the street.' };
      return { list: [c.kind === 'zip' ? c : label(c)], direct: true, note: `${fail ? 'The address search isn’t answering' : 'Couldn’t find that address'}, so here’s ${c.kind === 'zip' ? 'the ZIP code' : 'the town'}.` };
    }

    if (/^(my )?(home|house|place|location|address|street)$|^(here|me|where am i)$/.test(plain(raw))) return { list: [] };
    // a whole state
    const words = plain(raw).split(' '), [bare, only] = state(words), home = p => state(plain(p.s).split(' '))[1], item = p => ({ card: p, name: p.t, sub: p.h, lat: p.la, lon: p.lo, kind: 'card' });
    if (only && !bare.length && !also(norm(raw)) && !/^(washington|new york)$/.test(words.join(' '))) { const l = cards.filter(p => home(p) === only).slice(0, 8).map(item); return { list: l, direct: false, note: l.length ? 'That’s the whole state. Type a town or an address, or pick one of these.' : 'That’s the whole state. Type a town or an address.' }; }

    // everything else, read in the likeliest ways: "pullen park", "raleigh nc", "pullen park raleigh nc"
    const ways = [], add = (w, tn, s) => { if (w.length) ways.push([w.join(' '), tn, s]); if (w.length > 1 && w[0] === 'the') ways.push([w.slice(1).join(' '), tn, s]); };
    if (parts.length > 1) add(head, town, st); else { add(head, '', ''); const [h, s] = state(head); if (s) add(h, '', s); st = s; for (let i = h.length - 1; i > 0 && i >= h.length - 3; i--) add(h.slice(0, i), h.slice(i).join(' '), s); for (let i = 1; i < h.length && i < 4; i++) ways.push([h.slice(i).join(' '), h.slice(0, i).join(' '), s, 1]); }
    // the page's own places: every word has to be in the name, or in its town, and the state has to fit
    const flat = norm(bare.join(' ')).split(' ').filter(w => !/^(the|of|at|in|on|a)$/.test(w)), mine = cards.filter(p => { const w = norm(`${p.t} ${p.q || ''}`).split(' '), a = norm(p.a || '').split(' '); return flat.length && flat.join('').length > 2 && (!only || home(p) === only) && flat.every(x => w.includes(x) || a.includes(x)) && flat.some(x => w.includes(x)); }).map(item);
    const looks = w => { const q = w.split(' '); return q.length > 1 && !!type(q.at(-1)) || q.length > 2 && !!side(q.at(-1)) && !!type(q.at(-2)) || /^(us|i|interstate|state|[a-z]{2}|route|rt|rte|hwy|highway)( (hwy|highway|route|rte|rt|road|rd))? (\d{1,4}[a-z]?|a1a)$/.test(w) || w === 'a1a'; };
    let trouble = null; const safe = p => p.catch(e => { trouble = e; return []; });
    const seen = new Map(), townFor = (tn, s, first) => { const k = `${tn}|${s}`; if (!seen.has(k)) seen.set(k, safe((parts.length > 1 ? townLike : townOf)(tn, s, near).then(x => x ? [x] : [])).then(r => r[0] || null)); return seen.get(k).then(c => c && first && c.pop < 8 ? null : c); };
    const from = (r, c, s) => r.filter(x => (!s || x.st === s) && km(c.lat, c.lon, x.lat, x.lon) < Math.max(c.kind === 'county' ? 60 : 40, reach(c))).map(x => { const d = km(c.lat, c.lon, x.lat, x.lon); return d > reach(c) ? { ...x, away: d, town: c.name } : x; });
    const clear = r => r[0]?.kind === 'town' && r[0].pop > 15 && (r.length === 1 || r[0].s - r[1].s >= 7); // a big town that nothing else comes near
    for (const [w, tn, s, first] of ways) {
      const c = tn ? await townFor(tn, s, first) : null; if (tn && !c) continue;
      let r = await safe(names(w, c ? '' : s)); if (r.length && !r.some(x => x.kind !== 'mark' && !x.gone)) r = r.concat((await safe(names(w, c ? '' : s, 1))).filter(x => x.lv === 3 && (x.kind === 'mark' ? c : x.pop > 7))); if (c) r = from(r, c, s);
      r = near1(r, c ? [c.lat, c.lon] : near); const towns = r.some(x => x.kind !== 'mark');
      if (!towns && looks(w)) { const at = c ? [c.lat, c.lon] : near, q = at ? await safe(roads(w.split(' '), at)) : []; if (q.length) { const list = [...mine, ...q.map(x => ({ ...x, sub: c ? `${c.name}, ${c.st}` : 'Near where the map is now' })), ...r.map(label)].slice(0, 8); return { list, direct: list.length === 1 }; } }
      if (r.length || mine.length && (s || !only)) { const all = r.map(label).filter(x => x.kind !== 'mark' || !mine.some(m => km(m.lat, m.lon, x.lat, x.lon) < 1)), big = all.filter(x => x.kind !== 'mark' && x.lv === 4 && !x.gone).slice(0, 4), every = [...big, ...mine, ...all.filter(x => !big.includes(x))], list = every.slice(0, 8), far = c && list.every(x => x.away);
        // one of the page's own places by its full name, and no other town called that far away: that's the one
        const own = mine.filter(m => norm(m.name) === norm(bare.join(' '))); if (own.length === 1 && list.every(x => x.kind === 'mark' || km(own[0].lat, own[0].lon, x.lat, x.lon) < 30)) return { list: own, direct: true };
        const direct = list.length === 1 && !far || clear(r);
        return { list, direct, note: direct ? '' : far ? `Couldn’t find that in ${c.name}. The closest:` : every.length > 8 ? `More than ${list.length} places have that name. Add the ${s ? 'town' : 'state'} to narrow it down.` : '' }; }
    }
    if (mine.length) return { list: mine.slice(0, 8), direct: mine.length === 1 };
    // no such name. Something like it, meaning it starts that way, has all those words, or is a letter off. Then something like the first part near the town that was typed
    const solid = (c, s) => c && (parts.length > 1 || s || c.pop > 7);
    for (const [w, tn, s] of ways) { if (tn) continue; const r = near1(await safe(names(w, s, true)), near).slice(0, 8); if (r.length) return { list: r.map(label), direct: false, close: true }; }
    for (const [w, tn, s, first] of ways) { if (!tn || key(w).length < 4) continue; const c = await townFor(tn, s, first); if (!solid(c, s)) continue; const r = near1(from(await safe(names(w, s || c.st, true)), c, s), [c.lat, c.lon]).slice(0, 7); if (r.length) return { list: [...r, c].map(label), direct: false, close: true }; }
    // then the town by itself, then whatever the first words are
    for (const [, tn, s, first] of [...ways].reverse()) { const c = tn ? await townFor(tn, s, first) : null; if (solid(c, s) && !first) return { list: [label(c)], direct: true, note: `${trouble ? 'The street search isn’t answering' : 'Couldn’t find that'}, so here’s ${c.name}.` }; }
    for (const [w, tn, s, first] of ways) { if (!tn || first || key(w).length < 4) continue; const r = near1(await safe(names(w, s)), near).slice(0, 8); if (r.length) return clear(r) ? { list: [label(r[0])], direct: true, note: `Couldn’t find all of that, so here’s ${r[0].name}.` } : { list: r.map(label), direct: false, close: true, note: 'Couldn’t find all of that. Is it near one of these?' }; }
    return { list: [], fail: !!trouble };
  };
  const label = r => ({ ...r, title: r.kind === 'county' ? `${r.name}, ${r.st}` : r.kind === 'town' ? `${r.name}, ${r.st}` : r.name, sub: r.kind === 'county' ? '' : (r.kind === 'town' ? [county(r) === r.name ? '' : county(r), r.gone ? 'no longer there' : ''] : [`${r.what ? r.what + ' in ' : ''}${county(r)}, ${r.st}`, r.gone ? 'no longer there' : '', r.away ? `${Math.round(r.away * .621)} miles from ${r.town}` : '']).filter(Boolean).join(', ') });
  return { search, norm, roads, street };
})();
if (typeof module !== 'undefined') module.exports = Find;
