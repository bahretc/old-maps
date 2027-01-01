// Today's shoreline on top of maps and photos from before the dam, so the roads and houses under the lake stand out.
// lakes/index.json: [id, name, year the dam was finished, west, south, east, north]; lakes/ID.json: the outline, as steps from point to point
(window.EXTRAS ||= []).push(kit => {
  const { $, map, L, file, hear, watch, notes } = kit, sw = $('#shore'); let ix = null, on = true, year = null, job = 0, named = '', wait = 0;
  try { on = localStorage.getItem('shore') !== '0'; } catch {}
  const got = new Map(), lines = new Map(), get = id => { let p = got.get(id); if (p) got.delete(id); else { p = file(`lakes/${id}.json`).then(d => d.map(ring)); p.catch(() => got.delete(id)); } got.set(id, p); while (got.size > many) got.delete(got.keys().next().value); return p; }; let many = 12; // the ones used last are kept
  const ring = a => { const out = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) out.push([(y += a[i + 1]) / 5e4, (x += a[i]) / 5e4]); return out; };
  // is the lake really on the screen? A long one can wind around it
  const touches = (P, b) => { const s = b.getSouth(), n = b.getNorth(), w = b.getWest(), e = b.getEast(); if (P.some(r => r.some(p => p[0] > s && p[0] < n && p[1] > w && p[1] < e))) return true; const c = b.getCenter(); let inside = false; P.forEach(r => r.forEach((p, i) => { const q = r[i ? i - 1 : r.length - 1]; if ((p[0] > c.lat) !== (q[0] > c.lat) && c.lng < (q[1] - p[1]) * (c.lat - p[0]) / (q[0] - p[0]) + p[1]) inside = !inside; })); return inside; };
  // the same outline three times: a tint, a white edge and the dashes. It is worked out once, for the dashes, and handed to the other two
  const Same = L.Polygon.extend({ _project() {}, _update() {} }), Lead = L.Polygon.extend({ _updatePath() { L.Polygon.prototype._updatePath.call(this); const d = this._path.getAttribute('d'); this.with.forEach(l => l._path?.setAttribute('d', d)); } });
  const line = P => { const o = { pane: 'lines', interactive: false, lineJoin: 'round', lineCap: 'butt' }, a = new Lead(P, { ...o, color: '#0b2f6b', weight: 3, dashArray: '9 6', fill: false }); a.with = [new Same([], { ...o, stroke: false, fillColor: '#1c6fd1', fillOpacity: .16 }), new Same([], { ...o, color: '#fff', weight: 6, opacity: .9, fill: false })]; return L.layerGroup([...a.with, a]); };
  let asked = false, soonest = false; const draw = async () => { // the list of lakes waits until there is a map to draw on, unless someone picks a lake from the places
    const my = ++job; if (!map._loaded) return; if (!ix) { if (year === null) return; if (!soonest && map.over && !map.over.calm) { if (!asked) { asked = true; map.over.quiet(draw); } return; } try { ix = await file('lakes/index.json'); } catch { return; } if (my !== job) return; }
    const b = map.getBounds(), wide = 256 * 2 ** map.getZoom() / 360, near = year === null ? [] : ix.filter(k => k[2] > year && k[3] < b.getEast() && k[5] > b.getWest() && k[4] < b.getNorth() && k[6] > b.getSouth() && Math.max(k[5] - k[3], k[6] - k[4]) * wide > 40);
    many = Math.max(12, near.length * 2); const seen = (await Promise.all(near.map(async k => { try { const P = await get(k[0]); return touches(P, b) ? [k, P] : null; } catch { return null; } }))).filter(Boolean); if (my !== job) return;
    const was = sw.hidden; sw.hidden = !seen.length; sw.setAttribute('aria-pressed', on); lines.forEach((g, id) => { if (!on || !seen.some(([k]) => k[0] === id)) { g.remove(); lines.delete(id); } }); if (on) seen.forEach(([k, P]) => { if (!lines.has(k[0])) lines.set(k[0], line(P).addTo(map)); });
    const n = seen.map(([k]) => k[1]).filter(Boolean).slice(0, 2).join(' and '); if (seen.length && on && (was || n !== named)) hear(`The dashed line is today’s shore${n ? ` of ${n}` : ''}.`, true); named = seen.length ? n : ''; if (was !== sw.hidden) kit.fit();
  };
  const soon = () => { clearTimeout(wait); wait = setTimeout(draw, 60); };
  watch.push(s => { const y = !s || s.kind === 'today' || s.bare ? null : Math.max(s.year, s.sheet?.rev || 0); if (y !== year) { year = y; soon(); } });
  kit.sights.push(p => { if (p.lake) soonest = true; });
  notes.push(() => sw.hidden || !on ? '' : `The dashed line is today’s shore${named ? ` of ${named}` : ''}. It comes from the government’s map of lakes and rivers, and the water can stand higher or lower. It is not for navigation.`);
  sw.onclick = () => { on = !on; try { localStorage.setItem('shore', on ? 1 : 0); } catch {} draw(); }; map.on('moveend', soon); addEventListener('online', soon);
  return { get shown() { return [...lines.keys()]; }, get year() { return year; } };
});
