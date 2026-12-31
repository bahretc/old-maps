// A canvas that lies over the map, for things that are drawn rather than loaded: ground that was water, highways, the moving beach.
// It is painted again when the map has moved, and with every step of the slider, so what is drawn can change between two years.
(window.EXTRAS ||= []).push(kit => {
  const { L, map, frames, RATIO } = kit, M = 20037508.342789244, on = new Set(), END = 9999; let T = { a: END, b: END, f: 0 }, held = false, last = null;
  map.createPane('over').style.zIndex = 340; map.getPane('over').style.pointerEvents = 'none';
  // the year a picture stands for. A map that was brought up to date later counts from then
  const year = s => s.kind === 'today' || s.bare ? END : Math.max(s.year, s.sheet?.rev || 0);
  const Sheet = L.Renderer.extend({
    options: { pane: 'over', padding: .12 },
    initialize(p) { L.Renderer.prototype.initialize.call(this, {}); this.p = p; },
    onAdd(m) { on.add(this); L.Renderer.prototype.onAdd.call(this, m); }, onRemove(m) { on.delete(this); L.Renderer.prototype.onRemove.call(this, m); },
    _initContainer() { this._container = document.createElement('canvas'); this._container.style.zIndex = this.p.z || 1; this.g = this._container.getContext('2d'); }, _destroyContainer() { this._container.width = 0; this._container.remove(); delete this._container; this.g = null; },
    _update() {
      if (map._animatingZoom && this._bounds) return; L.Renderer.prototype._update.call(this); const b = this._bounds, c = this._container, s = b.getSize(), w = Math.round(s.x * RATIO), h = Math.round(s.y * RATIO); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c.style.width = s.x + 'px'; c.style.height = s.y + 'px'; }
      L.DomUtil.setPosition(c, b.min); const n = 256 * 2 ** map.getZoom(), o = map.getPixelOrigin(), k = n / 2 / M; this.view = sight({ w, h, dpr: RATIO, k: k * RATIO, x: (b.min.x + o.x) / k - M, y: M - (b.min.y + o.y) / k, zoom: map.getZoom(), pad: [this.options.padding * map.getSize().x * RATIO, this.options.padding * map.getSize().y * RATIO] }); this.view.busy = corners(); this.p.prep?.(this.view); this.draw();
    },
    draw() { if (!this.g || !this.view) return; this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.globalAlpha = 1; this.g.globalCompositeOperation = 'source-over'; this.g.clearRect(0, 0, this.view.w, this.view.h); this.p.paint(this.g, this.view, T); },
    again() { if (!this.view) return; this.view.busy = corners(); this.p.prep?.(this.view); this.draw(); },
  });
  // what lies over the lower part of the map: the buttons and card at the left, and the zoom buttons, each as [left, top, right, bottom] in css pixels
  const corners = () => { const m = map.getContainer().getBoundingClientRect(), size = q => { const A = [...document.querySelectorAll(q)].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect()).filter(r => r.bottom > m.top && r.top < m.bottom); return A.length ? [Math.min(...A.map(r => r.left)) - m.left, Math.min(...A.map(r => r.top)) - m.top, Math.max(...A.map(r => r.right)) - m.left, m.height] : [0, m.height, 0, m.height]; }, a = size('.tools .left button, .tools .left .chip, #card'), b = size('.tools .side button'); a[0] = 0; if (m.width - b[2] < 40) b[2] = m.width; return [a, b]; };
  // the buttons grow, shrink and move when a card opens or closes: then the labels look for room again
  let later = 0; const again = () => { const n = corners(); on.forEach(s => { const o = s.view?.busy; if (o && n.some((q, i) => q.some((v, j) => Math.abs(v - o[i][j]) > 6))) s.again(); }); }, R = new ResizeObserver(() => { clearTimeout(later); later = setTimeout(again, 240); }); document.querySelectorAll('.low, .tools, .tools .left, .tools .side, #card').forEach(e => R.observe(e));
  // what a painter gets to know: k = dots per web map meter, x and y = the corner on the ground, m = real meters in one css pixel, box = [south, west, north, east]
  const lat = y => Math.atan(Math.sinh(y / 6378137)) * 180 / Math.PI, lon = x => x / 6378137 * 180 / Math.PI, sight = v => { v.box = [lat(v.y - v.h / v.k), lon(v.x), lat(v.y), lon(v.x + v.w / v.k)]; v.m = v.dpr / v.k * Math.cos((v.box[0] + v.box[2]) / 360 * Math.PI); return v; };
  // whether the middle of a label has room: inside the part of the map one can see, clear of the search box, of Play's big year and of the buttons
  const room = (v, x, y) => { const k = v.dpr; if (!v.pad) return x > 34 * k && y > 26 * k && x < v.w - 34 * k && y < v.h - 26 * k; const [p, q] = v.pad, W = (v.w - 2 * p) / k, H = Math.min((v.h - 2 * q) / k, v.busy?.[0][3] || 1e9), X = (x - p) / k, Y = (y - q) / k, f = Math.min(136, Math.max(72, W * .24)), B = v.busy || [[0, H - 104, 222, H], [W - 70, H - 164, W, H]]; return X > 28 && X < W - 28 && Y > 78 && Y < H - 22 && !(X < f * 2.5 && Y < f * 1.4) && !B.some(b => X > b[0] - 14 && X < b[2] + 14 && Y > b[1] - 14 && Y < b[3] + 14); };
  const tell = (a, b, f) => { last = [a, b, f]; if (held) return; const n = { a: year(a), b: year(b), f: f < .001 ? 0 : f }; if (n.a === T.a && n.f === T.f && (n.b === T.b || !n.f)) return; T = n; on.forEach(s => s.draw()); };
  tell.more = (a, b) => a && b ? Math.max(0, ...[...on].map(s => s.p.more?.(year(a), year(b), s.view) || 0)) : 0; frames.push(tell);
  // the years the drawn layers know from before the oldest map here, and showing one of them while that map stays put
  const early = () => { const s = kit.engine.stops[0], y0 = s ? year(s) : 0; let Y = [...new Set([...on].flatMap(s => s.view && s.p.years?.(s.view) || []))].filter(y => y < y0 - 2).sort((a, b) => a - b).filter((y, i, A) => !i || y - A[i - 1] > 5); while (Y.length > 8) { let k = 1, m = 1e9; for (let i = 1; i < Y.length - 1; i++) if (Y[i + 1] - Y[i - 1] < m) { m = Y[i + 1] - Y[i - 1]; k = i; } Y.splice(k, 1); } return Y; };
  const hold = (a, b, f) => { held = a !== undefined; if (held) { T = { a, b, f }; on.forEach(s => s.draw()); } else if (last) { T = { a: -1, b: -1, f: 0 }; tell(...last); } };
  // a tap on something drawn: every layer may have a story, and all of them share one card
  const { $, el, card, shut, every, go } = kit, taps = []; let mine = false;
  // the buttons on that card: a few years worth seeing at this spot. The one that is on screen is filled
  const E = kit.engine, onNow = s => { const q = E.stops[Math.round(E.pos)]; return !!q && (s.kind === 'map' ? q.id === s.id && q.year === s.year : q.key === s.key); }; let picks = [];
  const doors = (A, p) => picks = A.map(([s, w]) => { const x = el('button', ''), v = s.kind === 'today' ? 'Today' : String(s.name || s.year); x.type = 'button'; x.append(el('span', w), ' ', el('b', v)); x.setAttribute('aria-label', `${w}: ${v}`); x.stop = s; x.setAttribute('aria-pressed', onNow(s)); x.onclick = () => go(s, () => map.setView([p.la, p.lo], Math.max(14.5, map.getZoom()), { animate: false })); return x; });
  kit.watch.push(() => picks.forEach(x => { const v = String(onNow(x.stop)); if (x.isConnected && x.getAttribute('aria-pressed') !== v) x.setAttribute('aria-pressed', v); }));
  // the spot that was tapped stays in sight above the card and its buttons
  const clear = () => { const q = kit.pin(); if (!q || !mine) return; const m = map.getContainer().getBoundingClientRect(), n = map._panAnim, go = n?._inProgress ? n._startPos.add(n._offset).subtract(kit.L.DomUtil.getPosition(map.getPane('mapPane'))) : kit.L.point(0, 0), a = map.latLngToContainerPoint([q.la, q.lo]).add(go), C = $('#card').getBoundingClientRect(), B = corners(), how = { animate: !kit.CALM };
    const side = Math.max(...B.filter(b => b[2] < m.width - 1 && b[1] < m.height).map(b => b[2]), 0) + 46;
    const wide = (C.top - m.top < 150 || m.width >= 900) && side < m.width - 60, want = wide ? m.height - 20 : Math.max(Math.min(118, B[0][1] - 12), B[0][1] - 40), least = Math.min(108, want);
    const x = wide && a.x < side && a.y > Math.min(...B.map(b => b[1])) - 24 ? a.x - side : 0, y = a.y > want ? a.y - want : a.y < least ? a.y - least : 0; if (x || y) map.panBy([x - go.x, y - go.y], how); }; // on a low or a wide screen the card stands at the left, so the spot goes to its right; its head stays clear of the search bar
  kit.pins.push(async () => {
    const p = kit.pin(); if (mine) shut(); if (!p) return; const L = taps.map(f => f(p)).filter(Boolean); if (!L.length) return;
    const show = B => { const more = L.slice(1).map(l => { const q = el('p', ''), b = el('b', l.h + '. '); q.append(b, l.p); return q; }); if (B.length) { const r = el('div', ''); r.className = 'row picks'; r.append(...B); more.push(r); } card(L[0].h, L[0].p, false, more, () => { mine = false; }); mine = true; }; show([]);
    setTimeout(clear, 60);
    const all = await every(p.la, p.lo).catch(() => []), q = kit.pin(); if (!mine || !q || q.la !== p.la || q.lo !== p.lo) return; const ok = all.filter(s => s.kind !== 'today' && !s.bare && !s.wide && (s.kind !== 'map' || s.cls < 3)).sort((a, b) => year(a) - year(b)), today = all.find(s => s.kind === 'today'), B = L[0].doors.map(([f, w]) => [f(ok, today), w]).filter((b, i, A) => b[0] && A.findIndex(q => q[0] === b[0]) === i); if (B.length) { show(doors(B, p)); setTimeout(clear, 60); }
  });
  // the same drawing for a picture that is sent: v = { w, h, dpr, k, x, y, zoom }
  const stamp = (v, s) => { const c = document.createElement('canvas'), g = c.getContext('2d'), y = year(s); c.width = v.w; c.height = v.h; sight(v); [...on].sort((a, b) => (a.p.z || 1) - (b.p.z || 1)).forEach(k => { const d = document.createElement('canvas'); d.width = v.w; d.height = v.h; k.p.prep?.(v); k.p.paint(d.getContext('2d'), v, { a: y, b: y, f: 0 }); g.drawImage(d, 0, 0); }); return c; };
  map.over = { END, year, sight, room, sheet: p => new Sheet(p), get now() { return T; }, all: on, taps, stamp, flags: () => [...on].map(s => '~' + s.p.key).sort().join(''), early, hold, credit: () => [...on].map(s => s.p.credit).filter(Boolean).join(' ') };
  return map.over;
});
