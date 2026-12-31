
// A page to print for one of My places: the old picture, today's below it, the years and the words. 8 by 10 inches at 300 dots an inch,
// so it fits letter paper and a common frame, and a photo counter can print it too. Made on the phone.
const Paper = (() => {
  const W = 2400, H = 3000, EDGE = 110, big = Sends(2178, 1372), small = Sends(1044, 656), face = (px, w) => `${w} ${px}px Overpass, sans-serif`, wait = ms => new Promise(k => setTimeout(k, ms));
  // text in lines no wider than wide. A word that is too long on its own is cut
  const lines = (g, text, wide) => text.split('\n').flatMap(part => { const out = []; let cur = ''; for (let w of part.split(/\s+/).filter(Boolean)) { while (g.measureText(w).width > wide) { let n = w.length; while (n > 1 && g.measureText(w.slice(0, n)).width > wide) n--; if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, n)); w = w.slice(n); } const t = cur ? `${cur} ${w}` : w; if (cur && g.measureText(t).width > wide) { out.push(cur); cur = w; } else cur = t; } out.push(cur); return out; });
  const tag = (g, text, x, y, px) => { g.font = face(px, 750); const w = g.measureText(text).width + px * .8; g.fillStyle = '#fff'; g.fillRect(x, y, w, px * 1.45); g.fillStyle = '#111'; g.textBaseline = 'middle'; g.fillText(text, x + px * .4, y + px * .78); };
  const job = stop => ({ who: stop, heard: Date.now() }), late = p => { p.catch(() => {}); return Promise.race([p, wait(45000).then(() => { throw Error('late'); })]); };
  // how much of a picture is empty, 0 to 1: some photos end right beside the spot
  const bare = c => { const w = 66, h = 42, t = document.createElement('canvas'); t.width = w; t.height = h; const g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += Math.abs(d[i] - 223) + Math.abs(d[i + 1] - 226) + Math.abs(d[i + 2] - 228) < 5; return n / (w * h); };
  // the old map or photo for the page. sheets: the government maps for a box. stop.gone: they gave up
  const frame = async ({ la, lo, old, sheets, stop }) => {
    const usual = old.kind === 'map' ? { 1: 2300, 2: 5200 }[old.cls] || 9000 : old.wide ? 7000 : old.kind === 'plan' && !old.fire ? 1000 : Math.max(520, Math.min(1500, 300 * (old.grain || 0))), wide = Math.min(12000, Math.max(usual, old.max ? 1000 * 156543 * Math.cos(la * Math.PI / 180) / 2 ** old.max : 0)), b = big.ground(la, lo, wide, [la, lo], true), { c } = await late(old.sheet ? big.map(old, ...sheets(b), b, job(stop)).then(c => ({ c })) : big.photo(old, b, job(stop))); return { c, b, bare: bare(c) };
  };
  // then: that picture. credit: whose it is. sharp: today's photo
  const make = async ({ title, years, words, ask, la, lo, old, then: { c: then, b }, sharp, credit, home, stop }) => {
    const [{ c: today }] = await late(Promise.all([small.photo({ kind: 'today', sharp }, b, job(stop)), document.fonts?.load(face(100, 750)).catch(() => {})]));
    const out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#111'; g.textBaseline = 'alphabetic';
    let px = 124; do g.font = face(px, 750); while (g.measureText(title).width > W - 2 * EDGE && --px > 70); g.fillText(title, EDGE, 214); if (years) { g.font = face(78, 500); g.fillText(years, EDGE, 322); }
    const Y = 372, low = Y + 1372 + 60, [x, y] = big.at(la, lo, b); g.drawImage(then, EDGE, Y); big.pinAt(g, EDGE + x, Y + y); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(EDGE, Y, 2178, 1372); tag(g, String(old.name || old.year), EDGE + 2, Y + 2, 92); big.bar(g, b, la, 1372, 1.5, EDGE, Y);
    g.drawImage(today, EDGE, low); const s = 1044 / 2178; g.save(); g.translate(EDGE + x * s, low + y * s); g.scale(.62, .62); big.pinAt(g, 0, 0); g.restore(); g.strokeRect(EDGE, low, 1044, 656); tag(g, 'Today', EDGE + 2, low + 2, 62);
    // the words beside today's picture, as large as they fit. Nothing written: the question, with lines to write on by hand
    const X = EDGE + 1044 + 76, wideT = W - EDGE - X, tall = H - 260 - low; g.fillStyle = '#111';
    if (words) { let L, size = 68; for (;; size -= 2) { g.font = face(size, 500); L = lines(g, words, wideT); if (L.length * size * 1.36 <= tall || size <= 38) break; } L.slice(0, Math.floor(tall / (size * 1.36))).forEach((t, i) => g.fillText(t, X, low + size * .82 + i * size * 1.36)); }
    else { g.font = face(60, 700); const L = lines(g, ask, wideT); L.forEach((t, i) => g.fillText(t, X, low + 50 + i * 78)); g.fillStyle = '#777'; for (let q = low + 50 + L.length * 78 + 90; q < low + tall; q += 118) g.fillRect(X, q, wideT, 3); }
    g.font = face(40, 500); g.fillStyle = '#333'; const foot = lines(g, `${credit}${home ? ` Made at ${home}` : ''}`, W - 2 * EDGE).slice(0, 3); foot.forEach((t, i) => g.fillText(t, EDGE, H - 90 - (foot.length - 1 - i) * 52));
    return new Promise((ok, no) => out.toBlob(q => q ? ok(q) : no(Error('picture')), 'image/jpeg', .92));
  };
  // the pages go into a part of the page that only shows on paper
  const print = async urls => { document.querySelector('#paper')?.remove(); const d = document.createElement('div'); d.id = 'paper'; urls.forEach(u => { const s = document.createElement('div'), im = document.createElement('img'); im.src = u; im.alt = ''; s.append(im, ...[0, 1, 2, 3].map(() => document.createElement('i'))); d.append(s); }); document.body.append(d); await Promise.all([...d.querySelectorAll('img')].map(i => i.decode().catch(() => {}))); window.print(); };
  return { frame, make, print };
})();
