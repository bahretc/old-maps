// Which old maps cover a spot, and which of them are worth a stop on the slider.
const Pick = (() => {
  const cls = s => s <= 31680 ? 1 : s <= 63360 ? 2 : 3; // 1 = close up (every house), 2 = half that detail, 3 = roads and rivers only
  // r[12] = how far this sheet has to be moved to line up with today's roads (metres east, north), worked out in advance; r[14] = its place was checked against those roads
  const sheet = (d, r) => { const st = d.st[r[0]], name = d.n[r[1]], mv = r[12], off = mv ? [mv[1] / 111200, mv[0] / 111320 / Math.cos((r[7] + r[8]) / 2e4 * Math.PI / 180)] : [0, 0], put = (u, v) => [r[7] / 1e4 + u, r[8] / 1e4 + u, r[9] / 1e4 + v, r[10] / 1e4 + v];
    // rough: may be a few hundred feet off. Everything drawn before 1925, and maps up to 1940 redrawn from a survey that old, unless their place was checked
    const s = { mv, off, sv: r[13] || 0, rough: r[3] < 1925 || r[3] < 1940 && r[13] && r[13] < 1925 && !mv && !r[14] ? 1 : 0, st, name, id: r[2], y: r[3], rev: r[4], late: r[5], air: r[16] || 0, // 1 = an aerial photo printed as a sheet, 2 = a map printed on top of one, 3 = like 1, in infrared color
       scale: r[6], cls: cls(r[6]), edge: put(...off), year: r[4] || r[3], path: r[11] || `${st}/${st}_${encodeURIComponent(name)}_${r[2]}_${r[3]}_${r[6]}_geo.tif` };
    if (mv) s.base = { ...s, off: [0, 0], edge: put(0, 0), under: 1 }; // the same sheet where the government's file has it, for the strip a move leaves bare beside the next sheet
    if (r[15]) s.whole = { ...s, edge: r[15].map((v, i) => v / 1e4 + off[i >> 1]), under: 2 }; return s; }; // a sheet that was only partly drawn counts for the drawn part alone; its empty paper lies under everything else, so no hole shows
  const isAir = s => s.air === 1 || s.air === 3;
  const over = (s, lat, lon) => s.edge[0] > lat && s.edge[1] <= lat && s.edge[2] <= lon && s.edge[3] > lon;
  const meets = (s, b) => s.edge[0] > b[1] && s.edge[1] < b[0] && s.edge[2] < b[3] && s.edge[3] > b[2];
  // in such a strip the moved sheet still counts for the spot, unless a neighbour covers it
  const bare = (list, s, lat, lon) => s.base && over(s.base, lat, lon) && !list.some(q => over(q, lat, lon) && score(q, s) < 1e9);
  const again = s => !!s.late && s.late - s.year > 12; // a late reprint
  // stops for one spot, oldest first
  const stops = (list, lat, lon, max, must) => {
    const all = list.filter(s => !isAir(s) && (over(s, lat, lon) || bare(list, s, lat, lon))), here = all.filter(s => s.id === must || !again(s) || !all.some(q => !again(q) && q.cls === s.cls && Math.abs(q.year - s.year) <= 12)), by = new Map(); if (!here.length) return [];
    here.forEach(s => { const o = by.get(s.year); if (!o || s.id === must || (o.id !== must && (s.scale < o.scale || s.scale === o.scale && again(o) && !again(s)))) by.set(s.year, s); });
    let a = [...by.values()].sort((p, q) => p.year - q.year); const drop = s => { a = a.filter(q => q !== s); };
    for (;;) { let k = -1, g = 5; for (let i = 0; i + 1 < a.length; i++) { const d = a[i + 1].year - a[i].year; if (d < g) { g = d; k = i; } } if (k < 0) break; const p = a[k], q = a[k + 1]; drop(p.id === must ? q : q.id === must ? p : p.cls !== q.cls ? (p.cls > q.cls ? p : q) : q); }
    // a zoomed-out map only earns a stop when it is a good deal older than the first close one
    const near = a.find(s => s.cls < 3); if (near) a.filter(s => s.cls === 3 && s.id !== must && s.year > near.year - 15).forEach(drop);
    while (a.length > max) { const keep = new Set([a[0], a.find(s => s.cls < 3), a.find(s => s.cls === 1), a.find(s => s.id === must)]); let w = null, g = 1e9; a.forEach((s, i) => { if (keep.has(s) || !i) return; const d = Math.min(s.year - a[i - 1].year, i + 1 < a.length ? a[i + 1].year - s.year : 99) - 8 * (s.cls - 1); if (d < g) { g = d; w = s; } }); if (!w) { a.length = max; break; } drop(w); }
    return a;
  };
  // sheets that fill a square for one stop: the stop's own sheet, then its neighbours nearest in date, and last of all the unmoved copies and the empty paper. Worst first, so the best is painted last. Each with the share of the square it fills.
  // Photo sheets and maps don't fill each other's gaps, except that a map would rather have a photo beside it than nothing. Photo sheets side by side are at most 5 years apart, and of one kind.
  const score = (s, t) => { if (s.id === t.id) return -1; const d = Math.abs(s.year - t.year); if (isAir(t)) return s.air === t.air && d <= 5 ? d : 1e9; if (isAir(s)) return s.cls === t.cls && d <= 20 ? d + 4e8 : 1e9; return s.cls === t.cls ? (d <= 30 ? d : 1e9) : d <= 20 ? d + 15 : 1e9; };
  const cover = (list, b, t) => {
    const c = [...list.filter(s => meets(s, b)).map(s => [score(s, t), s]), ...['base', 'whole'].flatMap((k, i) => list.filter(s => s[k] && meets(s[k], b)).map(s => [score(s, t) + (i + 1) * 1e8, s[k]]))].filter(q => q[0] < 1e9).sort((p, q) => p[0] - q[0] || p[1].id - q[1].id); if (!c.length) return [];
    const cuts = (lo, hi, i, j) => [...new Set([lo, hi, ...c.flatMap(q => [q[1].edge[i], q[1].edge[j]]).filter(v => v > lo && v < hi)])].sort((p, q) => p - q), la = cuts(b[1], b[0], 1, 0), lo = cuts(b[2], b[3], 2, 3), use = new Map(), all = (b[0] - b[1]) * (b[3] - b[2]);
    for (let i = 0; i + 1 < la.length; i++) for (let j = 0; j + 1 < lo.length; j++) { const y = (la[i] + la[i + 1]) / 2, x = (lo[j] + lo[j + 1]) / 2, q = c.find(q => over(q[1], y, x)); if (q) use.set(q[1], (use.get(q[1]) || 0) + (la[i + 1] - la[i]) * (lo[j + 1] - lo[j]) / all); }
    return c.map(q => q[1]).filter(s => use.has(s)).reverse().map(s => [s, use.get(s)]);
  };
  // the photo sheets of one spot, one for each year
  const airs = (list, lat, lon) => { const by = new Map(); list.filter(s => isAir(s) && over(s, lat, lon)).forEach(s => { if (!by.has(s.year)) by.set(s.year, s); }); return [...by.values()].sort((p, q) => p.year - q.year); };
  const fill = (list, b, t) => cover(list, b, t).map(q => q[0]);
  // the other time on screen: a year more than 5 from the stop's own that fills over a tenth of the view, and whether that map may be far off. null if there is none
  const mix = (list, b, t) => { const by = new Map(); cover(list, b, t).forEach(([s, a]) => { if (s.under !== 2 && Math.abs(s.year - t.year) > 5) { const o = by.get(s.year) || [s.year, 0, 0]; o[1] |= s.rough; o[2] += a; by.set(s.year, o); } }); const o = [...by.values()].sort((p, q) => q[2] - p[2])[0]; return o && o[2] > .1 ? o.slice(0, 2) : null; };
  return { again, sheet, stops, airs, isAir, fill, mix, over, cls };
})();
if (typeof module !== 'undefined') module.exports = Pick;
