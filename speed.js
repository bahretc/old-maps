// "Speed on this phone" at the bottom of About: how fast the page opens and answers here, and whether it ever crashed. The numbers are kept on this phone only. Nothing sends them anywhere.
(window.EXTRAS ||= []).push(kit => {
  const { el } = kit, M = window.MARKS; if (!M || !kit.foot) return; let D = {}; try { D = JSON.parse(localStorage.getItem('speed')) || {}; } catch {}
  D = { visits: 0, crashes: 0, seen: [], whole: [], years: [], got: 0, lost: 0, errors: 0, stutter: 0, froze: 0, open: {}, ...D };
  const id = Math.random().toString(36).slice(2, 8), save = () => { try { localStorage.setItem('speed', JSON.stringify(D)); } catch {} }, add = (k, v, n) => { D[k].push(Math.round(v)); D[k].splice(0, Math.max(0, D[k].length - n)); };
  // A visit that ended in a crash never said goodbye: its mark is still there, but the lock that a living page holds is gone
  navigator.locks?.request('open-' + id, () => new Promise(() => {})).catch(() => {});
  navigator.locks?.query().then(q => { const alive = new Set(q.held.map(l => l.name)); Object.keys(D.open).forEach(k => { if (k !== id && !alive.has('open-' + k)) { D.crashes++; delete D.open[k]; } }); save(); }).catch(() => {});
  D.visits++; D.open[id] = 1; save(); let slow = 0, froze = 0, kind = ''; const seen = new Set();
  try { const T = PerformanceObserver.supportedEntryTypes || []; kind = T.includes('long-animation-frame') ? 'long-animation-frame' : T.includes('longtask') ? 'longtask' : ''; if (kind) new PerformanceObserver(l => l.getEntries().forEach(e => { if (e.startTime < 3000 || document.hidden) return; if (e.duration > 700) froze++; else if (e.duration > 150) slow++; })).observe({ type: kind, buffered: true }); } catch {}
  // note: what this visit has to say since the last time
  const note = () => { if (M.first && !M.hid && !seen.has('first')) { seen.add('first'); add('seen', M.first, 30); } if (M.whole && !M.hid && !seen.has('whole')) { seen.add('whole'); add('whole', M.whole, 30); } M.years.splice(0).forEach(v => add('years', v, 200)); for (const k of ['got', 'lost', 'errors']) { D[k] += M[k]; M[k] = 0; } D.stutter += slow; D.froze += froze; slow = froze = 0; };
  const rest = () => { note(); if (document.hidden) delete D.open[id]; else D.open[id] = 1; save(); }; document.addEventListener('visibilitychange', rest); addEventListener('pagehide', () => { note(); delete D.open[id]; save(); }); addEventListener('pageshow', e => { if (e.persisted) rest(); });
  const at = (L, q) => { const S = [...L].sort((a, b) => a - b); return S.length ? S[Math.min(S.length - 1, Math.floor(S.length * q))] : 0; }, sec = v => v < 950 ? `${Math.max(.1, Math.round(v / 100) / 10).toFixed(1)} seconds` : `${(v / 1000).toFixed(1)} seconds`;
  kit.foot.push(() => {
    const box = el('div'), b = el('button', 'Speed on this phone', 'check'); b.type = 'button'; b.setAttribute('aria-expanded', false); const out = el('div'); out.hidden = true; box.append(b, out);
    b.onclick = async () => {
      if (!out.hidden) { out.hidden = true; b.setAttribute('aria-expanded', false); return; } note(); save(); const L = [], y = D.years;
      if (D.seen.length) L.push(['There is a map to look at after', `${sec(at(D.seen, .5))}, at worst ${sec(at(D.seen, .95))}`]); if (D.whole.length) L.push(['The first map is sharp after', `${sec(at(D.whole, .5))}, at worst ${sec(at(D.whole, .95))}`]);
      if (y.length) L.push(['Another year is there after', `${sec(at(y, .5))}, for 19 of 20 taps within ${sec(at(y, .95))}`], ['Years that came within half a second', `${y.filter(v => v <= 500).length} of ${y.length}`]);
      L.push(['Pictures that never came', `${D.lost.toLocaleString('en-US')} of ${(D.got + D.lost).toLocaleString('en-US')}`]); if (kind) L.push(['Times the page stuttered', `${D.stutter}`], ['Times it froze for over 0.7 seconds', `${D.froze}`]);
      L.push(['Visits that ended in a crash', `${D.crashes} of ${D.visits}`], ['Errors in the program', `${D.errors}`]); let use = 0; try { use = (await navigator.storage.estimate()).usage || 0; } catch {} if (use) L.push(['Kept on this phone', `${use < 1e6 ? 'under 1' : Math.round(use / 1e6)} MB of maps and lists`]);
      const t = el('dl'); L.forEach(([a, c]) => t.append(el('dt', a), el('dd', c))); const say = el('p', `Your last visits on this phone. These numbers stay here and are never sent anywhere.`), acts = el('div', '', 'acts'), copy = el('button', 'Copy'), again = el('button', 'Start over'); copy.type = again.type = 'button';
      copy.onclick = async () => { const s = L.map(l => l.join(': ')).join('\n') + `\n${navigator.userAgent}`; try { await navigator.clipboard.writeText(s); copy.textContent = 'Copied'; } catch { copy.textContent = 'Couldn’t copy'; } kit.hear(copy.textContent); setTimeout(() => { copy.textContent = 'Copy'; }, 3000); };
      again.onclick = () => { D = { visits: 1, crashes: 0, seen: [], whole: [], years: [], got: 0, lost: 0, errors: 0, stutter: 0, froze: 0, open: D.open }; save(); out.hidden = true; b.setAttribute('aria-expanded', false); kit.hear('Started over'); };
      acts.append(copy, again); out.replaceChildren(say, t, acts); out.hidden = false; b.setAttribute('aria-expanded', true); out.scrollIntoView({ block: 'nearest', behavior: kit.CALM ? 'auto' : 'smooth' });
    }; return box;
  });
});
