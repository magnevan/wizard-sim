// Figures cut into the turf down to the white chalk, on open hillsides. They lie still. Every land has the same two in all
// of its figures, a child and an animal, at different times of their lives, so whoever finds more than one gets a story:
// they meet, they travel, one of them grows old, and somebody is still busy cutting the last. Footprints lead on to the next.
// Everything is flat strokes laid on the ground: a stroke is a line of [x, z, half its width].
(() => {
  const { ease, lerp, clamp } = Terrain, TAU = Math.PI * 2, CELL = 1.25;   // (CELL is how fine walk.js cuts the ground)
  const CHALK = [.66, .645, .575], FAR = [.5, .49, .425], CUT = [.05, .052, .022], EARTH = [.21, .145, .075], TURF = [.085, .125, .03];
  const TALL = 1.22;                                       // drawings are stretched uphill, since the camera sees the ground at a slant
  const turn = (d) => Math.atan2(Math.sin(d), Math.cos(d));

  /** How far out the field's edge is towards angle a: every field has its own uneven round. */
  const edge = (s, a) => s.R * (.9 + .07 * Math.sin(2 * a + s.w1) + .05 * Math.sin(3 * a + s.w2) + .03 * Math.sin(7 * a + s.w1));

  // The animals share one body and differ in these. Lengths are in tenths of the animal, w's are half widths.
  const LEGGED = {
    horse: { size: 1.62, neck: 3.9, nw: [1.2, .62], girth: 1.18, waist: 1, leg: 1, head: [2.5, .66, .36], up: .95, tail: [[-3.8, 5.2, .5], [-5.2, 5.4, .42], [-6.2, 4.3, .55], [-6.4, 2.8, .4], [-7, 1.7, .08]], ear: .9 },
    stag: { size: 1.6, neck: 3.7, nw: [1.05, .5], girth: 1.1, waist: .82, leg: .82, bed: 11, head: [2.1, .54, .26], up: 1.08, tail: [[-3.9, 5.2, .45], [-4.8, 5.4, .36], [-5.3, 4.8, .1]], ear: .8 },
    bull: { size: 1.6, neck: 2.5, nw: [1.55, 1], girth: 1.65, waist: 1.36, leg: 1.12, high: 3.7, head: [2.2, 1, .62], up: .5, tail: [[-4.3, 5.4, .2], [-5.4, 5.6, .17], [-5.9, 4, .15], [-5.8, 2.7, .16], [-6, 1.9, .4], [-6.1, 1.2, .08]], ear: .6 },
    fox: { size: 1.55, neck: 2.8, nw: [1.05, .62], girth: 1.12, waist: .68, leg: .85, head: [2.4, .7, .3], up: .8, tail: [[-3.6, 5.1, .5], [-5.2, 5, .5], [-6.6, 5.8, .75], [-7.6, 7.2, .5], [-7.8, 8.2, .06]], ear: 1.15 },
  };

  /** A two-part leg from the hip to the foot; `way` is which side the joint bends to. */
  function leg(hx, hy, fx, fy, way, w, reach = 5) {
    let d = Math.hypot(fx - hx, fy - hy); if (d > reach * .995) d = reach * .995; const A = reach * .5, m = Math.sqrt(Math.max(0, A * A - d * d / 4)), a = Math.atan2(fy - hy, fx - hx), ux = Math.cos(a), uy = Math.sin(a);
    const x = hx + ux * d / 2 - uy * m * way, y = hy + uy * d / 2 + ux * m * way, ex = hx + ux * d, ey = hy + uy * d;
    return [[hx, hy, .95 * w], [lerp(hx, x, .55), lerp(hy, y, .55), .68 * w], [x, y, .38 * w], [lerp(x, ex, .55), lerp(y, ey, .55), .21 * w], [ex, ey + .35, .21 * w], [ex + .22, ey + .1, .27 * w]];
  }

  /** The strokes of a four-legged animal as it stands now: [far side, body, marks]. b.still is 1 in the pose it was cut in. */
  function legged(b) {
    const K = LEGGED[b.kind], m = b.go, st = .6, high = b.lie ? 1.75 : K.high || 4.5, S = 3.4, k = b.k, c = Math.cos(b.tilt), q = Math.sin(b.tilt), bob = .13 * m * Math.sin(b.ph * TAU * 2) + .05 * (1 - b.still) * Math.sin(b.t * 1.7);
    const out = (l) => l.map(([u, v, w]) => [b.x + b.f * (u * c - v * q) * k, b.z - (u * q + v * c) * k * TALL, w * k]);
    const foot = (o, x, rx, ry) => { const p = (b.ph + o) % 1, t = (p - st) / (1 - st); return [x + (p < st ? S * (.5 - p / st) : S * (t - .5)) * m + rx * b.still, (p < st ? 0 : 1.1 * Math.sin(Math.PI * t)) * m + ry * b.still]; };
    const L = (o, hx, way, rx, ry, w) => leg(hx, high + bob, ...foot(o, hx + (way > 0 ? -.35 : .1), rx, ry), way, w * K.leg, high + .5);
    const legs = b.lie ? [[[-2.6, 1.7, 1.25], [-1.5, 1, .85], [-2.3, .35, .4], [.2, .2, .32], [.8, .25, .3]], [[2.3, 1.5, .9], [1.7, .5, .5], [3.3, .15, .3], [4.9, .15, .28], [5.3, .2, .3]], [[-2, 1, .5], [0, .55, .3], [1.6, .6, .26]], [[2.9, 1.6, .6], [4.3, .95, .32], [5.9, .75, .28]]] : [L(0, -2.65, -1, -.9, 0, 1.05), L(.25, 2.3, 1, .5, 0, .9), L(.5, -2.2, -1, 1, 0, .95), L(.75, 2.7, 1, 2.3, 1.5, .85)];
    const g = K.girth, Y = high + .4 + bob, body = [[-3.55, Y + .12, .75], [-2.9, Y + .22, 1.18 * K.leg ** .5], [-1.5, Y + .02, 1.06 * K.waist], [0, Y - .2, 1.06 * (K.waist + g) / 2], [1.6, Y - .1, g], [2.8, Y + .35, g * .86], [3.4, Y + .75, g * .5]];
    const bx = 2.7, by = Y + .3, na = b.neck, px = bx + Math.cos(na) * K.neck, py = by + Math.sin(na) * K.neck, nx = -Math.sin(na), ny = Math.cos(na);
    const neck = [[bx - .4, by - .2, K.nw[0]], [lerp(bx, px, .45) - nx * .3, lerp(by, py, .45) - ny * .3, lerp(K.nw[0], K.nw[1], .55)], [px, py, K.nw[1]]];
    const ha = b.head, hc = Math.cos(ha), hs = Math.sin(ha), H = (a, u, w) => [px + a * hc - u * hs, py + a * hs + u * hc, w], [hl, hw, mw] = K.head;
    const head = [H(-.1, 0, hw * .9), H(hl * .3, .02, hw), H(hl * .7, -.05, mw * 1.15), H(hl, -.08, mw)];
    const sway = (b.kind === 'fox' ? .5 : .28) * Math.sin(b.t * (b.kind === 'fox' ? 7 : 2.1)) * (1 - b.still), tail = K.tail.map(([x, y, w], i) => [x + .5 - .3 * m * i, y + high - 4.5 + bob + sway * i * .32, w]);
    const ear = (o) => [H(o, hw * .6, .24), H(o - .28, hw + K.ear * .6, .22), H(o - .3, hw + K.ear * 1.25, .04)], back = [], front = [body, neck, head, tail, ear(.12)];
    if (b.kind === 'horse') for (let i = 0; i < 5; i++) { const t = .22 + i * .19, x = lerp(bx, px, t), y = lerp(by, py, t), w = lerp(K.nw[0], K.nw[1], t) * .85, v = .16 * Math.sin(b.t * 2.4 + i) * (1 - b.still) - .5 * m; back.push([[x + nx * w, y + ny * w, .3], [x + nx * (w + .55) - .35, y + ny * (w + .55) + .1, .24], [x + nx * (w + 1) - .95 + v * .6, y + ny * (w + 1) - .25 - v * .3, .04]]); }
    if (b.kind === 'stag' && !b.young) for (const [o, w, l] of [[-.9, .85, back], [0, 1, front]]) { const at = (a, u, r) => { const e = ha * .55 - .15, C = Math.cos(e), D = Math.sin(e); return [px + (a + o) * C - u * D, py + (a + o) * D + u * C, r * w]; }; l.push([at(0, .3, .27), at(-.9, 1.4, .26), at(-1.2, 2.7, .24), at(-.5, 4, .1)], [at(-.55, 1, .2), at(.5, 1.5, .18), at(1, 2.3, .08)], [at(-1.1, 2.1, .2), at(.1, 2.6, .17), at(.5, 3.3, .08)], [at(-1.2, 2.7, .19), at(-2.1, 3.3, .15), at(-2.3, 4, .07)]); }
    if (b.kind === 'bull') front.push([H(.2, hw * .7, .34), H(.3, hw + .7, .33), H(1, hw + 1.35, .26), H(2, hw + 1.5, .07)], [[.4, Y + .75, .45], [1.7, Y + 1.25, .8], [lerp(bx, px, .3) + nx * .7, lerp(by, py, .3) + ny * .7, 1], [px, py, .95]]), back.push([H(0, hw * .7, .3), H(-.1, hw + .8, .3), H(.5, hw + 1.75, .23), H(1.4, hw + 2.2, .06)]);
    if (b.kind === 'fox') back.push([H(.45, hw * .6, .22), H(.3, hw + .8, .2), H(.35, hw + 1.45, .04)]);
    const E = H(hl * .34, hw * .16, 0), eye = [[E[0], E[1], b.young ? .3 : .25]];

    return { far: [...legs.slice(2), ...back].map(out), body: [...legs.slice(0, 2), ...front].map(out), eyes: eye.map((e) => out([e])[0]) };
  }

  const draw = legged;

  // The other one, as [right, up, half width] with the feet at 0, 0; facing right.
  const PERSON = {
    meet: [[[0, 6.9, .8], [.1, 7.2, .8]], [[0, 5.7, .55], [-.05, 4.3, .8], [-.1, 2.4, 1.15]], [[-.5, 2.4, .36], [-.75, .3, .3], [-.35, .1, .28]], [[.35, 2.4, .36], [.55, .3, .3], [.95, .1, .28]], [[.1, 5.5, .36], [1.6, 5, .3], [3.1, 5.2, .27]], [[-.2, 5.4, .34], [-1.2, 4.3, .28], [-1.3, 3.2, .24]]],
    ride: [[[.35, 6.6, .85], [.45, 6.9, .85]], [[.1, 5.3, .6], [-.1, 3.6, .85], [-.1, 2, .95]], [[.1, 2, .6], [1.1, .7, .45], [.8, -1.5, .34], [1.3, -1.7, .3]], [[.1, 5, .38], [1.6, 4.2, .3], [2.9, 4.3, .27]], [[-.2, 5, .36], [-1.8, 6.1, .3], [-2.7, 7.6, .26]]],
    rest: [[[.75, 5.1, .82], [.9, 5.2, .82]], [[.2, 3.9, .6], [-.2, 2.3, .95], [-.2, .9, 1.1]], [[0, .8, .6], [2.1, 1.5, .42], [3.4, .1, .34], [3.9, .1, .3]], [[.3, 3.6, .36], [1.5, 2.3, .3], [2.3, 2.5, .26]], [[2.35, 5.8, .14], [2.2, 3, .15], [2.1, 0, .15]], [[1.35, 4.5, .4], [1.7, 3.8, .22], [1.75, 3.2, .05]]],
  };
  const person = (pose, x, z, f, k) => PERSON[pose].map((l) => l.map(([u, v, w]) => [x + u * f * k, z - v * k * TALL, w * k]));

  // What is cut where, in the order it happened: [name shown on arrival, who walks on from here]
  const TALE = [['The chalk child and the foundling', 2], ['The chalk travellers', 2], ['The long rest', 1], ['The unfinished one', 0]];

  /** Lays strokes on the ground. The same strokes in the same order every time, so only the places change after the first. */
  function pen(kit, G, group, mat, up) {
    let P = [], C = [], E = [], I = [], mesh = null; const { T } = kit;
    const dot = (x, z, col, e, w, a) => { P.push(x, G.at(x, z) + .05, z); C.push(col[0], col[1], col[2]); E.push(e, w, a); };
    return {
      stroke(l, col, a = 1, grow = 0, ox = 0, oz = 0) {
        const n = l.length, pts = [];
        for (let i = 0; i < n - 1; i++) for (let q = 0; q < 4; q++) { const t = q / 4, p = l[Math.max(0, i - 1)], b = l[i], c = l[i + 1], d = l[Math.min(n - 1, i + 2)]; const A = .5 * t * (t * (2 - t) - 1), B = .5 * (t * t * (3 * t - 5) + 2), D = .5 * t * (t * (4 - 3 * t) + 1), F = .5 * t * t * (t - 1); pts.push([p[0] * A + b[0] * B + c[0] * D + d[0] * F, p[1] * A + b[1] * B + c[1] * D + d[1] * F, p[2] * A + b[2] * B + c[2] * D + d[2] * F]); }
        pts.push(l[n - 1]);
        // round ends: a few more steps past each end, narrowing
        const cap = (e, i) => { const dx = e[0] - i[0], dz = e[1] - i[1], m = Math.hypot(dx, dz) || 1; return [.5, .85, 1].map((t) => [e[0] + dx / m * e[2] * t, e[1] + dz / m * e[2] * t, e[2] * Math.sqrt(1 - t * t) + .01]); };
        const all = [...cap(pts[0], pts[1]).reverse(), ...pts, ...cap(pts[pts.length - 1], pts[pts.length - 2])], base = P.length / 3;
        all.forEach(([x, z, w], i) => { const p = all[Math.max(0, i - 1)], q = all[Math.min(all.length - 1, i + 1)], dx = q[0] - p[0], dz = q[1] - p[1], m = Math.hypot(dx, dz) || 1, W = Math.max(.02, w) + grow; for (const e of [-1, -.34, .34, 1]) dot(x + ox - dz / m * W * e, z + oz + dx / m * W * e, col, e, W, a); if (i && !mesh) for (let e = 0; e < 3; e++) { const v = base + i * 4 + e; I.push(v - 4, v - 3, v, v - 3, v + 1, v); } });
      },
      disc(x, z, r, col, a = 1, flat = 1) { const v = P.length / 3; dot(x, z, col, 0, r, a); for (let i = 0; i < 10; i++) { dot(x + r * Math.cos(i * TAU / 10), z + r * flat * Math.sin(i * TAU / 10), col, 1, r, a); if (!mesh) I.push(v, v + 1 + (i + 1) % 10, v + 1 + i); } },
      done(order) {
        if (!mesh) { const g = new T.BufferGeometry(), N = P.map((_, i) => up[i % 3]); for (const [k, a] of [['position', P], ['normal', N], ['color', C], ['ink', E]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), 3)); g.setIndex(I); mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = order; group.add(mesh); }
        else for (const [k, a] of [['position', P], ['color', C], ['ink', E]]) { const q = mesh.geometry.attributes[k]; q.array.set(a); q.needsUpdate = true; }
        P = []; C = []; E = [];
      },
    };
  }

  Features.add({
    id: 'chalk-tale', name: 'The chalk tale', blurb: 'Someone cut the same two friends into hill after hill. Find them all and you have their story.',
    find(L, rnd) {
      const way = []; for (const r of L.roads) for (let i = 0; i < r.pts.length; i += 4) way.push(r.pts[i]);
      const got = [];
      for (let k = 0; k < 2600; k++) {
        const R = lerp(17, 20, rnd()), p = way[rnd() * way.length | 0], a = rnd() * TAU, d = R + lerp(9, 50, rnd()), x = p[0] + Math.cos(a) * d, y = p[1] + Math.sin(a) * d;
        if (x < 90 || y < 90 || x > L.SIZE - 90 || y > L.SIZE - 90 || L.wood(x, y) > .75 || Math.abs(L.height(x - R, y) + L.height(x + R, y) - 2 * L.height(x, y)) > 11 || Math.abs(L.height(x, y - R) - L.height(x, y + R)) > 18 || !Features.free(L, x, y, R + 3, { road: 5, water: 5 })) continue;
        // the plane that lies closest to the ground here, and how badly the ground fits it
        let h0 = 0, gx = 0, gy = 0, n = 0, sq = 0; const at = []; for (let i = 0; i < 36; i++) { const e = R * Math.sqrt((i + .5) / 36), b = i * 2.39996, u = e * Math.cos(b), v = e * Math.sin(b), h = L.height(x + u, y + v); at.push([u, v, h]); h0 += h; gx += h * u; gy += h * v; sq += u * u; n++; }
        h0 /= n; gx /= sq; gy /= sq; const off = Math.max(...at.map(([u, v, h]) => Math.abs(h - h0 - gx * u - gy * v)));
        if (off > 6 || Math.hypot(gx, gy) > .42) continue;
        let wood = 0; for (let i = 0; i < 8; i++) wood += L.wood(x + R * Math.cos(i), y + R * Math.sin(i)) / 8;
        got.push({ x, y, R, r: R + 8, h0, gx, gy, way: p, v: -gy * 9 - off * .55 - 1.2 * wood - d / 60 });   // (best: a smooth slope that faces the camera, near a road)
      }
      got.sort((a, b) => b.v - a.v); const out = [], kind = ['horse', 'stag', 'bull', 'fox'][rnd() * 4 | 0], o = L.places[0];
      for (const s of got) { if (out.length >= 4) break; if (!out.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 250)) out.push(s); }
      // the tale runs outwards from where a trip sets out; with fewer hills than four, the middle is what is missing
      out.sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y)); const parts = [[], [1], [0, 3], [0, 1, 2], [0, 1, 2, 3]][out.length];
      out.forEach((s, i) => { s.part = parts[i]; s.name = TALE[s.part][0]; s.kind = kind; s.next = out[i + 1] && [out[i + 1].x, out[i + 1].y]; s.w1 = rnd() * TAU; s.w2 = rnd() * TAU; s.side = s.next ? (s.next[0] < s.x ? -1 : 1) : rnd() < .5 ? -1 : 1; s.seed = rnd() * 1e6 | 0; });
      return out;
    },
    shape(L, s, tools) {
      const out = (x, y) => Math.hypot(x - s.x, y - s.y) - edge(s, Math.atan2(y - s.y, x - s.x));
      // the hillside is smoothed to one long slope with a slight swell, or the drawing would break over every hump
      tools.shape(s.x, s.y, s.r, (h, x, y, d) => lerp(h, s.h0 + s.gx * (x - s.x) + s.gy * (y - s.y) + 1.2 * (1 - (d / s.r) ** 2) + .12 * (h - s.h0 - s.gx * (x - s.x) - s.gy * (y - s.y)), ease(s.r, s.R * .72, d)));
      tools.clear(s.x, s.y, s.r + 9, (x, y) => out(x, y) < (y > s.y ? 8 : 2));   // (trees to the south would hide the field)
      const wood = L.wood; L.wood = (x, y) => { const w = wood(x, y); return w && Math.abs(x - s.x) < 48 && Math.abs(y - s.y) < 48 ? w * ease(-1, 5, out(x, y)) : w; };   // (mown turf in the field, not the wood's floor)
      s.ring = []; const rnd = Terrain.mulberry(s.seed), n = Math.round(s.R * 1.6), gate = Math.atan2(s.way[1] - s.y, s.way[0] - s.x);
      for (let i = 0; i < n; i++) { const a = (i + rnd() * .7) / n * TAU; if (Math.abs(turn(a - gate)) < .2 || rnd() < (s.part === 3 ? .6 : .15)) continue; const d = edge(s, a) + rnd() * 1.2, z = lerp(.45, 1.35, rnd() ** 1.6); s.ring.push([s.x + d * Math.cos(a), s.y + d * Math.sin(a), z, rnd()]); if (z > .55) tools.solid(s.x + d * Math.cos(a), s.y + d * Math.sin(a), z * .8); }
    },
    build(kit, L, s, group) {
      const { T } = kit, rnd = Terrain.mulberry(s.seed ^ 77), box = Math.ceil((s.R + 16) / CELL), i0 = Math.floor(s.x / CELL) - box, j0 = Math.floor(s.y / CELL) - box, n = box * 2 + 2, H = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = L.height((i0 + i) * CELL, (j0 + j) * CELL);
      /** The height of the ground as it is drawn, triangle by triangle, so nothing laid on it sinks in or floats. */
      const G = { at(x, z) { const u = clamp(x / CELL - i0, 0, n - 1.001), v = clamp(z / CELL - j0, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, c = j * n + i; return a + b < 1 ? H[c] + (H[c + 1] - H[c]) * a + (H[c + n] - H[c]) * b : H[c + n + 1] + (H[c + n] - H[c + n + 1]) * (1 - a) + (H[c + 1] - H[c + n + 1]) * (1 - b); } };
      const l = Math.hypot(s.gx, 1, s.gy), up = [-s.gx / l, 1 / l, -s.gy / l];
      const ink = kit.material({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }, { up: true, vhead: 'attribute vec3 ink;varying vec3 vI;', vert: 'vI=ink;', head: 'varying vec3 vI;', code: `
        float n=.6*vn(vW.xz*2.7)+.4*vn(vW.xz*7.3),e=(1.-abs(vI.x))*vI.y;
        diffuseColor.a*=vI.z*smoothstep(0.,.13,e-.2*max(0.,n-.35))*(1.-.5*smoothstep(.6,.8,fb(mat2(.8,.6,-.6,.8)*vW.xz*1.9+9.)));diffuseColor.rgb*=.82+.32*fb(mat2(.6,.8,-.8,.6)*vW.xz*2.3);` });

      // ---- the figures
      const f = s.side, K = LEGGED[s.kind], beast = (o) => draw({ kind: s.kind, still: 1, go: 0, ph: 0, t: 0, tilt: 0, neck: K.up, head: K.up - 1.35, f, ...o }), bed = s.y + (s.kind === 'stag' ? 9 : 7);
      const who = [];                                      // [strokes further off, strokes, eyes], back to front
      if (s.part === 0) { const b = beast({ young: true, k: K.size * .6, x: s.x + f * 1.4, z: s.y + 6, f: -f, neck: K.up - .55, head: K.up - 1.75 }); who.push([b.far, b.body, b.eyes], [[], person('meet', s.x - f * 8.2, s.y + 6, f, 1.15), []]); }
      if (s.part === 1) { const b = beast({ k: K.size * .98, x: s.x - f * 1.2, z: bed, tilt: .06 }); who.push([b.far, b.body, b.eyes], [[], person('ride', s.x - f * 1.4, bed - (K.high || 4.5) * K.size * TALL - .6, f, 1.2), []]); }
      if (s.part === 2) { const b = beast({ lie: true, k: K.size * 1.05, x: s.x - f * .5, z: s.y + 3.5, neck: .05, head: -.35 }); who.push([b.far, b.body, b.eyes], [[], person('rest', s.x - f * 4.2, s.y + 8.2, f, 1.3), []]); }
      let todo = null; if (s.part === 3) {
        // only as far as the shoulders; the rest is pegged out
        const b = beast({ k: K.size * .98, x: s.x - f * .5, z: bed }), hind = (l) => l[0][0] * f < (s.x + f * .6) * f && l.every((p) => (p[0] - s.x) * f < 2), all = [...b.far, ...b.body]; todo = [];
        const half = (l) => { const m = l.findIndex((p) => (p[0] - s.x) * f > 1.2); return m > 0 && l.length > 5 ? l.slice(m) : hind(l) ? null : l; };
        who.push([b.far.map(half).filter(Boolean), b.body.map(half).filter(Boolean), b.eyes]);
        const seg = (x, z, l) => { let best = 1e9; for (let i = 0; i + 1 < l.length; i++) { const [ax, az, aw] = l[i], [bx, bz, bw] = l[i + 1], t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1), 0, 1); best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) - lerp(aw, bw, t)); } return best; };
        const done = [...who[0][0], ...who[0][1]]; for (const l of all) for (let i = 0; i + 1 < l.length; i++) for (let q = 0; q < 12; q++) for (const e of [-1, 1]) { const [ax, az, aw] = l[i], [bx, bz, bw] = l[i + 1], t = q / 12, m = Math.hypot(bx - ax, bz - az) || 1, w = lerp(aw, bw, t) + .05, x = lerp(ax, bx, t) - (bz - az) / m * w * e, z = lerp(az, bz, t) + (bx - ax) / m * w * e; if (all.some((o) => o !== l && seg(x, z, o) < 0) || done.some((o) => seg(x, z, o) < .3) || todo.some((p) => Math.hypot(p[0] - x, p[1] - z) < .72)) continue; todo.push([x, z]); }
      }
      const sheet = pen(kit, G, group, ink, up);
      for (const [far, body, eyes] of who) { for (const [ls, col] of [[far, FAR], [body, CHALK]]) { for (const l of ls) sheet.stroke(l, EARTH, .9, .34, -.1, -.14); for (const l of ls) sheet.stroke(l, CUT, .8, .16, -.07, -.09); for (const l of ls) sheet.stroke(l, col); } for (const [x, z, r] of eyes) sheet.disc(x, z, r * 1.25, TURF); }
      for (const [x, z] of todo || []) sheet.disc(x, z, .2, CHALK, .9, .8);

      // ---- footprints that leave the field for the next hill: two pairs of feet as long as there are two friends
      if (s.next && TALE[s.part][1]) {
        const a = Math.atan2(s.next[1] - s.y, s.next[0] - s.x), c = Math.cos(a), d = Math.sin(a), paws = TALE[s.part][1] === 2; let left = 1;
        for (let k = 0; k < 17; k++) {
          const t = s.R * .74 + k * 1.75, put = (u, v, l, w) => { const x = s.x + c * (t + u) - d * v, z = s.y + d * (t + u) + c * v; if (Math.hypot(x - s.x, z - s.y) > s.R + 14 || L.lerpAt(L.roadD, x, z) < 3.4 || L.lerpAt(L.riverD, x, z) < 2) return; for (const [col, g] of [[CUT, .1], [CHALK, 0]]) sheet.stroke([[x - c * l, z - d * l, w], [x + c * l, z + d * l, w * .85]], col, .9 * (1 - k / 22), g); };
          left = -left; put(0, left * .5 + (paws ? -1.5 : 0), .34, .2); if (paws) { put(.2, 1.3 + left * .75, .3, .4); put(-.75, 1.3 - left * .75, .26, .36); }
        }
      }
      sheet.done(1);

      // ---- what else people left: white blocks round the field, poles with cloth, a scatter of white stones from the road
      const parts = [], lay = (x, z, r, v) => parts.push([kit.lump(r, x, L.height(x, z) + r * .12, z, v * 99 | 0, .72, r > .5 ? 1 : 0), v < .3 ? '#d8d2bd' : v < .7 ? '#e6e1cf' : '#c9c3ac', .62]);
      for (const [x, z, r, v] of s.ring) lay(x, z, r, v);
      const gate = Math.atan2(s.way[1] - s.y, s.way[0] - s.x), gx = s.x + Math.cos(gate) * edge(s, gate), gz = s.y + Math.sin(gate) * edge(s, gate), far = Math.hypot(s.way[0] - gx, s.way[1] - gz);
      for (let d = 1; d < far; d += 1.7) { const t = d / far, x = lerp(gx, s.way[0], t) + (rnd() - .5) * 2.6, z = lerp(gz, s.way[1], t) + (rnd() - .5) * 2.6; if (L.lerpAt(L.roadD, x, z) > 3.2 && L.lerpAt(L.riverD, x, z) > 2) lay(x, z, .18 + .3 * rnd(), rnd()); }
      const cloth = [], poles = []; for (const o of [-.24, .24, 1.5, 2.5, 3.6, 4.7]) { const a = gate + o, d = edge(s, a) + .6, x = s.x + Math.cos(a) * d, z = s.y + Math.sin(a) * d, h = 3.4 + rnd() * .9, y = L.height(x, z) - .2; poles.push([kit.pole(.07, .13, h, x, y, z, 5), '#7b6248', .7]); for (let k = 0; k < 2; k++) cloth.push([x, y + h - .15 - k * .55, z, 2.6 - k * .7 + rnd() * .5, [[.55, .16, .1], [.6, .4, .12], [.16, .3, .38], [.6, .56, .46]][rnd() * 4 | 0]]); }
      const add = (p, m) => { const q = new T.Mesh(kit.join(p), m); q.castShadow = q.receiveShadow = true; group.add(q); return q; };
      add([...parts, ...poles], kit.material({ vertexColors: true, flatShading: true }, { code: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.25,.08),.8*smoothstep(.5,.75,vn(vW.xz*1.9))*smoothstep(.3,.8,vN2.y));' }));
      // strips of cloth on the poles, each a ribbon that the wind lifts and lets fall
      const P = [], N = [], C = [], I = []; for (const [x, y, z, len, col] of cloth) for (let i = 0; i < 9; i++) for (const e of [0, 1]) { const v = P.length / 3; P.push(x, y, z); N.push(i / 8, e, len); C.push(...col); if (i && e) I.push(v - 3, v - 2, v - 1, v - 1, v - 2, v); }
      const g = new T.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N.map((_, i) => [.3, .8, .5][i % 3])], ['strip', N], ['color', C]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), 3)); g.setIndex(I);
      const flap = new T.Mesh(g, kit.material({ vertexColors: true, side: T.DoubleSide }, { up: true, vhead: 'attribute vec3 strip;uniform float uT;varying float vF;', head: 'varying float vF;', code: 'diffuseColor.rgb*=.8+.5*vF;', vert: `
        float t=strip.x,o=vW.x*1.7+vW.y,gust=.75+.25*sin(uT*.9+vW.x*.2),wv=sin(t*6.-uT*5.+o);vF=wv*t;
        vec3 q=vW+vec3(t*strip.z*.92*gust,-t*t*strip.z*(1.-.75*gust)-strip.y*mix(.42,.2,t)+.2*t*wv,.25*t*cos(t*5.-uT*4.+o)+strip.y*.12);
        mvPosition=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*mvPosition;` })); flap.frustumCulled = false; group.add(flap);

      if (s.part === 3) {
        // whoever is cutting it left the tools here, and the fire is still warm
        const cx = s.x - f * 12.2, cz = s.y + 3.5, y = (x, z) => L.height(x, z), P2 = [];
        for (const [x, z] of todo) if (rnd() < .3) P2.push([kit.pole(.06, .08, .75, x, y(x, z) - .1, z, 5), '#a98a5c', .7]);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - i; j++) P2.push([kit.box(1.5, .42, 1, cx - f * 1.2 + (j - (3 - i) / 2) * 1.55, y(cx, cz - 6) + i * .42 - .05, cz - 6 + rnd() * .2, rnd() * .12), i === 2 || rnd() < .5 ? '#55692f' : '#6b4a2c', .7]);   // cut turf, stacked
        for (let i = 0; i < 16; i++) { const a = rnd() * TAU, e = 1.7 * Math.sqrt(rnd()), x = s.x - f * 3 + Math.cos(a) * e * 1.4, z = s.y + 12.5 + Math.sin(a) * e; P2.push([kit.lump(.3 + .4 * rnd() * (1.9 - e), x, y(x, z) + .1 + .5 * (1.7 - e), z, i + 3, .8), i % 3 ? '#e6e1cf' : '#cfc9b3', .7]); }   // dug out chalk
        const spade = (x, z, lean) => { const g = y(x, z), t = [kit.pole(.07, .07, 3, 0, 0, 0, 6), kit.box(.75, .95, .12, 0, -.75, 0), kit.box(.7, .12, .12, 0, 2.95, 0)]; t.forEach((q, i) => P2.push([q.rotateZ(lean).translate(x, g + .45, z), i === 1 ? '#8d9296' : '#8a6b48', .85])); };
        spade(s.x - f * 1.6, s.y + 1.2, .22 * f); spade(cx + f * 2.4, cz - 4.6, -.3 * f);
        const bx = cx + f * 3.4, bz = cz + 3.2; P2.push([kit.pole(.85, .6, .9, bx, y(bx, bz), bz, 10), '#9a7442', .7]); for (let i = 0; i < 5; i++) P2.push([kit.lump(.34, bx + Math.cos(i * 1.3) * .4, y(bx, bz) + .95, bz + Math.sin(i * 1.3) * .4, i, .8), '#e6e1cf', .8]);
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; P2.push([kit.lump(.3, cx + Math.cos(a) * 1.05, y(cx, cz) + .08, cz + Math.sin(a) * 1.05, i, .8), '#8b8578', .7]); } for (let i = 0; i < 4; i++) P2.push([kit.box(.2, .2, 1.4, cx, y(cx, cz) + .15 + i * .06, cz, i * .8), '#3c2a1c']);
        for (const e of [-1, 1]) P2.push([kit.pole(.05, .06, 1.9, cx + e * 1.25, y(cx, cz), cz, 5), '#6b5036']); P2.push([kit.box(2.7, .09, .09, cx, y(cx, cz) + 1.85, cz), '#6b5036'], [kit.lump(.42, cx, y(cx, cz) + 1.2, cz, 5, .85), '#3b3d42', .8]);
        add(P2, kit.material({ vertexColors: true, flatShading: true }, { see: true }));
        const n = 7, fl = new T.InstancedMesh(new T.IcosahedronGeometry(.2, 0), new T.MeshBasicMaterial({ color: new T.Color(1, .5, .12) }), n), M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), Z = new T.Vector3(), g0 = y(cx, cz) + .3; fl.frustumCulled = false; group.add(fl);
        return (dt, clock) => { for (let i = 0; i < n; i++) { const t = (clock * .9 + i / n) % 1, q = (1 - t) * 1.2; fl.setMatrixAt(i, M.compose(V.set(cx + Math.sin(i * 2.4 + clock) * .22, g0 + t * 1.1, cz + Math.cos(i * 2.4) * .2), Q, Z.set(q, q * 1.5, q))); } fl.instanceMatrix.needsUpdate = true; };
      }
    },
  });
})();
