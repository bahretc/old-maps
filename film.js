// Lines one old photo up with a picture of the same ground that is already in place. No libraries, no page: only numbers in and numbers out.
function filmCore() {
  const rad = Math.PI / 180, IN = 9.06 * 0.3048;             // the picture on the film is 9.06 inches wide; a photo's scale is given in feet per inch
  const F32 = n => new Float32Array(n);

  // ---- pictures as plain arrays of brightness
  function shrink(p, k) {                                    // every k x k pixels become one
    if (k <= 1) return p;
    const w = p.w / k | 0, h = p.h / k | 0, a = F32(w * h), q = 1 / (k * k);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < k; j++) { let o = (y * k + j) * p.w + x * k; for (let i = 0; i < k; i++) s += p.a[o++]; } a[y * w + x] = s * q; }
    return { a, w, h };
  }
  function at(p, x, y) {                                     // between the pixels; -1 outside
    const i = Math.floor(x), j = Math.floor(y), w = p.w; if (i < 0 || j < 0 || i >= w - 1 || j >= p.h - 1) return -1;
    const fx = x - i, fy = y - j, o = j * w + i, a = p.a; return (a[o] * (1 - fx) + a[o + 1] * fx) * (1 - fy) + (a[o + w] * (1 - fx) + a[o + w + 1] * fx) * fy;
  }

  // ---- the picture inside the scan: a turned square on a black sheet, with writing and clocks around it.
  // A side is a line where, almost all along it, the inside is brighter than the outside.
  function side(p, th, cx, cy, u0, du, nu, half, gap, n, cap) {
    const c = Math.cos(th), s = Math.sin(th), out = F32(nu);
    for (let k = 0; k < nu; k++) {
      const u = u0 + k * du; let sum = 0, m = 0;
      for (let i = 0; i < n; i++) {
        const v = (i + 0.5) / n * 2 * half - half, a = at(p, cx + (u - gap) * c - v * s, cy + (u - gap) * s + v * c); if (a < 0) continue;
        const b = at(p, cx + (u + gap) * c - v * s, cy + (u + gap) * s + v * c); if (b < 0) continue;
        const d = a - b; sum += d > cap ? cap : d < -cap ? -cap : d; m++;
      }
      out[k] = m > n * 0.6 ? sum / m / cap : 0;
    }
    return out;
  }
  const top = a => { let m = -9; for (const v of a) if (v > m) m = v; return m; };
  function frame(p) {
    const s = shrink(p, Math.max(1, Math.round(Math.min(p.w, p.h) / 266))), cx = (s.w - 1) / 2, cy = (s.h - 1) / 2, D = Math.min(s.w, s.h);
    const total = d => { const t = d * rad, c = Math.abs(Math.cos(t)) + Math.abs(Math.sin(t)), a = 0.4 * D / c, b = 0.505 * D / c + 1.5; let q = 0; for (let k = 0; k < 4; k++) q += top(side(s, t + k * Math.PI / 2, cx, cy, a, 0.75, Math.ceil((b - a) / 0.75), 0.33 * D / c, 1, 44, 9)); return q; };
    const best = (from, to, step, f) => { let m = -9, w = from; for (let d = from; d <= to + 1e-6; d += step) { const v = f(d); if (v > m) { m = v; w = d; } } return w; };
    let b = best(0, 88, 2, total); b = best(b - 1.5, b + 1.5, 0.5, total);
    const X = (p.w - 1) / 2, Y = (p.h - 1) / 2, E = Math.min(p.w, p.h), st = p.w / 1060;
    const sides = d => {
      const t = d * rad, c = Math.abs(Math.cos(t)) + Math.abs(Math.sin(t)), a = 0.4 * E / c, n = Math.ceil((0.505 * E / c + 3 - a) / st), out = [];
      for (let k = 0; k < 4; k++) { const r = side(p, t + k * Math.PI / 2, X, Y, a, st, n, 0.36 * E / c, 1.5 * st, 72, 12), lim = Math.max(0.3, 0.72 * top(r)); let j = r.findIndex(v => v >= lim); if (j < 0) j = 0; while (j + 1 < n && r[j + 1] > r[j]) j++; out.push([a + j * st, r[j]]); }
      return out;
    };
    b = best(b - 0.3, b + 0.3, 0.15, d => sides(d).reduce((q, v) => q + v[1], 0));
    let [[e, re], [so, rs], [w, rw], [n, rn]] = sides(b), A = e + w, B = so + n;
    if (Math.abs(A / B - 1) > 0.02) {                          // the picture is a square: where the two spans differ, believe the surer one
      if (Math.min(re, rw) > Math.min(rs, rn)) { if (rs < rn) so = A - n; else n = A - so; } else if (re < rw) e = B - w; else w = B - e;
      A = e + w; B = so + n;
    }
    const cu = (e - w) / 2, cv = (so - n) / 2, c = Math.cos(b * rad), q = Math.sin(b * rad);
    return { turn: b, x: X + cu * c - cv * q, y: Y + cu * q + cv * c, a: A, b: B, sure: Math.min(re, rs, rw, rn) };
  }

  // ---- "which way do the edges run here": light, season and film make no difference to that
  function blur(a, w, h) {
    const t = F32(w * h), b = F32(w * h);
    for (let y = 0; y < h; y++) { const u = Math.max(0, y - 1) * w, m = y * w, d = Math.min(h - 1, y + 1) * w; for (let x = 0; x < w; x++) t[m + x] = (a[u + x] + 2 * a[m + x] + a[d + x]) / 4; }
    for (let y = 0; y < h; y++) { const m = y * w; for (let x = 0; x < w; x++) b[m + x] = (t[m + (x ? x - 1 : 0)] + 2 * t[m + x] + t[m + (x < w - 1 ? x + 1 : x)]) / 4; }
    return b;
  }
  function box(a, w, h, R) {                                  // sums over squares of 2R+1
    const c = new Float64Array((w + 1) * (h + 1)), o = F32(w * h), W = w + 1;
    for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += a[y * w + x]; c[(y + 1) * W + x + 1] = c[y * W + x + 1] + s; } }
    for (let y = 0; y < h; y++) { const t = Math.max(0, y - R) * W, b = Math.min(h, y + R + 1) * W; for (let x = 0; x < w; x++) { const l = Math.max(0, x - R), r = Math.min(w, x + R + 1); o[y * w + x] = c[b + r] - c[t + r] - c[b + l] + c[t + l]; } }
    return o;
  }
  function grain(p, ok) {                                     // p.a brightness, ok 0/1 -> { r, i, ok, w, h }
    const { w, h } = p, a = blur(p.a, w, h), N = w * h, r = F32(N), i = F32(N), m = F32(N), g = F32(N), R = 20;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const o = y * w + x; if (!(ok[o] && ok[o - 1] && ok[o + 1] && ok[o - w] && ok[o + w] && ok[o - w - 1] && ok[o - w + 1] && ok[o + w - 1] && ok[o + w + 1])) continue;
      const gx = a[o + 1] - a[o - 1], gy = a[o + w] - a[o - w], q = gx * gx + gy * gy; g[o] = 1; if (q > 1e-9) { m[o] = Math.sqrt(q); r[o] = (gx * gx - gy * gy) / q; i[o] = 2 * gx * gy / q; }
    }
    const mu = box(m, w, h, R), n = box(g, w, h, R), S = []; for (let o = 0; o < N; o++) { mu[o] /= Math.max(1, n[o]); if (g[o] && o % 7 === 0) S.push(mu[o]); }
    S.sort((x, y) => x - y); const g0 = (S.length ? S[S.length * 0.2 | 0] : 1) * 0.5 + 0.3;
    for (let o = 0; o < N; o++) { const q = Math.min(3, m[o] / (mu[o] + g0)); r[o] *= q; i[o] *= q; }
    return { r, i, ok: g, w, h };
  }
  const pool = (z, k) => { const f = a => shrink({ a, w: z.w, h: z.h }, k).a, w = z.w / k | 0, h = z.h / k | 0; return { r: f(z.r), i: f(z.i), ok: f(z.ok), w, h }; };
  const soft = z => ({ r: blur(z.r, z.w, z.h), i: blur(z.i, z.w, z.h), ok: z.ok, w: z.w, h: z.h });

  // ---- the photo alone, px pixels across, not turned yet
  function view(p, f, px) {
    const S = (f.a + f.b) / 2, t = f.turn * rad, c = Math.cos(t), s = Math.sin(t), n = Math.ceil(px * (Math.abs(c) + Math.abs(s))), q = S / px, k = Math.max(1, Math.floor(q + 1e-6)), b = shrink(p, k), a = F32(n * n), ok = new Uint8Array(n * n), h = (n - 1) / 2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = (x - h) * q, Y = (y - h) * q, u = X * c + Y * s, v = -X * s + Y * c; if (Math.abs(u) > f.a * 0.462 || Math.abs(v) > f.b * 0.462) continue;
      const g = at(b, (f.x + X + 0.5) / k - 0.5, (f.y + Y + 0.5) / k - 0.5); if (g >= 0) { a[y * n + x] = g; ok[y * n + x] = 1; }
    }
    return { p: { a, w: n, h: n }, ok };
  }
  function resize(p, n) {                                     // a square picture to n x n; ok = there is a picture there
    const q = p.w / n, k = Math.max(1, Math.floor(q + 1e-6)), b = shrink(p, k), a = F32(n * n), ok = new Uint8Array(n * n), h = (n - 1) / 2, c = (p.w - 1) / 2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const g = at(b, (c + (x - h) * q + 0.5) / k - 0.5, (c + (y - h) * q + 0.5) / k - 0.5); if (g >= 0) { a[y * n + x] = g; ok[y * n + x] = 1; } }
    for (const [bad, R] of [[v => v < 4, 4], [v => v > 251, 12]]) { const z = F32(n * n); let any = 0; for (let i = 0; i < n * n; i++) if (ok[i] && bad(a[i])) { z[i] = 1; any++; } if (any < 200) continue; const f = box(z, n, n, R), e = F32(n * n), all = (2 * R + 1) ** 2 * 0.97; any = 0; for (let i = 0; i < n * n; i++) if (f[i] > all) { e[i] = 1; any++; } if (!any) continue; const d = box(e, n, n, R + 4); for (let i = 0; i < n * n; i++) if (d[i] > 0) ok[i] = 0; }
    return { p: { a, w: n, h: n }, ok };
  }

  // ---- Fourier transform, for trying every shift at once. Forward leaves the order scrambled, backward takes it scrambled: a product doesn't mind
  const plans = {};
  function plan(N) { if (plans[N]) return plans[N]; const c = F32(N / 2), s = F32(N / 2); for (let k = 0; k < N / 2; k++) { c[k] = Math.cos(2 * Math.PI * k / N); s[k] = -Math.sin(2 * Math.PI * k / N); } return plans[N] = { c, s }; }
  function fwd(re, im, N, rows) {
    const { c, s } = plan(N);
    for (let y = 0; y < rows; y++) { const o = y * N; for (let len = N; len > 1; len >>= 1) { const H = len >> 1, st = N / len; for (let j = 0; j < H; j++) { const wr = c[j * st], wi = s[j * st]; for (let i = o + j, e = o + N; i < e; i += len) { const k = i + H, ar = re[i], ai = im[i], br = re[k], bi = im[k], dr = ar - br, di = ai - bi; re[i] = ar + br; im[i] = ai + bi; re[k] = dr * wr - di * wi; im[k] = dr * wi + di * wr; } } } }
    for (let len = N; len > 1; len >>= 1) { const H = len >> 1, st = N / len; for (let j = 0; j < H; j++) { const wr = c[j * st], wi = s[j * st]; for (let i = j; i < N; i += len) { let a = i * N, b = (i + H) * N; for (const e = a + N; a < e; a++, b++) { const ar = re[a], ai = im[a], br = re[b], bi = im[b], dr = ar - br, di = ai - bi; re[a] = ar + br; im[a] = ai + bi; re[b] = dr * wr - di * wi; im[b] = dr * wi + di * wr; } } } }
  }
  function back(re, im, N, need) {                             // need(y): is this row wanted?
    const { c, s } = plan(N);
    for (let len = 2; len <= N; len <<= 1) { const H = len >> 1, st = N / len; for (let j = 0; j < H; j++) { const wr = c[j * st], wi = -s[j * st]; for (let i = j; i < N; i += len) { let a = i * N, b = (i + H) * N; for (const e = a + N; a < e; a++, b++) { const br = re[b] * wr - im[b] * wi, bi = re[b] * wi + im[b] * wr; re[b] = re[a] - br; im[b] = im[a] - bi; re[a] += br; im[a] += bi; } } } }
    for (let y = 0; y < N; y++) { if (!need(y)) continue; const o = y * N; for (let len = 2; len <= N; len <<= 1) { const H = len >> 1, st = N / len; for (let j = 0; j < H; j++) { const wr = c[j * st], wi = -s[j * st]; for (let i = o + j, e = o + N; i < e; i += len) { const k = i + H, br = re[k] * wr - im[k] * wi, bi = re[k] * wi + im[k] * wr; re[k] = re[i] - br; im[k] = im[i] - bi; re[i] += br; im[i] += bi; } } } }
  }

  // ---- the ground, once for all photos of about one scale: ref { a, w, h } square, rm metres a pixel, m metres a pixel wanted
  function ground(ref, rm, m) {
    const H = Math.floor(ref.w * rm / m), r = resize(ref, H), z = grain(r.p, r.ok), C = 8, c0 = pool(z, C), c = soft(c0), two = pool(z, 2), four = soft(pool(z, 4)); let N = 64; while (N < c.w) N *= 2;
    const L = N / 4, Fr = F32(N * N), Fi = F32(N * N), Er = F32(L * L), Ei = F32(L * L); for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const o = y * c.w + x, u = c.r[o], v = c.i[o]; Fr[y * N + x] = u; Fi[y * N + x] = v; Er[(y >> 2) * L + (x >> 2)] += u * u + v * v; }
    fwd(Fr, Fi, N, c.h); fwd(Er, Ei, L, L); let k = 0; for (const v of z.ok) k += v; return { m, H, C, N, L, z, two, four, w: c.w, Fr, Fi, Er, Ei, full: k / (H * H) };
  }
  // ---- rough: every turn and stretch, all shifts within reach of where the photo is listed (E, S: metres from the middle of the ground)
  function search(zp, g0, E0, S0, reach, TURN, STR, keep) {
    const { N, L, Fr, Fi, Er, Ei } = g0, m = g0.m * g0.C, n = zp.w, H = g0.w, NN = N * N, LL = L * L, Q = 4, g = (n - 1) / 2, ox = (H - 1) / 2 - g + E0 / m, oy = (H - 1) / 2 - g + S0 / m, o = Math.round(ox), oo = Math.round(oy), ex = ox - o, ey = oy - oo, R = Math.ceil(reach / m), list = [], tr = F32(NN), ti = F32(NN), mr = F32(LL), mi = F32(LL), W = 2 * R + 1, sc = F32(W * W), wrap = v => ((v % N) + N) % N, rowsOk = new Uint8Array(N);
    for (let k = -R; k <= R; k++) rowsOk[wrap(oo + k)] = 1;
    for (const st of STR) for (const tu of TURN) {
      const t = tu * rad, c = Math.cos(t) / st, s = Math.sin(t) / st, c2 = Math.cos(2 * t), s2 = Math.sin(2 * t); tr.fill(0); ti.fill(0); mr.fill(0); mi.fill(0); let E = 0;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const X = c * (x - g) + s * (y - g) + g, Y = -s * (x - g) + c * (y - g) + g, i = Math.floor(X), j = Math.floor(Y); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) continue;
        const p = j * n + i, fx = X - i, fy = Y - j, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), d = (1 - fx) * fy, e = fx * fy, K = zp.ok; if (K[p] * a + K[p + 1] * b + K[p + n] * d + K[p + n + 1] * e < 0.5) continue;
        const r = zp.r[p] * a + zp.r[p + 1] * b + zp.r[p + n] * d + zp.r[p + n + 1] * e, q = zp.i[p] * a + zp.i[p + 1] * b + zp.i[p + n] * d + zp.i[p + n + 1] * e, u = r * c2 - q * s2, v = r * s2 + q * c2;
        tr[y * N + x] = u; ti[y * N + x] = v; E += u * u + v * v; mr[(y >> 2) * L + (x >> 2)] += 1 / 16;
      }
      fwd(tr, ti, N, n); fwd(mr, mi, L, (n >> 2) + 1);
      for (let k = 0; k < NN; k++) { const a = Fr[k], b = Fi[k], c = tr[k], d = ti[k]; tr[k] = a * c + b * d; ti[k] = b * c - a * d; }
      for (let k = 0; k < LL; k++) { const a = Er[k], b = Ei[k], c = mr[k], d = mi[k]; mr[k] = a * c + b * d; mi[k] = b * c - a * d; }
      back(tr, ti, N, y => rowsOk[y]); back(mr, mi, L, () => true);
      for (let y = 0; y < W; y++) { const yy = wrap(oo + y - R); for (let x = 0; x < W; x++) { const xx = wrap(o + x - R), fx = xx / Q, fy = yy / Q, i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, i1 = (i + 1) % L, j1 = (j + 1) % L, e = ((mr[j * L + i] * (1 - a) + mr[j * L + i1] * a) * (1 - b) + (mr[j1 * L + i] * (1 - a) + mr[j1 * L + i1] * a) * b) / LL; sc[y * W + x] = tr[yy * N + xx] / NN / Math.sqrt(Math.max(e, E * 0.2) * E + 1e-9); } }
      for (let q = 0; q < 3; q++) { let b = -9, w = 0; for (let k = 0; k < W * W; k++) if (sc[k] > b) { b = sc[k]; w = k; } const x = w % W, y = w / W | 0; list.push([b, st, tu, E0 + (x - R - ex) * m, S0 + (y - R - ey) * m]); for (let j = Math.max(0, y - 2); j <= Math.min(W - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(W - 1, x + 2); i++) sc[j * W + i] = -9; }
    }
    list.sort((a, b) => b[0] - a[0]); const out = [];
    for (const l of list) { if (out.every(p => Math.hypot(l[3] - p[3], l[4] - p[4]) > 2.5 * m || Math.abs(l[1] - p[1]) > 0.045 || Math.abs(l[2] - p[2]) > 3)) out.push(l); if (out.length >= keep) break; }
    return out;
  }

  // the likely ones again, twice as sharp, a few pixels around
  function rescore(zp, zr, m, list, keep) {
    const n = zp.w, H = zr.w, g = (n - 1) / 2, G = (H - 1) / 2, R = 3, W = 2 * R + 1, out = [];
    for (const l of list) {
      const t = l[2] * rad, c = Math.cos(t) / l[1], s = Math.sin(t) / l[1], c2 = Math.cos(2 * t), s2 = Math.sin(2 * t), ox = Math.round(G + l[3] / m - g), oy = Math.round(G + l[4] / m - g), sc = F32(W * W); let E = 0, F = 0;
      for (let y = 0; y < n; y++) { const yy = oy + y; if (yy < R || yy >= H - R) continue; for (let x = 0; x < n; x++) {
        const xx = ox + x; if (xx < R || xx >= H - R) continue; const X = c * (x - g) + s * (y - g) + g, Y = -s * (x - g) + c * (y - g) + g, i = Math.floor(X), j = Math.floor(Y); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) continue;
        const p = j * n + i, fx = X - i, fy = Y - j, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), d = (1 - fx) * fy, e = fx * fy, K = zp.ok; if (K[p] * a + K[p + 1] * b + K[p + n] * d + K[p + n + 1] * e < 0.5) continue;
        const r = zp.r[p] * a + zp.r[p + 1] * b + zp.r[p + n] * d + zp.r[p + n + 1] * e, q = zp.i[p] * a + zp.i[p + 1] * b + zp.i[p + n] * d + zp.i[p + n + 1] * e, u = r * c2 - q * s2, v = r * s2 + q * c2; E += u * u + v * v; const o = yy * H + xx; F += zr.r[o] * zr.r[o] + zr.i[o] * zr.i[o];
        for (let b = -R, k = 0; b <= R; b++) { let w = o + b * H - R; for (let a = 0; a < W; a++, k++, w++) sc[k] += u * zr.r[w] + v * zr.i[w]; }
      } }
      let b = -9, w = 0; for (let k = 0; k < W * W; k++) if (sc[k] > b) { b = sc[k]; w = k; } out.push([b / Math.sqrt(Math.max(F, E * 0.2) * E + 1e-9), l[1], l[2], (ox + w % W - R + g - G) * m, (oy + (w / W | 0) - R + g - G) * m]);
    }
    out.sort((a, b) => b[0] - a[0]); const res = []; for (const l of out) { if (l[0] < out[0][0] * 0.55) break; if (res.every(p => Math.hypot(l[3] - p[3], l[4] - p[4]) > 2.5 * m || Math.abs(l[1] - p[1]) > 0.045 || Math.abs(l[2] - p[2]) > 3)) res.push(l); if (res.length >= keep) break; } return res;
  }

  // ---- finer: small pieces of the photo each look for their best spot near where the rough answer puts them.
  // go(x, y) = where a photo pixel (from its middle) lies on the reference; inv = back again; both may bend
  function vote(zp, zr, go, inv, ang, cells, half, rng, span, tables) {
    const n = zp.w, q = (n - 1) / 2, H = zr.w, D = 2 * half + 1, S = 2 * rng + 1, V = S * S, out = [], T1 = F32(D * D), T2 = F32(D * D), rr = F32(V), c2 = Math.cos(2 * ang), s2 = Math.sin(2 * ang), en = zr.en || (zr.en = (() => { const e = F32(H * H); for (let k = 0; k < H * H; k++) e[k] = zr.r[k] * zr.r[k] + zr.i[k] * zr.i[k]; return e; })()), bx = zr.bx && zr.bh === half ? zr.bx : (zr.bh = half, zr.bx = box(en, H, H, half));
    for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
      const ux = span * (2 * (j + 0.5) / cells - 1), uy = span * (2 * (i + 0.5) / cells - 1); let [cx, cy] = go(ux, uy); cx = Math.round(cx); cy = Math.round(cy);
      const x0 = cx - half - rng, y0 = cy - half - rng; if (x0 < 0 || y0 < 0 || x0 + D + 2 * rng > H || y0 + D + 2 * rng > H) continue;
      const a0 = inv(cx, cy), ax = inv(cx + half, cy), ay = inv(cx, cy + half), xx = (ax[0] - a0[0]) / half, xy = (ax[1] - a0[1]) / half, yx = (ay[0] - a0[0]) / half, yy = (ay[1] - a0[1]) / half; let M = 0, E = 0;
      for (let y = -half, k = 0; y <= half; y++) for (let x = -half; x <= half; x++, k++) {
        T1[k] = T2[k] = 0; const X = a0[0] + x * xx + y * yx + q, Y = a0[1] + x * xy + y * yy + q, i = Math.floor(X), j = Math.floor(Y); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) continue;
        const p = j * n + i, fx = X - i, fy = Y - j, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), d = (1 - fx) * fy, e = fx * fy, K = zp.ok; if (K[p] * a + K[p + 1] * b + K[p + n] * d + K[p + n + 1] * e < 0.5) continue; M++;
        const r = zp.r[p] * a + zp.r[p + 1] * b + zp.r[p + n] * d + zp.r[p + n + 1] * e, w = zp.i[p] * a + zp.i[p + 1] * b + zp.i[p + n] * d + zp.i[p + n + 1] * e; T1[k] = r * c2 - w * s2; T2[k] = r * s2 + w * c2; E += r * r + w * w;
      }
      if (M < D * D * 0.7) continue;
      for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) { let s = 0; for (let y = 0, k = 0; y < D; y++) { let o = (y0 + v + y) * H + x0 + u; for (let x = 0; x < D; x++, k++, o++) s += T1[k] * zr.r[o] + T2[k] * zr.i[o]; } rr[v * S + u] = s / Math.sqrt(Math.max(1e-6, bx[(y0 + v + half) * H + x0 + u + half]) * E + 1e-9); }
      let b = -9, w = 0; for (let k = 0; k < V; k++) if (rr[k] > b) { b = rr[k]; w = k; } const u = w % S, v = w / S | 0; let se = -9; for (let k = 0; k < V; k++) if (rr[k] > se && (Math.abs(k % S - u) > 2 || Math.abs((k / S | 0) - v) > 2)) se = rr[k];
      let dx = 0, dy = 0; if (u > 0 && u < S - 1) { const a = rr[w - 1], c = rr[w + 1]; dx = (a - c) / (2 * (a - 2 * b + c) - 1e-9); } if (v > 0 && v < S - 1) { const a = rr[w - S], c = rr[w + S]; dy = (a - c) / (2 * (a - 2 * b + c) - 1e-9); }
      if (b < 0.08) continue; out.push([a0[0], a0[1], cx + u - rng + dx, cy + v - rng + dy, b, b - se]); if (tables) tables.push({ x: cx, y: cy, r: rr.slice() });
    }
    return out;
  }
  // a pose is [a, b, tx, ty]: X = a x - b y + tx, Y = b x + a y + ty
  const put = (p, x, y) => [p[0] * x - p[1] * y + p[2], p[1] * x + p[0] * y + p[3]];
  const undo = (p, X, Y) => { const d = p[0] * p[0] + p[1] * p[1], x = X - p[2], y = Y - p[3]; return [(p[0] * x + p[1] * y) / d, (-p[1] * x + p[0] * y) / d]; };
  function fitPose(V, w) {
    let W = 0, mx = 0, my = 0, MX = 0, MY = 0; V.forEach((v, i) => { const q = w[i]; W += q; mx += q * v[0]; my += q * v[1]; MX += q * v[2]; MY += q * v[3]; }); mx /= W; my /= W; MX /= W; MY /= W; let d = 1e-9, a = 0, b = 0;
    V.forEach((v, i) => { const q = w[i], x = v[0] - mx, y = v[1] - my, X = v[2] - MX, Y = v[3] - MY; d += q * (x * x + y * y); a += q * (x * X + y * Y); b += q * (x * Y - y * X); }); a /= d; b /= d; return [a, b, MX - a * mx + b * my, MY - b * mx - a * my];
  }
  function agree(V, pose, tol) {                              // the pose most pieces agree on -> { n, pose, in }
    const n = V.length, none = { n: 0, pose: null, in: [] }; if (n < 4) return none;
    const w = V.map(v => Math.min(0.25, Math.max(0, v[5])) + 0.01), a0 = Math.hypot(pose[0], pose[1]), t0 = Math.atan2(pose[1], pose[0]); let lo = 1e9, hi = -1e9; for (const v of V) { lo = Math.min(lo, v[0]); hi = Math.max(hi, v[0]); }
    const P = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = V[j][0] - V[i][0], dy = V[j][1] - V[i][1], dd = dx * dx + dy * dy; if (dd < ((hi - lo) * 0.3) ** 2) continue; const X = V[j][2] - V[i][2], Y = V[j][3] - V[i][3], a = (dx * X + dy * Y) / dd, b = (dx * Y - dy * X) / dd; if (Math.abs(Math.hypot(a, b) / a0 - 1) > 0.06) continue; let t = Math.atan2(b, a) - t0; t -= 2 * Math.PI * Math.round(t / 2 / Math.PI); if (Math.abs(t) > 3.2 * rad) continue; P.push([a, b, V[i][2] - a * V[i][0] + b * V[i][1], V[i][3] - b * V[i][0] - a * V[i][1]]);
    }
    if (!P.length) return none; const st = Math.max(1, P.length / 700); let best = 0, bp = null, T = tol * tol;
    for (let k = 0; k < P.length; k += st) { const p = P[k | 0]; let s = 0; for (let i = 0; i < n; i++) { const v = V[i], x = p[0] * v[0] - p[1] * v[1] + p[2] - v[2], y = p[1] * v[0] + p[0] * v[1] + p[3] - v[3]; if (x * x + y * y < T) s += w[i]; } if (s > best) { best = s; bp = p; } }
    const inside = p => V.map((v, i) => i).filter(i => { const q = put(p, V[i][0], V[i][1]); return Math.hypot(q[0] - V[i][2], q[1] - V[i][3]) < tol; }); let I = inside(bp);
    for (let k = 0; k < 4 && I.length > 2; k++) { bp = fitPose(I.map(i => V[i]), I.map(i => w[i])); I = inside(bp); }
    return I.length < 3 ? none : { n: I.length, pose: fitPose(I.map(i => V[i]), I.map(i => w[i])), in: I };
  }

  // ---- hills lean outwards on a photo: a gentle bend on a 9 x 9 net, pulled by the pieces, held back by its own stiffness
  const G = 9;
  function bend(V, pose, w, span, stiff) {
    const N = G * G, A = new Float64Array(N * N), bx = new Float64Array(N), by = new Float64Array(N), add = (I, q) => { for (const [i, a] of I) for (const [j, b] of I) A[i * N + j] += q * a * b; };
    V.forEach((v, k) => { if (!w[k]) return; const I = net(v[0], v[1], span), p = put(pose, v[0], v[1]); add(I, w[k]); for (const [i, a] of I) { bx[i] += w[k] * a * (v[2] - p[0]); by[i] += w[k] * a * (v[3] - p[1]); } });
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const o = y * G + x; if (x && x < G - 1) add([[o - 1, 1], [o, -2], [o + 1, 1]], stiff); if (y && y < G - 1) add([[o - G, 1], [o, -2], [o + G, 1]], stiff); if (x < G - 1 && y < G - 1) add([[o, 1], [o + 1, -1], [o + G, -1], [o + G + 1, 1]], stiff * 2); add([[o, 1]], 0.004); }
    for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) { let s = A[i * N + j]; for (let k = 0; k < j; k++) s -= A[i * N + k] * A[j * N + k]; A[i * N + j] = i === j ? Math.sqrt(Math.max(1e-9, s)) : s / A[j * N + j]; }
    for (const b of [bx, by]) { for (let i = 0; i < N; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * N + k] * b[k]; b[i] = s / A[i * N + i]; } for (let i = N - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < N; k++) s -= A[k * N + i] * b[k]; b[i] = s / A[i * N + i]; } }
    return { x: Array.from(bx), y: Array.from(by), span };
  }
  function net(x, y, span) { const u = Math.min(G - 1.0001, Math.max(0, (x / span + 1) / 2 * (G - 1))), v = Math.min(G - 1.0001, Math.max(0, (y / span + 1) / 2 * (G - 1))), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * G + i; return [[o, (1 - a) * (1 - b)], [o + 1, a * (1 - b)], [o + G, (1 - a) * b], [o + G + 1, a * b]]; }
  const sway = (B, x, y) => { let X = 0, Y = 0; for (const [i, a] of net(x, y, B.span)) { X += a * B.x[i]; Y += a * B.y[i]; } return [X, Y]; };
  const goer = (P, B) => (x, y) => { const p = put(P, x, y); if (B) { const s = sway(B, x, y); p[0] += s[0]; p[1] += s[1]; } return p; };
  const inver = (P, B) => (X, Y) => { let u = undo(P, X, Y); if (B) for (let k = 0; k < 4; k++) { const s = sway(B, u[0], u[1]); u = undo(P, X - s[0], Y - s[1]); } return u; };
  // net and pieces together, leaving out pieces that disagree with their neighbours
  function drape(V, pose, w0, span, stiff, tol) { let w = w0.slice(), B = null; for (let k = 0; k < 4; k++) { B = bend(V, pose, w, span, stiff); const go = goer(pose, B); w = V.map((v, i) => { const p = go(v[0], v[1]), e = Math.hypot(p[0] - v[2], p[1] - v[3]) / tol; return e < 1 ? w0[i] * (1 - e * e) ** 2 : 0; }); } return { B, w }; }

  // all pieces' scores laid over each other: how high is the best place more than 3.5 pixels away, against the place chosen? Near 1 = it could as well slide (a lone straight road)
  function slide(V, tab, go, rng) {
    const S = 2 * rng + 1, T = F32(S * S), M = F32(S * S); V.forEach((v, i) => { const p = go(v[0], v[1]), t = tab[i], a = Math.round(p[0] - t.x), b = Math.round(p[1] - t.y); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < S && Y < S) { T[y * S + x] += t.r[Y * S + X]; M[y * S + x]++; } } });
    let mid = -9, out = -9; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const n = M[y * S + x]; if (n < V.length * 0.4) continue; const v = T[y * S + x] / n, d = Math.hypot(x - rng, y - rng); if (d < 1.5) mid = Math.max(mid, v); else if (d > 3.4) out = Math.max(out, v); }
    return [mid > 0.005 ? Math.max(0, out) / mid : 9, mid];
  }

  /* p: the scan { a, w, h }; g: the ground; ft: listed feet per inch; E, S: where it is listed, metres east and south of the middle of the ground
     -> { f: frame, pose, bend, n, of, next, firm, slide …, sure } */
  function line(p, g, ft, E, S, o) {
    o = o || {}; const now = () => typeof performance === 'object' ? performance.now() : Date.now(), t0 = now(), f = o.f || frame(p), t1 = now(), m = g.m, px = ft * IN * (o.film || 1) / m, H = g.H;
    const v = view(p, f, px), zp = grain(v.p, v.ok), t2 = now(), L = rescore(soft(pool(zp, 4)), g.four, 4 * m, search(soft(pool(zp, g.C)), g, E, S, o.reach || reach(ft), o.turn || [-8, -6, -4, -2, 0, 2, 4, 6, 8], o.stretch || [0.91, 0.942, 0.974, 1.006, 1.038, 1.07], o.pre || 28), o.keep || 8), t3 = now();
    const p2 = pool(zp, 2), r2 = g.two, c2 = (r2.w - 1) / 2, cF = (H - 1) / 2, sp = 0.45 * px, wide = Math.abs(Math.cos(f.turn * rad)) + Math.abs(Math.sin(f.turn * rad)), big = sp * wide, all = p2.w * p2.w; let ok = 0; for (const k of p2.ok) ok += k > 0.5 ? 1 : 0;
    const none = why => ({ f, sure: false, why, n: 0, of: 1, next: 0, nextn: 0, fine: 0, fineOf: 1, held: 0, slide: 9, firm: 0, peak: L.length ? L[0][0] : 0, ms: [t1 - t0, t2 - t1, t3 - t2, now() - t3] }), tried = [];
    for (const l of L) { const t = l[2] * rad, P = [l[1] * Math.cos(t), l[1] * Math.sin(t), c2 + l[3] / (2 * m), c2 + l[4] / (2 * m)], V = vote(p2, r2, (x, y) => put(P, x, y), (X, Y) => undo(P, X, Y), t, 8, 12, 6, big / 2); if (V.length < 6) continue; const a = agree(V, P, 1.6); if (a.pose) { tried.push({ ...a, of: V.length, V }); if (a.n >= 15 && a.n > V.length * 0.6) break; } }
    if (!tried.length) return none('nothing');
    tried.sort((a, b) => b.n - a.n || b.n / b.of - a.n / a.of); const b = tried[0], K = [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].map(k => [k[0] * px * 0.2, k[1] * px * 0.2]), far = q => K.reduce((s, k) => { const A = put(b.pose, k[0], k[1]), B = put(q.pose, k[0], k[1]); return s + Math.hypot(A[0] - B[0], A[1] - B[1]) / K.length; }, 0), nx = tried.find((q, i) => i && far(q) > 12);
    // twice as sharp; first bend the net with what the coarser pieces said, then ask again
    const up = P => [P[0], P[1], (P[2] - c2) * 2 + cF, (P[3] - c2) * 2 + cF]; let P = up(b.pose), ang = Math.atan2(P[1], P[0]);
    const V0 = b.V.map(v => [v[0] * 2, v[1] * 2, (v[2] - c2) * 2 + cF, (v[3] - c2) * 2 + cF, v[4], v[5]]), weight = V => V.map(v => Math.min(0.25, Math.max(0, v[5])) * 4 + 0.02), near = (V, P, tol) => { const w = weight(V); return V.map((v, i) => { const q = put(P, v[0], v[1]); return Math.hypot(q[0] - v[2], q[1] - v[3]) < tol ? w[i] : 0; }); };
    let D = drape(V0, P, near(V0, P, 9), big, 1.2, 6); const tab = []; let V = vote(p1(zp), g.z, goer(P, D.B), inver(P, D.B), ang, 12, 18, 6, big, tab); if (V.length < 8) return none('few'); const A = agree(V, P, 2.4);
    if (A.pose && A.n >= 6) { P = A.pose; ang = Math.atan2(P[1], P[0]); }
    D = drape(V, P, near(V, P, 12), big, 0.5, 4); const go = goer(P, D.B), good = V.filter(v => { const p = go(v[0], v[1]); return Math.hypot(p[0] - v[2], p[1] - v[3]) < 2.5; }).length, sl = slide(V, tab, go, 6);
    const r = { f, pose: P, bend: D.B, c: cF, m, q: (f.a + f.b) / 2 / px, n: b.n, of: b.of, next: nx ? nx.n / nx.of : 0, nextn: nx ? nx.n : 0, fine: A.n, fineOf: V.length, held: good, slide: sl[0], firm: sl[1], peak: L[0][0], stretch: Math.hypot(P[0], P[1]), turn: Math.atan2(P[1], P[0]) / rad, off: [(P[2] - cF) * m - E, (P[3] - cF) * m - S], ms: [t1 - t0, t2 - t1, t3 - t2, now() - t3] };
    r.sure = sure(r); return r;
  }
  const p1 = z => z;
  // Measured on photos laid over the wrong place on purpose: there the pieces never agree this well
  const sure = r => r.n >= 7 && r.n / r.of >= 0.25 && r.nextn < r.n * 0.67 && r.firm >= 0.06 && r.slide < 0.95 && r.stretch > 0.8 && r.stretch < 1.16;
  // where a spot of the scan lies: metres east and south of the listed place
  const spot = (r, x, y) => { const p = goer(r.pose, r.bend)((x - r.f.x) / r.q, (y - r.f.y) / r.q); return [(p[0] - r.c) * r.m, (p[1] - r.c) * r.m]; };
  const back2 = r => { const inv = inver(r.pose, r.bend); return (E, S) => { const u = inv(E / r.m + r.c, S / r.m + r.c); return [r.f.x + u[0] * r.q, r.f.y + u[1] * r.q]; }; };
  // ---- the photo laid out flat, north up, cut to the picture itself: without the film's black rim, its writing and its cut corners.
  // scan: { d: RGBA bytes, w, h }. -> { d: RGBA bytes, w, h, box: [west, south, east, north] in metres from the middle of the ground, edge: the outline in the same metres }
  const RIM = 0.452, NIP = 0.842, SOFT = 0.02;                 // share of the picture kept on each side of its middle; cut corners; width of the soft edge
  function flat(scan, r, most) {
    const f = r.f, t = f.turn * rad, c = Math.cos(t), s = Math.sin(t), k = NIP - RIM, ring = []; for (const [u, v] of [[-k, -RIM], [0, -RIM], [k, -RIM], [RIM, -k], [RIM, 0], [RIM, k], [k, RIM], [0, RIM], [-k, RIM], [-RIM, k], [-RIM, 0], [-RIM, -k]]) ring.push(spot(r, f.x + u * f.a * c - v * f.b * s, f.y + u * f.a * s + v * f.b * c));
    const X = ring.map(q => q[0]), Y = ring.map(q => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), one = r.m * r.stretch / r.q, st = Math.max(one, (x1 - x0) / most, (y1 - y0) / most), w = Math.ceil((x1 - x0) / st), h = Math.ceil((y1 - y0) / st), d = new Uint8ClampedArray(w * h * 4), S = scan.d, W = scan.w, inv = back2(r), G = 16, gw = Math.ceil(w / G) + 1, gh = Math.ceil(h / G) + 1, gx = F32(gw * gh), gy = F32(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const q = inv(x0 + (i * G + 0.5) * st, y0 + (j * G + 0.5) * st); gx[j * gw + i] = q[0]; gy[j * gw + i] = q[1]; }
    // a dull print gets a little more contrast, never much. Color by color, so old color film loses its tint
    const H = [0, 1, 2].map(() => new Uint32Array(256)); let n = 0; for (let j = 0; j < 90; j++) for (let i = 0; i < 90; i++) { const u = ((i + 0.5) / 90 - 0.5) * 2 * 0.42 * f.a, v = ((j + 0.5) / 90 - 0.5) * 2 * 0.42 * f.b, x = Math.round(f.x + u * c - v * s), y = Math.round(f.y + u * s + v * c); if (x < 0 || y < 0 || x >= W || y >= scan.h) continue; const o = (y * W + x) * 4; for (let m = 0; m < 3; m++) H[m][S[o + m]]++; n++; }
    const tone = H.map(H => { const cut = q => { let k = 0, v = 0; while (v < 255 && (k += H[v]) < n * q) v++; return v; }, lo = cut(0.01), hi = cut(0.99), gain = Math.min(1.7, Math.max(1, 225 / Math.max(1, hi - lo))), mid = (lo + hi) / 2; return [gain, mid + Math.max(-40, Math.min(40, 127 - mid)) - gain * mid]; });
    for (let y = 0; y < h; y++) {
      const j = y / G | 0, b = (y - j * G) / G; for (let i = 0, x = 0; x < w; i++) {
        const o = j * gw + i, ax = gx[o] * (1 - b) + gx[o + gw] * b, ay = gy[o] * (1 - b) + gy[o + gw] * b, dx = (gx[o + 1] * (1 - b) + gx[o + gw + 1] * b - ax) / G, dy = (gy[o + 1] * (1 - b) + gy[o + gw + 1] * b - ay) / G;
        for (let k = 0; k < G && x < w; k++, x++) {
          const px = ax + dx * k, py = ay + dy * k, u = Math.abs((px - f.x) * c + (py - f.y) * s) / f.a, v = Math.abs((py - f.y) * c - (px - f.x) * s) / f.b, e = Math.min(RIM - u, RIM - v, (NIP - u - v) * 0.7); if (e <= 0) continue;
          const ix = px | 0, iy = py | 0; if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= scan.h - 1) continue; const fx = px - ix, fy = py - iy, q = (iy * W + ix) * 4, a1 = (1 - fx) * (1 - fy), b1 = fx * (1 - fy), c1 = (1 - fx) * fy, d1 = fx * fy, z = (y * w + x) * 4, L = W * 4;
          for (let m = 0; m < 3; m++) d[z + m] = (S[q + m] * a1 + S[q + 4 + m] * b1 + S[q + L + m] * c1 + S[q + L + 4 + m] * d1) * tone[m][0] + tone[m][1]; d[z + 3] = e >= SOFT ? 255 : 255 * e / SOFT;
        }
      }
    }
    return { d, w, h, box: [x0, -(y0 + h * st), x0 + w * st, -y0], edge: ring.map(q => [q[0], -q[1]]) };
  }
  const grayOf = scan => { const n = scan.w * scan.h, a = F32(n), d = scan.d; for (let i = 0, o = 0; i < n; i++, o += 4) a[i] = d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11; return { a, w: scan.w, h: scan.h }; };
  // how far around its listed place a photo is looked for, and how much ground that takes (half the side of the square), in metres. ft: feet per inch
  const reach = ft => 0.15 * ft * IN + 100, room = ft => 0.6 * ft * IN + reach(ft), step = K => 250 * 2 ** (K / 2) * IN / 384, kind = ft => Math.round(2 * Math.log2(ft / 250));
  return { frame, ground, line, spot, back2, sure, flat, grayOf, reach, room, step, kind, IN };
}

