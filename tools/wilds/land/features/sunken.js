// The lake that steps aside. A village lies on its floor, round the old well that once held the water off it. The well has
// failed, but a wizard brings enough magic along to wake its habit: the water draws back from him, a round room with walls
// of lake that goes where he goes and closes behind him. If he stays by the well, it wakes, and the whole lake steps back.
// Fish swim on in the walls, and leap across; balls of water stay hanging, fish and all.
Features.add({
  id: 'sunken', name: 'The parting lake', blurb: 'Walk into the water here, and then stay a while at the bottom.',

  /** One spot per lake: a deep place (the heart) with an easy shore near it, best if one walks in northward, facing the tall wall. */
  find(L, rnd) {
    const D = (x, y) => L.lerpAt(L.lakeD, x, y), out = [];
    const mouths = L.streams.flatMap((s) => s.pts.filter(([x, y], k) => k % 3 === 0 && D(x, y) > -6 && D(x, y) < 14));
    const wet = []; for (let j = 0; j < L.M; j += 3) for (let i = 0; i < L.M; i += 3) if (L.lakeD[j * L.M + i] < -20 && L.lakeD[j * L.M + i] > -34) wet.push([i * L.F, j * L.F, L.lakeZ[j * L.M + i]]);
    for (const lake of L.lakes) {
      const here = wet.filter((w) => Math.abs(w[2] - lake.z) < .01); let best = null;
      for (let k = 0; k < 60 && here.length; k++) {
        const [hx, hy] = here[Math.floor(rnd() * here.length)], turn = rnd() * 6.283;
        for (let a = 0; a < 12; a++) {
          const ux = Math.cos(turn + a * .5236), uy = Math.sin(turn + a * .5236); let d = 16; while (d < 33 && D(hx + ux * d, hy + uy * d) < 0) d += 1.5;
          if (d >= 33) continue; const climb = [4, 8, 13].map((e) => L.height(hx + ux * (d + e), hy + uy * (d + e)) - lake.z);
          const x = hx + ux * 6, y = hy + uy * 6, r = d + 7, road = L.lerpAt(L.roadD, hx + ux * (d + 6), hy + uy * (d + 6));
          if (Math.max(...climb) > 5 || x < r + 40 || y < r + 40 || x > L.SIZE - r - 40 || y > L.SIZE - r - 40) continue;
          const v = uy * 9 - Math.max(...climb) * 1.2 - d * .12 - Math.min(road, 99) * .05; if (best && v <= best.v) continue;
          const w = v - 6 * mouths.filter((m) => Math.hypot(m[0] - x, m[1] - y) < r).length;
          // one must be able to walk in: dry ground behind the shore, and no step too high
          let z = L.height(hx + ux * d, hy + uy * d), open = !best || w > best.v; for (let e = .5; open && e < 14; e += .5) { const X = hx + ux * (d + e), Y = hy + uy * (d + e), g = L.height(X, Y); open = Math.abs(g - z) < .4 && (e < 3 || L.lerpAt(L.riverD, X, Y) > 1); z = g; }
          if (open && !L.roads.some((q) => q.pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < r - 3))) best = { v: w, x, y, r, z: lake.z, hx, hy, ux, uy, d };
        }
      }
      if (best) out.push({ ...best, deep: 4 + rnd() * .9, kind: rnd(), seed: Math.floor(rnd() * 1e6) });
    }
    return out.sort((a, b) => b.v + b.r * .25 - a.v - a.r * .25).slice(0, 1);
  },

  /** How far from the lake's edge, with the corners of the map's grid rounded off so that the beach runs in a curve. */
  edge(L, x, y) { let v = 0; for (let a = 0; a < 8; a++) { const r = a % 2 ? 4.5 : 2.4; v += L.lerpAt(L.lakeD, x + r * Math.cos(a * .7854), y + r * Math.sin(a * .7854)); } return v / 8; },

  shape(L, s, tools) {
    const { ease, lerp } = Terrain, n = Terrain.noiseOf(s.seed);
    // the lake's floor goes down as a beach one can walk, not as a bank
    tools.shape(s.x, s.y, s.r, (h, x, y, d) => {
      if (L.lerpAt(L.lakeD, x, y) > 8) return h; const e = 1.6 - this.edge(L, x, y); if (e <= 0) return h;
      const floor = s.z + .5 - s.deep * 1.1 * (1 - Math.exp(-e / 9)) + .7 * (n(x / 7, y / 7) - .5) * ease(3, 10, e);
      return lerp(h, floor, ease(s.r, s.r - 5, d) * ease(0, 1.4, e));
    });
    // the walk stops a wizard at wide water; here it is told the water is narrow
    const from = (v) => Math.floor((v - s.r) / L.F), to = (v) => Math.ceil((v + s.r) / L.F);
    for (let j = from(s.y); j <= to(s.y); j++) for (let i = from(s.x); i <= to(s.x); i++) { const c = j * L.M + i; if (L.lakeD[c] < 12 && Math.hypot(i * L.F - s.x, j * L.F - s.y) < s.r - 4) L.riverW[c] = Math.min(L.riverW[c], 1.5); }
    tools.clear(s.x + s.ux * s.d, s.y + s.uy * s.d, 7);
    s.things = this.furnish(L, s); for (const t of s.things) if (t.solid) tools.solid(t.x, t.y, t.solid); for (const w of s.walls) if (w.h > .7) { const n = Math.ceil(w.len / .8); for (let k = 0; k <= n; k++) tools.solid(w.x + w.dx * (k / n - .5) * w.len, w.y + w.dy * (k / n - .5) * w.len, .32); }
  },

  /** What lies on the floor: the well at the heart, houses in a ring about it with their doors to it, drowned trees, a few stones. */
  furnish(L, s) {
    const rnd = Terrain.mulberry(s.seed), out = [], far = (x, y, g) => out.every((o) => Math.hypot(o.x - x, o.y - y) > g + (o.solid || 0));
    let woods = 0; for (let a = 0; a < 12; a++) woods += L.wood(s.x + 60 * Math.cos(a * .52), s.y + 60 * Math.sin(a * .52)) / 12;
    out.push({ kind: 'well', x: s.hx, y: s.hy, size: 2.2, solid: 1.9 });
    const off = (x, y) => { const px = x - s.hx, py = y - s.hy; return Math.abs(px * s.uy - py * s.ux); };   // (how far from the way in)
    // ---- houses, some whole to the eaves, some only a corner. s.walls holds each stretch of wall: middle, direction, length, height
    s.houses = []; s.walls = []; const turn = rnd() * 6.283;
    for (let k = 0; k < 500 && s.houses.length < 8; k++) {
      const a = turn + k * 2.39996, d = 8.6 + rnd() * (s.r - 11), x = s.hx + d * Math.cos(a), y = s.hy + d * Math.sin(a), w = 4.6 + rnd() * 1.6, l = 4 + rnd() * 1; if (Math.hypot(x - s.x, y - s.y) > s.r - 6 || L.lerpAt(L.lakeD, x, y) > (s.houses.length ? -5 : -9) || off(x, y) < 4.6 || !s.houses.every((h) => Math.hypot(h.x - x, h.y - y) > 7.6)) continue;
      const f = Math.atan2(s.hx - x, s.hy - y) + (rnd() - .5) * .5, c = Math.cos(f), q = Math.sin(f), left = rnd(), h = { x, y, w, l, f, roof: left > .45, g: L.height(x, y) }; s.houses.push(h);   // (its door is on the side that local +z points to)
      const at = (u, v) => [x + u * c + v * q, y - u * q + v * c], wall = (u0, v0, u1, v1, hh) => { const p = at(u0, v0), e = at(u1, v1), len = Math.hypot(e[0] - p[0], e[1] - p[1]); s.walls.push({ x: (p[0] + e[0]) / 2, y: (p[1] + e[1]) / 2, dx: (e[0] - p[0]) / len, dy: (e[1] - p[1]) / len, len, h: hh, g: h.g }); }, W = w / 2, Z = l / 2, full = 2.5, bit = () => (h.roof ? full : .5 + rnd() * 1.9);
      wall(-W, -Z, 0, -Z, bit()); wall(0, -Z, W, -Z, bit()); wall(-W, -Z, -W, 0, bit()); wall(-W, 0, -W, Z, bit()); wall(W, -Z, W, 0, bit()); wall(W, 0, W, Z, bit()); wall(-W, Z, -.75, Z, h.roof ? full : 1.2); wall(.75, Z, W, Z, h.roof ? full : .8);
      out.push({ kind: 'house', x, y, size: 3 });
    }
    const tilt = (rnd() - .5) * .7;
    for (let k = 0, n = 0; k < 200 && n < 6; k++) {
      const a = rnd() * 6.283, d = (s.r - 9) * Math.sqrt(rnd()), x = s.x + d * Math.cos(a), y = s.y + d * Math.sin(a);
      if (L.lerpAt(L.lakeD, x, y) > -7 || off(x, y) < 3.5 || !far(x, y, 4.5) || s.houses.some((h) => Math.hypot(h.x - x, h.y - y) < 5)) continue; n++;
      out.push({ kind: rnd() < .15 + (woods - .15) * 1.3 + tilt ? 'snag' : 'stack', x, y, size: .8 + rnd() * .5, solid: 1 });
    }
    for (let k = 0, n = 0; k < 200 && n < 7; k++) { const a = rnd() * 6.283, by = n < 3, d = by ? 4 + 4 * rnd() : (s.r - 8) * Math.sqrt(rnd()), x = (by ? s.hx : s.x) + d * Math.cos(a), y = (by ? s.hy : s.y) + d * Math.sin(a); if (L.lerpAt(L.lakeD, x, y) > -8 || off(x, y) < 2.4 || !far(x, y, 2.3) || s.houses.some((h) => Math.hypot(h.x - x, h.y - y) < 4)) continue; n++; out.push({ kind: 'ball', x, y, size: .75 + rnd() * .75 }); }
    return out;
  },

  build(kit, L, s, group) {
    const { T } = kit, rnd = Terrain.mulberry(s.seed + 1), { clamp, ease } = Terrain, D = (x, y) => this.edge(L, x, y), pick = (a) => a[Math.floor(rnd() * a.length)];
    const uH = { value: new T.Vector3(s.x, s.y, 0) }, uB = { value: new T.Vector3() }, OPEN = 8.6;
    // the room in the water is seen from its middle uH as a reach in every direction: a round one, and a second trailing behind (uB)
    const RIM = `uniform vec3 uH;uniform vec3 uB;
      float rim(vec2 u){float t=dot(uB.xy,u);t+=sqrt(max(uB.z*uB.z-dot(uB.xy,uB.xy)+t*t,0.));float k=clamp(.5+(t-uH.z)/3.,0.,1.),a=atan(u.y,u.x);
        return mix(uH.z,t,k)+.75*k*(1.-k)*2.+uH.z*(.032*sin(a*5.+TIME*1.3)+.022*sin(a*9.-TIME*1.9));}`;
    const rim = (a, t) => { const cx = Math.cos(a), cy = Math.sin(a), H = uH.value, B = uB.value, p = B.x * cx + B.y * cy, q = p + Math.sqrt(Math.max(B.z * B.z - B.x * B.x - B.y * B.y + p * p, 0)), k = clamp(.5 + (q - H.z) / 3, 0, 1); return H.z + (q - H.z) * k + 1.5 * k * (1 - k) + H.z * (.032 * Math.sin(a * 5 + t * 1.3) + .022 * Math.sin(a * 9 - t * 1.9)); };
    const V = 'uniform float uTv;' + RIM.replace(/TIME/g, 'uTv'), Fr = RIM.replace(/TIME/g, 'uT'), PLACE = 'mvPosition=modelViewMatrix*vec4(transformed,1.);gl_Position=projectionMatrix*mvPosition;vW=transformed;';
    const wet = (opts, ex, lit) => { const m = kit.material(opts, ex), o = m.onBeforeCompile; m.onBeforeCompile = (sh) => { sh.uniforms.uH = uH; sh.uniforms.uB = uB; sh.uniforms.uTv = kit.uniforms.uT; o(sh); if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight=${lit};\n#include <opaque_fragment>`); }; return m; };
    const geo = (P, N, ix, more = {}) => { const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ...Object.entries(more).map(([k, a]) => [k, a, 3])]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), n)); if (ix) g.setIndex(ix); return g; };
    const put = (g, m, cast, order = 0) => { const q = new T.Mesh(g, m); q.castShadow = cast; q.receiveShadow = true; q.renderOrder = order; q.frustumCulled = false; group.add(q); return q; };
    const grid = (st, r, keep, vert) => { const ids = new Map(), ix = [], i0 = Math.floor((s.x - r) / st), j0 = Math.floor((s.y - r) / st), n = Math.ceil(2 * r / st) + 1, id = (i, j) => { const k = j * 4096 + i; if (!ids.has(k)) { ids.set(k, ids.size); vert(i * st, j * st); } return ids.get(k); };
      for (let j = j0; j < j0 + n; j++) for (let i = i0; i < i0 + n; i++) { if (!keep(i * st, j * st, st)) continue; const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1); ix.push(a, c, b, b, c, d); } return ix; };

    // ---- the lake's own sheet is cut away under the spot, and a patch that can open is laid in its place
    for (const m of kit.root.children) {
      const g = m.geometry; if (!g?.attributes.flow || !g.index) continue; const p = g.attributes.position.array, ix = g.index.array, keep = [];
      const under = (v) => Math.abs(p[v * 3 + 1] - s.z) < .3 && Math.hypot(p[v * 3] - s.x, p[v * 3 + 2] - s.y) < s.r;
      for (let i = 0; i < ix.length; i += 3) if (!(under(ix[i]) && under(ix[i + 1]) && under(ix[i + 2]))) keep.push(ix[i], ix[i + 1], ix[i + 2]);
      if (keep.length < ix.length) g.setIndex(keep);
    }
    {
      const P = [], N = [], A = [], ix = grid(1.6, s.r + 4, (x, y, e) => Math.hypot(x - s.x, y - s.y) < s.r + 3.5 && Math.min(D(x, y), D(x + e, y), D(x, y + e), D(x + e, y + e)) < 2.5, (x, y) => { P.push(x, s.z + .03, y); N.push(0, 1, 0); A.push(1 - ease(s.r - 7, s.r - 2, Math.hypot(x - s.x, y - s.y)), 0, -1 - clamp(-D(x, y) / 26, 0, 1)); });
      put(geo(P, N, ix, { flow: A }), wet({ transparent: true, side: T.DoubleSide }, { up: true, vhead: V + 'attribute vec3 flow;varying vec3 vF;varying float vE;', vert: `vF=flow;
        vec2 rw=transformed.xz-uH.xy;float rl=length(rw)+1e-4;vE=rl-rim(rw/rl);transformed.y+=(.33*exp(-max(vE,0.)*.55)+.08*sin(vE*1.5-uTv*3.)*exp(-max(vE,0.)*.22))*smoothstep(1.,6.,uH.z)*flow.x;${PLACE}`,
      head: 'varying vec3 vF;varying float vE;' + Fr, code: `
        vec2 rw=vW.xz-uH.xy;float rl=length(rw)+1e-4,e=rl-rim(rw/rl);if(uH.z>.6&&e<0.)discard;
        float depth=clamp(-1.-vF.z,0.,1.);vec2 f=vW.xz;
        vec3 c=mix(vec3(.12,.36,.34),vec3(.02,.1,.15),smoothstep(0.,.8,depth))*(.86+.28*fb(f*.11+vec2(uT*.12,uT*.07)));
        float foam=smoothstep(.1,.0,abs(depth-.05-.035*sin(uT*.7+fb(f*.06)*9.)))*smoothstep(.36,.62,fb(mat2(.8,.6,-.6,.8)*f*.3+uT*.08))*.6+.22*smoothstep(.75,.86,fb(mat2(.94,.34,-.34,.94)*f*vec2(.16,.4)+vec2(uT*.25,0.)));
        float on=smoothstep(1.,6.,uH.z),lip=on*smoothstep(.75,.1,e+.5*vn(f*2.1+uT*.6)-.2),ring=on*exp(-max(e,0.)*.3)*smoothstep(.55,.8,vn(vec2(e*1.6-uT*2.2+rw.y/rl*3.,rw.x/rl*7.+rw.y/rl*2.)));
        c+=vec3(.05,.13,.11)*on*exp(-max(e,0.)*.4);
        diffuseColor=vec4(mix(c,vec3(.72,.78,.74),clamp(max(foam,lip*.9)+ring*.35,0.,1.)),mix(.97,.86+.1*lip,vF.x));` }), false, 3);
    }
    let wall;
    // ---- the wall: a curtain round the room, set to the rim by the shader. Only the side that faces the room is drawn; its seam is to the south, out of sight
    {
      const n = 112, m = 6, P = [], N = [], ix = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { P.push(1.5708 + i / n * 6.28318, j / m, 0); N.push(0, 1, 0); if (i < n && j < m) { const a = j * (n + 1) + i, b = a + n + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } }
      wall = put(geo(P, N, ix), wet({ transparent: true, side: T.DoubleSide }, { up: true, vhead: V + 'varying vec2 vQ;', vert: `
        float an=position.x,v=position.y;vec2 u=vec2(cos(an),sin(an));float r=rim(u)+.04-1.3*v*v+.16*v*sin(an*14.+v*5.-uTv*2.);vQ=vec2(an,v);
        transformed=vec3(uH.x+u.x*r,${(s.z + .06).toFixed(3)}+(.33-.08*sin(uTv*3.))*smoothstep(1.,6.,uH.z)*(1.-v)-v*7.,uH.y+u.y*r);${PLACE}`, head: 'varying vec2 vQ;', code: `
        vec2 u=vec2(cos(vQ.x),sin(vQ.x));if(dot(cameraPosition.xz-vW.xz,-u)<0.)discard;
        float v=vQ.y,run=fb(vec2(vQ.x*16.,v*3.-uT*.9)),fine=vn(vec2(vQ.x*44.,v*5.-uT*2.1)),net=1.-abs(2.*fb(vec2(vQ.x*7.+uT*.15,v*4.5+uT*.2))-1.);
        vec3 c=mix(vec3(.13,.43,.37),vec3(.015,.13,.17),smoothstep(0.,.62,v));c*=.7+.55*run;c+=vec3(.14,.24,.17)*smoothstep(.86,.97,net)*(1.-v);
        float foam=smoothstep(.075,.02,v+.05*fine-.02)+.3*smoothstep(.62,.8,run*.6+fine*.4)*(1.-v);
        diffuseColor=vec4(mix(c,vec3(.74,.82,.78),clamp(foam,0.,.92)),mix(.62,.95,max(clamp(foam,0.,1.),smoothstep(.35,.75,v))));` }, 'diffuseColor.rgb*1.2'), false, 2);   // (it shines of itself: the sun comes through the lake)
    }
    // ---- the floor: rippled sand, dark where the water has just left it, with light playing through the walls. It lies on the ground's own grid, so the two never cross
    const sand = pick(['1.06,1.,.9', '1.12,.93,.8', '.86,.92,.9', '1.1,1.08,1.05']), col = pick([['#e8a33a', '#f3efe2'], ['#d9573a', '#f6e6d0'], ['#e6ebee', '#f0944a'], ['#f4cf4e', '#d9573a']]), pearl = pick(['#fff0cf', '#d6f4ff', '#ffd9e6']), glow = new T.Color('#5fd8c8'), hz = L.height(s.hx, s.hy), uG = { value: new T.Vector3(s.things[0].x, s.things[0].y, 0) };
    {
      const P = [], N = [], ix = grid(1.25, s.r - 2, (x, y, e) => Math.hypot(x - s.x, y - s.y) < s.r - 2 && Math.min(D(x, y), D(x + e, y), D(x, y + e), D(x + e, y + e)) < 4, (x, y) => { const e = .6, h = L.height(x, y), a = (L.height(x - e, y) - L.height(x + e, y)) / 1.2, b = (L.height(x, y - e) - L.height(x, y + e)) / 1.2, l = Math.hypot(a, 1, b); P.push(x, h + .05, y); N.push(a / l, 1 / l, b / l); });
      const m = wet({ transparent: true }, { head: Fr + 'uniform vec3 uG;', code: `
        vec2 w=vW.xz;float b=fb(w*.35+3.),c=.6*vn(mat2(.8,.6,-.6,.8)*w*3.1)+.4*vn(w*6.3),under=${s.z.toFixed(3)}-vW.y;
        vec3 g=mix(vec3(.42,.35,.22),vec3(.3,.27,.17),b)*(.8+.35*c)*mix(vec3(1.),vec3(${sand}),smoothstep(0.,1.5,under));float wave=sin(dot(w,vec2(${(s.ux * 4.2).toFixed(3)},${(s.uy * 4.2).toFixed(3)}))+5.*fb(w*.22));
        g*=1.+.17*wave*smoothstep(.3,1.6,under);g=mix(g,vec3(.16,.2,.1),.6*smoothstep(.56,.74,fb(w*.16+9.))*smoothstep(1.,2.5,under));
        vec2 rw=w-uH.xy;float rl=length(rw)+1e-4,v=clamp((under+.5)/7.,0.,1.),e=rim(rw/rl)-1.3*v*v-rl;
        float wetl=smoothstep(3.4,.0,e)*smoothstep(-.4,.2,under);g*=1.-.4*wetl;
        float net=1.-abs(2.*fb(w*.75+vec2(uT*.22,-uT*.17))-1.);g+=vec3(.16,.24,.19)*smoothstep(.84,.98,net)*smoothstep(-.1,1.5,under)*(.35+.65*wetl);
        g=mix(g,vec3(.7,.78,.73),step(0.,under+.2)*.85*smoothstep(.55,.05,abs(e-.1)+.5*vn(w*2.3+uT*.5)-.1));
        g+=vec3(${glow.r.toFixed(3)},${glow.g.toFixed(3)},${glow.b.toFixed(3)})*uG.z*.4*exp(-.16*dot(w-uG.xy,w-uG.xy)*.5);diffuseColor=vec4(g,smoothstep(-.42,-.12,under+.25*(c-.5)));` }), o = m.onBeforeCompile;
      m.onBeforeCompile = (sh) => { sh.uniforms.uG = uG; o(sh); }; put(geo(P, N, ix), m, false);
    }
    // ---- stones, snags, a trail of pale slabs from the dry shore to the heart, small shells and stars
    let eyes = null; const parts = [], small = [], H = (x, y) => L.height(x, y); let q0 = 200;
    for (const t of s.things) {
      const g = H(t.x, t.y), k = t.size, q = Math.floor(rnd() * 999), top = s.z - g;
      if (t.kind === 'stack') { const c = pick(['#8f8a7c', '#7f8078', '#9a8f7a']); let y = g; for (let n = 0; n < 3; n++) { const r = k * (1.75 - n * .42); parts.push([kit.lump(r, t.x + (rnd() - .5) * .7, y + r * .45, t.y + (rnd() - .5) * .7, q + n, .75), c, .8]); y += r * 1.05; } }
      if (t.kind === 'well') {
        // three rings of worn steps, a kerb, and four bent arms that hold the place where the light hangs
        const ring = (r, h, y0, n, c) => { for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.283, w = 2 * r * Math.sin(3.1416 / n) - .06; parts.push([new T.BoxGeometry(w, h, .95).translate(0, y0 + h / 2 + .05 * Math.sin(i * 7 + q), r).rotateY(a).translate(t.x, g, t.y), i % 3 ? c : '#8b8b7c', .8]); } };
        ring(3.3, .3, -.1, 18, '#a59c84'); ring(2.5, .55, -.1, 14, '#b3a98f'); ring(1.55, 1.05, -.1, 10, '#c2b89c'); parts.push([kit.pole(1.35, 1.35, .75, t.x, g - .1, t.y, 14), '#2b3a38']);
        for (let i = 0; i < 4; i++) { const a = i * 1.5708 + .7854, arm = [[1.75, 0, .42], [2.15, 1.3, .36], [2.1, 2.5, .3], [1.6, 3.5, .22], [.85, 4, .1]]; for (let n = 0; n < 4; n++) { const [r0, y0, w0] = arm[n], [r1, y1, w1] = arm[n + 1], v = new T.Vector3(r1 - r0, y1 - y0, 0), len = v.length(); parts.push([new T.CylinderGeometry(w1, w0, len * 1.08, 5).translate(0, len / 2, 0).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())).translate(r0, y0, 0).rotateY(a).translate(t.x, g, t.y), n % 2 ? '#8f9a86' : '#a3a58c', .85]); } }
        eyes = [new T.IcosahedronGeometry(.62, 2).translate(t.x, g + 3.1, t.y)];
      }
      if (t.kind === 'snag') {
        const h = top + 1 + 2.2 * rnd(), a = rnd() * 6.283, lean = .1 + .16 * rnd(), stem = (r0, r1, len, tilt, turn, up) => new T.CylinderGeometry(r1, r0, len, 6).translate(0, len / 2, 0).rotateZ(tilt).rotateY(turn).translate(t.x + Math.cos(a) * -lean * up, g + up - .2, t.y + Math.sin(a) * lean * up);
        parts.push([stem(.5 * k, .16 * k, h, lean, a, 0), '#c9bda0', .5]); for (let n = 0; n < 4; n++) parts.push([stem(.17 * k, .04, h * (.42 - .05 * n), .75 + .3 * rnd(), a + n * 1.9 + rnd(), h * (.34 + .15 * n)), '#c2b596', .8]);
        for (let n = 0; n < 4; n++) parts.push([stem(.24 * k, .07, 1.7, 1.35, a + n * 1.57 + rnd(), .4), '#a3977b', .8]);
      }
    }
    // ---- the houses: courses of stone broken off uneven, gables, and what is left of the roofs
    for (const w of s.walls) { const n = Math.max(1, Math.round(w.len / .85)), a = Math.atan2(-w.dy, w.dx); for (let k = 0; k < n; k++) { const e = (k + .5) / n - .5, x = w.x + w.dx * e * w.len, y = w.y + w.dy * e * w.len, full = w.h >= 2.5; for (let c = 0, z = -.3; z < w.h; c++, z += .62) { const h = Math.min(.62, w.h - z) * (full ? 1 : .7 + .5 * rnd()); if (!full && z > .8 && rnd() < .3) break; parts.push([new T.BoxGeometry(w.len / n + .02, h, .42 + .06 * rnd()).rotateY(a).translate(x, w.g + z + h / 2, y), pick(['#b5aa8f', '#a69c83', '#9b937f', '#bfb397']), .9]); } } }
    for (const h of s.houses) {
      const set = (m) => m.rotateY(h.f).translate(h.x, h.g, h.y), W = h.w / 2, Z = h.l / 2, up = h.w * .42; small.push([set(new T.BoxGeometry(h.w - .3, .1, h.l - .3).translate(0, .1, 0)), '#8d8268', .8]);
      if (!h.roof) { for (let i = 0; i < 6; i++) small.push([kit.lump(.25 + .3 * rnd(), h.x + (rnd() - .5) * h.w * 1.3, H(h.x, h.y) + .1, h.y + (rnd() - .5) * h.l * 1.4, i + q0++, .7), pick(['#b5aa8f', '#9b937f']), .8]); parts.push([set(new T.BoxGeometry(.18, .18, h.l).rotateX(.35).translate((rnd() - .5) * 2, .9, 0)), '#6f5b41', .8]); continue; }
      for (const e of [-1, 1]) { const t = new T.BufferGeometry(), P = []; for (const zz of [e * Z - .18, e * Z + .18]) P.push(-W, 2.45, zz, W, 2.45, zz, 0, 2.45 + up, zz); t.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 1, 2, 3, 5, 4].flatMap((k) => P.slice(k * 3, k * 3 + 3))), 3)); t.computeVertexNormals(); parts.push([set(t), '#a69c83', .9]); }
      const slope = Math.atan2(up, W), long = Math.hypot(W, up) + .5, tint = pick(['#6d7f86', '#7d6a5c', '#5f7a70']), gone = rnd() < .5 ? -1 : 1, rows = 5, cols = 5;
      for (const e of [-1, 1]) { for (let c = 0; c <= cols; c++) parts.push([set(new T.BoxGeometry(long, .14, .16).translate(-long / 2, 0, 0).rotateZ(slope).scale(-e, 1, 1).rotateY(0).translate(0, 2.5 + up, (c / cols - .5) * (h.l + .3))), '#6f5b41', .9]);
        for (let c = 0; c < cols; c++) for (let k = 0; k < rows; k++) { const hole = e === gone ? Math.hypot(c - 2.6, k - 1.2) < 1.9 : false; if (hole || rnd() < .08) continue; parts.push([set(new T.BoxGeometry(long / rows + .12, .12, (h.l + .5) / cols - .03).translate(-(k + .5) * long / rows, .13 + .03 * rnd(), 0).rotateZ(slope + .02).scale(-e, 1, 1).translate(0, 2.5 + up, ((c + .5) / cols - .5) * (h.l + .5))), k % 2 ? tint : '#74828a', .85]); } }
      parts.push([set(new T.BoxGeometry(.85, up + 1.9, .85).translate(-W * .55, 2.3 + up * .5, -Z * .5)), '#a08f78', .8]);   // (a chimney, that may just break the surface)
    }
    for (let d = -5, k = 0; d < s.d - 3.4; d += 1.9, k++) { const w = 1.5 * Math.sin(d * .23 + s.seed) * ease(0, 9, s.d - d) + (k % 2 - .5) * .7, x = s.hx + s.ux * (s.d - d) - s.uy * w, y = s.hy + s.uy * (s.d - d) + s.ux * w; small.push([kit.lump(.8 + .25 * rnd(), x, H(x, y) + .02, y, k + 40, .22), pick(['#cfc6ac', '#bdb59c', '#d8cfb6']), .8]); }
    for (let k = 0; k < 46; k++) { const a = rnd() * 6.283, d = (s.r - 8) * Math.sqrt(rnd()), x = s.x + d * Math.cos(a), y = s.y + d * Math.sin(a); if (D(x, y) > -1) continue; const c = pick(['#e9dcc4', '#d98f6c', '#c9b0c4', '#8f8a7c', '#77796c']); small.push([kit.lump(.16 + .24 * rnd(), x, H(x, y) + .1, y, k, .6, 0), c, .8]); }
    for (const [list, see] of [[parts, true], [small, false]]) put(kit.join(list), wet({ vertexColors: true, flatShading: true }, { see, code: `float wl=${s.z.toFixed(3)}-vW.y;diffuseColor.rgb*=mix(1.,.72,smoothstep(-.5,.1,wl));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.2,.07),.75*smoothstep(.4,.9,vN2.y)*smoothstep(.45,.62,fb(vW.xz*1.1))*smoothstep(.2,1.4,wl));` }), true);
    // ---- weed stands in the water and sways; where the water has gone it lies down
    {
      const P = [], N = [], C = [], R = [], hue = new T.Color(pick(['#5f7f2c', '#7c7a26', '#8a4a34', '#3f7a55']));
      for (let k = 0; k < 60; k++) { const a = rnd() * 6.283, d = (s.r - 5) * Math.sqrt(rnd()), X = s.x + d * Math.cos(a), Y = s.y + d * Math.sin(a), g = H(X, Y); if (s.z - g < 2.2 || s.things.some((t) => Math.hypot(t.x - X, t.y - Y) < t.size + 1.2) || Math.hypot(X - s.hx, Y - s.hy) < 6) continue;
        for (let b = 0; b < 6; b++) { const x = X + (rnd() - .5) * 1.5, y = Y + (rnd() - .5) * 1.5, h = (s.z - g) * (.5 + .4 * rnd()), t = rnd() * 6.283, cx = Math.cos(t) * .13, cy = Math.sin(t) * .13, f = .7 + .6 * rnd(); for (let n = 0; n < 3; n++) { const w = (q) => 1.1 - .33 * q; for (const [q, sd] of [[n, -1], [n, 1], [n + 1, -1], [n + 1, -1], [n, 1], [n + 1, 1]]) { P.push(x + cx * sd * w(q), g + h * q / 3, y + cy * sd * w(q)); N.push(0, 1, 0); const l = f * (.5 + .28 * q); C.push(hue.r * l, hue.g * l, hue.b * l); R.push(x, y, g); } } } }
      put(geo(P, N, null, { color: C, foot: R }), wet({ vertexColors: true, side: T.DoubleSide }, { up: true, vhead: V + 'attribute vec3 foot;', vert: `
        vec2 fw=foot.xy-uH.xy;float fl=length(fw)+1e-4,dry=smoothstep(-.3,1.,rim(fw/fl)-1.-fl),up=transformed.y-foot.z;vec2 away=normalize(vec2(sin(foot.x*7.),cos(foot.y*5.)));
        transformed.xz+=mix(vec2(sin(uTv*1.1+foot.x+up*.8),cos(uTv*.9+foot.y+up*.7))*.09*up*up*.4,away*up*.55,dry);transformed.y=foot.z+up*mix(1.,.07,dry)+.08;${PLACE}` }), false);
    }
    const pearlM = wet({ color: '#a8fff0' }, { code: 'float ps=1.-max(dot(normalize(cameraPosition-vW),normalize(vN2)),0.);diffuseColor.rgb*=1.05-.5*ps*ps;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),smoothstep(.95,.99,dot(normalize(vN2),normalize(vec3(-.45,.8,.45)))));' }, 'diffuseColor.rgb');
    // ---- balls of water that stay behind, and every fish: the shoal in the walls, those in the balls, and three that leap over the room
    const balls = s.things.filter((t) => t.kind === 'ball').map((t) => ({ ...t, g: H(t.x, t.y), k: 0, ph: rnd() * 6.283 }));
    const ballM = wet({ transparent: true }, { code: `vec3 ey=normalize(cameraPosition-vW);float f=1.-max(dot(ey,normalize(vN2)),0.);
      vec3 c=mix(vec3(.1,.4,.4),vec3(.55,.8,.76),smoothstep(.35,1.,f));c+=vec3(.6)*smoothstep(.93,.985,dot(normalize(vN2),normalize(vec3(-.5,.8,.35))));diffuseColor=vec4(c*(.85+.3*fb(vW.xy*1.4+uT*.4)),mix(.42,.92,smoothstep(.2,.95,f)));`, vhead: V, vert: 'float wb=.035*sin(uTv*2.1+position.y*2.4+vW.x)+.03*sin(uTv*1.7+position.x*3.);vW+=vN2*wb;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);' });
    const ballI = new T.InstancedMesh(new T.IcosahedronGeometry(1, 3), ballM, balls.length || 1); ballI.count = balls.length; ballI.renderOrder = 4;
    const fishG = kit.join([[new T.SphereGeometry(.5, 7, 5).scale(.42, .6, 1.25), '#ffffff', .75], [new T.ConeGeometry(.42, .7, 4).rotateX(Math.PI / 2).scale(.22, 1, 1).translate(0, 0, -.85), '#ffffff', .8], [new T.ConeGeometry(.25, .5, 3).scale(.2, 1, 1).translate(0, .4, .05), '#ffffff', .9]]);
    const shoal = 26, inBall = balls.length * 2, LEAP = 3, fish = new T.InstancedMesh(fishG, kit.material({ vertexColors: true }), shoal + inBall + LEAP), F = []; fish.castShadow = true;
    for (let k = 0; k < fish.count; k++) { F.push({ a: rnd() * 6.283, v: (.16 + .14 * rnd()) * (k % 7 === 0 ? -1 : 1), deep: .9 + 2.2 * rnd(), in: .05 + .5 * rnd(), size: .95 + .55 * rnd(), n: -1 }); fish.setColorAt(k, new T.Color(rnd() < .72 ? col[0] : col[1])); }
    fish.frustumCulled = ballI.frustumCulled = false; group.add(ballI, fish);
    const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(0, 0, 0, 'YXZ'), X = new T.Vector3(), Z = new T.Vector3();
    const set = (im, k, x, y, z, turn, tilt, size, roll = 0) => im.setMatrixAt(k, M.compose(X.set(x, y, z), Q.setFromEuler(E.set(-tilt, turn, roll)), Z.set(size, size, size)));

    let seen = 0, awake = 0, stayed = 0; const looks = eyes && put(kit.join(eyes.map((g) => [g, '#ffffff', 1])), pearlM, false, 5); if (looks) pearlM.transparent = true;   // (the light that hangs in the well)
    let bx = s.x, by = s.y, fresh = true;
    return (dt, clock, p) => {
      const h = uH.value, b = uB.value; wall.visible = h.z > .2; if (p.dist > s.r + 50 && !fresh && h.z < .05) return; if (fresh) { h.x = bx = p.x; h.y = by = p.y; fresh = false; }
      // the room keeps ahead of him; its tail comes after more slowly. Near the patch's rim the water gives less and less
      const f = 1 - Math.exp(-dt * 7), l = 1 - Math.exp(-dt * 1.1), held = clamp(s.r - 1.5 - p.dist, 0, OPEN);
      // three breaths by the well and it wakes; then the water stands back to the village's edge until he has gone far away
      if (Math.hypot(p.x - s.hx, p.y - s.hy) < 5 && h.z > 6) stayed += dt; else if (stayed < 3) stayed = Math.max(0, stayed - dt); if (p.dist > s.r + 45) stayed = 0;
      const wake = stayed >= 3 ? 1 : 0; awake += (wake - awake) * (1 - Math.exp(-dt * (wake ? .7 : 1.5))); if (awake < .002) awake = 0; const w = ease(0, 1, awake), want = held + (s.r * .84 - held) * w;
      const cx = p.x + (s.x - p.x) * w, cy = p.y + (s.y - p.y) * w; h.x += (cx - h.x) * f; h.y += (cy - h.y) * f; h.z += (want - h.z) * (1 - Math.exp(-dt * (want > h.z ? 1.9 : 2.6))); if (p.dist > s.r + 12 && !awake) { h.x = p.x; h.y = p.y; }
      bx += (cx - bx) * l; by += (cy - by) * l; const far = Math.hypot(bx - h.x, by - h.y), rb = h.z * .78, k = far > rb * .85 ? rb * .85 / far : 1; bx = h.x + (bx - h.x) * k; by = h.y + (by - h.y) * k; b.set(bx - h.x, by - h.y, rb);
      const inside = (x, y) => { const a = Math.atan2(y - h.y, x - h.x); return h.z < 1 ? -9 : rim(a, clock) - Math.hypot(x - h.x, y - h.y); };
      if (eyes) { const near = Math.hypot(p.x - s.hx, p.y - s.hy) < 7.5 && inside(s.hx, s.hy) > .5 ? 1 : 0; seen += (near - seen) * (1 - Math.exp(-dt * 1.6)); looks.visible = seen + awake > .05; pearlM.opacity = Math.min(1, .55 * seen + awake) * (.85 + .15 * Math.sin(clock * 1.7)); }
      uG.value.z = (.25 * seen + 1.6 * awake) * (.85 + .15 * Math.sin(clock * 1.7));
      balls.forEach((o, i) => { const on = inside(o.x, o.y) > o.size * .6 ? 1 : 0; o.k += (on - o.k) * (1 - Math.exp(-dt * (on ? 2 : 5))); const y = o.y0 = o.g + 1.9 + o.size + .18 * Math.sin(clock * 1.1 + o.ph); set(ballI, i, o.x, y, o.y, 0, 0, Math.max(.001, o.size * o.k));
        for (let n = 0; n < 2; n++) { const a = clock * (1.3 + .3 * n) + o.ph + n * 2.6, r = o.size * .45; set(fish, shoal + i * 2 + n, o.x + Math.cos(a) * r, y + .12 * Math.sin(a * 2) + (n - .5) * .3, o.y + Math.sin(a) * r, -a, 0, Math.max(.001, o.size * .46 * o.k)); } });
      for (let i = 0; i < shoal; i++) { const o = F[i]; o.a += o.v * dt; const r = rim(o.a, clock) - 1.3 * (o.deep / 7) ** 2 + o.in, x = h.x + Math.cos(o.a) * r, y = h.y + Math.sin(o.a) * r, Y = s.z - o.deep + .15 * Math.sin(clock * 1.3 + i), ok = h.z > 3 && L.height(x, y) < Y - .5 && D(x, y) < -1; set(fish, i, x, Y, y, -o.a + (o.v < 0 ? Math.PI : 0) + .18 * Math.sin(clock * 7 + i * 2), 0, ok ? o.size : .001); }
      for (let i = 0; i < LEAP; i++) { // each leaps on its own beat, from wall to wall past the wizard, if there is deep water at both ends
        const o = F[shoal + inBall + i], T0 = 4.2 + i * 1.7, n = Math.floor(clock / T0 + o.a), t = (clock / T0 + o.a - n) * T0 / 1.25; if (n !== o.n) { const a = 2.39996 * n + i * 2, c = a + 2.2 + .7 * Math.sin(n * 7.1), e = (q) => { const r = rim(q, clock) + .5; return [h.x + Math.cos(q) * r, h.y + Math.sin(q) * r]; }; o.n = n; o.from = e(a); o.to = e(c); o.ok = h.z > OPEN * .8 && [o.from, o.to].every((q) => D(...q) < -6); }
        const [x0, y0] = o.from, [x1, y1] = o.to; set(fish, shoal + inBall + i, x0 + (x1 - x0) * t, s.z - 1.2 + 11 * t * (1 - t), y0 + (y1 - y0) * t, Math.atan2(x1 - x0, y1 - y0), Math.atan2(11 * (1 - 2 * t), Math.hypot(x1 - x0, y1 - y0)), o.ok && t < 1 ? 1.25 : .001);
      }
      ballI.instanceMatrix.needsUpdate = fish.instanceMatrix.needsUpdate = true;
    };
  },
});
