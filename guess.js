// Guess the year: one old map or photo a day with its year hidden, the same one for everybody. You drag the bar, then see the year and what gives it away.
// The pictures and the facts are ready-made files in guess/, one small one for each day and its picture beside it (guess/day/14.json, 14.avif). What you guessed stays in this browser.
const Guess = (() => {
  const FROM = 1850, TO = 2010, COUNT = 141, FIRST = [2026, 11, 18]; // number 1 was the picture of December 18, 2026. COUNT: how many there are before it starts over. The first lines of index.html know both too
  const number = (d = new Date()) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(...FIRST)) / 864e5) + 1;
  const date = n => new Date(FIRST[0], FIRST[1], FIRST[2] + n - 1).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const slot = n => ((n - 1) % COUNT + COUNT) % COUNT + 1; // which file a day has
  // years off: below 0 is too early. A photo taken over two or three years counts as right for any of them
  const off = (p, g) => g < p.y ? g - p.y : g > (p.to || p.y) ? g - (p.to || p.y) : 0;
  const words = d => !d ? 'Exactly right.' : `That’s ${Math.abs(d)} year${Math.abs(d) === 1 ? '' : 's'} too ${d < 0 ? 'early' : 'late'}.`;
  // what is kept: { number: [the guess, years off, 1 if it was played on its own day] }
  const clean = o => { const g = {}; for (const [k, v] of Object.entries(o && typeof o === 'object' ? o : {})) if (/^\d{1,5}$/.test(k) && Array.isArray(v) && Number.isInteger(v[0]) && v[0] >= FROM && v[0] <= TO && Number.isInteger(v[1])) g[k] = [v[0], Math.min(200, Math.abs(v[1])), v[2] ? 1 : 0]; return g; };
  const tally = (g, today) => { const V = Object.values(g); let run = 0; for (let n = g[today]?.[2] ? today : today - 1; g[n]?.[2]; n--) run++; return { played: V.length, mean: V.length ? Math.round(V.reduce((s, v) => s + v[1], 0) / V.length) : 0, run }; };
  return { FROM, TO, COUNT, number, date, slot, off, words, clean, tally };
})();

