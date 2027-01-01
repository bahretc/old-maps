// Keeps this page on the phone after the first visit, so it opens at once, also without a signal. It only looks after the page's own files: map pictures come straight from their servers.
// Every upload has its own version with its own two shelves: PAGE holds what every visit needs, LIST holds the lists (what maps there are, history, roads) as they are used. Nothing on them changes within a version.
const V = 'b71dbf1ffb', PAGE = 'page-' + V, LIST = 'list-' + V, HOME = new URL('./', location).href, FIRST = ["./","fast/core-640be0a0a0.js","fast/later-7b2bfd8aec.js","fast/game-1981cf7a51.js","open/nc-bushnell.webp","font/overpass-1.woff2","icon.svg","app.webmanifest","icon-192.png"], SKIP = /\/(guess\/.*\.(webp|avif|jpg)|icon-512|icon-mask|page\.html|sw\.js|README)/, MOST = 700;
const page = q => q.mode === 'navigate' && ((q.url.split('#')[0] === HOME) || q.url.startsWith(HOME + 'index.html') || q.url.startsWith(HOME + '?'));
addEventListener('install', e => {
  // where the browser can, requests to other servers don't pass through here at all
  try { e.addRoutes?.([{ condition: { not: { urlPattern: HOME + '*' } }, source: 'network' }]).catch(() => {}); } catch {}
  e.waitUntil((async () => {
    const c = await caches.open(PAGE);
    await Promise.all(FIRST.map(async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw Error(u); if (u === './' && !(await r.clone().text()).includes('core-640be0a0a0.js')) throw Error('the page and this file are from different uploads, try again later'); await c.put(new URL(u, HOME).href, r); }));
  })());
});
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (/^(page|list)-/.test(k) && k !== PAGE && k !== LIST) await caches.delete(k); await clients.claim(); })()));
addEventListener('message', e => { if (e.data === 'go') skipWaiting(); });
// kept: how many lists went onto the shelf since this program started. Now and then the oldest ones make room
let kept = 0; const keep = async (u, r) => { const c = await caches.open(LIST); await c.put(u, r); if (++kept % 50) return; const k = await c.keys(); for (let i = 0; i < k.length - MOST; i++) await c.delete(k[i]); };
addEventListener('fetch', e => {
  const q = e.request, u = q.url.split('#')[0]; if (q.method !== 'GET' || !u.startsWith(HOME) || q.headers.has('range') || q.cache === 'no-store') return;
  const own = page(q); if (!own && (SKIP.test(u) || u.includes('?'))) return;
  e.respondWith((async () => {
    const at = own ? HOME : u, had = await (await caches.open(PAGE)).match(at) || !own && await (await caches.open(LIST)).match(at); if (had) return had;
    const r = await fetch(q); if (r.ok && r.type === 'basic' && !own) e.waitUntil(keep(u, r.clone()).catch(() => {})); return r;
  })());
});
