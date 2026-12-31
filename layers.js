// Layers: everything that can be drawn over the map, as small pictures in one panel. The map stays in sight above it and changes with every tap.
(window.EXTRAS ||= []).push(kit => {
  const { $, el } = kit, D = $('#tiles'), b = $('#layers'), n = b.querySelector('b'), T = [...D.querySelectorAll('.tile')], on = t => t.getAttribute('aria-pressed') === 'true';
  // what is special where you are also gets a button on the map: the first one there is, and any other that is on
  const S = ['shore', 'beach', 'water', 'roads'].map(k => { const t = $('#' + k), c = el('button', '', 'tick'); c.type = 'button'; c.hidden = true; c.dataset.of = k; c.append(el('i'), t.textContent); c.insertAdjacentHTML('beforeend', { shore: '<svg class="dash" viewBox="0 0 30 8" aria-hidden="true"><path d="M0 4h30"/></svg>', beach: '<svg class="sea" viewBox="0 0 26 18" aria-hidden="true"><path class="w" d="M.75.75h24.5v16.5H.75z"/><path class="s" d="M.75.75h15q-7 4-3.500 8.250t-3.500 8.250h-8z"/><path class="t" d="M4 4.500h.01M8.500 5.500h.01M4.500 9.500h.01M8.500 10.500h.01M4 14h.01M7.500 14.500h.01"/></svg>', water: '<svg class="sea" viewBox="0 0 26 18" aria-hidden="true"><path class="w" d="M.75.75h24.5v16.5H.75z"/><path d="M3 6.5q2.5-3 5 0t5 0 5 0 5 0M3 12.5q2.5-3 5 0t5 0 5 0 5 0"/></svg>', roads: '<svg class="hwy" viewBox="0 0 26 18" aria-hidden="true"><path class="a" d="M0 2.5h26v13H0z"/><path class="e" d="M0 2.5h26M0 15.5h26"/><path class="d" d="M2 9h22"/></svg>' }[k]); c.onclick = () => t.click(); return [t, c]; });
  $('#chips').replaceChildren(...S.map(s => s[1]));
  const draw = () => {
    const k = T.filter(t => !t.hidden && on(t)).length; n.hidden = !k; n.textContent = k || ''; b.setAttribute('aria-label', k ? `Layers, ${k} on` : 'Layers');
    let first = true; S.forEach(([t, c]) => { const show = !t.hidden && (first || on(t)); if (!t.hidden) first = false; if (c.hidden === show) c.hidden = !show; c.setAttribute('aria-pressed', on(t)); });
  };
  const O = new MutationObserver(draw); T.forEach(t => O.observe(t, { attributes: true, attributeFilter: ['hidden', 'aria-pressed'] })); draw();
  // on a wide screen the panel stands where the button is, on a phone it comes up from the bottom
  b.onclick = () => { D.style.setProperty('--b', `${Math.max(10, innerHeight - b.getBoundingClientRect().bottom)}px`); D.showModal(); D.querySelector('.body').scrollTop = 0; };
  return { name: 'layers', open: () => b.click() };
});
