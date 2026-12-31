
// My places: the house you grew up in, your school, your first job. Each opens on the map or photo closest to your years there and asks one question.
// Everything stays in this browser. The link you can send holds it all behind the #, a part of an address that never goes to a server.
const Mine = (() => {
  // key, what it is called, the question
  const KINDS = [
    ['home', 'The house I grew up in', 'Who lived next door?'],
    ['school', 'My school', 'How did you get there in the morning?'],
    ['job', 'My first job', 'What did you do with your first paycheck?'],
    ['wed', 'Where we got married', 'What was the weather like that day?'],
    ['first', 'Our first home', 'What was the first thing you bought for it?'],
    ['kin', 'My grandparents’ house', 'What was cooking in the kitchen?'],
    ['', 'Somewhere else', 'What do you remember best about it?'],
  ];
  const MOST = 24, WORDS = 1000, NAME = 60, NOW = new Date().getFullYear(), kind = k => KINDS.find(q => q[0] === k) || KINDS.at(-1);
  const called = p => p.t || kind(p.k)[1], asks = p => kind(p.k)[2], span = p => !p.a ? '' : p.b && p.b !== p.a ? `${p.a} to ${p.b}` : `${p.a}`;
  const order = L => [...L].sort((p, q) => (p.a || 9999) - (q.a || 9999));
  // whatever comes out of a link or out of storage is checked piece by piece: numbers in their range, text cut to length and only ever shown as text
  const text = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, n) : '', year = v => Number.isInteger(v) && v >= 1700 && v <= NOW + 1 ? v : 0;
  const good = o => { const la = +o.la, lo = +o.lo, a = year(o.a), b = year(o.b); return la > 24 && la < 49.7 && lo > -125 && lo < -66 ? { k: kind(o.k)[0], t: text(o.t, NAME).trim(), la: +la.toFixed(5), lo: +lo.toFixed(5), a: a || b, b: b && a && b < a ? a : b, w: text(o.w, WORDS).trim() } : null; };
  const list = L => (Array.isArray(L) ? L : []).slice(0, MOST).map(o => o && typeof o === 'object' ? good(o) : null).filter(Boolean);
  // --- the link ---
  const b64 = u => { let s = ''; u.forEach(c => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, bytes = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const through = async (u, way, most) => { const r = new Blob([u]).stream().pipeThrough(way).getReader(), out = []; let n = 0; for (let p; !(p = await r.read()).done;) { n += p.value.length; if (n > most) { r.cancel().catch(() => {}); throw Error('too long'); } out.push(p.value); } return new Uint8Array(await new Blob(out).arrayBuffer()); };
  const pack = async (by, L) => { const u = new TextEncoder().encode(JSON.stringify([1, by, L.map(p => [p.k, p.t, Math.round(p.la * 1e5), Math.round(p.lo * 1e5), p.a, p.b, p.w])])); try { return 'z' + b64(await through(u, new CompressionStream('deflate-raw'), 1e6)); } catch { return 'j' + b64(u); } };
  const unpack = async t => { const u = bytes(t.slice(1)), d = JSON.parse(new TextDecoder().decode(t[0] === 'z' ? await through(u, new DecompressionStream('deflate-raw'), 2e5) : u)); if (!Array.isArray(d) || d[0] !== 1 || !Array.isArray(d[2])) throw Error('not a list of places'); return { by: text(d[1], 40).trim(), L: list(d[2].map(q => Array.isArray(q) ? { k: q[0], t: q[1], la: q[2] / 1e5, lo: q[3] / 1e5, a: q[4], b: q[5], w: q[6] } : null)) }; };
  // --- which picture suits the years someone was there: one from those years, or else the closest one ---
  const off = (s, a, b) => s.year < a ? s.year - a : s.year > b ? s.year - b : 0;
  const cost = s => s.kind === 'photo' ? (s.air === 3 ? 3 : 0) + (s.less || 0) : s.kind === 'map' ? ({ 1: 1.5, 2: 4 }[s.cls] || 14) + (s.sheet.rough ? 4 : 0) : (s.wide ? 12 : 3) + (s.less || 0);
  const price = (s, p) => { const a = p.a || 1955, b = Math.max(a, p.b || a); return Math.abs(off(s, a, b)) + cost(s) + Math.abs(s.year - (a + b) / 2) * .05; };
  const rank = (L, p) => L.filter(s => s.kind !== 'today' && !s.bare).map(s => [price(s, p), s]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  return { KINDS, MOST, WORDS, NAME, called, asks, span, order, list, pack, unpack, off, price, rank, year };
})();

(window.EXTRAS ||= []).push(kit => {
  const { $, map, el, hear, tell, card, shut, every, go, pins, pin, loose, mark, unpin, jump, search, cur, last, watch, due, source } = kit, D = $('#mine'), body = D.querySelector('.body'), title = D.querySelector('h2'), keep = $('#keep'), wait = ms => new Promise(k => setTimeout(k, ms));
  const KEY = 'mine', store = (() => { try { return localStorage; } catch { return null; } })(); let kept = true;
  const load = () => { try { const d = JSON.parse(store.getItem(KEY)); return { by: String(d.by || '').slice(0, 40), L: Mine.list(d.L) }; } catch { return { by: '', L: [] }; } };
  let me = load(), on = null; // me: this person's own places. on: the place that is open on the map. { p, set, n, s: its picture, step: 'place' while the pin is being put, 'open' after }
  const save = () => { try { store.setItem(KEY, JSON.stringify(me)); kept = true; navigator.storage?.persist?.().catch(() => {}); } catch { kept = false; } };
  addEventListener('storage', e => { if (e.key === KEY && !on && !D.open) me = load(); });
  const button = (t, fn, cls) => { const b = el('button', t); b.type = 'button'; if (cls) b.className = cls; b.onclick = fn; return b; }, line = (t, cls) => { const p = el('p', t); if (cls) p.className = cls; return p; }, row = (...B) => { const r = el('div', '', 'row'); r.append(...B.filter(Boolean)); return r; };
  // one step at a time in the same window. The heading takes the focus, so a screen reader reads the new step
  const step = (h, ...out) => { title.textContent = h; title.tabIndex = -1; body.replaceChildren(...out.flat().filter(Boolean)); body.scrollTop = 0; if (!D.open) D.showModal(); title.focus({ preventScroll: true }); };
  const field = (label, o = {}) => { const w = el('label', '', 'field'), i = el(o.long ? 'textarea' : 'input'); w.append(el('span', label), i); if (o.year) { i.inputMode = 'numeric'; i.maxLength = 8; } else i.maxLength = o.most || 200; i.autocomplete = 'off'; if (o.long) i.rows = 5; if (o.ph) i.placeholder = o.ph; i.value = o.value || ''; w.input = i; return w; };
  const brief = t => t.length > 90 ? t.slice(0, 88).replace(/\s+\S*$/, '') + '…' : t;

  // --- the list ---------------------------------------------------------------------------------------------------------------
  const rows = set => set.L.map((p, n) => { const b = button('', () => open(set, n), 'spot'), d = el('div', '', 'item'); b.append(el('b', Mine.called(p))); if (p.a) b.append(el('span', Mine.span(p))); if (p.w) b.append(el('q', brief(p.w))); d.append(b); if (set === me) { const c = button('Change', () => form(p)); c.setAttribute('aria-label', `Change ${Mine.called(p)}`); d.append(c); } return d; });
  const kinds = then => { const d = el('div', '', 'kinds'); d.append(...Mine.KINDS.map(q => button(q[1], () => then({ k: q[0], t: '', w: '' })))); return d; };
  const home = () => {
    if (on) shut(); me.L = Mine.order(me.L);
    if (!me.L.length) { step('My places', line('Put the places from your life on the old maps. Each one opens on the map or photo closest to your years there.'), line('Start with one:', 'lead'), kinds(form), line('They stay on this phone. Nobody else sees them unless you send them.', 'fine')); return; }
    step('My places', rows(me), row(me.L.length < Mine.MOST && button('Add a place', () => step('Which place?', kinds(form)), 'main'), button('Send to family', give), button('Print', paper)), line(kept ? 'They’re kept in this browser, on this phone only. Phones sometimes clear that on their own, so send the link to yourself too. Opening it brings everything back.' : 'This browser isn’t keeping what you add. Send yourself the link before you close the page.', 'fine'));
  };

  // --- where and when -----------------------------------------------------------------------------------------------------------
  // p: a new place, one that already has its spot (from a pin), or one of the list to change
  const form = p => {
    const old = me.L.includes(p), set = p.la !== undefined, name = !p.k && field('What do you call it?', { value: p.t, most: Mine.NAME, ph: 'The drive-in' }), from = field('From', { year: 1, value: p.a, ph: '1948' }), to = field('To', { year: 1, value: p.b !== p.a && p.b, ph: '1962' }), at = (old || !set) && field(old ? 'Another address or town (if it’s wrong)' : 'Where was it?', { ph: 'Address or town' }), note = line('', 'bad'), found = el('div', '', 'found'), two = el('div', '', 'two'); two.append(from, to); note.setAttribute('role', 'alert'); note.hidden = true;
    const bad = (t, f) => { note.textContent = t; note.hidden = false; f?.input.focus(); return false; };
    const read = f => { const t = f.input.value.replace(/\D/g, ''); return !t ? 0 : Mine.year(t.length === 2 ? 1900 + +t : +t) || -1; }; // 1948, or just 48
    const take = () => { const a = read(from), b = read(to); if (name && !name.input.value.trim()) return bad('Give it a name first.', name); if (a < 0) return bad('Type the year with four numbers, like 1948.', from); if (b < 0) return bad('Type the year with four numbers, like 1962.', to); if (!a && !b) return bad('About what year was it? A rough guess is fine.', from); p.a = Math.min(a || b, b || a); p.b = Math.max(a, b); if (name) p.t = name.input.value.trim().slice(0, Mine.NAME); note.hidden = true; return true; };
    const put = (r, hunt) => { D.close(); place(old ? p : Object.assign(p, { la: r.lat, lo: r.lon }), old ? { la: r.lat, lo: r.lon } : p, /town|zip|county|road/.test(r.kind), hunt); };
    // hunt: they want to point to it, so a town is enough to get the map there
    const look = async hunt => {
      if (!take()) return; const q = at ? at.input.value.trim() : ''; if (!q) { if (hunt) { D.close(); place(p, set ? p : null, false, !set); } else if (set) add(p); else bad('Type an address or a town, or point to it on the map.', at); return; }
      found.replaceChildren(line('Looking…')); let r; try { r = await search(q); } catch { r = { list: [], fail: true }; } if (!body.contains(found)) return; found.replaceChildren();
      if (!r.list.length) { bad(r.fail ? 'The search didn’t answer. Try again in a minute.' : 'Nothing found. Check the spelling and add the town and state, or point to it on the map.', at); return; }
      if (r.direct || r.list.length === 1) { put(r.list[0], hunt); return; }
      const L = r.list.slice(0, 6).map(m => { const b = button('', () => put(m, hunt), 'spot'); b.append(el('b', m.title || m.name)); if (m.sub) b.append(el('span', m.sub)); return b; }); found.replaceChildren(line('Which one?', 'lead'), ...L); L[0].focus();
    };
    if (at) { at.input.enterKeyHint = 'search'; at.input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); look(); } }; }
    step(old ? Mine.called(p) : kindName(p), name, line('About when was that? Rough is fine.', 'lead'), two, at, note, found, row(button(set ? 'Save' : 'Show me', () => look(), 'main'), at && button(old ? 'Move the pin' : 'Point to it on the map', () => look(true)), old && button('Remove', () => { const n = me.L.indexOf(p); me.L.splice(n, 1); save(); D.close(); if (on) shut(); unpin(); tell(`Removed: ${Mine.called(p)}.`, 'Undo', () => { me.L.push(p); save(); home(); }, 20000); })));
  }, kindName = p => Mine.KINDS.find(q => q[0] === p.k)[1];
  const add = p => { if (!me.L.includes(p)) me.L.push(p); me.L = Mine.order(me.L); save(); open(me, me.L.indexOf(p)); };

  // --- on the map ---------------------------------------------------------------------------------------------------------------
  let busy = 0; const name = s => `${s.name || s.year} ${s.kind === 'photo' ? 'photo' : 'map'}`;
  const show = (h, p, extra, state) => { card(h, p, false, extra, () => { on = null; busy++; loose(); $('#card').classList.remove('mine'); look(); }); on = state; $('#card').classList.add('mine'); look(); seen(); };
  // the pin stays in the part of the map that the card leaves free
  const seen = () => { const q = pin(); if (!q) return; const m = $('#map').getBoundingClientRect(), end = $('#card').getBoundingClientRect().top - m.top, y = map.latLngToContainerPoint([q.la, q.lo]).y, top = 110; if (y > end - 8 || y < top) map.panBy([0, Math.round(y - Math.max(top, end - (end - 60) * .35))], { animate: false }); };
  // the picture for those years. The lists for a new part of the country can still be on their way, and some photos have holes: wait a little for both
  const best = async (p, my, fine = () => true, long = 8000) => {
    const end = Date.now() + long, over = () => my !== undefined && my !== busy; let L = []; for (;;) { L = await every(p.la, p.lo).catch(() => []); if (over()) return null; if (!due(p.la, p.lo) || Date.now() > end) break; await wait(150); }
    for (const s of Mine.rank(L.filter(fine), p).slice(0, 12)) { let ok = s.check ? s.check(true) : true; while (ok === null && Date.now() < end) { await wait(150); if (over()) return null; ok = s.check(true); } if (ok !== false) return s; } return null;
  };
  // go to a spot at the years of p. wide: only the town is known so far
  const view = async (p, q, wide) => {
    const my = ++busy; mark(q.la, q.lo, true); jump(q.la, q.lo, wide ? 15 : Math.max(16.4, Math.min(17, map.getZoom())), p.a); // right in the middle: some photos are only worked out for the middle of the screen
     const s = await best({ ...q, a: p.a, b: p.b }, my); if (my !== busy || !s) return null;
    go(s, () => { jump(q.la, q.lo, wide ? 15 : s.kind === 'map' ? { 1: 16.2, 2: 15 }[s.cls] || 15 : 16.8, s.year); mark(q.la, q.lo, true); }); return s;
  };
  // is the pin right? q: where to look. hunt: they will point to it, so the first tap sets the pin
  const place = async (p, q, wide, hunt) => {
    const state = { p, step: 'place' }, ok = button('That’s the spot', () => { const c = pin(); if (!c) { tell('Tap the map where it was first.', '', null, 6000); return; } p.la = +c.la.toFixed(5); p.lo = +c.lo.toFixed(5); add(p); }), say = (h, t) => { show(h, t, [row(ok)], state); loose(); };
    if (hunt && !q) { busy++; unpin(); say('Show me where it was', 'Move the map there, then tap the exact spot.'); return; }
    say('Is this the spot?', 'If not, tap the map right where it was.'); const s = await view(p, q, wide); if (on !== state) return; say('Is this the spot?', `${s ? `This is the ${name(s)}. ` : ''}If the pin is off, tap the map right where it was.`);
  };
  pins.push(() => { if (on?.step === 'place' && pin()) $('#card h2').textContent = 'Is this the spot?'; });
  // how the picture fits the years, in words
  const fits = (p, s) => { const what = name(s), d = p.a ? Mine.off(s, p.a, Math.max(p.a, p.b)) : 0, n = Math.abs(d); return !p.a ? `This is the ${what}.` : `${Mine.span(p)}. ${!d ? `This is the ${what}.` : `The closest here is the ${what}, ${n} year${n === 1 ? '' : 's'} ${d < 0 ? 'before' : 'after'}.`}`; };
  const open = async (set, n) => {
    const p = set.L[n]; if (!p) return; if (D.open) D.close(); const mine = set === me, state = { p, set, n, step: 'open', s: null, none: false }, h = Mine.called(p), next = set.L[n + 1];
    const draw = () => {
      const s = state.s, flip = s && button(flips(s, cur()), () => { if (cur()?.kind === 'today') go(s, () => {}); else last(); }), on1 = next ? button('Next place', () => open(set, n + 1)) : set.L.length > 1 && button('Back to the list', () => mine ? home() : theirs(set)), words = mine && button(p.w ? 'Change the words' : 'Write it down', () => write(p)); if (flip) flip.dataset.flip = 1;
      show(h, s ? fits(p, s) : state.none ? 'There’s no old map or photo from around then here.' : 'Finding the closest map…', [p.w ? el('blockquote', p.w) : mine && line(Mine.asks(p), 'ask'), row(...(p.w ? [on1, flip, words] : [words, flip, on1]))].filter(Boolean), state);
    };
    draw(); const s = await view(p, p); if (on !== state) return; state.s = s; state.none = !s; draw();
  }, flips = (s, c) => c?.kind === 'today' ? `Back to ${s.name || s.year}` : 'See it today';
  watch.push(c => { const b = on?.s && $('#card').querySelector('[data-flip]'); if (b) b.textContent = flips(on.s, c); });
  const write = p => {
    const f = field(Mine.asks(p), { long: 1, value: p.w, most: Mine.WORDS }), end = () => { p.w = f.input.value.trim().slice(0, Mine.WORDS); save(); }; let T = 0; f.input.oninput = () => { clearTimeout(T); T = setTimeout(end, 400); }; f.input.onblur = end;
    step(Mine.called(p), f, line('Or anything else you remember. Easier to talk? Tap the microphone on your keyboard, and it types what you say.', 'fine'), row(button('Done', () => { clearTimeout(T); end(); open(me, me.L.indexOf(p)); }, 'main'))); f.input.focus();
  };

  // a list of the places to tick, all ticked at first
  const ticks = () => { const pick = new Set(me.L); return [pick, me.L.map(p => { const b = button('', () => { const was = b.getAttribute('aria-pressed') === 'true'; b.setAttribute('aria-pressed', !was); was ? pick.delete(p) : pick.add(p); }, 'check'), t = el('span'); t.append(el('b', [Mine.called(p), Mine.span(p)].filter(Boolean).join(', '))); if (p.w) t.append(el('q', brief(p.w))); b.setAttribute('aria-pressed', true); b.append(el('i'), t); return b; })]; };

  // --- sending ------------------------------------------------------------------------------------------------------------------
  const give = () => {
    const [pick, checks] = ticks(), who = field('Your name, so they know who it’s from', { value: me.by, most: 40, ph: 'Grandma' }), size = line('', 'fine'); size.setAttribute('role', 'status');

    const url = async () => { me.by = who.input.value.trim().slice(0, 40); save(); const u = `${location.href.split('#')[0]}#mine=${await Mine.pack(me.by, me.L.filter(p => pick.has(p)))}`; size.textContent = u.length > 1900 ? 'It’s a long link, because everything is inside it. Email is the safest way to send it.' : ''; return u; }, none = () => pick.size ? false : (size.textContent = 'Tick at least one place.', true);
    const copy = button('Copy the link', async () => { if (none()) return; const u = await url(); try { await navigator.clipboard.writeText(u); copy.textContent = 'Copied'; hear('Copied.'); setTimeout(() => { copy.textContent = 'Copy the link'; }, 4000); } catch { const i = el('input'); i.value = u; i.readOnly = true; i.setAttribute('aria-label', 'The link'); copy.replaceWith(i); i.select(); } });
    const send = navigator.share && button('Send the link', async () => { if (none()) return; const u = await url(); try { await navigator.share({ title: 'My places', text: 'Places from my life, on old maps.', url: u }); } catch (e) { if (e.name !== 'AbortError') copy.click(); } }, 'main'); if (!send) copy.className = 'main';
    step('Send to family', line('This makes a link with your places and your words inside. Anyone who has the link can see them.'), ...checks, line('Banks sometimes ask for your first street or school as a security question. Untick anything you want to keep to yourself.', 'warn'), who, row(send, copy, button('Back', home)), size);
  };

  // --- on paper -----------------------------------------------------------------------------------------------------------------------
  const paper = () => {
    const [pick, checks] = ticks(), say = line(''), go1 = button('Make the pages', () => pages(me.L.filter(p => pick.has(p)))), pic = 'Each place gets its own page: the old picture, today’s picture and your words. A place with no words gets lines to write on by hand.'; say.setAttribute('role', 'status'); go1.className = 'main'; const run = go1.onclick; go1.onclick = () => pick.size ? run() : say.textContent = 'Tick at least one place.';
    step('Print', line(pic), ...checks, say, row(go1, button('Back', home)));
  };
  // the old picture for a page: from their years or close to them, and filling the frame. Half an empty picture counts as much as 20 years off
  const framed = async (p, stop) => {
    const t0 = Date.now(), tried = new Set(); let top = null, s = await best(p, undefined, undefined, 25000); const other = !!s?.np; if (other) s = null;
    for (let n = 0; n < 5 && !stop.gone && (!top || Date.now() - t0 < 30000); n++) {
      s ||= await best(p, undefined, x => !x.np && !tried.has(x.key), 25000); if (!s) break; tried.add(s.key); const price = Mine.price(s, p); if (top && price >= top.all) break;
      try { const then = await Paper.frame({ la: p.la, lo: p.lo, old: s, ...source(s), stop }), all = price + then.bare * 40; if (!top || all < top.all) top = { old: s, then, all, other }; if (then.bare < .08) break; } catch (e) { console.warn('print', s.key, e.message); } s = null;
    } return top;
  };
  let made = []; const pages = async L => {
    const stop = { gone: false }, say = line(''), shelf = el('div', '', 'pages'), acts = row(button('Back', () => { stop.gone = true; paper(); })); say.setAttribute('role', 'status'); made.forEach(m => URL.revokeObjectURL(m.u)); made = []; step('Print', say, shelf, acts); D.addEventListener('close', () => { stop.gone = true; }, { once: true });
    let other = false; const short = []; for (const [i, p] of L.entries()) { say.textContent = `Making page ${i + 1} of ${L.length}…`; let blob = null; try { jump(p.la, p.lo, 16.4, p.a); await wait(200); /* the map goes there too, behind the window: some photos are only worked out for the middle of the screen */ const f = await framed(p, stop); if (stop.gone) return; if (f) { other ||= f.other; blob = await Paper.make({ title: Mine.called(p), years: Mine.span(p), words: p.w, ask: Mine.asks(p), la: p.la, lo: p.lo, old: f.old, then: f.then, ...source(f.old), stop }); } } catch (e) { console.warn('print', e.message); } if (stop.gone) return; if (!blob) { short.push(Mine.called(p)); continue; }
      const u = URL.createObjectURL(blob), im = el('img'); im.src = u; im.alt = `The page for ${Mine.called(p)}`; made.push({ u, blob, n: `my-places-${made.length + 1}.jpg` }); shelf.append(im); }
    if (!made.length) { say.textContent = 'The pictures didn’t come. Try again in a minute.'; acts.prepend(button('Try again', () => pages(L))); return; }
    const files = made.map(m => new File([m.blob], m.n, { type: 'image/jpeg' })), can = navigator.canShare?.({ files }); say.textContent = `${short.length ? `No picture came for ${short.join(' and ')}. ` : ''}${made.length === 1 ? 'The page is' : 'The pages are'} ready. Print on letter paper and cut at the corner marks to fit an 8 by 10 frame. No printer? Save the ${made.length === 1 ? 'picture' : 'pictures'}, and a drugstore photo counter can make 8 by 10 prints.${other ? ' Not every owner lets their pictures be printed, so a page can show another year than the screen does.' : ''}`;
    const save = button(made.length === 1 ? 'Save the picture' : 'Save the pictures', async () => { if (can) { try { await navigator.share({ files }); } catch {} return; } for (const m of made) { const a = el('a'); a.href = m.u; a.download = m.n; a.click(); await wait(300); } }); acts.prepend(button('Print', () => Paper.print(made.map(m => m.u)), 'main'), save); hear(say.textContent);
  };

  // --- places someone sent ----------------------------------------------------------------------------------------------------------
  const theirs = set => {
    const same = p => [p.k, p.t, p.la, p.lo].join(), many = set.L.length;
    step(set.by ? `From ${set.by}` : 'Places someone sent you', line(many === 1 ? 'A place from their life, on the old map closest to those years.' : `${many} places from their life, each on the old map closest to those years.`), row(button('Show me', () => open(set, 0), 'main')), rows(set), line('Are these your own, from another phone or browser?', 'fine'), row(button('Put them back in My places', () => { const has = new Set(me.L.map(same)); me.L = Mine.order([...me.L, ...set.L.filter(p => !has.has(same(p))).slice(0, Mine.MOST - me.L.length).map(p => ({ ...p }))]); me.by ||= set.by; save(); home(); })));
  };
  const come = async () => {
    const m = location.hash.match(/^#mine=([zj][\w-]+)$/); if (!m) return; try { history.replaceState(null, '', location.pathname + location.search); } catch {} // the address bar stays plain, as with every link here
    try { const d = await Mine.unpack(m[1]); if (!d.L.length) throw Error('empty'); shut(); theirs({ by: d.by, L: Mine.order(d.L) }); } catch (e) { console.warn('places', e.message); tell('That link is broken or was cut short. Ask them to send it again, by email if they can.', '', null, 15000); }
  };
  addEventListener('hashchange', come); setTimeout(come, 0);

  document.querySelectorAll('.mineb').forEach(b => { b.hidden = false; b.onclick = () => { if ($('#list').open) $('#list').close(); home(); }; });
  // a pin on the map can be kept straight away
  const look = () => { keep.hidden = !pin() || !!on; }; pins.push(look); keep.onclick = () => { const q = pin(); if (q) step('Which place is this?', kinds(p => form({ ...p, la: +q.la.toFixed(5), lo: +q.lo.toFixed(5) }))); };
  return { get me() { return me; }, get on() { return on; }, home, best, open };
});
