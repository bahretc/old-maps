// Which old maps cover a spot, and which of them are worth a stop on the slider.
const Pick = (() => {
  const cls = s => s <= 31680 ? 1 : s <= 63360 ? 2 : 3; // 1 = close up (every house), 2 = half that detail, 3 = roads and rivers only
  // r[12] = how far this sheet has to be moved to line up with today's roads (metres east, north), worked out in advance; r[14] = its place was checked against those roads
  const sheet = (d, r) => { const st = d.st[r[0]], name = d.n[r[1]], mv = r[12], off = mv ? [mv[1] / 111200, mv[0] / 111320 / Math.cos((r[7] + r[8]) / 2e4 * Math.PI / 180)] : [0, 0]; return { mv, off, sv: r[13] || 0, rough: Math.min(r[13] || 9999, r[3]) < 1925 && !mv && !r[14] ? 1 : 0, st, name, id: r[2], y: r[3], rev: r[4], late: r[5], scale: r[6], cls: cls(r[6]), edge: [r[7] / 1e4 + off[0], r[8] / 1e4 + off[0], r[9] / 1e4 + off[1], r[10] / 1e4 + off[1]], year: r[4] || r[3], path: r[11] || `${st}/${st}_${encodeURIComponent(name)}_${r[2]}_${r[3]}_${r[6]}_geo.tif` }; };
  const over = (s, lat, lon) => s.edge[0] > lat && s.edge[1] <= lat && s.edge[2] <= lon && s.edge[3] > lon;
  const meets = (s, b) => s.edge[0] > b[1] && s.edge[1] < b[0] && s.edge[2] < b[3] && s.edge[3] > b[2];
  // stops for one spot, oldest first
  const stops = (list, lat, lon, max, must) => {
    const here = list.filter(s => over(s, lat, lon)), by = new Map(); if (!here.length) return [];
    here.forEach(s => { const o = by.get(s.year); if (!o || s.id === must || (o.id !== must && s.scale < o.scale)) by.set(s.year, s); });
    let a = [...by.values()].sort((p, q) => p.year - q.year); const drop = s => { a = a.filter(q => q !== s); };
    for (;;) { let k = -1, g = 5; for (let i = 0; i + 1 < a.length; i++) { const d = a[i + 1].year - a[i].year; if (d < g) { g = d; k = i; } } if (k < 0) break; const p = a[k], q = a[k + 1]; drop(p.id === must ? q : q.id === must ? p : p.cls !== q.cls ? (p.cls > q.cls ? p : q) : q); }
    // a zoomed-out map only earns a stop when it is a good deal older than the first close one
    const near = a.find(s => s.cls < 3); if (near) a.filter(s => s.cls === 3 && s.id !== must && s.year > near.year - 15).forEach(drop);
    while (a.length > max) { const keep = new Set([a[0], a.find(s => s.cls < 3), a.find(s => s.cls === 1), a.find(s => s.id === must)]); let w = null, g = 1e9; a.forEach((s, i) => { if (keep.has(s) || !i) return; const d = Math.min(s.year - a[i - 1].year, i + 1 < a.length ? a[i + 1].year - s.year : 99) - 8 * (s.cls - 1); if (d < g) { g = d; w = s; } }); if (!w) { a.length = max; break; } drop(w); }
    return a;
  };
  // sheets that fill a square for one stop: the stop's own sheet, then its neighbours nearest in date. Worst first, so the best is painted last.
  const score = (s, t) => { if (s.id === t.id) return -1; const d = Math.abs(s.year - t.year); return s.cls === t.cls ? (d <= 30 ? d : 1e9) : d <= 20 ? d + 15 : 1e9; };
  const fill = (list, b, t) => {
    const c = list.filter(s => meets(s, b)).map(s => [score(s, t), s]).filter(q => q[0] < 1e9).sort((p, q) => p[0] - q[0] || p[1].id - q[1].id); if (!c.length) return [];
    const cuts = (lo, hi, i, j) => [...new Set([lo, hi, ...c.flatMap(q => [q[1].edge[i], q[1].edge[j]]).filter(v => v > lo && v < hi)])].sort((p, q) => p - q), la = cuts(b[1], b[0], 1, 0), lo = cuts(b[2], b[3], 2, 3), use = new Set();
    for (let i = 0; i + 1 < la.length; i++) for (let j = 0; j + 1 < lo.length; j++) { const y = (la[i] + la[i + 1]) / 2, x = (lo[j] + lo[j + 1]) / 2, q = c.find(q => over(q[1], y, x)); if (q) use.add(q[1]); }
    return c.map(q => q[1]).filter(s => use.has(s)).reverse();
  };
  return { sheet, stops, fill, over, cls };
})();
if (typeof module !== 'undefined') module.exports = Pick;