// A picture file (b), at most so many dots wide or high, as numbers: its colors, or only its brightness (gray). blank(w, h): something to draw on
async function filmOpen(b, most, gray, blank) {
  const im = await createImageBitmap(b), q = Math.min(1, most / Math.max(im.width, im.height)), w = Math.round(im.width * q), h = Math.round(im.height * q), c = blank(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0, w, h); im.close?.(); const d = g.getImageData(0, 0, w, h).data; c.width = 0; if (!gray) return { d, w, h };
  const a = new Uint8Array(w * h); for (let k = 0, o = 0; k < a.length; k++, o += 4) a[k] = (d[o] * 77 + d[o + 1] * 151 + d[o + 2] * 28) >> 8; return { a, w, h };
}
// The heavy work, one piece after another: getting to know the ground (m.ref), lining a photo up with it, or only laying it flat (m.fit). Pictures come as files, or as numbers where a helper can't open files itself.
// Runs in a helper, or on the page where none can start. The answer: how the photo lies, and the flat picture
function filmWork() {
  const K = filmCore(), G = new Map(), blank = (w, h) => new OffscreenCanvas(w, h), open = async (b, most, gray) => { try { return await filmOpen(b, most, gray, blank); } catch { throw Error('not readable'); } };
  return async m => {
    try {
      G.delete(m.drop); if (m.ref) { const q = m.ref.a ? m.ref : await open(m.ref, 1024, true); G.set(m.key, K.ground({ a: Float32Array.from(q.a), w: q.w, h: q.h }, m.wide / q.w, m.m)); return null; }
      const file = !m.scan.d, scan = file ? await open(m.scan, 1300) : m.scan, p = m.fit || K.line(K.grayOf(scan), G.get(m.key), m.ft, m.E, m.S); if (!p.sure) return { fit: p }; const r = { ...K.flat(scan, p, 1200), fit: p };
      if (file) { const c = blank(r.w, r.h); c.getContext('2d').putImageData(new ImageData(r.d, r.w, r.h), 0, 0); r.pic = c.transferToImageBitmap(); delete r.d; } return r;
    } catch (e) { return { broke: String(e.message || e) }; }
  };
}
if (typeof document === 'undefined') { const go = filmWork(); onmessage = async e => { const r = await go(e.data); postMessage(r, r?.pic ? [r.pic] : r?.d ? [r.d.buffer] : []); }; }

