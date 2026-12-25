// A stretch of country where the ferns are as big as trees. The road runs on through it, under old root-stems that reach
// across; crowns of fronds stand close, with glades between them, and the coiled young ones unroll as the wizard passes.
// Other things live there too: bells that lift and light up, flowers that open and turn to look, toadstools that duck, and
// tall grass that leans out of the way.
(() => {
  const { ease, lerp, clamp, noiseOf } = Terrain, TAU = Math.PI * 2, fbm = (n, x, y, o) => 2 * Terrain.fbm(n, x, y, o) - 1;

  Features.add({
    id: 'fern-country', name: 'The waking wood', blurb: 'A large wood of giant ferns and other plants that notice you.',

    find(L, rnd) {
      const all = [], roads = L.roads.flatMap((r) => r.pts.filter((p, k) => k % 8 === 4));
      for (let k = 0; k < 700; k++) {
        const p = roads[rnd() * roads.length | 0], a = rnd() * TAU, d = 34 * rnd(), x = p[0] + d * Math.cos(a), y = p[1] + d * Math.sin(a), R = lerp(82, 118, rnd());
        if (x < R + 40 || y < R + 40 || x > L.SIZE - R - 40 || y > L.SIZE - R - 40 || L.places.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + 46) || L.sights.some((o) => Math.hypot(o.spot.x - x, o.spot.y - y) < R + o.spot.r + 14)) continue;
        // damp half-wood on land that isn't torn up by cliffs or drowned; the hidden heart needs a dry spot off the road
        let wood = 0, wet = 0, steep = 0; const n = 60; for (let i = 0; i < n; i++) { const e = R * Math.sqrt((i + .5) / n), b = i * 2.39996, u = x + e * Math.cos(b), v = y + e * Math.sin(b), h = L.height(u, v); wood += L.wood(u, v) / n; wet += (L.lerpAt(L.riverD, u, v) < 1) / n; steep += Math.min(1, Math.abs(L.height(u + 3, v) - h) / 3 + Math.abs(L.height(u, v + 3) - h) / 3) / n; }
        if (wet > .2 || steep > .5) continue; all.push({ x, y, r: R, v: wood * 1.1 - 2.2 * wet - 2 * steep + .15 * rnd() + (R - 82) * .006 });
      }
      all.sort((a, b) => b.v - a.v); const out = [];
      for (const s of all) {
        if (out.length === 1) break; if (out.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < 420)) continue;
        s.seed = 1 + (rnd() * 99999 | 0); s.kind = out.length ? (out[0].kind + 1 + (rnd() * 3 | 0)) % 4 : rnd() * 4 | 0; s.wide = true;
        let best = null; for (let i = 0; i < 80; i++) { const e = s.r * .55 * Math.sqrt(rnd()), b = rnd() * TAU, u = s.x + e * Math.cos(b), v = s.y + e * Math.sin(b), away = Math.min(L.lerpAt(L.roadD, u, v), 15), q = away - e * .1 - 1.5 * Features.rough(L, u, v, 8); if (away < 13 || !Features.free(L, u, v, 9, { road: 4, water: 3 })) continue; if (!best || q > best[2]) best = [u, v, q]; }
        if (!best) continue; [s.hx, s.hy] = best; out.push(s);
      }
      return out;
    },

    shape(L, s, tools) {
      const rnd = Terrain.mulberry(s.seed), N = noiseOf(s.seed), h0 = L.height, wood0 = L.wood, road = (x, y) => L.lerpAt(L.roadD, x, y), water = (x, y) => L.lerpAt(L.riverD, x, y);
      /** 1 well inside the country, 0 outside; its edge wanders. */
      const inside = (x, y) => { const d = Math.hypot(x - s.x, y - s.y); if (d > s.r) return 0; let k = ease(s.r, s.r - 16, d + 24 * Math.max(0, fbm(N, x * .02, y * .02, 2) + .15)); for (const p of L.places) k *= ease(p.r + 2, p.r + 14, Math.hypot(p.x - x, p.y - y)); return k; };
      const glade = (x, y) => fbm(N, x * .034 + 7, y * .034, 2);
      const heart = (x, y) => ease(6, 11, Math.hypot(x - s.hx, y - s.hy));
      // the ground swells and dips between the crowns, but not under the road or by the water
      tools.shape(s.x, s.y, s.r, (h, x, y) => { const k = inside(x, y); return k ? h + k * heart(x, y) * ease(3.4, 9, road(x, y)) * ease(2.5, 8, water(x, y)) * (1.5 * fbm(N, x * .075 + 40, y * .075, 2) + .25) : h; });
      tools.clear(s.x, s.y, s.r, (x, y) => inside(x, y) > .35);
      L.bare.pop();                                        // (the trees go, the undergrowth stays)
      L.wood = (x, y) => { const w = wood0(x, y); if (Math.abs(x - s.x) > s.r || Math.abs(y - s.y) > s.r) return w; return lerp(w, clamp(.62 + .5 * fbm(N, x * .05, y * .05 + 9, 2), .3, .95) * (1 - .95 * ease(.12, .24, glade(x, y))), inside(x, y)); };
      (L.hues ||= []).push([s, (x, y) => .75 * inside(x, y), [[84, 124, 40], [40, 112, 62], [44, 122, 102], [158, 118, 44]][s.kind]]);
      const place = (x, y) => L.places.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 3), steep = (x, y) => Math.abs(L.height(x + 1.5, y) - L.height(x - 1.5, y)) + Math.abs(L.height(x, y + 1.5) - L.height(x, y - 1.5));

      // ---- crowns: big ones first, each keeping its distance, thinning out to glades and towards the rim
      s.crowns = [{ x: s.hx, y: s.hy - 3.2, size: 2, trunk: 3, heart: true }];
            for (let k = 0; k < 7000; k++) {
        const e = s.r * Math.sqrt(rnd()), a = rnd() * TAU, x = s.x + e * Math.cos(a), y = s.y + e * Math.sin(a), size = k < 1100 ? lerp(1.15, 1.7, rnd()) : lerp(.55, 1.15, rnd()), i = inside(x, y);
        if (rnd() > i * 1.1 || (size > .75 && i < .6) || road(x, y) < 3.4 + 1.5 * size || water(x, y) < 3 || glade(x, y) > .2 || Math.hypot(x - s.hx, y - s.hy - 5) < 11 + 4 * size || steep(x, y) > 2.2 || place(x, y)) continue;
        if (s.crowns.some((c) => Math.hypot(c.x - x, c.y - y) < 3.5 * (c.size + size))) continue;
        s.crowns.push({ x, y, size, trunk: size > .7 && rnd() < .45 ? lerp(1.4, 3.4, rnd()) * size : .35, asleep: rnd() < .22 });
      }
      for (const c of s.crowns) tools.solid(c.x, c.y, .75 * c.size);

      // ---- old root-stems: long low walls that wander from crown to crown, diving under the turf where one can cross
      s.stems = [];
      for (let k = 0; k < 180 && s.stems.length < 20; k++) {
        const c = s.crowns[rnd() * s.crowns.length | 0]; let { x, y } = c, a = rnd() * TAU; const fat = lerp(.45, .95, rnd()), wave = rnd() * TAU, line = [];
        for (let i = 0; i < 34; i++) { line.push([x, y]); a += .2 * Math.sin(i * .3 + wave) + (rnd() - .5) * .12; x += Math.cos(a) * 1.1; y += Math.sin(a) * 1.1; if (road(x, y) < 5 || water(x, y) < 3 || inside(x, y) < .3 || steep(x, y) > 2 || Math.hypot(x - s.hx, y - s.hy) < 8 || s.crowns.some((q) => q !== c && Math.hypot(q.x - x, q.y - y) < 1.3 * q.size) || s.stems.some((m) => m.pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 4))) break; }
        if (line.length < 13) continue;
        const n = line.length, pts = line.map(([u, v], i) => { const r = fat * Math.min(1, .25 + 1.3 * Math.pow(1 - i / n, .7)), dive = i < 5 ? 0 : ease(.3, 1, Math.sin(i * .36 + wave)); return [u, v, r, dive]; }); s.stems.push({ pts });
        for (const [u, v, r, dive] of pts) if (dive < .3 && r > .3) tools.solid(u, v, r * .75);
      }

      // ---- and a few that reach right over the road
      s.arches = [];
      for (const r of L.roads) for (let i = 6; i < r.pts.length - 6; i += 2) {
        const [x, y] = r.pts[i], [bx, by] = r.pts[i + 3], [ax, ay] = r.pts[i - 3], l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l, ny = (bx - ax) / l; if (inside(x, y) < .55 || s.arches.some((o) => Math.hypot(o.x - x, o.y - y) < 30)) continue;
        const w = 5.2, ends = [-1, 1].map((e) => [x + nx * w * e, y + ny * w * e]); if (ends.some(([u, v]) => road(u, v) < 3.8 || water(u, v) < 2.5 || Math.abs(L.height(u, v) - L.height(x, y)) > 1.6 || s.crowns.some((c) => Math.hypot(c.x - u, c.y - v) < 2.2 * c.size + .8) || place(u, v))) continue;
        s.arches.push({ x, y, ends, fat: lerp(.5, .8, rnd()), up: lerp(5, 6.4, rnd()), lean: (rnd() - .5) * 3 }); for (const [u, v] of ends) tools.solid(u, v, .8); i += 12;
      }
      s.inside = inside;

      // ---- what else grows here, each where it likes to stand: [x, y, size, turn]
      const dry = (x, y, gap) => inside(x, y) > .4 && road(x, y) > gap && water(x, y) > 2.6 && !place(x, y) && steep(x, y) < 1.6, clear = (x, y, g) => s.crowns.every((c) => Math.hypot(c.x - x, c.y - y) > 1.5 * c.size + g), any = () => { const e = s.r * Math.sqrt(rnd()), a = rnd() * TAU; return [s.x + e * Math.cos(a), s.y + e * Math.sin(a)]; };
      const flock = (big, tries, n, wide, gap, room, where, list = []) => { for (let k = 0; k < tries; k++) { const [x, y] = any(); if (!dry(x, y, gap) || !where(x, y)) continue; const m = 1 + rnd() * n | 0; for (let i = 0; i < m; i++) { const e = wide * Math.sqrt(rnd()), a = rnd() * TAU, u = x + e * Math.cos(a), v = y + e * Math.sin(a); if (dry(u, v, gap) && clear(u, v, .5) && list.every((q) => Math.hypot(q[0] - u, q[1] - v) > room)) list.push([u, v, big * lerp(.7, 1.3, rnd()), rnd() * TAU]); } } return list; };
      s.bells = flock(1.35, 210, 6, 5, 3.8, 2.1, (x, y) => glade(x, y) < .25 && (road(x, y) < 12 || rnd() < .45));
      s.faces = flock(1.7, 420, 14, 7, 3.6, 1.7, (x, y) => glade(x, y) > .2);
      s.caps = flock(1, 130, 9, 2.8, 3, 1, (x, y) => glade(x, y) < .3);
      s.grass = flock(1, 900, 9, 4, 3.1, .85, (x, y) => { const g = fbm(N, x * .05 + 80, y * .05, 2); return g > .16; });
    },

    build(kit, L, s, group) {
      const { T } = kit, rnd = Terrain.mulberry(s.seed + 5), H = L.height;
      // the four countries: lime and copper, deep green and plum, blue-green and rose, amber and red. Each drifts towards a second tone
      const [deep, tip, deep2, tip2, fur, glow] = [
        ['.07,.19,.03', '.40,.56,.09', '.03,.17,.07', '.20,.50,.17', '.36,.16,.05', '1.,.72,.25'], ['.03,.15,.05', '.25,.50,.12', '.05,.12,.12', '.22,.40,.34', '.25,.09,.13', '1.,.6,.7'],
        ['.02,.17,.10', '.20,.55,.30', '.05,.18,.03', '.42,.55,.12', '.33,.13,.09', '.55,1.,.8'], ['.26,.15,.02', '.75,.47,.09', '.30,.07,.02', '.72,.24,.07', '.42,.08,.05', '1.,.6,.2']][s.kind], tone = `smoothstep(.36,.64,fb(vW.xz*.03+${(s.seed % 50).toFixed(1)}))`;

      // ---- wood: stems, arches and trunks in one mesh
      const P = [], ix = [], tube = (line, sides) => { const base = P.length / 3, up = [0, 1, 0]; line.forEach(([x, y, z, r], k) => {
        const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)]; let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d = d.map((v) => v / l);
        const ref = Math.abs(d[1]) > .97 ? [1, 0, 0] : up; let n = [d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0]]; l = Math.hypot(...n); n = n.map((v) => v / l); const o = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]];
        for (let q = 0; q < sides; q++) { const w = q / sides * TAU, c = Math.cos(w) * r, h = Math.sin(w) * r; P.push(x + n[0] * c + o[0] * h, y + n[1] * c + o[1] * h, z + n[2] * c + o[2] * h); if (k) { const i = base + k * sides + q, j = base + k * sides + (q + 1) % sides; ix.push(i - sides, j - sides, i, j - sides, j, i); } } }); };
      const fronds = [], frond = (x, y, z, len, dx, dy, old) => { const a = Math.atan2(-dy, dx) + (rnd() - .5) * .3; fronds.push({ x, y, z, len, a, old, o: old ? 1 : 0, v: 0, hold: 0, m: null }); };
      for (const { pts } of s.stems) {
        tube(pts.map(([x, y, r, dive], k) => { const f = r * (1 + .16 * Math.sin(k * 1.7) + .1 * Math.sin(k * .83)); return [x, H(x, y) + f * .4 - dive * (r * 1.6 + .25), y, f]; }), 8);
        for (let k = 2; k < pts.length - 1; k += 2) { const [x, y, r, dive] = pts[k]; if (dive > .4) continue; const b = pts[k + 1], l = Math.hypot(b[0] - x, b[1] - y) || 1, e = rnd() < .5 ? 1 : -1, ux = -(b[1] - y) / l * e, uy = (b[0] - x) / l * e; frond(x + ux * r * .7, H(x, y) + r * .5, y + uy * r * .7, 1.8 + 2.6 * rnd(), ux + (ux < 0 ? -.6 : .6), uy * .7, false);
          if (rnd() < .6) { const a = Math.atan2(uy, ux) + .6, m = 1 + 1.4 * rnd(); tube([0, .4, .75, 1].map((t) => { const X = x - Math.cos(a) * m * t, Y = y - Math.sin(a) * m * t; return [X, H(X, Y) + lerp(r * .5, -.08, Math.min(1, t * 1.2)), Y, lerp(r * .32, .03, t)]; }), 4); } }
      }
      for (const { x, y, ends, fat, up, lean } of s.arches) {
        const [[ax, ay], [bx, by]] = ends, za = H(ax, ay), zb = H(bx, by), l = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / l, ny = (bx - ax) / l, at = (t) => { const c = Math.sin(Math.PI * t), w = lerp(-.08, 1.08, t); return [lerp(ax, bx, w) + nx * lean * c, lerp(za, zb, t) - .5 + up * Math.pow(c, .62), lerp(ay, by, w) + ny * lean * c]; };
        tube(Array.from({ length: 19 }, (_, i) => [...at(i / 18), fat * (1.15 - .5 * Math.sin(Math.PI * i / 18) + .1 * Math.sin(i * 1.9))]), 8);
        tube(Array.from({ length: 23 }, (_, i) => { const p = at(clamp(i / 22, .02, .98)), q = i * .75; return [p[0] + nx * Math.cos(q) * fat * .8, p[1] + Math.sin(q) * fat * .8, p[2] + ny * Math.cos(q) * fat * .8, fat * .22]; }), 5);   // a thinner one winds round it
        for (let i = 0; i < 9; i++) { const t = .12 + i * .095, p = at(t), e = i % 2 ? 1 : -1; frond(p[0], p[1] + fat * .5, p[2], 2 + 1.6 * rnd(), nx * e + (rnd() - .5), ny * e * .7 + (rnd() - .5) * .4, i % 3 === 0); }
      }
      for (const c of s.crowns) {
        const g = H(c.x, c.y), k = c.size, a0 = rnd() * TAU, lx = (rnd() - .5) * c.trunk * .5, ly = (rnd() - .5) * c.trunk * .3, tx = c.x + lx, tz = c.y + ly, top = g + c.trunk; c.x1 = tx; c.y1 = tz;
        tube([[c.x, g - .4, c.y, 1.15 * k], [c.x + lx * .1, g + .25, c.y + ly * .1, .85 * k], [lerp(c.x, tx, .6), g + c.trunk * .6 + .1, lerp(c.y, tz, .6), .6 * k], [tx, top, tz, .66 * k], [tx, top + .45 * k, tz, .4 * k], [tx, top + .6 * k, tz, .04]], 8);
        for (let i = 0; i < 5; i++) { const a = a0 + i / 5 * TAU + rnd() * .5, m = (1.7 + 1.2 * rnd()) * k; tube([0, .45, .8, 1].map((t) => { const X = c.x + Math.cos(a + t * .4) * m * t, Y = c.y + Math.sin(a + t * .4) * m * t; return [X, H(X, Y) + lerp(.6 * k, -.1, Math.min(1, t * 1.15)), Y, lerp(.36 * k, .04, t)]; }), 5); }   // roots
        // the old fronds make a ring, leaning out; the young ones stand coiled in the middle
        const n = c.heart ? 9 : 5 + (rnd() * 3 | 0), len = 8 * k;
        for (let i = 0; i < n; i++) { const a = a0 + (i + .35 * rnd()) / n * TAU, dx = Math.cos(a), dy = Math.sin(a); frond(tx + dx * .4 * k, top + .2 * k, tz + dy * .4 * k, len * lerp(.85, 1.15, rnd()) * (dy > .6 ? .82 : 1), dx, dy, !c.asleep && !c.heart); }
        for (let i = 0, m = c.asleep ? 1 : c.heart ? 4 : 1 + (rnd() * 3 | 0); i < m; i++) { const e = (i + (a0 > 3 ? 1 : 0)) % 2 ? 1 : -1; frond(tx + e * .25 * k, top + .35 * k, tz + (rnd() - .5) * .4, len * lerp(.75, 1.2, rnd()), e, (rnd() - .5) * .7, false); }
      }
      // loose young ones in the undergrowth, thickest by the road, where they are seen
      for (let k = 0; k < 1500; k++) { const e = s.r * Math.sqrt(rnd()), a = rnd() * TAU, x = s.x + e * Math.cos(a), y = s.y + e * Math.sin(a), rd = L.lerpAt(L.roadD, x, y); if (rnd() > s.inside(x, y) * (rd < 8 ? .75 : .22) || rd < 3.3 || L.lerpAt(L.riverD, x, y) < 2.2 || L.places.some((p) => Math.hypot(p.x - x, p.y - y) < p.r) || s.crowns.some((c) => Math.hypot(c.x - x, c.y - y) < 1.6 * c.size)) continue; frond(x, H(x, y) - .1, y, 1.2 + 2.2 * rnd() ** 2, Math.cos(a * 7) < 0 ? -1 : 1, (rnd() - .5) * .8, rnd() < .3); }

      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setIndex(ix); g.computeVertexNormals();
      const stem = new T.Mesh(g, kit.material({}, { see: true, code: `float a=vn(vW.xz*2.6),b=vn(vW.xz*vec2(7.,7.)+vW.y*5.);diffuseColor.rgb=vec3(${fur})*(.35+.85*b)*(.7+.5*a);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.19,.04)*(.6+.8*b),smoothstep(.1,.75,vN2.y+(a-.5)*.9)*.9);
        diffuseColor.rgb+=vec3(${glow})*.4*smoothstep(5.,.5,distance(vW.xz,uP.xz))*smoothstep(.6,.8,b);` })); stem.castShadow = stem.receiveShadow = true; group.add(stem);

      // ---- one frond, laid out straight: position.y is how far along it is
      const flat = (rows, sides, pairs) => {
        const p = [], N = [], q = [], at = [], tri = (...v) => { for (const [a, b, c] of v) { p.push(...a); N.push(...b); q.push(...c); } };
        for (let i = 0; i <= rows; i++) { const m = Math.round(rows * .2); at.push(i < m ? .27 * i / m : 1 - .73 * (1.12 * Math.exp(-2.23 * (i - m) / (rows - m)) - .12)); }   // (rows crowd towards the tip, where it coils tightest)
        const ring = (i, k) => { const a = (k + .5) / sides * TAU, r = lerp(.03, .008, at[i]), c = Math.cos(a), d = Math.sin(a); return [[c * r, at[i], d * r], [c, 0, d], [0, 0, 0, at[i]]]; };
        for (let i = 0; i < rows; i++) for (let k = 0; k < sides; k++) { const a = ring(i, k), b = ring(i, k + 1), c = ring(i + 1, k), d = ring(i + 1, k + 1); tri(a, c, b, b, c, d); }
        for (let i = 0; i < pairs; i++) for (const e of [-1, 1]) {   // leaflets: longest a third of the way up, swept forward, tips hanging
          const t = i / (pairs - 1), y = lerp(.2, .97, t), l = .30 * Math.pow(Math.sin(Math.PI * lerp(.2, .97, Math.pow(t, .75))), .8) + .012, w = .77 / pairs * .8, u = [0, 0, -1], v = (f, c, dn) => [[e * l * f, y + f * l * .28 + c * w, dn * l], u, [f, c, 1, y]];
          tri(v(0, 0, 0), v(.38, 1, .03), v(.38, -1, .03), v(.38, -1, .03), v(.38, 1, .03), v(1, 0, .22));
        }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('leaf', new T.BufferAttribute(new Float32Array(q), 4)); return g;
      };
      // Only a frond on its way open or shut is bent by the shader, which adds the bend up step by step. The rest are bent once,
      // here, with the same sum; `lean` is how far each point gives in the wind.
      const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
      const bake = (geo, open) => { const p = geo.attributes.position, n = geo.attributes.normal, q = geo.attributes.leaf, u = lerp(.27, .955, open), R = 1 - u, K = 13.6 * Math.pow(R / .73, .35) / 2.234, lean = new Float32Array(p.count * 3), ang = (s) => lerp(.12, 1.95, open) * Math.pow(s, 1.1) + K * Math.log(1.12 / (1.12 - clamp((s - u) / R, 0, 1)));
        for (let i = 0; i < p.count; i++) { const y = p.getY(i), d = y / 32; let cx = 0, cy = 0, lx = 0, ly = 0; for (let k = 0; k < 32; k++) { const s = (k + .5) * d, a = ang(s); cx += d * Math.sin(a); cy += d * Math.cos(a); lx += d * Math.cos(a) * s; ly -= d * Math.sin(a) * s; }
          const a = ang(y), g = q.getZ(i) > .5 ? smooth(-.03, .26, u - q.getW(i)) : 1, tx = Math.sin(a), ty = Math.cos(a), up = p.getZ(i) * g, nz = n.getZ(i), x = p.getX(i) * g, nx = n.getX(i); p.setXYZ(i, cx + ty * up, cy - tx * up, x); n.setXYZ(i, ty * nz, -tx * nz, nx); lean[i * 3] = lx * (1 + open); lean[i * 3 + 1] = ly * (1 + open); lean[i * 3 + 2] = u; }
        geo.setAttribute('lean', new T.BufferAttribute(lean, 3)); return geo; };
      const wind = 'float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z,sway=.035*sin(uT*1.2+ph)+.02*sin(uT*2.3+ph*2.);', vary = 'uniform float uT;attribute vec4 leaf;varying vec4 vQ;varying vec2 vF;varying float vT;';
      const COIL = `${vary}attribute float open;
        void coil(inout vec3 p,inout vec3 n){float u=mix(.27,.955,open),R=1.-u,N=(13.6*pow(R/.73,.35))/2.234,a=0.;vec2 c=vec2(0.);${wind}float d=p.y/32.;
          for(int i=0;i<=32;i++){float s=i<32?(float(i)+.5)*d:p.y,x=clamp((s-u)/R,0.,1.);a=mix(.12,1.95,open)*pow(s,1.1)+sway*s*(1.+open)+N*log(1.12/(1.12-x));if(i<32)c+=d*vec2(sin(a),cos(a));}
          float g=leaf.z>.5?smoothstep(-.03,.26,u-leaf.w):1.;vec2 t=vec2(sin(a),cos(a)),m=vec2(t.y,-t.x);
          float up=p.z*g;p=vec3(c+m*up,p.x*g);n=vec3(m*n.z,n.x);vT=.86+.3*fract(ph*.37);vQ=leaf;vF=vec2(leaf.w-u,open);}`;
      const SET = `${vary}attribute vec3 lean;void coil(inout vec3 p,inout vec3 n){${wind}p.xy+=lean.xy*sway;vT=.86+.3*fract(ph*.37);vQ=leaf;vF=vec2(leaf.w-lean.z,step(.6,lean.z));}`;
      const paint = `
        vec3 dp=mix(vec3(${deep}),vec3(${deep2}),${tone}),tp=mix(vec3(${tip}),vec3(${tip2}),${tone});
        if(vQ.z>.5){float hw=vQ.x<.38?vQ.x/.38:(1.-vQ.x)/.62,z=abs(fract(vQ.x*9.)-.5)*2.;if(abs(vQ.y)>hw*(.5+.5*z))discard;
          diffuseColor.rgb=mix(dp,tp,clamp(-.1+.6*vQ.x+.55*vQ.w*vQ.w+.5*(vn(vW.xz*.7)-.5),0.,1.))*(.72+.35*z+.22*sin(vQ.w*170.))*vT;}
        else{float rib=abs(fract(vQ.w*46.)-.5)*2.;diffuseColor.rgb=mix(mix(vec3(${fur}),mix(tp,dp,.55),smoothstep(.05,.4,vQ.w)),vec3(${fur})*(.55+1.*rib)+tp*.35*rib,smoothstep(-.2,.0,vF.x));}
        diffuseColor.rgb+=vec3(${glow})*.9*exp(-abs(vF.x)*16.)*smoothstep(.03,.2,vF.y)*smoothstep(1.,.8,vF.y);`;
      const look = (how, head = 'varying vec4 vQ;varying vec2 vF;varying float vT;', code = paint) => { const m = kit.material({ side: T.DoubleSide }, { see: true, up: true, vhead: how, head, code }), own = m.onBeforeCompile;
        m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal,bentP=position;coil(bentP,objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed=bentP;'); own(sh); }; return m; };
      // the shadow has to bend as well; any material will do for it, only its depth is kept
      const shade = (how, key) => { const m = new T.MeshBasicMaterial({ side: T.DoubleSide }); m.customProgramCacheKey = () => key; m.onBeforeCompile = (sh) => { sh.uniforms.uT = kit.uniforms.uT; sh.vertexShader = how + '\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 bentN=vec3(0.),transformed=position;coil(transformed,bentN);'); }; return m; };
      const live = look(COIL), set = look(SET), liveS = shade(COIL, 'fern-country-live'), setS = shade(SET, 'fern-country-set'), sets = {};
      const make = (key, geo, mat, sh, room) => { const im = new T.InstancedMesh(geo, mat, room); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.customDepthMaterial = sh; group.add(im); sets[key] = im; return im; };
      const all = fronds.length, big = [26, 3, 24], small = [15, 3, 11];
      for (const [k, d] of [['big', big], ['small', small]]) { make(k + 'Shut', bake(flat(...d), 0), set, setS, all); make(k + 'Open', bake(flat(...d), 1), set, setS, all); const q = make(k + 'Live', flat(...d), live, liveS, 160), o = new q.instanceMatrix.constructor(new Float32Array(160), 1); q.geometry.setAttribute('open', o); }
      make('farShut', bake(flat(14, 3, 8), 0), set, setS, all); make('farOpen', bake(flat(9, 3, 12), 1), set, setS, all);
      const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), z = new T.Vector3();
      for (const f of fronds) { f.m = new Float32Array(16); m4.compose(v.set(f.x, f.y, f.z), q.setFromEuler(e.set(0, f.a, 0)), z.set(f.len, f.len, f.len)).toArray(f.m); f.size = f.len > 4.4 ? 'big' : 'small'; }

      // ---- the other plants. Each has one number, k: 0 asleep, 1 awake because a wizard is near
      function company() {
        const [bell, face, cap] = [[['#ffb84a', '#ffe9a8'], ['#e85f8a', '#ffd35a'], ['#c8452f', '#f2e6cf']], [['#8f7bff', '#d9d0ff'], ['#f2efe2', '#e8a33a'], ['#7a4a9a', '#efe3f4']], [['#4fe0c8', '#d6fff2'], ['#f0a03c', '#7a3a1c'], ['#3f7fae', '#e6f0f0']], [['#ff7a5a', '#ffe0c0'], ['#6a86e8', '#ffe08a'], ['#d8a02c', '#fff2d0']]][s.kind].map((p) => p.map((c) => { const q = new T.Color(c); return [q.r, q.g, q.b].map((v) => v.toFixed(3)).join(); }));
        const G = (P, N, Q) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('part', new T.BufferAttribute(new Float32Array(Q), 3)); return g; }, kinds = [];
        const HEAD = 'uniform float uT;attribute vec3 part;attribute float wake;varying vec3 vP;varying float vK;', add = (list, geo, how, code, key, wide, move, cast = true) => {
          const im = new T.InstancedMesh(geo, look(HEAD + how, 'varying vec3 vP;varying float vK;', code), list.length || 1), w = new im.instanceMatrix.constructor(new Float32Array(list.length || 1), 1); geo.setAttribute('wake', w); im.count = 0; im.frustumCulled = false; im.castShadow = cast; im.receiveShadow = true; im.customDepthMaterial = shade(HEAD + how, 'waking-wood-' + key); group.add(im);
          kinds.push({ im, w, wide, move, all: list.map(([x, y, size, a]) => ({ x, y, z: H(x, y), size, a, a0: a, k: 0, v: 0, ph: (x * 7.3 + y * 3.1) % TAU })), here: [] }); };
        /** A surface turned round the y axis: rows of [radius, height, what part it is, how far along], n sides. */
        const lathe = (out, rows, n, wob = 0) => { const [P, N, Q] = out, at = (i, k) => { const [r, y, p, t] = rows[i], a = k / n * TAU, m = r * (1 + wob * t * Math.cos(k * Math.PI)); return [[Math.cos(a) * m, y, Math.sin(a) * m], [Math.cos(a), .25, Math.sin(a)], [p, t, k / n]]; };
          for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < n; k++) { const a = at(i, k), b = at(i, k + 1), c = at(i + 1, k), d = at(i + 1, k + 1); for (const v of [a, c, b, b, c, d]) { P.push(...v[0]); N.push(...v[1]); Q.push(...v[2]); } } return out; };

        // bells: a stalk that hangs its head, and lifts it, opens and shines
        const B = lathe([[], [], []], [0, .2, .4, .6, .8, 1].map((t) => [lerp(.1, .035, t), t, 0, t]), 5); lathe(B, [[.03, 0, 1, 0], [.3, .1, 1, .2], [.46, .4, 1, .55], [.5, .75, 1, .8], [.72, 1.1, 1, 1]], 10, .12); lathe(B, [[.02, .2, 2, 0], [.16, .55, 2, .5], [.02, .8, 2, 1]], 6);
        add(s.bells, G(...B), `void coil(inout vec3 p,inout vec3 n){float ph=instanceMatrix[3].x*.9+instanceMatrix[3].z,k=wake,a=0.;vec2 c=vec2(0.);float sw=.07*sin(uT*1.1+ph)+.04*sin(uT*2.3+ph),s=part.x<.5?part.y:1.;
          for(int i=0;i<10;i++){float t=(float(i)+.5)*.1*s;a=.25*t+mix(2.75,.3,k)*pow(t,2.4)+sw*t;c+=vec2(sin(a),cos(a))*s*.46;}
          a=.25*s+mix(2.75,.3,k)*pow(s,2.4)+sw*s;vec2 t=vec2(sin(a),cos(a)),m=vec2(t.y,-t.x);float o=part.x<.5?1.:mix(.62,.95,k)*(part.x<1.5?1.+.55*k*part.y*part.y:1.),al=part.x<.5?0.:p.y*mix(1.05,.85,k);
          p=vec3(c+t*al+m*p.x*o,p.z*o);n=normalize(vec3(m*n.x+t*n.y,n.z));vP=part;vK=k;}`, `vec3 hue=mix(vec3(${bell[0]}),vec3(${bell[1]}),vP.x>1.5?1.:.25*vP.y);
          if(vP.x<.5)diffuseColor.rgb=mix(vec3(.09,.17,.05),hue*.4,vP.y*vP.y*.6);else{float rib=abs(fract(vP.z*5.)-.5)*2.;diffuseColor.rgb=hue*(.32+.2*rib)*(1.+vK*(vP.x>1.5?4.5:1.6+1.4*(1.-vP.y)));}`, 'bell', 7.5);
        // flowers: a bud that opens and turns its face to whoever is there
        const F = [[], [], []], leaf = (p, q) => { F[0].push(...p); F[1].push(0, 1, 0); F[2].push(...q); };
        lathe(F, [[.07, 0, 0, 0], [.05, 1, 0, 1]], 4); for (let i = 0; i < 3; i++) { const a = i * 2.1, c = Math.cos(a), d = Math.sin(a); for (const [u, v, h] of [[0, 0, .15], [.45, .16, .42], [.45, -.16, .42], [.45, -.16, .42], [.45, .16, .42], [.95, 0, .3]]) leaf([c * u - d * v, h, d * u + c * v], [0, h * .5, 0]); }
        for (const [n, l, w, o] of [[9, 1, .24, 0], [9, .72, .2, .35]]) for (let i = 0; i < n; i++) { const a = (i + o) / n * TAU; for (const [u, v] of [[.12, 0], [.62, w], [.62, -w], [.62, -w], [.62, w], [1, 0]]) { const U = u * l; leaf([Math.cos(a) * U - Math.sin(a) * v * l, o * .2, Math.sin(a) * U + Math.cos(a) * v * l], [1, U, o]); } }
        lathe(F, [[.26, .02, 2, 0], [.24, .12, 2, .5], [.02, .2, 2, 1]], 8);
        add(s.faces, G(...F), `void coil(inout vec3 p,inout vec3 n){float ph=instanceMatrix[3].x*.9+instanceMatrix[3].z,k=wake,sw=.06*sin(uT*1.3+ph),h=mix(1.35,2.,k);vP=part;vK=k;
          if(part.x<.5){float t=p.y;p=vec3(p.x+(.22*t*t*k+sw*t*t),t*h,p.z);}
          else{float r=length(p.xz)+1e-4,f=part.x>1.5?0.:mix(1.42,.12+part.z*.7,k);vec2 d=p.xz/r;p.xz=d*r*cos(f)*(part.x>1.5?mix(.4,1.,k):1.);p.y+=r*sin(f);
            float t=mix(.1,1.02,k)+sw;p=vec3(p.x*cos(t)+p.y*sin(t),-p.x*sin(t)+p.y*cos(t),p.z);p+=vec3(.22*k+sw,h,0.);n=vec3(sin(t),cos(t),0.);}}`, `if(vP.x<.5)diffuseColor.rgb=mix(vec3(.07,.14,.04),vec3(.17,.27,.07),vP.y);
          else if(vP.x<1.5)diffuseColor.rgb=mix(mix(vec3(.16,.24,.07),vec3(${face[0]}),.35+.65*vK),vec3(${face[1]}),.5*smoothstep(.45,.1,vP.y))*(.62+.4*vP.y)*(1.-.22*vP.z);else diffuseColor.rgb=vec3(${face[1]})*(.7+.4*vP.y);`, 'face', 9, (o, d, dt, who) => { const want = o.k > .15 ? Math.atan2(-(who.y - o.y), who.x - o.x) : o.a0, q = Math.atan2(Math.sin(want - o.a), Math.cos(want - o.a)); o.a += q * (1 - Math.exp(-dt * 4)); });
        // toadstools: they duck when one comes close, and peep out again after
        const C = lathe([[], [], []], [[.2, -.5, 0, 0], [.15, .5, 0, .6], [.13, .95, 0, 1]], 7); lathe(C, [[.13, .8, 1, 0], [.62, .74, 1, .1], [.66, .86, 1, .25], [.5, 1.14, 1, .6], [.25, 1.3, 1, .85], [.01, 1.36, 1, 1]], 11);
        add(s.caps, G(...C), `void coil(inout vec3 p,inout vec3 n){float ph=instanceMatrix[3].x*.9+instanceMatrix[3].z;p.x+=.04*p.y*sin(uT*.9+ph);p.y-=wake*1.02;p.xz*=1.+.12*wake;n=normalize(vec3(n.x,part.x>.5?.35+part.y:.1,n.z));vP=part;vK=wake;}`, `if(vP.x<.5)diffuseColor.rgb=vec3(${cap[1]})*(.55+.3*vP.y);else{float sp=smoothstep(.2,.13,length(vec2(fract(vP.z*6.+step(.5,vP.y)*.5)-.5,(fract(vP.y*2.4)-.5)*1.1)));diffuseColor.rgb=mix(vec3(${cap[0]})*(.6+.4*vP.y),vec3(${cap[1]}),sp*step(.2,vP.y));if(vP.y<.12)diffuseColor.rgb=vec3(${cap[1]})*.5;}`, 'cap', 4.2);
        // tall grass: leans out of the way, all in the shader
        const S = [[], [], []]; for (let i = 0; i < 9; i++) { const a = i * 2.4, e = .16 * Math.sqrt(i), x = Math.cos(a) * e * 1.6, y = Math.sin(a) * e * 1.6, c = Math.cos(a + 1) * .06, d = Math.sin(a + 1) * .06, h = 1.5 + .7 * ((i * 7) % 5) / 5, lx = Math.cos(a) * .35, ly = Math.sin(a) * .35; for (let n = 0; n < 3; n++) for (const [q, g] of [[n, -1], [n, 1], [n + 1, -1], [n + 1, -1], [n, 1], [n + 1, 1]]) { const t = q / 3, w = 1 - t; S[0].push(x + c * g * w + lx * t * t, h * t, y + d * g * w + ly * t * t); S[1].push(0, 1, 0); S[2].push(0, t, i / 9); } }
        add(s.grass, G(...S), `uniform vec3 uP;void coil(inout vec3 p,inout vec3 n){float ph=instanceMatrix[3].x*.4+instanceMatrix[3].z*.3,t=part.y;vec2 w=instanceMatrix[3].xz-uP.xz;float d=length(w)+1e-3,b=smoothstep(5.2,1.4,d);w/=d;
          float c=instanceMatrix[0].x/length(instanceMatrix[0].xyz),q=-instanceMatrix[0].z/length(instanceMatrix[0].xyz);vec2 l=vec2(c*w.x-q*w.y,q*w.x+c*w.y);p.xz+=l*b*t*t*1.7+vec2(.16*sin(uT*1.4+ph),.1*sin(uT*1.1+ph*1.7))*t*t;p.y*=1.-.62*b*t;vP=part;vK=b;}`, `diffuseColor.rgb=mix(mix(vec3(.05,.12,.04),vec3(${tip}),vP.y)*(.75+.4*vP.z),vec3(${glow}),.55*smoothstep(.65,1.,vP.y)*(.25+.75*vK));`, 'grass', 0, null, false);

        let last = null;
        return (dt, clock, who, view) => {
          const moved = !last || Math.hypot(last[0] - who.x, last[1] - who.y) > 4 || Math.abs(last[2] - view) > 8, end = view * 1.2 + 14; if (moved) last = [who.x, who.y, view];
          for (const K of kinds) {
            if (moved) { K.here = K.all.filter((o) => Math.hypot(o.x - who.x, o.y - who.y) < end); K.im.count = K.here.length; K.im.visible = K.here.length > 0; }
            K.here.forEach((o, i) => {
              if (K.wide) { const d = Math.hypot(o.x - who.x, o.y - who.y), want = d < K.wide + 1.5 * Math.sin(o.ph) * (K.wide > 5 ? 1 : .3) ? 1 : 0, duck = K.wide < 5; o.v += ((want - o.k) * (want ? (duck ? 60 : 9) : duck ? 5 : 1.6) - o.v * (want ? (duck ? 12 : 4) : 3)) * Math.min(dt, .05); o.k = clamp(o.k + o.v * Math.min(dt, .05), 0, 1.08); if (o.k === 0) o.v = Math.max(0, o.v); K.w.array[i] = o.k; if (K.move) K.move(o, d, dt, who); }
              if (moved || K.move) { m4.compose(v.set(o.x, o.z - .05, o.y), q.setFromEuler(e.set(0, o.a, 0)), z.set(o.size, o.size, o.size)); m4.toArray(K.im.instanceMatrix.array, i * 16); }
            });
            if (moved || K.move) K.im.instanceMatrix.needsUpdate = true; if (K.wide) K.w.needsUpdate = true;
          }
        };
      }

      // ---- spores: always a few adrift round the wizard, and a puff from each great frond as it opens
      const M = 70, motes = new T.InstancedMesh(new T.IcosahedronGeometry(.075, 0), new T.MeshBasicMaterial({ color: new T.Color(...glow.split(',').map(Number)) }), M), free = Array.from({ length: M }, () => ({ t: 99, s: 0 })); motes.frustumCulled = false; group.add(motes); let next = 0, drift = 0;
      const mote = (x, y, z, size) => Object.assign(free[next++ % M], { t: -Math.random() * .8, x, y, z, w: Math.random() * TAU, s: size });

      const others = company();
      let near = [], old = null;
      return (dt, clock, who) => {
        const view = who.view || 30, reach = Math.min(who.dist > s.r + 30 ? 0 : 32, 32), put = (key, f) => { const im = sets[key]; if (im.count >= im.instanceMatrix.count) return -1; im.instanceMatrix.array.set(f.m, im.count * 16); return im.count++; };
        // who is near is worked out again every few steps; the far ones stay as they are drawn until then
        if (!old || Math.hypot(old[0] - who.x, old[1] - who.y) > 4 || Math.abs(old[2] - view) > 8) {
          old = [who.x, who.y, view]; near = []; sets.farShut.count = sets.farOpen.count = 0; const end = view * 1.3 + 22;
          for (const f of fronds) { const d = Math.hypot(f.x - who.x, f.z - who.y); if (d < reach) near.push(f); else { f.o = f.old ? 1 : 0; f.v = f.hold = 0; if (d < end) put(f.o ? 'farOpen' : 'farShut', f); } }
          sets.farShut.instanceMatrix.needsUpdate = sets.farOpen.instanceMatrix.needsUpdate = true;
        }
        others(dt, clock, who, view);
        for (const k of ['big', 'small']) for (const w of ['Shut', 'Open', 'Live']) sets[k + w].count = 0;
        for (const f of near) {
          if (!f.old) {
            const d = Math.hypot(f.x - who.x, f.z - who.y); if (d < 4.2 + f.len * .5) f.hold = 5; else f.hold -= dt;
            // a soft spring: quick to unroll with a small overshoot, slow to wind up again
            const want = f.hold > 0 ? 1 : 0, was = f.o, k = want ? 5 : .5; f.v += ((want - f.o) * k - f.v * (want ? 3.2 : 2)) * Math.min(dt, .05); f.o = clamp(f.o + f.v * Math.min(dt, .05), 0, 1.03); if (f.o === 0) f.v = 0; if (want && Math.abs(f.o - 1) < .004 && Math.abs(f.v) < .01) { f.o = 1; f.v = 0; } if (!want && f.o < .006) { f.o = 0; f.v = 0; }
            if (want && was < .45 && f.o >= .45 && f.len > 3) for (let i = f.len > 6 ? 3 : 1; i--;) mote(f.x + Math.cos(f.a) * f.len * .3 * Math.random(), f.y + f.len * (.35 + .25 * Math.random()), f.z - Math.sin(f.a) * f.len * .3 * Math.random(), .8 + .8 * Math.random());
          }
          if (f.o === 0) put(f.size + 'Shut', f); else if (f.o === 1) put(f.size + 'Open', f); else { const i = put(f.size + 'Live', f); if (i >= 0) sets[f.size + 'Live'].geometry.attributes.open.array[i] = f.o; }
        }
        for (const k of ['big', 'small']) { for (const w of ['Shut', 'Open', 'Live']) sets[k + w].instanceMatrix.needsUpdate = true; sets[k + 'Live'].geometry.attributes.open.needsUpdate = true; }
        for (const k in sets) sets[k].visible = sets[k].count > 0;
        if ((drift -= dt) < 0 && s.inside(who.x, who.y) > .2) { drift = .3; const a = Math.random() * TAU, d = 3 + 11 * Math.random(); mote(who.x + Math.cos(a) * d, who.height + .6 + 2 * Math.random(), who.y + Math.sin(a) * d, .5 + .5 * Math.random()); }
        free.forEach((p, i) => { p.t += dt; const a = p.t > 0 && p.t < 7 ? p.s * Math.min(1, p.t * 2) * Math.min(1, (7 - p.t) / 2) : 0; motes.setMatrixAt(i, m4.compose(v.set((p.x || 0) + Math.sin(p.t * 1.3 + p.w) * .5 + p.t * .25, (p.y || 0) + p.t * .3, (p.z || 0) + Math.cos(p.t + p.w) * .5), q.set(0, 0, 0, 1), z.set(a, a, a))); }); motes.instanceMatrix.needsUpdate = true;
      };
    },
  });
})();