(window.EXTRAS ||= []).push(kit => {
  const { L, $, map, el, hear, tell, card, shut, every, go, jump, due, engine, cur } = kit, D = $('#guess'), body = D.querySelector('.body'), title = D.querySelector('h2'), wait = ms => new Promise(k => setTimeout(k, ms));
  const KEY = 'guess', store = (() => { try { return localStorage; } catch { return null; } })();
  let me = (() => { try { return Guess.clean(JSON.parse(store.getItem(KEY))); } catch { return {}; } })(), view = null, turn = 0, trip = 0, played = 0, opening = 0;
  const save = () => { try { store.setItem(KEY, JSON.stringify(me)); } catch {} };
  const button = (t, fn, cls) => { const b = el('button', t); b.type = 'button'; if (cls) b.className = cls; b.onclick = fn; return b; }, line = (t, cls) => { const p = el('p', t); if (cls) p.className = cls; return p; }, row = (...B) => { const r = el('div', '', 'row'); r.append(...B.filter(Boolean)); return r; };
  const today = () => Guess.number(), left = () => { for (let n = today(); n > 0; n--) if (!me[n]) return n; return 0; }; // the newest one not played yet
  const clear = () => { view?.remove(); view = null; }; D.addEventListener('close', () => { if (D.open || opening) return; turn++; clear(); }); // the browser says so a moment late: opened again by then, or about to be, it is about the picture before

  // a day's file: the words, a tiny preview, and in x what only shows after the guess, packed so that nobody reads the year by accident. Asked for once
  const days = new Map(), day = n => { const k = Guess.slot(n); if (!days.has(k)) { const d = fetch(`guess/day/${k}.json`).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).then(({ x, ...p }) => ({ ...p, ...JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(x), c => c.charCodeAt(0)))) })); d.catch(() => days.delete(k)); days.set(k, d); } return days.get(k); };
  // its picture. AVIF is about half the size; a browser that can't read it, found out with a picture of four dots, gets the WebP
  const small = new Promise(k => { const i = new Image(); i.onload = () => k(i.naturalWidth === 2); i.onerror = () => k(false); i.src = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAIAAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAAgAAAAIAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAKG1kYXQSAAoIGAA2iAhoNCAyEh/3h4UV3///4sAAAJA1jjx+3A=='; });
  const shots = new Map(), shot = n => {
    const k = Guess.slot(n); let s = shots.get(k); if (s) return s; const im = new Image(), get = u => new Promise((ok, no) => { const end = e => { im.removeEventListener('load', end); im.removeEventListener('error', end); e.type === 'load' ? ok() : no(Error('picture')); }; im.addEventListener('load', end); im.addEventListener('error', end); im.src = u; }), webp = () => day(n).then(p => get(`guess/${p.i}.webp`)); im.decoding = 'async'; im.fetchPriority = 'high';
    s = { im, in: small.then(ok => ok ? get(`guess/day/${k}.avif`).catch(webp) : webp()) }; s.in.catch(() => shots.delete(k)); shots.set(k, s); for (const o of shots.keys()) if (shots.size > 2 && o !== k) shots.delete(o); return s; // two at most are kept: this one and the next
  };
  const next = () => me[today()] ? left() || today() : today(), early = n => { day(n).catch(() => {}); shot(n).in.catch(() => {}); }, saving = () => !!navigator.connection?.saveData;

  // the picture in a small map of its own, so it can be pinched and dragged like the big one
  const ground = p => { const [x0, y0, x1, y1] = p.b, at = (x, y) => L.CRS.EPSG3857.unproject(L.point(x, y)); return L.latLngBounds(at(x0, y0), at(x1, y1)); };
  const frame = (p, n) => {
    const box = el('div', '', 'pic'), note = line('Getting the picture…', 'note'), B = ground(p); note.setAttribute('role', 'status'); box.append(note);
    const start = () => {
      view = L.map(box, { attributionControl: false, zoomControl: false, zoomSnap: 0, zoomDelta: .5, wheelPxPerZoomLevel: 120, maxBounds: B, maxBoundsViscosity: 1, bounceAtZoomLimits: false, fadeAnimation: false, zoomAnimation: false, inertia: false });
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'The picture. The arrow keys move it, plus and minus zoom.');
      const fit = () => { if (!view) return; view.invalidateSize({ animate: false }); const z = view.getBoundsZoom(B, false); view.setMinZoom(z); view.setMaxZoom(z + 3); if (!fit.z || view.getZoom() <= fit.z + .01) view.setView(B.getCenter(), z, { animate: false }); fit.z = z; }; fit();
      new ResizeObserver(fit).observe(box);
      // the preview first, the picture over it, and the preview goes when the picture is ready to paint
      const mine = view, put = () => {
        const { im, in: come } = shot(n), blur = L.imageOverlay(p.v, B, { alt: p.see }).addTo(view); im.alt = ''; const top = L.imageOverlay(im, B).addTo(view);
        come.then(() => im.decode?.().catch(() => {})).then(() => { if (view !== mine) return; im.alt = p.see; blur.remove(); note.remove(); }, () => { if (view !== mine) return; top.remove(); blur.remove(); note.textContent = 'The picture didn’t load. '; note.append(button('Try again', () => { note.textContent = 'Getting the picture…'; put(); })); });
      }; put();
      const near = n => { const b = button('', () => view.setZoom(view.getZoom() + n)); b.setAttribute('aria-label', n > 0 ? 'Zoom in' : 'Zoom out'); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${n > 0 ? 'M12 5v14M5 12h14' : 'M5 12h14'}"/></svg>`; L.DomEvent.disableClickPropagation(b); return b; }, z = el('div', '', 'near'); z.append(near(1), near(-1)); box.append(z);
    };
    // the ring around what gives it away: light under dark, so it shows on any picture
    const ring = () => { if (!view || !p.m) return; const c = [p.m[0], p.m[1]], o = { radius: p.m[2], fill: false, interactive: false }; L.circle(c, { ...o, color: '#fff', weight: 8, opacity: .95 }).addTo(view); L.circle(c, { ...o, color: '#c1121f', weight: 4 }).addTo(view); box.classList.toggle('far', view.latLngToContainerPoint(c).x > box.clientWidth / 2); };
    return { box, start, ring };
  };

  const head = n => { title.replaceChildren('Guess the year ', el('span', n === today() ? 'Today’s picture' : Guess.date(n))); };
  const show = (n, ...out) => { clear(); head(n); title.tabIndex = -1; body.replaceChildren(...out.flat().filter(Boolean)); body.scrollTop = 0; if (!D.open) D.showModal(); opening = 0; };

  const open = async n => {
    const my = ++turn; let p = null; trip++; opening = D.open ? 0 : my; shot(n).in.catch(() => {}); const slow = setTimeout(() => { if (my === turn && !p) { show(n, line('Getting the picture…')); title.focus({ preventScroll: true }); } }, D.open ? 150 : 0);
    try { p = await day(n); } catch (e) { console.warn('guess', e.message); if (my === turn) show(n, line('The picture didn’t load.'), row(button('Try again', () => open(n), 'main'))); return; } finally { clearTimeout(slow); }
    if (my !== turn) return; const had = me[n]; had ? result(p, n, had[0]) : ask(p, n);
  };

  const ask = (p, n) => {
    const f = frame(p, n), year = el('output', '1930'), bar = el('input'), done = button('Guess 1930', () => { const g = +bar.value; me[n] = [g, Math.abs(Guess.off(p, g)), n === today() ? 1 : 0]; save(); played++; result(p, n, g, true); }, 'main');
    Object.assign(bar, { type: 'range', min: Guess.FROM, max: Guess.TO, step: 1, value: 1930 }); bar.setAttribute('aria-label', 'Year');
    const set = () => { year.textContent = bar.value; done.textContent = `Guess ${bar.value}`; bar.setAttribute('aria-valuetext', bar.value); }; bar.oninput = set; set(); year.setAttribute('aria-hidden', true);
    const by = (d, t) => { const b = button('', () => { bar.value = +bar.value + d; set(); hear(bar.value); }); b.setAttribute('aria-label', t); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d > 0 ? 'M12 5v14M5 12h14' : 'M5 12h14'}"/></svg>`; return b; };
    const pull = el('div', '', 'pull'), slide = el('div', '', 'yslide'), top = el('div', '', 'yrow'); slide.append(bar, marks()); pull.append(by(-1, 'One year earlier'), slide, by(1, 'One year later')); top.append(year, done);
    show(n, f.box, line(`${p.at}. What year is this ${p.t}?`, 'at'), top, pull); f.start(); title.focus({ preventScroll: true });
  };
  const where = y => `${((y - Guess.FROM) / (Guess.TO - Guess.FROM) * 100).toFixed(2)}%`;
  const marks = () => { const d = el('div', '', 'marks'); d.setAttribute('aria-hidden', true); d.append(...[1850, 1900, 1950, 2000].map(y => { const s = el('span', String(y)); s.style.left = where(y); return s; })); return d; };

  const result = (p, n, g, fresh) => {
    const f = frame(p, n), d = Guess.off(p, g), t = Guess.tally(me, today()), more = left(), h = el('h3', String(p.y)), top = el('div', '', 'yrow'), bar = el('div', '', 'both');
    h.tabIndex = -1; h.append(el('span', p.to ? ` to ${p.to}, ${p.t}` : ` ${p.t}`)); top.append(h);
    // your guess and the year on the same bar
    bar.setAttribute('aria-hidden', true); const spot = (y, cls) => { const i = el('i', '', cls); i.style.left = where(y); return i; }, gap = el('b'); gap.style.left = where(Math.min(g, p.y)); gap.style.width = `${Math.abs(g - p.y) / (Guess.TO - Guess.FROM) * 100}%`; bar.append(gap, spot(g, 'you'), spot(p.y, 'is'));
    const said = line(`You said ${g}. ${Guess.words(d)}`, 'said'); said.id = 'gsaid'; h.setAttribute('aria-describedby', 'gsaid'); const send = button('Send my score', async () => {
      const url = `${location.href.split('#')[0]}#guess=${n}`, text = `Guess the year, ${Guess.date(n)}: ${d ? `I was ${Math.abs(d)} year${Math.abs(d) === 1 ? '' : 's'} off.` : 'I got it exactly right.'}`;
      if (navigator.share) { try { await navigator.share({ title: 'Guess the year', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(`${text} ${url}`); send.textContent = 'Copied'; hear('Copied. Paste it in a message.'); setTimeout(() => { send.textContent = 'Send my score'; }, 4000); } catch { const i = el('input'); i.value = `${text} ${url}`; i.readOnly = true; i.setAttribute('aria-label', 'Your score and the link'); send.replaceWith(i); i.select(); }
    });
    const again = more && button('Play another', () => open(more)); if (again) { again.addEventListener('pointerdown', () => early(more)); if (!saving()) shot(n).in.then(() => { if (view) played > 1 ? early(more) : day(more).catch(() => {}); }, () => {}); } // the next one's words, and for someone who plays on its picture too
    const sum = `You’ve played ${t.played === 1 ? 'one' : t.played}${t.played > 1 ? `, and you’re ${t.mean} year${t.mean === 1 ? '' : 's'} off on average` : ''}.${t.run > 1 ? ` That’s ${t.run} days in a row.` : ''} ${more ? 'There’s a new picture every day.' : 'That’s all of them for now. A new one comes tomorrow.'}`;
    show(n, f.box, top, bar, said, line(p.clue, 'clue'), row(button('See it on the map', () => visit(p, n), 'main'), send, again), line(sum, 'fine'), line(p.c, 'fine'));
    f.start(); f.ring(); (fresh ? h : title).focus({ preventScroll: true });
  };

  // the same map or photo on the big map, where the bar shows the years around it
  // The picture of the game lies under it until every square of the map is in: it is the same map or photo, in its place
  const under = async (p, im) => {
    if (!im.complete || !im.naturalWidth) return; if (!map.getPane('game')) map.createPane('game').style.zIndex = 190; const c = im.cloneNode(), l = L.imageOverlay(c, ground(p), { pane: 'game' }).addTo(map); c.alt = ''; let on = false;
    for (const end = Date.now() + 30000; Date.now() < end;) { await wait(120); const s = cur(), yes = s?.year === p.y; if (on && !yes || view) break; on ||= yes; const h = yes && engine.health(engine.stops.indexOf(s)); if (h && !h.coming && !h.holes) break; } if (map.hasLayer(l)) l.remove();
  };
  const visit = async (p, n) => {
    const { im } = shot(n); D.close(); shut(); const m = $('#map'), z = Math.max(12, Math.min(17.5, Math.log2(156543.034 * Math.cos(p.la * Math.PI / 180) * Math.min(m.clientWidth, m.clientHeight * .8) / p.w))), there = () => map.setView([p.la, p.lo], z, { animate: false }), my = ++trip, stop = () => { if (my === trip) trip++; };
    jump(p.la, p.lo, z, p.y); under(p, im); card(p.now, `${p.clue} Drag the bar to see the other years.`);
    // several maps can have the same year: switch to the one from the game as soon as its list is here, unless the player has touched something by then
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, stop, { capture: true, once: true });
    for (const end = Date.now() + 9000; Date.now() < end;) { const s = (await every(p.la, p.lo).catch(() => [])).find(s => (s.key || `m${s.cls}-${s.year}`) === p.k); if (my !== trip) break; if (s) { go(s, there); break; } if (!due(p.la, p.lo)) break; await wait(200); }
    for (const e of ['pointerdown', 'keydown']) removeEventListener(e, stop, { capture: true });
  };

  const asked = () => { const m = location.hash.match(/^#guess(?:=(\d{1,5}))?$/), n = m && m[1] ? +m[1] : today(); return !m ? 0 : n > 0 && n <= today() + 1 ? n : today(); }; // the day a link asks for. A friend further east can already have tomorrow’s
  const come = () => { const n = asked(); if (!n) return; try { history.replaceState(null, '', location.pathname + location.search); } catch {} shut(); open(n); };
  // came for the game: the big map behind it waits until the game's picture is in, or the window is closed
  if (asked()) { const free = () => { clearTimeout(T); D.removeEventListener('close', free); engine.freeze(false); }, T = setTimeout(free, 9000); engine.freeze(true); D.addEventListener('close', free); shot(asked()).in.then(free, free); }
  addEventListener('hashchange', come); setTimeout(come, 0);
  document.querySelectorAll('.guessb').forEach(b => { b.hidden = false; b.onclick = () => { if ($('#list').open) $('#list').close(); open(next()); }; b.addEventListener('pointerdown', () => early(next())); });
  // the words and the preview of the next one, while nothing else is going on
  setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { if (!saving() && document.visibilityState !== 'hidden') day(next()).catch(() => {}); }), 5000);
  return { open, get me() { return me; } };
});
