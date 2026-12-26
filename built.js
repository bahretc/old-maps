// When was this built? The year a building went up, from the office that keeps the list. Nothing is asked until the button is pressed.
// Then only the year is asked for: never an owner, a price or anything else.
// built/where.json: the places where an office answers, as steps of a thousandth of a degree from point to point
(window.EXTRAS ||= []).push(kit => {
  const { $, map, el, file, inside, within, card, shut, fit, every, go, hear } = kit, b = $('#built'), arc = (n, id, s) => `https://services${n}.arcgis.com/${id}/arcgis/rest/services/${s}`;
  // u: lots or buildings. f: the fields that hold a year. k, t, m: the year sits in a second list, found by the lot's number. sure: its round years are real ones, not guesses
  const RVA = [1, 'k3vhq11XkBNeeOfM'], CVL = 'https://gisweb.charlottesville.org/arcgis/rest/services/', DCP = 'https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Property_and_Land_WebMercator/MapServer/';
  const FROM = {
    dc: { w: 'the city’s history of DC buildings', u: 'https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Historic_WebMercator/MapServer/10', f: ['DATE_'], sure: 1 },
    dctax: { w: 'DC tax records', u: DCP + 40, k: 'SSL', t: [23, 24, 25].map(n => DCP + n), m: 'SSL', f: ['AYB'] },
    nyc: { w: 'New York City’s tax lot records', u: arc(5, 'GfwWNkhOj9bNBqoJ', 'MAPPLUTO/FeatureServer/0'), f: ['YearBuilt'] },
    nys: { w: 'New York State’s tax parcel records', u: arc(6, 'EbVsqZ18sv1kVJ3k', 'NYS_Tax_Parcels_Public/FeatureServer/1'), f: ['YR_BLT'] },
    fl: { w: 'Florida’s property tax records', u: arc(9, 'Gh9awoU677aKree0', 'Florida_Statewide_Cadastral/FeatureServer/0'), f: ['ACT_YR_BLT'] },
    la: { w: 'the Los Angeles County Assessor', u: 'https://public.gis.lacounty.gov/public/rest/services/LACounty_Cache/LACounty_Parcel/MapServer/0', f: ['YearBuilt1', 'YearBuilt2', 'YearBuilt3', 'YearBuilt4', 'YearBuilt5'], sure: 1 },
    sf: { w: 'the San Francisco Assessor', sf: 1, f: ['year_property_built'] },
    nc: { w: 'North Carolina’s parcel records', u: 'https://services.nconemap.gov/secure/rest/services/NC1Map_Parcels/MapServer/1', f: ['structyear'] },
    meck: { w: 'Mecklenburg County tax records', u: 'https://meckgis.mecklenburgcountync.gov/server/rest/services/TaxParcel_camadata/FeatureServer/0', f: ['yearbuilt'] },
    chatham: { w: 'Chatham County tax records', u: 'https://gisservices.chathamcountync.gov/opendataagol/rest/services/Cadastral/Chatham_PropertyImprovements/MapServer/0', f: ['year_built'] },
    davidson: { w: 'Davidson County building records', u: 'https://webgis.co.davidson.nc.us/arcgis/rest/services/DC_PropInfo/DC_PropertyInfo/MapServer/43', f: ['YEAR_BUILT'] },
    rowan: { w: 'Rowan County tax records', u: 'https://gis.rowancountync.gov/arcgis/rest/services/Public/AA502Data/MapServer/0', f: ['YRBLT'] },
    henrico: { w: 'Henrico County tax records', u: 'https://portal.henrico.gov/mapping/rest/services/Layers/Tax_Parcels_and_CAMA_Data_External/FeatureServer/0', f: ['YEAR_BUILT'] },
    chesterfield: { w: 'Chesterfield County tax records', u: arc(3, 'TsynfzBSE6sXfoLq', 'Cadastral/FeatureServer/3'), f: ['Year_Built'] },
    lynchburg: { w: 'Lynchburg tax records', u: 'https://mapviewer.lynchburgva.gov/ArcGIS/rest/services/OpenData/ODPDynamic/MapServer/41', f: ['YrBuilt'] },
    powhatan: { w: 'Powhatan County tax records', u: arc(5, 'nip9boeHfv9Av5yj', 'Tax_Parcels_Vision/FeatureServer/0'), f: ['YearBuilt'] },
    meckva: { w: 'Mecklenburg County tax records', u: arc('', 'O8ZpeBC0xLM5nL34', 'GIS_TaxParcel_MECK/FeatureServer/0'), f: ['YearBuilt'] },
    spotsylvania: { w: 'Spotsylvania County tax records', u: 'https://gis.spotsylvania.va.us/arcgis/rest/services/Spotsylvania_Public_Prod/MapServer/8', f: ['YEARBUILT'] },
    newport: { w: 'Newport News tax records', u: 'https://maps.nnva.gov/gis/rest/services/Operational/Parcel/MapServer/0', f: ['RESYRBLT'] },
    alexandria: { w: 'Alexandria’s building records', u: 'https://maps.alexandriava.gov/arcgis/rest/services/alxBasemapForCacheWm/MapServer/9', f: ['YEARBLT'] },
    fairfax: { w: 'Fairfax County tax records', u: arc(1, 'ioennV6PpG5Xodq0', 'Parcels/FeatureServer/0'), k: 'PIN', t: [arc(1, 'ioennV6PpG5Xodq0', 'Tax_Administration_Real_Estate_Dwelling_Data/FeatureServer/0')], m: 'PARID', f: ['YRBLT'] },
    richmond: { w: 'Richmond tax records', u: arc(...RVA, 'Parcels/FeatureServer/0'), k: 'PIN', t: [arc(...RVA, 'AssessorProVaGPINlImpDataPublish/FeatureServer/0')], m: 'parcel_id', pad: 1, f: ['year_built'] },
    cville: { w: 'Charlottesville tax records', u: CVL + 'OpenData_1/MapServer/72', k: 'ParcelNumber', t: [17, 19].map(n => CVL + 'OpenData_2/MapServer/' + n), m: 'ParcelNumber', f: ['YearBuilt'] },
  }, MORE = { dc: ['dc', 'dctax'] };
  let W = null, mine = false, job = 0, asked = '';
  const outline = a => { const p = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) p.push([(x += a[i]) / 1e3, (y += a[i + 1]) / 1e3]); return p; };
  const area = p => { for (const k in W) if (W[k].some(r => inside(r, p.lo, p.la))) return k; return ''; };
  const look = async () => {
    const p = kit.pin(); if (p && !W) try { const d = await file('built/where.json'); for (const k in d) d[k] = d[k].map(outline); W = d; } catch { return; }
    const q = kit.pin(), at = q ? `${q.la},${q.lo}` : ''; if (mine && at !== asked) shut(); // far out, a tap is too rough to say which house was meant
    const on = !!q && !!W && (q.held || map.getZoom() >= 14.5) && !!area(q), was = !b.hidden; if (on === was) return; b.hidden = !on; fit(); if (on) hear('When was this built? There is a button for this spot.');
  };
  const NOW = new Date().getFullYear(), url = (u, o) => `${u}/query?${new URLSearchParams({ f: 'json', returnGeometry: false, ...o })}`;
  const read = async u => { for (let i = 1; ; i++) try { const d = await within(9000 * i, signal => fetch(u, { signal }).then(r => r.json())); if (d.error) throw Error(d.error.message); return d; } catch (x) { if (i > 1) throw x; await new Promise(k => setTimeout(k, 900)); } };
  const rows = d => (d.features || []).map(f => f.attributes), nums = (L, F) => L.flatMap(r => F.map(f => { const v = r[f]; return v === null || v === undefined || v === '' ? 0 : Math.abs(+v) > 3000 ? new Date(+v).getUTCFullYear() : Math.round(+v); })).filter(y => y > 1600 && y <= NOW + 1);
  const from = async (s, p) => {
    if (s.sf) { const r = 'https://data.sf.gov/resource/wv5m-vpq2.json?', d = await read(r + new URLSearchParams({ $select: 'year_property_built,closed_roll_year,the_geom', $where: `within_circle(the_geom,${p.la.toFixed(6)},${p.lo.toFixed(6)},22)`, $order: 'closed_roll_year DESC', $limit: 400 })), way = q => q.the_geom ? map.distance([p.la, p.lo], [...q.the_geom.coordinates].reverse()) : 1e9; if (!Array.isArray(d) || !d.length) return []; const near = d.reduce((a, q) => way(q) < way(a) - .5 ? q : a); return nums([near], s.f); }
    const spot = { geometry: `${p.lo.toFixed(6)},${p.la.toFixed(6)}`, geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects' }, a = rows(await read(url(s.u, { ...spot, outFields: s.k || s.f.join() }))); if (!s.k) return nums(a, s.f);
    const id = [...new Set(a.map(r => String(r[s.k] ?? '').trimEnd().replace(/'/g, '')))].filter(Boolean).slice(0, 4); if (!id.length) return [];
    return (await Promise.all(s.t.map(t => read(url(t, { where: id.map(v => s.pad ? `${s.m} LIKE '${v}%'` : `${s.m}='${v}'`).join(' OR '), outFields: s.f.join() }))))).flatMap(d => nums(rows(d), s.f));
  };
  const button = (text, fn) => { const x = el('button', text); x.type = 'button'; x.onclick = fn; return x; }, line = (text, cls) => { const x = el('p', text); if (cls) x.className = cls; return x; }, row = (...B) => { const r = el('div', ''); r.className = 'row'; r.append(...B); return r; };
  const show = (h, p, extra) => { card(h, p, false, extra, () => { mine = false; job++; }); mine = true; seen(); };
  // the pin stays in the part of the map that the card leaves free
  const seen = () => { const p = kit.pin(); if (!p) return; const m = $('#map').getBoundingClientRect(), l = $('.left').getBoundingClientRect(), end = Math.min(l.height ? l.top : 1e4, $('#card').getBoundingClientRect().top) - m.top, y = map.latLngToContainerPoint([p.la, p.lo]).y, top = 110; if (y > end - 8 || y < top) map.panBy([0, Math.round(y - Math.max(top, end - (end - 60) * .35))], { animate: !kit.CALM }); };
  // years that end in 0 or 5 turn up far too often in these lists: somebody guessed
  const guess = (y, s) => !s.sure && (y % 10 === 0 && y < 1970 || y % 5 === 0 && y < 1940);
  // the last picture without the building and the first one with it
  const pair = (L, lo, hi) => { const ok = L.filter(s => s.kind !== 'today' && !s.bare && (s.kind === 'map' ? s.cls < 3 : !s.wide && !(s.less > 2))), best = { photo: 0, plan: 1, map: 2 }; return [ok.filter(s => s.year < lo).sort((a, c) => c.year - a.year || best[a.kind] - best[c.kind])[0], ok.filter(s => s.year > hi).sort((a, c) => a.year - c.year || best[a.kind] - best[c.kind])[0]]; };
  const ask = async () => {
    const p = kit.pin(); if (!p) return; const my = ++job, keys = MORE[area(p)] || [area(p)], who = FROM[keys[0]].w, keyed = b.matches(':focus-visible'); asked = `${p.la},${p.lo}`; show('When was this built?', `Asking ${who}…`, []); const now = job; if (keyed) $('#card').focus({ preventScroll: true });
    let years = [], s = null, fell = 0; const all = every(p.la, p.lo).catch(() => []);
    for (const k of keys) { s = FROM[k]; try { years = [...new Set(await from(s, p))].sort((a, c) => a - c); } catch { fell++; } if (now !== job) return; if (years.length) break; }
    if (!years.length) { kit.loose(); // from now on a tap moves the pin, also one that came from a search
      if (fell === keys.length) show('No answer right now', `The computer with ${who} didn’t answer. It may work in a minute.`, [row(button('Try again', ask))]);
      else show('No year for this spot', `There is none in ${who}.`, [line('Tap right on the building, then press the button again. A pin from a search can sit on the street.', 'fine')]); return; }
    const first = years[0], last = years[years.length - 1], one = first === last, a = y => guess(y, s) ? `about ${y}` : String(y);
    const h = one ? guess(first, s) ? `Built about ${first}` : `Built in ${first}` : years.length === 2 ? `Buildings from ${a(first)} and ${a(last)}` : `Buildings from ${a(first)} to ${a(last)}`;
    const base = [line('Years for older buildings are often estimates. A building that stood here before this one won’t show.', 'fine')], says = `That’s from ${s.w}.`; show(h, says, base); const still = job;
    const [older, newer] = pair(await all, first - (guess(first, s) ? 3 : 0), first + (guess(first, s) ? 3 : 0)); if (still !== job || !mine || !older && !newer) return;
    const name = x => `${x.name || x.year} ${x.kind === 'photo' ? 'photo' : 'map'}`, open = (x, small) => () => { go(x, () => { const z = x.kind === 'map' ? { 1: 16.2, 2: 15 }[x.cls] || 15 : 17.3; if (Math.abs(map.getZoom() - z) > .6 || !map.getBounds().pad(-.2).contains([p.la, p.lo])) map.setView([p.la, p.lo], z, { animate: false }); }); compact(small); };
    const labels = [older && [`Before: ${name(older)}`, older], newer && [`After: ${name(newer)}`, newer]].filter(Boolean);
    const both = on => row(...labels.map(([t, x], i) => { const q = button(t, open(x, i)); if (on !== null) q.setAttribute('aria-pressed', on === i); return q; }));
    // a small card stays while they flip between the two, so the map can be seen
    const compact = i => { const kb = $('#card').contains(document.activeElement) && document.activeElement.matches(':focus-visible'); show(h, '', [both(i)]); if (kb) $('#card .more .row').children[i]?.focus({ preventScroll: true }); };
    const had = document.activeElement; show(h, says, [...base, line('See for yourself:', 'kind'), both(null)]); if (had === $('#card')) had.focus({ preventScroll: true });
  };
  b.onclick = ask; kit.pins.push(look); map.on('zoomend', look); map.whenReady(look);
  return { get on() { return !b.hidden; }, from: (k, la, lo) => from(FROM[k], { la, lo }), keys: Object.keys(FROM) };
});