// North Carolina's own aerial photos, 1955 to 1996: about 286,000 single pictures the state's highway department took for its road work.
// The state lists roughly where each was taken, not how it lies on the ground: it can be a few hundred feet off, turned and stretched a little.
// So the phone lines each photo up itself. It compares which way roads, field edges and shores run with a 1993 photo that is already in place.
// Where that doesn't clearly work out, the photo is not shown.
// film/ holds the list, cut into quarter-degree squares. The photos come straight from the state's map server.
else { let hurry = !!window.FILMED || /,\d{4}p/.test(location.hash), soon = () => {}; const SRC = document.currentScript?.src || 'film.js'; try { hurry ||= !location.hash && /,\d{4}p/.test(sessionStorage.getItem('spot')); } catch {}
(window.YEARS ||= []).push(kit => {
  const { L, map, file, M, inside, within, changed, RATIO } = kit, IN = 9.06 * 0.3048, FIT = 'about 40 feet', HOME = 'https://services.arcgis.com/NuWFvHYDMVmmxMeM/ArcGIS/rest/services/';
  const SETS = 'DIL_1950_High MyMED_1950 DIL_1950_Low DIL_1960_High DIL_1960_Medium DIL_1960_Low DIL_1970_High DIL_1970_Medium DIL_1970_Low DIL_1980_High DIL_1980_Medium DIL_1980_Low DIL_1990_1996_High_redue DIL_1990_1996_Medium_redue DIL_1990_1996_Low'.split(' ');
  const MONTH = 'January February March April May June July August September October November December'.split(' '), wire = navigator.connection || {};
  const mx = lon => lon / 180 * M, my = lat => Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI * M, wide = y => Math.cosh(y / M * Math.PI); // web map metres, and how many of them make one real metre there
  const here = () => { const c = map.getCenter(); return [mx(c.lng), my(c.lat)]; }, dot = z => 156543 / 2 ** z;                              // the middle of the screen. dot: web map metres in one dot of the screen
  const view = () => { const b = map.getBounds(), x = (mx(b.getEast()) - mx(b.getWest())) * 0.02; return [mx(b.getWest()) - x, my(b.getSouth()) - x, mx(b.getEast()) + x, my(b.getNorth()) + x]; };

  // --- the list -------------------------------------------------------------------------------------------------------------------
  // p.x, p.y: where the photo is listed, web map metres. p.k: how many of them make a real metre there. p.g: how wide the photo is, in real metres. p.ft: feet on the ground per inch of film
  const C = 0.25, cells = new Map(); let have = null, near = [];
  const open = (k, d) => { const [i, j] = k.split('_').map(Number), by = new Map(); for (const [set, day, ft, gap, roll, a] of d) { let o = 0, x = 0, y = 0, n = 0; const f = ft * (set === 2 ? 0.8 : 1), year = day / 1e4 | 0, l = by.get(year) || by.set(year, []).get(year); for (let q = 0; q < a.length; q += 4) { o += a[q]; x += a[q + 1]; y += a[q + 2]; n += a[q + 3]; const Y = my(j * C + y / 1e5); l.push({ set, day, year, ft: f, o, id: o - gap, roll, n, x: mx(i * C + x / 1e5), y: Y, k: wide(Y), g: f * IN }); } } return by; }; // set 2 was taken on smaller film, 7 inches wide
  const load = (u, set) => { const go = n => file(u).then(d => { set(d); changed(); }, () => setTimeout(go, [4000, 15000, 60000][Math.min(n, 2)], n + 1)); go(0); };
  // which squares there are is asked for once the first picture is in and the phone has a free moment, or at once for a link to a photo, a visit to a place and the game
  const start = () => { hurry = true; if (!have) { have = new Set(); load('film/list.json', l => { have = new Set(l); have.in = true; }); } }; let asked = false; soon = () => { hurry = true; if (asked) start(); };
  const cell = k => { if (!have) { if (!hurry && map.over && !map.over.calm) { if (!asked) { asked = true; map.over.quiet(start); } return null; } start(); } if (!have.in || !have.has(k)) return null; if (!cells.has(k)) { cells.set(k, null); load(`film/${k}.json`, d => cells.set(k, open(k, d))); } return cells.get(k); };
  const around = (lat, lon, r = 0.045) => { near = []; for (let i = Math.floor((lon - r) / C); i <= Math.floor((lon + r) / C); i++) for (let j = Math.floor((lat - r) / C); j <= Math.floor((lat + r) / C); j++) { const d = cell(`${i}_${j}`); if (d) near.push(d); } };

  // --- getting pictures ------------------------------------------------------------------------------------------------------------
  const nap = ms => new Promise(k => setTimeout(k, ms)), gate = n => { const queue = []; let on = 0; return async go => { if (on >= n) await new Promise(k => queue.push(k)); else on++; try { return await go(); } finally { const k = queue.shift(); if (k) k(); else on--; } }; }, lines = [gate(3), gate(3)]; // three at a time from each server
  // i: 0 one of the state's photos, 1 the ground in 1993. A helper opens the file itself, away from the page; where it can't, that is done here. null: the server has no such picture
  const OFF = (() => { try { return !!new OffscreenCanvas(1, 1).getContext('2d') && typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function'; } catch { return false; } })(), blank = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const pixels = (u, i) => lines[i](async () => {
    for (let n = 1; ; n++) try {
      const b = await within(15000 * n, signal => fetch(u, { signal }).then(r => r.status === 404 || r.status === 400 ? null : r.ok ? r.blob() : Promise.reject(Error('HTTP ' + r.status)))); if (!b) return null; if (!/^image/.test(b.type)) throw Error('not a picture');
      return OFF ? b : await filmOpen(b, i ? 1024 : 1300, !!i, blank);
    } catch (e) { if (n > 2) throw e; await nap(700 * n); }
  });

  // --- helpers that do the sums, away from the page so nothing stutters: two where the phone has room for them -------------------------------
  const crew = [], idle = [], MOST = (navigator.hardwareConcurrency || 2) > 3 && !(navigator.deviceMemory < 4) ? 2 : 1; let own = null, rest = 0;
  const hire = () => {
    const h = { has: [], busy: false, end() { w?.terminate(); } }, page = m => (own ||= filmWork())(m); let w = null, first = true; try { w = new Worker(window.WORKERS?.film || SRC); } catch {}
    // a helper that never answered couldn't be loaded: then the page does the work
    h.ask = (m, move) => w ? new Promise(k => { w.onmessage = e => { first = false; k(e.data); }; w.onerror = () => { if (!first) return k({ broke: 'helper' }); w.terminate(); w = null; k(page(m)); }; w.postMessage(m, first ? [] : move || []); }) : page(m); crew.push(h); return h;
  };
  // the helpers go when there was nothing to do for half a minute, and with them the ground they know. Pictures of a year that is on screen stay
  const leave = () => { clearTimeout(rest); rest = setTimeout(() => { if (crew.some(h => h.busy)) return leave(); crew.splice(0).forEach(h => h.end()); own = null; if (![...years.values()].some(s => s.shown)) trim(3); else leave(); }, 30000); };
  // g: the ground the helper has to know for this, if any. It keeps the last two
  const sums = async (g, m, move) => {
    let h; for (;;) { const free = crew.filter(h => !h.busy); h = free.find(h => g && h.has.includes(g.key)) || free[0] || (crew.length < MOST && hire()); if (h) break; await new Promise(k => idle.push(k)); } h.busy = true;
    try { if (g && !h.has.includes(g.key)) { const r = await h.ask({ ref: g.ref, key: g.key, wide: g.wide, m: g.m, drop: h.has.length > 1 ? h.has.shift() : '' }); if (r?.broke) { forget(g); throw Error('the ground: ' + r.broke); } h.has.push(g.key); } const r = await h.ask({ ...m, key: g?.key }, move); if (!r || r.broke) throw Error(r?.broke || 'no answer'); return r; } finally { h.busy = false; idle.shift()?.(); leave(); }
  };
  // a file that can't be read is fetched once more, as one that didn't come
  const work = async (u, go) => { for (let n = 1; ; n++) { const scan = await (n > 1 ? pixels(u, 0) : go.first || pixels(u, 0)); if (!scan) return null; try { return await go(scan, scan.d ? [scan.d.buffer] : []); } catch (e) { if (e.message !== 'not readable' || n > 2) throw e; await nap(700 * n); } } };

  // --- lining one photo up -----------------------------------------------------------------------------------------------------------
  // p.fit: how it lies (fit.sure false: no use). p.edge, p.box: the ground it covers, in web map metres. p.pic: the flat picture, kept for the last few only
  const K = filmCore(), kept = [], grounds = [], forget = g => { const i = grounds.indexOf(g); if (i >= 0) grounds.splice(i, 1); }; let told = 0; const url = p => `${HOME}${SETS[p.set]}/FeatureServer/0/${p.o}/attachments/${p.id}`;
  const ground = async p => {                                  // the 1993 photo around it: one piece serves every year of about the same scale
    const kind = K.kind(p.ft), need = K.room(p.ft) * p.k; let g = grounds.find(g => g.kind === kind && Math.abs(g.x - p.x) + need <= g.half && Math.abs(g.y - p.y) + need <= g.half);
    if (!g) {
      const [X, Y] = here(), mid = Math.max(Math.abs(X - p.x), Math.abs(Y - p.y)) < 0.4 * p.g * p.k, half = need + (mid ? 0.4 : 0.05) * p.g * p.k, m = K.step(kind), n = Math.min(1024, Math.round(2 * half / p.k / m)); g = { kind, key: `${kind} ${++told}`, x: mid ? X : p.x, y: mid ? Y : p.y, half, k: p.k, m }; grounds.push(g); while (grounds.length > 6) grounds.shift();
      g.ready = pixels(`https://services.nconemap.gov/secure/rest/services/Imagery/DOQQ_NC_1993/ImageServer/exportImage?bbox=${[g.x - half, g.y - half, g.x + half, g.y + half].map(v => v.toFixed(1)).join()}&bboxSR=3857&imageSR=3857&size=${n},${n}&format=jpg&f=image`, 1).then(q => { if (!q) throw Error('no 1993 photo'); g.ref = q; g.wide = 2 * half / p.k; });
      g.ready.catch(() => forget(g));
    }
    await g.ready; return g;
  };
  const trim = n => { while (kept.length > n) { const q = kept.shift(); if (q.pic.close) q.pic.close(); else q.pic.width = 0; q.pic = null; } }, touch = p => { const i = kept.indexOf(p); if (i >= 0) kept.splice(i, 1); kept.push(p); trim(12); return p.pic; };
  const keep = (p, r) => { if (r.pic) p.pic = r.pic; else { p.pic = blank(r.w, r.h); p.pic.getContext('2d').putImageData(new ImageData(r.d, r.w, r.h), 0, 0); } return touch(p); };
  const place = p => p.job ||= (async () => {
    const pix = pixels(url(p), 0); pix.catch(() => {}); const g = await ground(p), go = (scan, move) => sums(g, { scan, ft: p.ft, E: (p.x - g.x) / g.k, S: (g.y - p.y) / g.k }, move); go.first = pix; const r = await work(url(p), go); if (!r) { p.fit = { sure: false }; return p; }
    if (r.box) { p.box = [g.x + r.box[0] * g.k, g.y + r.box[1] * g.k, g.x + r.box[2] * g.k, g.y + r.box[3] * g.k]; p.edge = r.edge.map(q => [g.x + q[0] * g.k, g.y + q[1] * g.k]); keep(p, r); } p.fit = r.fit; return p;
  })().catch(e => { p.job = null; throw e; });
  const picture = p => p.pic ? touch(p) : p.again ||= (async () => { const r = await work(url(p), (scan, move) => sums(null, { scan, fit: p.fit }, move)); if (!r) throw Error('photo gone'); return keep(p, r); })().finally(() => { p.again = null; });

  // --- photos and places ---------------------------------------------------------------------------------------------------------------
  const flight = p => p.day + p.roll, off = (p, x, y) => Math.hypot(p.x - x, p.y - y) / p.k, covers = (p, x, y) => !!p.fit?.sure && inside(p.edge, x, y);
  const coarse = (p, z) => p.g / 1060 / (dot(z) / p.k), soft = (p, z) => Math.max(0, Math.round(Math.log2(coarse(p, z) / 1.3))); // dots of the screen for one dot of the photo, and that in steps: 0 looks sharp, 1 a bit soft, 2 blurry
  const over = (p, b) => p.fit ? !!p.box && p.box[0] < b[2] && p.box[2] > b[0] && p.box[1] < b[3] && p.box[3] > b[1] : Math.abs(p.x - (b[0] + b[2]) / 2) < (b[2] - b[0]) / 2 + 0.45 * p.g * p.k && Math.abs(p.y - (b[1] + b[3]) / 2) < (b[3] - b[1]) / 2 + 0.45 * p.g * p.k;
  const lay = (g, p, im, b, q) => { g.imageSmoothingQuality = 'high'; g.drawImage(im, (p.box[0] - b[0]) * q, (b[3] - p.box[3]) * q, (p.box[2] - p.box[0]) * q, (p.box[3] - p.box[1]) * q); };
  const MANY = 10, YES = 0.38;                                 // so many photos of a year on one screen, no more. YES: a photo surely shows what is this near its listed middle (share of its width)

  // --- the squares of one year ------------------------------------------------------------------------------------------------------------
  // A square shows at once what is lined up already. While the year is on screen, photos that are still missing are lined up and slipped underneath.
  const Film = L.GridLayer.extend({
    options: { minZoom: 11, maxZoom: 19, maxNativeZoom: 17, tileSize: 256, keepBuffer: 1, updateWhenIdle: false, updateInterval: 250 },
    initialize(s) { L.setOptions(this, {}); this.of = s; this.up = false; this.on('tileunload', e => e.tile.quit()).on('add', () => { s.layers.add(this); map.on('moveend', this.more, this); }).on('remove', () => { s.layers.delete(this); map.off('moveend', this.more, this); clearTimeout(this.soon); this.up = s.shown = false; }); },
    more() { for (const k in this._tiles) this._tiles[k].el.look(); }, // the map moved, this year came up, or a photo was lined up: anything new to paint?
    setOpacity(o) { L.GridLayer.prototype.setOpacity.call(this, o); const up = o > 0.6; if (up !== this.up) { this.up = this.of.shown = up; clearTimeout(this.soon); if (up) this.soon = setTimeout(() => this.more(), 150); } return this; },
    createTile(c, done) {
      const t = document.createElement('canvas'), n = t.width = t.height = Math.round(256 * RATIO), g = t.getContext('2d'), k = 2 * M / 2 ** c.z, b = [c.x * k - M, M - (c.y + 1) * k, (c.x + 1) * k - M, M - c.y * k], s = this.of; let on = [], gone = false, up = false, going = false;
      const paint = async () => {
        const all = s.order(c.z).filter(p => over(p, b)), add = all.filter(p => !on.includes(p)); if (!add.length) return;
        if (on.every((p, i) => p === all[i])) for (const p of add) { const im = await picture(p); if (gone) return; g.globalCompositeOperation = 'destination-over'; lay(g, p, im, b, n / k); on.push(p); } // the new ones all go underneath
        else { const c2 = document.createElement('canvas'), h = c2.getContext('2d'); c2.width = c2.height = n; for (const p of all.slice().reverse()) { const im = await picture(p); if (gone) return; lay(h, p, im, b, n / k); } g.globalCompositeOperation = 'copy'; g.drawImage(c2, 0, 0); c2.width = 0; on = all; }
        t.some = true; if (up) this.fire('drawn'); else { up = true; done(null, t); }
      };
      const run = async () => {
        if (going || gone) return; going = t.wait = true; let err = null;
        try { await paint(); if (!s.ready()) await s.seek(); for (let i = 0; i < 40 && !gone; i++) { await paint(); const due = this.up && !gone ? s.plan(b, c.z, 6, true) : []; if (!due.length) break; await Promise.race(due.map(s.fetch)); } } catch (e) { err = e; }
        going = false; if (gone) return; t.wait = false; t.bad = !!err; t.none = !err && !t.some; if (up) this.fire(err ? 'trouble' : 'drawn'); else { up = !err; done(err, t); }
      };
      t.bad = false; t.again = loud => { if (gone || !t.bad) return; if (loud) t.bad = false; run(); }; t.nudge = () => {}; t.quit = () => { gone = true; t.width = 0; };
      t.look = () => { if (!going && !t.bad && (s.order(c.z).some(p => over(p, b) && !on.includes(p)) || this.up && (!s.ready() && !s.lost() || s.plan(b, c.z, 6, true, true).length))) { t.none = false; run(); } }; run(); return t;
    },
  });

  // --- one year ----------------------------------------------------------------------------------------------------------------------------
  const years = new Map();
  const year = y => {
    const used = [], mine = (x, y0, r) => near.flatMap(c => c.get(y) || []).filter(p => off(p, x, y0) < r * p.g); // used: the photos of this year that are in use
    // which photo is best for a spot: one that fills the screen around it, and is sharp enough for this zoom
    const score = (p, x, y0) => { const z = map.getZoom(), q = map.getSize(), need = Math.min(Math.max(q.x, q.y) / 2 * dot(z) / p.k, 1200); return Math.min(1, (0.45 * p.g - off(p, x, y0)) / need) - 0.15 * Math.max(0, Math.log2(coarse(p, z) / 1.3)); };
    const best = (x, y0) => { const z = map.getZoom(); return mine(x, y0, YES).filter(p => !p.fit && (coarse(p, z) < 5 || p.g < 3200)).map(p => [score(p, x, y0), p]).sort((a, b) => b[0] - a[0]).map(q => q[1]); }, failed = (x, y0) => mine(x, y0, YES).filter(p => p.fit && !p.fit.sure).length;
    const now = () => { const [x, y0] = here(), z = map.getZoom(), k = [x, y0, z, used.length, used.filter(p => p.fit).length, near.length].join(); if (now.k !== k) { now.k = k; now.p = s.order(z).find(p => covers(p, x, y0)) || best(x, y0)[0] || s.order(z)[0] || null; } return now.p; };
    const when = p => { const m = MONTH[(p.day / 100 | 0) % 100 - 1], d = p.day % 100; return d > 1 ? `on ${m} ${d}, ${y}` : `in ${m} ${y}`; };
    const s = {
      key: 'f' + y, kind: 'photo', year: y, from: 'the North Carolina Department of Transportation', credit: 'NCDOT Photogrammetry Unit', shown: false, layers: new Set(),
      get say() { const p = now(); return !p || s.lost() ? 'This photo couldn’t be lined up here' : !s.ready() ? 'Aerial photo' : `Aerial photo, ${MONTH[(p.day / 100 | 0) % 100 - 1]} ${y}`; },
      get more() { const p = now(); return !p || s.lost() ? 'This page lines these photos up with one from 1993, by matching roads, field edges and shores. Here too little of it matched, so nothing is shown.' : `Taken ${when(p)} for the state’s road work. The state only lists roughly where each photo was taken, so this page lined it up with a photo from 1993, by matching roads, field edges and shores. It is usually within ${FIT}, more in the mountains. This one is film M-${p.roll.replace(/^\d+/, d => d.padStart(4, '0'))}, picture ${p.n}. With those numbers you can order a sharper scan from the state.`; },
      link: ['The state’s page about its aerial photos', 'https://connect.ncdot.gov/resources/Photogrammetry/Pages/Aerial-Imagery-Assets.aspx'],
      get near() { const p = now(); return p ? Math.max(12.5, Math.min(15.5, Math.log2(156543 / p.k / (0.9 * p.g / 260)))) : 14; }, get less() { const p = now(); return p ? 3 * soft(p, map.getZoom()) : 0; },
      get grain() { const p = now(); return p ? p.g / 1060 : 0; }, // meters of ground in one dot
      ready: () => used.some(p => covers(p, ...here())),       // is a photo of the middle of the screen lined up?
      lost() { const q = here(); return !s.ready() && (failed(...q) > 2 || !best(...q).length); }, // was it tried, without luck?
      // on the bar? null: not known yet, but it is being looked at. quiet: just asking, don't go and look
      check(quiet) { if (s.ready()) return true; if (s.lost()) return false; if (quiet) return null; const p = best(...here())[0], kin = used.filter(q => q.fit && flight(q) === flight(p) && off(q, p.x, p.y) < 1.5 * p.g); if (kin.length && kin.every(q => q.fit.sure)) return true; want(s); return null; }, // the photo next to it, from the same flight, worked out: this one will too
      offered: () => s.ready() || !s.lost() || s.shown,
      seek() { return s.job ||= (async () => { const [x, y0] = here(); for (let i = 0; i < 3 && !used.some(p => covers(p, x, y0)); i++) { const p = best(x, y0)[0]; if (!p || failed(x, y0) > 2) return; await s.fetch(p); if (off(p, ...here()) > 0.5 * p.g) return; } })().finally(() => { s.job = null; }); },
      make: () => new Film(s),
      // the photos in use, the one on top first: sharp ones before blurry ones, the first flight before others
      order(z) { const ok = used.filter(p => p.fit?.sure), f = ok[0] && flight(ok[0]); return ok.map((p, i) => [soft(p, z) * 1e6 + (flight(p) === f ? 0 : 1e3) + i, p]).sort((a, b) => a[0] - b[0]).map(q => q[1]); },
      // which photos are still to be lined up for a piece of ground? seen: only for the part of it that is on screen. ask: just asking, don't start
      plan(b, z, m, seen, ask) {
        const v = seen && view(), mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], held = (p, q) => p.fit ? covers(p, ...q) : off(p, ...q) < 0.36 * p.g, top = used.find(p => p.fit?.sure), more = []; let room = MANY - used.filter(p => (!p.fit || p.fit.sure) && over(p, v || b)).length; const bad = used.filter(p => p.fit && !p.fit.sure && off(p, ...mid) < 0.6 * p.g).length;
        for (let i = 0; i < m && bad < 3; i++) for (let j = 0; j < m && room > 0; j++) {
          const q = [b[0] + (i + 0.5) / m * (b[2] - b[0]), b[1] + (j + 0.5) / m * (b[3] - b[1])]; if (v && (q[0] < v[0] || q[0] > v[2] || q[1] < v[1] || q[1] > v[3])) continue;
          const got = [...used, ...more].filter(p => held(p, q)), blur = got.length ? Math.min(...got.map(p => soft(p, z))) : 9; if (!blur) continue; // enough here, unless there is a sharper one
          let c = null, low = 1e9; for (const p of mine(...q, 0.4)) { if (p.fit || used.includes(p) || more.includes(p) || soft(p, z) >= blur) continue; const w = off(p, ...q) / p.g + (top && flight(p) !== flight(top) ? 1 : 0) + 0.3 * soft(p, z) + 0.1 * Math.max(0, Math.log2(700 / p.ft)); if (w < low) { low = w; c = p; } } if (c) { more.push(c); room--; }
        }
        if (!ask) used.push(...more); return [...used.filter(p => !p.fit && over(p, b)), ...(ask ? more : [])];
      },
      fetch(p) { if (!used.includes(p)) used.push(p); return place(p).then(() => { if (p.fit.sure && !p.told) { p.told = true; setTimeout(() => s.layers.forEach(l => l.more()), 0); } }, e => { const i = used.indexOf(p); if (i >= 0) used.splice(i, 1); throw e; }); },
      // for the picture to send
      async draw(b, W, H, o) {
        const c = document.createElement('canvas'), g = c.getContext('2d'), z = Math.max(12, Math.min(18, Math.round(Math.log2(2 * M / 256 * W / 3 / (b[2] - b[0]))))); c.width = W; c.height = H; if (!s.ready()) await s.seek();
        for (let i = 0; i < 40; i++) { const due = s.plan(b, z, 6); if (!due.length) break; await Promise.all(due.map(s.fetch)); if (o?.job?.who.gone) throw Error('stopped'); }
        const all = s.order(z).filter(p => over(p, b)).reverse(); if (!all.length) throw Error('not lined up'); for (const p of all) lay(g, p, await picture(p), b, W / (b[2] - b[0])); return c;
      },
    };
    return s;
  };

  // --- looking at years, one after another, the ones the page asked for first -----------------------------------------------------------------
  let wants = [], next = [], tick = 0, looking = false, sore = 0, still = 0; map.on('move', () => { still = Date.now(); });
  const want = s => { if (wire.saveData || /2g/.test(wire.effectiveType || '')) return; next.push(s); tick ||= setTimeout(() => { tick = 0; wants = [...new Set(next)]; next = []; run(); }, 0); };
  const run = async () => { if (looking) return; looking = true; await nap(400); while (wants.length) { if (Date.now() < sore || Date.now() - still < 500) { await nap(300); continue; } const s = wants.shift(), q = here().join(); try { await s.seek(); sore = 0; if (here().join() === q) { changed(); await nap(50); } } catch (e) { s.sore = (s.sore || 0) + 1; if (s.sore < 4) { wants.push(s); sore = Date.now() + 15000 * s.sore; } } } looking = false; };

  return { due(lat, lon) { if (lon < -84.5 || lon > -75.3 || lat < 33.7 || lat > 36.75) return false; start(); if (!have.in) return true; const k = `${Math.floor(lon / C)}_${Math.floor(lat / C)}`; return have.has(k) && (!cells.get(k) || looking || !!tick); }, at(lat, lon) {
    if (lon < -84.5 || lon > -75.3 || lat < 33.7 || lat > 36.75) return []; around(lat, lon); const x = mx(lon), y = my(lat), ys = new Set(); for (const c of near) for (const [k, l] of c) if (!ys.has(k) && l.some(p => off(p, x, y) < YES * p.g)) ys.add(k);
    for (const [k, s] of years) if (s.shown || s.ready()) ys.add(k); return [...ys].sort().map(k => years.get(k) || years.set(k, year(k)).get(k)).filter(s => s.offered());
  } };
});
(window.EXTRAS ||= []).push(kit => { kit.sights.push(p => { if (p.la !== undefined) soon(); }); addEventListener('hashchange', e => { if (/,\d{4}p/.test(e.newURL)) soon(); }); return {}; });
}
