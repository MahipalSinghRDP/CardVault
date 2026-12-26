/* Finds a card's four edges in a camera frame. Works on plain pixel data, so it runs fast enough for live video. */
(function (root) {
  /** d: RGBA pixels of a small frame (about 200 px wide). Returns {q: [[x,y] TL,TR,BR,BL as 0-1], score} or null. */
  function findQuad(d, w, h) {
    const n = w * h, s = new Float32Array(n * 3);
    // Light blur in two quick passes, so wood grain and noise matter less.
    const t1 = new Float32Array(n * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3, p = (y * w + x) * 4, l = x ? p - 4 : p, r = x < w - 1 ? p + 4 : p;
      t1[o] = (d[l] + d[p] + d[r]) / 3; t1[o + 1] = (d[l + 1] + d[p + 1] + d[r + 1]) / 3; t1[o + 2] = (d[l + 2] + d[p + 2] + d[r + 2]) / 3;
    }
    const row = w * 3;
    for (let y = 0, o = 0; y < h; y++) { const u = y ? row : 0, v = y < h - 1 ? row : 0; for (let x = 0; x < row; x++, o++) s[o] = (t1[o - u] + t1[o] + t1[o + v]) / 3; }
    const EDGE = 36;
    const diff = (a, b) => Math.abs(s[a] - s[b]) + Math.abs(s[a + 1] - s[b + 1]) + Math.abs(s[a + 2] - s[b + 2]);

    // Candidate lines: across = mostly vertical lines (x at mid-height, slope), else mostly horizontal.
    const SL = 13, STEP = .035;
    function lines(across) {
      const A = across ? w : h, B = across ? h : w, off = 20, votes = new Float32Array((A + off * 2) * SL);
      for (let b = 1; b < B - 1; b++) for (let a = 1; a < A - 1; a++) {
        const p = (across ? b * w + a : a * w + b) * 3, st = (across ? 1 : w) * 3, sd = (across ? w : 1) * 3;
        const g = diff(p - st, p + st); if (g < 26) continue;
        if (g < diff(p - sd, p + sd)) continue;
        const v = Math.min(g, 160);
        for (let k = 0; k < SL; k++) { const at = Math.round(a - (k - 6) * STEP * (b - B / 2)) + off; if (at >= 0 && at < A + off * 2) votes[at * SL + k] += v; }
      }
      const out = [];
      for (let m = 0; m < 14; m++) {
        let bi = -1, bv = B * 6; for (let i = 0; i < votes.length; i++) if (votes[i] > bv) { bv = votes[i]; bi = i; }
        if (bi < 0) break;
        const at = (bi / SL) | 0, k = bi % SL; out.push({ at: at - off, sl: (k - 6) * STEP });
        for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { const X = at + i, K = k + j; if (X >= 0 && X < A + off * 2 && K >= 0 && K < SL) votes[X * SL + K] = 0; }
      }
      return out;
    }
    const V = lines(true).sort((a, b) => a.at - b.at), H = lines(false).sort((a, b) => a.at - b.at);
    const meet = (v, z) => { // x = v.at + v.sl*(y-h/2); y = z.at + z.sl*(x-w/2)
      const y = (z.at + z.sl * (v.at - v.sl * h / 2 - w / 2)) / (1 - z.sl * v.sl); return [v.at + v.sl * (y - h / 2), y];
    };
    const lum = p => s[p] + s[p + 1] + s[p + 2];
    /** How clearly a side separates card from table. A true edge is lighter (or darker) on the same side all along;
        a line drawn through printed text flips back and forth, so it scores low. */
    function side(a, b, from, to, N = 26) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; let up = 0, down = 0, tint = 0, seen = 0;
      for (let i = 0; i < N; i++) {
        const t = from + (to - from) * (i + .5) / N, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        const X = Math.round(x + nx * 2.5), Y = Math.round(y + ny * 2.5), U = Math.round(x - nx * 2.5), W = Math.round(y - ny * 2.5);
        if (X < 0 || Y < 0 || X >= w || Y >= h || U < 0 || W < 0 || U >= w || W >= h) continue;
        seen++; const o = (Y * w + X) * 3, n = (W * w + U) * 3, d = lum(n) - lum(o);
        if (d > EDGE) up++; else if (d < -EDGE) down++; else if (diff(o, n) > EDGE * 1.5) tint++;
      }
      return seen < N * .6 ? 0 : Math.max(0, Math.max(up, down) - Math.min(up, down) * .6 + tint * .8) / seen;
    }
    let best = null;
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
      if (V[j].at - V[i].at < w * .25) continue;
      for (let k = 0; k < H.length; k++) for (let l = k + 1; l < H.length; l++) {
        if (H[l].at - H[k].at < h * .12) continue;
        const q = [meet(V[i], H[k]), meet(V[j], H[k]), meet(V[j], H[l]), meet(V[i], H[l])];
        if (q.some(p => p[0] < -2 || p[1] < -2 || p[0] > w + 1 || p[1] > h + 1)) continue;
        const D = (a, b) => Math.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1]);
        const t = D(0, 1), r = D(1, 2), b = D(3, 2), f = D(0, 3), W = (t + b) / 2, T = (r + f) / 2, ratio = Math.max(W, T) / Math.min(W, T);
        if (W * T < w * h * .07 || ratio > 2.15 || Math.min(t, b) / Math.max(t, b) < .8 || Math.min(r, f) / Math.max(r, f) < .8) continue;
        // A quick look first; only promising shapes get the careful check.
        if (side(q[0], q[1], .06, .94, 7) < .4 || side(q[1], q[2], .06, .94, 7) < .4 || side(q[2], q[3], .06, .94, 7) < .4 || side(q[3], q[0], .06, .94, 7) < .4) continue;
        let lo = 1, sum = 0;
        for (let e = 0; e < 4; e++) { const v = side(q[e], q[(e + 1) % 4], .04, .96); lo = Math.min(lo, v); sum += v; if (lo < .45) break; }
        if (lo < .45 || sum < 2.9) continue;
        // A real card edge stops at the corner; table edges and wood grain carry on.
        let past = 0; for (let e = 0; e < 4; e++) past += side(q[e], q[(e + 1) % 4], -.2, -.05) + side(q[e], q[(e + 1) % 4], 1.05, 1.2);
        const score = sum / 4 + lo * .5 - past * .05 + Math.min(.3, W * T / (w * h) * .8) - (ratio < 1.35 ? .12 : 0);
        if (!best || score > best.score) best = { q, score };
      }
    }
    return best && best.score > .85 ? { q: best.q.map(([x, y]) => [Math.min(1, Math.max(0, x / w)), Math.min(1, Math.max(0, y / h))]), score: best.score } : null;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { findQuad }; else root.findQuad = findQuad;
})(this);
