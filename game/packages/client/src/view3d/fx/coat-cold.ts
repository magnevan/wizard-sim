/**
 * The Cold coat on Shield's force field (coat-kit.ts): frost forming on the glass and cold air falling off it.
 *
 *   - on the glass: rime racing in from the foot and the edges as the pane erupts (by default fine feathered rime along
 *     the gold edges and the foot on glass the cold darkens a little), frost creeping out from where an enemy hits it,
 *     punched clear where an ally's shot goes through and freezing back over, thinning as the caster's hold drains;
 *   - off it: mist pouring down the far face and rolling out over the floor, powder snow, bursts of powder on a hit, a
 *     plume dragged through with an ally's shot, a cloud of powder when it breaks;
 *   - on the floor: frost spreading from the seam with a dark steel edge (white alone vanishes on the pale stone);
 *   - light: a cool spill at its foot, a flash on a hit.
 *
 * `3d.coat.cold.mode` picks the candidate (round coat-cold): 0 window frost (the glass and floor frost lead), 1 cold
 * fall (a heavy mist pours off it and pools), 2 snow (a powder flurry, a drift banked along the seam), 3 hoar crust (the
 * glass darkened to steel, a lacy lit crust of rime, hoar spikes on the crest, a dark damp stain on the floor), 4 rimed
 * glass (the default: 3's darkened glass, spikes, stain and mist, with only fine rime along the edges; a crust body
 * reads as an ice wall). why: docs/reference/spell-critiques/2026-12-06-coat-cold.md
 * The glass layer reads the pane's own hit, scar and hold varyings (force-field.ts PANE_FRAG), which are in scope.
 */
import * as THREE from 'three';
import type { CoatHit, CoatLook, CoatSeg } from './coat-kit';
import type { HeightAt } from './decal';
import { GroundDecal } from './decal';
import { COLD_RAMP } from './glsl';
import type { SpellLights } from './lights';
import { ParticleBatch } from './particles';
import { defKnob, setKnob } from '../../art/fx-knobs';
import { urlKnobs } from './knobs3d';

const MODE = defKnob('3d.coat.cold.mode', 4, { min: 0, max: 4, step: 1, help: 'Cold coat: 0 window frost, 1 cold fall, 2 snow, 3 hoar crust, 4 rimed glass' });
{ const u = urlKnobs(); if (MODE.id in u) setKnob(MODE.id, u[MODE.id]); }

/** Segments and events the off-glass layers draw at most. */
const MAX_S = 12, MAX_E = 16, PER_E = 48;

/** The pane's hit and scar arrays (force-field.ts MAX_HITS, MAX_SCARS). */
const GLASS = /* glsl */ `
uniform float uColdMode, uCcN;
uniform vec4 uCcHit[8];
float cclRidge(vec2 p) { return 1.0 - abs(2.0 * vnoise(p) - 1.0); }
// window frost: spines S apart growing ac away from an edge (al along it), each its own length up to reach, with
// chevron barbs that shorten towards its tip
float cclFeather(float al, float ac, float S, float reach, float sd) {
  if (ac < 0.0 || reach <= 0.0) return 0.0;
  al += (vnoise(vec2(ac * 1.3, al * 0.5 + sd)) - 0.5) * 0.45 * ac;
  float c = floor(al / S), x = (fract(al / S) - 0.5 + (h21(vec2(c, sd + 2.0)) - 0.5) * 0.5) * S;
  float t = ac / (reach * (0.3 + 0.7 * h21(vec2(c, sd))));
  if (t > 1.0) return 0.0;
  float spine = exp(-abs(x) / 0.014);
  float bv = fract((ac + abs(x) * 0.85) * 3.2 / S);
  float barb = step(abs(x), S * 0.45 * (1.0 - t)) * (1.0 - smoothstep(0.0, 0.1, min(bv, 1.0 - bv)));
  return max(spine, barb * 0.75) * (1.0 - smoothstep(0.8, 1.0, t));
}
// frost struck into the glass at c: feathers radiating from the point out to R, a film behind them; (veins, film)
vec2 cclStar(vec3 c, float R, float n2) {
  vec3 dv = vWorld - c, tg = vec3(-vN0.z, 0.0, vN0.x);
  float dh = dot(dv, tg), r = length(vec2(dh, dv.y)), ang = atan(dv.y, dh);
  float sd = h21(floor(c.xz * 7.0));
  float v = cclFeather(ang * 1.7 + 11.0, r, 0.42, R, sd) + 0.6 * cclFeather(ang * 3.1 + 5.0, r, 0.3, R * 0.7, sd + 3.0);
  return vec2(min(1.0, v), 1.0 - smoothstep(R * 0.35, R * 0.8, r + (n2 - 0.5) * 0.4));
}
// branching rime: like cclFeather, but each spine tilts its own way and wanders, and side branches fork off it at
// staggered points instead of an even comb of barbs; (veins, how near their growing tips 0..1)
vec2 cclBranch(float al, float ac, float S, float reach, float sd, float w) {
  if (ac < 0.0 || reach <= 0.0) return vec2(0.0);
  al += (vnoise(vec2(ac * 1.1, al * 0.4 + sd)) - 0.5) * 1.1 * ac;
  float c0 = floor(al / S);
  al += (h21(vec2(c0, sd + 8.0)) - 0.5) * 1.3 * ac;   // a tilt of its own
  float c = floor(al / S), x = (fract(al / S) - 0.5 + (h21(vec2(c, sd + 2.0)) - 0.5) * 0.5) * S;
  float L = reach * (0.25 + 0.75 * h21(vec2(c, sd)));
  float t = ac / L;
  if (t > 1.0 || h21(vec2(c, sd + 6.0)) < 0.2) return vec2(0.0);
  float spine = exp(-abs(x) / (0.02 * w));
  // forks: side branches at random heights, angled out and up, shorter towards the tip, each with its own twigs
  float br = 0.0;
  for (int k = 0; k < 6; k++) {
    float fk = float(k);
    float at = L * (0.06 + 0.14 * fk + 0.1 * h21(vec2(c, sd + fk * 3.1)));
    float side = h21(vec2(c, sd + fk * 5.7)) < 0.5 ? -1.0 : 1.0;
    float len = (L - at) * (0.45 + 0.4 * h21(vec2(c, sd + fk * 1.9)));
    float ang = 0.4 + 0.5 * h21(vec2(c, sd + fk * 2.3));
    float along = (ac - at) * cos(ang) + x * side * sin(ang), off = x * side * cos(ang) - (ac - at) * sin(ang);
    if (along > 0.0 && along < len) {
      float tw = fract(along / (len * 0.3 + 0.02) + h21(vec2(c, fk)));
      float twig = step(abs(off), 0.05 * w * (1.0 - along / len)) * (1.0 - smoothstep(0.0, 0.12, min(tw, 1.0 - tw))) * step(0.0, off * side);
      br = max(br, max(exp(-abs(off) / (0.016 * w)), twig * 0.7) * (1.0 - along / len));
    }
  }
  return vec2(max(spine, br * 0.85) * (1.0 - smoothstep(0.85, 1.0, t)), smoothstep(0.6, 0.95, t));
}
// frost grown into the glass from a struck point c, branching out to R (further some ways than others);
// (veins, their growing tips, a frosted film over the patch)
vec3 cclGrow(vec3 c, float R, float n2) {
  vec3 dv = vWorld - c, tg = vec3(-vN0.z, 0.0, vN0.x);
  if (abs(dot(dv, vN0)) > 1.2) return vec3(0.0);   // the blow lands a little off the glass, where the enemy stands
  float dh = dot(dv, tg), r = length(vec2(dh, dv.y)), ang = atan(dv.y, dh);
  if (r > 1.6) return vec3(0.0);
  float sd = h21(floor(c.xz * 7.0));
  float Rl = R * (0.65 + 0.55 * smoothstep(0.2, 0.8, vnoise(vec2(ang * 1.3 + sd * 20.0, sd * 7.0))));
  float wr = 1.0 / max(r, 0.15);   // veins of an even width on the glass, not an even angle
  vec2 b1 = cclBranch(ang * 0.8 + 11.0 + (n2 - 0.5) * 0.15, r, 0.42, Rl, sd, 1.8 * wr);
  vec2 b2 = cclBranch(ang * 0.8 + 3.0, r, 0.3, Rl * 0.7, sd + 3.0, 1.3 * wr);
  float film = (1.0 - smoothstep(Rl * 0.35, Rl * 0.9, r + (n2 - 0.5) * 0.15)) * step(0.01, R);
  return vec3(min(1.0, b1.x + 0.7 * b2.x), max(b1.y, b2.y * 0.7), film);
}
vec4 coatCold(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  float kk = clamp((k - 0.4) / 0.6, 0.15, 1.0), hold = vWall.x, mode = floor(uColdMode + 0.5);
  float g = 1.0 - vIntro; g = g * g * (3.0 - 2.0 * g);   // 0 as the pane erupts, 1 0.55 s later: the frost races in
  vec2 p = vec2(u, y);
  float n = fbm(p * 0.9 + s * 7.0), n2 = vnoise(p * 3.1 + s * 3.0);
  // the coat answering: frost blooming where an enemy struck, a hole where an ally's shot went through, freezing back
  float bloom = 0.0, hole = 0.0, starV = 0.0, flash = 0.0, knock = 0.0, knockRim = 0.0, sprV = 0.0, sprM = 0.0, dflash = 0.0, glow = 0.0;
  for (int i = 0; i < 16; i++) {
    if (float(i) >= uNHits) break;
    if (abs(uHitB[i].w - vWall.w) > 0.5) continue;
    float age = uTime - uHitA[i].w;
    if (age < 0.0) continue;
    float md = uHitB[i].z, amp = abs(uHitB[i].x), d = distance(vWorld, uHitA[i].xyz) + (n2 - 0.5) * 0.6;
    if (md < 1.5) {
      vec2 st = cclStar(uHitA[i].xyz, 1.4 * (1.0 - exp(-age * 6.0)), n2);
      starV = max(starV, st.x); bloom = max(bloom, st.y);
      flash = max(flash, exp(-d * d * 6.0) * exp(-age * 7.0) * amp);
      // the crust knocked off: a ragged hole to the bare dark glass, growing back in from its edge
      float R = (0.55 + 0.3 * amp) * (1.0 - smoothstep(0.12, 1.2, age));
      float dk = d + (fbm(vec2(u, y) * 2.2 + float(i)) - 0.5) * 0.5;
      knock = max(knock, 1.0 - smoothstep(R * 0.8, R, dk));
      knockRim = max(knockRim, exp(-abs(dk - R) / 0.05) * exp(-age * 5.0) * step(0.01, R));
      dflash = max(dflash, exp(-d * d * 1.1) * exp(-age * 7.0) * amp);   // a dark-steel pulse: apart from the goblin's white Chilled mist
      glow = max(glow, exp(-d * d * 0.9) * smoothstep(0.08, 0.18, age) * exp(-max(age - 0.18, 0.0) * 3.5) * amp);   // then a cold sheen
    } else {
      float R = 0.85 * (1.0 - smoothstep(0.1, 1.2, age));
      hole = max(hole, 1.0 - smoothstep(R * 0.55, R, d));
    }
  }
  float scar = 0.0;
  for (int i = 0; i < 24; i++) {
    if (float(i) >= uNScars) break;
    if (abs(uScar[i].w - vWall.w) > 0.5) continue;
    if (distance(vWorld, uScar[i].xyz) > 1.6) continue;
    vec2 st = cclStar(uScar[i].xyz, 1.4, n2);
    starV = max(starV, st.x * 0.8); scar = max(scar, st.y);
  }
  // rimed glass: frost grows through the glass from each blow in 0.3 s, out to 0.8, and fades over 2 s
  float sprT = 0.0;
  if (mode > 3.5) for (int i = 0; i < 8; i++) {
    if (float(i) >= uCcN) break;
    float age = uTime - uCcHit[i].w;
    if (age < 0.0) continue;
    float gr = smoothstep(0.0, 0.3, age), fade = 1.0 - smoothstep(0.7, 2.2, age);
    vec3 f = cclGrow(uCcHit[i].xyz, 1.0 * (1.0 - (1.0 - gr) * (1.0 - gr)) + 0.03, n2);
    sprV = max(sprV, f.x * fade); sprT = max(sprT, f.y * fade * (1.0 - smoothstep(0.3, 0.9, age) * 0.6)); sprM = max(sprM, f.z * fade);
  }
  // as the hold drains the rime goes in patches
  float melt = smoothstep(0.7, 0.0, hold);
  float keep = smoothstep(melt - 0.05, melt + 0.12, fbm(p * 1.7 + s * 2.0) * 0.9 + 0.12);
  vec3 col = vec3(0.0); float a = 0.0;
  vec3 steel = vec3(0.05, 0.13, 0.28), film = vec3(0.16, 0.3, 0.5), white = vec3(1.0, 1.06, 1.12);
  if (mode < 0.5) {
    // window frost: from the foot, the edges and under the crest, a ragged front that races in, ferns behind it
    float from = min(min(dFoot * 0.8, dEdge), max(0.0, -dC) * 1.3);
    float reach = (0.45 + 1.35 * kk) * g;
    float f = from + (n - 0.5) * 1.5 - reach;           // < 0 inside the frost
    float m = 1.0 - smoothstep(-0.5, 0.0, f);
    m = max(m, max(bloom, scar * g) * 0.8) * keep * (1.0 - hole);
    // feathers grow inward from whichever edge is nearest: along it and away from it
    float al = u, ac = dFoot * 0.8;
    if (dEdge < ac) { al = y; ac = dEdge; }
    if (-dC * 1.3 < ac) { al = u + 0.3; ac = -dC * 1.3; }
    float fern = cclFeather(al, ac, 0.62, reach * 1.1, s) + 0.6 * cclFeather(al + 0.17, ac, 0.29, reach * 0.8, s + 5.0);
    float vein = max(min(1.0, fern) * smoothstep(0.02, 0.3, m), starV * keep * (1.0 - hole));
    float edge = smoothstep(0.0, 0.18, m) * (1.0 - smoothstep(0.18, 0.45, m));   // the dark front line, ahead of the white
    float bodyA = m * (0.38 + 0.12 * kk);
    col = film * bodyA + white * vein * 1.1;
    a = bodyA + vein * 0.45;
    col = mix(col, steel, edge * 0.7); a = max(a, edge * 0.55);
  } else if (mode < 1.5) {
    // cold fall: frosted glass, milky and heavier low where the cold air settles, streaks of condensation running down
    float m = (1.0 - smoothstep(0.2, 1.2 + 2.4 * kk, dFoot + (n - 0.5) * 1.4)) * g;
    m = max(m, max(bloom, scar * 0.4 * g)) * keep * (1.0 - hole);
    float run = smoothstep(0.55, 0.9, vnoise(vec2(u * 5.0 + s, y * 0.5 + uTime * 0.9))) * smoothstep(0.0, 0.5, m);
    col = mix(film, vec3(0.55, 0.72, 0.9), 0.5) * m * 0.42 + white * run * 0.35 + white * bloom * 0.5 * keep;
    a = m * 0.4 + run * 0.18 + bloom * 0.25 * keep;
    float lip = exp(-abs(dC + 0.08) / 0.05) * g * keep;   // the crest frosted, where the cold spills over
    col = mix(col, steel, lip * 0.6); a = max(a, lip * 0.5);
  } else if (mode < 2.5) {
    // snow: powder banked against the foot and caught under the crest, specks of it clinging all over
    float bank = (0.35 + 0.7 * kk) * (0.6 + 0.8 * fbm(vec2(u * 0.7 + s, 1.0))) * g;
    float sb = 1.0 - smoothstep(bank - 0.08, bank, dFoot);
    float ledge = (1.0 - smoothstep(0.0, 0.28 * (0.5 + kk) * (0.5 + n), -dC)) * step(dC, 0.0) * g;
    float top = exp(-abs(dFoot - bank) / 0.05) * step(0.02, bank);   // a steel line where the bank meets the glass
    vec2 gi = floor(p * 9.0);
    float speck = step(0.93 - 0.05 * kk, h21(gi + s)) * smoothstep(0.35, 0.0, length(fract(p * 9.0) - h22(gi))) * g;
    float m = max(max(sb, ledge), max(bloom, scar * 0.4 * g)) * keep * (1.0 - hole);
    col = white * 1.1 * m + white * speck * keep; a = m * 0.82 + speck * 0.6 * keep;
    col = mix(col, steel, top * 0.7 * keep); a = max(a, top * 0.6 * keep);
  } else if (mode < 3.5) {
    // hoar crust: the cold darkens the glass towards deep steel, and a thick matte crust of rime grows on it from the
    // foot, the edges and the crest, lit like a relief (a white lit rim, a steel shadowed underside); a blow knocks a
    // ragged hole to the dark glass that grows back; as the hold drains the crust thins and bare dark glass spreads
    float gd = smoothstep(0.0, 0.3, 1.0 - vIntro), gc = smoothstep(0.25, 1.0, 1.0 - vIntro);
    float dark = (0.5 + 0.2 * (1.0 - smoothstep(0.0, 2.5, dFoot)) + 0.08 * kk) * gd * mix(0.6, 1.0, hold);
    float fF = dFoot, fE = dEdge * 1.15, fC = max(0.0, -dC) * 1.9;   // little under the crest, so its gold shows
    float from = min(min(fF, fE), fC);
    float reach = (0.25 + 0.85 * kk) * gc * mix(0.3, 1.0, smoothstep(0.0, 0.75, hold)) * (0.45 + 1.1 * fbm(vec2(u * 0.55 + s * 3.0, y * 0.35)));
    vec2 w = p * 1.3 + s * 5.0; w += (vec2(fbm(w * 0.7), fbm(w * 0.7 + 4.0)) - 0.5) * 1.6;
    float clump = fbm(w * 1.6);
    float H = (1.0 - from / max(reach, 1e-3)) + (clump - 0.5) * 1.4 - knock * 2.0 - scar * 0.25 - hole * 2.0;
    H -= smoothstep(0.5, 0.72, fbm(w * 0.9 + 9.0)) * 0.9;   // gaps: a lacy crust, not a slab
    float crust = smoothstep(0.0, 0.08, H);
    // window-frost feathers growing on out of the crust over the dark glass
    float al = u, ac = fF;
    if (fE < ac) { al = y; ac = fE; }
    if (fC < ac) { al = u + 0.3; ac = fC; }
    float fern = min(1.0, cclFeather(al, ac, 0.55, reach * 1.7, s) + 0.6 * cclFeather(al + 0.17, ac, 0.26, reach * 1.3, s + 5.0)) * (1.0 - crust) * (1.0 - knock);
    // the relief: a normal from the clumps' slope, lit from up and to the left
    float e = 0.07, b0 = fbm(w * 3.1), bx = fbm((w + vec2(e, 0.0)) * 3.1), by = fbm((w + vec2(0.0, e)) * 3.1);
    float shade = clamp(0.55 + ((by - b0) - (bx - b0) * 0.5) * 9.0, 0.0, 1.0);
    // its rim: lit where the crust lies under it (grown from the foot), shadowed where it hangs over it (from the crest)
    float rimBand = smoothstep(0.0, 0.06, H) * (1.0 - smoothstep(0.08, 0.2, H));
    float lit = fF <= min(fE, fC) ? 1.0 : (fC <= fE ? 0.0 : step(0.5, clump));
    vec3 body = mix(vec3(0.1, 0.2, 0.36), vec3(0.5, 0.66, 0.8), shade * 0.75 + 0.1 * smoothstep(0.2, 0.8, H));
    body *= 0.85 + 0.3 * vnoise(p * 14.0 + s);   // matte grain: rime, not glassy ice
    vec3 c = mix(body, mix(steel * 0.6, white * 1.15, lit), rimBand * 0.85);
    float ca = crust * 0.92;
    // the dark glass under it, a little gold where it's bare
    vec3 dk = vec3(0.025, 0.06, 0.15) + vec3(0.05, 0.035, 0.0) * (1.0 - crust);
    col = c * ca + dk * dark * (1.0 - ca); a = ca + dark * (1.0 - ca);
    // white frost on the dark glass: the feathers, and a star struck in where it was hit
    float fw = max(fern * 0.85, starV * keep * (1.0 - crust));
    col = mix(col, white * 1.1, fw); a = max(a, fw * 0.8);
    // the hole's edge flashes white as the crust is knocked off
    col = mix(col, white * 1.4, knockRim * 0.9); a = max(a, knockRim * 0.9);
    // hoar spikes standing up off the crest: leaning, irregular, dark at the root and white at the tip
    float lean = (h21(vec2(floor(u * 4.0 + s), 7.0)) - 0.5) * 1.2;
    float tu = u * 4.0 + s + dC * lean, x = fract(tu), id = floor(tu);
    float th = (0.1 + 0.3 * h21(vec2(id, 3.0))) * (0.4 + 0.6 * kk) * gc * mix(0.3, 1.0, hold);
    float spike = step(-0.03, dC) * step(dC, th * (1.0 - abs(2.0 * x - 1.0)) * (1.0 - abs(2.0 * x - 1.0)));
    vec3 sc = mix(steel * 0.8, white * 1.2, smoothstep(0.0, th, dC + 0.05));
    col = mix(col, sc, spike); a = max(a, spike * 0.95);
  } else {
    // rimed glass: the cold darkens the glass a little towards steel (what's behind stays readable), and fine feathered
    // rime grows only along its pale blue edges and its foot, ragged, further with more runes; most of the pane stays clear.
    // A blow sends frost creeping out from the point over the bare glass, with a short dark-steel pulse; the hoar spikes
    // on the crest grow taller with runes
    float gd = smoothstep(0.0, 0.3, 1.0 - vIntro), gc = smoothstep(0.25, 1.0, 1.0 - vIntro);
    float dark = (0.19 + 0.12 * (1.0 - smoothstep(0.0, 2.5, dFoot)) + 0.06 * kk) * gd * mix(0.6, 1.0, hold);
    float fF = dFoot, fE = dEdge, fC = max(0.0, -dC) * 2.4;   // little under the crest: the spikes carry it there
    float from = min(min(fF, fE), fC);
    float R = (0.18 + 0.93 * kk) * gc * mix(0.3, 1.0, smoothstep(0.0, 0.75, hold)) * (0.35 + 1.3 * fbm(vec2(u * 0.5 + s * 3.0, y * 0.3)));
    float al = u, ac = fF;
    if (fE < ac) { al = y; ac = fE; }
    if (fC < ac) { al = u + 0.3; ac = fC; }
    float clr = (1.0 - hole) * keep;
    vec2 fb = cclBranch(al, ac, 0.55, R * 1.5, s, 1.4), fb2 = cclBranch(al + 0.23, ac, 0.3, R * 1.1, s + 5.0, 1.2);
    float fern = min(1.0, fb.x + 0.6 * fb2.x) * clr, tip = max(fb.y, fb2.y) * clr;
    // a thin rime film hugging the very edge, steel-blue, under the feathers
    float film = (1.0 - smoothstep(0.0, R * 0.45 + 0.02, from + (n - 0.5) * 0.35)) * clr * step(0.01, R);
    float spr = sprV * clr, sprF = sprM * clr, sprW = sprT * clr;
    vec3 dk = vec3(0.03, 0.07, 0.16) + vec3(0.05, 0.035, 0.0);
    vec3 cyan = vec3(0.55, 0.76, 0.92);
    col = dk * dark; a = dark;
    col = mix(col, vec3(0.16, 0.3, 0.5), film * 0.7); a = max(a, film * 0.55);
    // the glass answering a blow: it darkens hard where the frost spreads, then brightens as it catches the light
    col = mix(col, steel * 0.18, dflash); a = max(a, dflash * 0.9);
    col += vec3(0.45, 0.7, 1.0) * glow * 1.5; a = max(a, glow * 0.45);
    // the frosted patch a blow leaves: a pale steel-cyan film the veins grow over
    col = mix(col, vec3(0.32, 0.48, 0.62), sprF * 0.55); a = max(a, sprF * 0.45);
    // the rime pale cyan, white only at its growing tips
    float fw = fern * 0.95;
    col = mix(col, mix(cyan, white * 1.1, tip * fern), fw); a = max(a, fw * 0.9);
    // the frost grown from a blow: crisp steel veins, white at their tips
    col = mix(col, mix(steel * 0.9, white * 1.25, sprW), spr); a = max(a, spr * 0.95);
    // hoar spikes in clusters with gaps, irregular in height and spacing, leaning either way; they stand just above the
    // gold crest line, so it shows between and under them
    float cu = u * 5.0 + s * 3.0, id = floor(cu);
    float on = step(0.42, vnoise(vec2(u * 0.8 + s * 4.0, 2.0))) * step(0.3, h21(vec2(id, 9.0)));
    float lean = (h21(vec2(id, 7.0)) - 0.5) * 2.0;
    float th = (0.05 + 0.45 * pow(h21(vec2(id, 3.0)), 1.6)) * (0.2 + 1.0 * kk) * gc * mix(0.3, 1.0, hold) * on;
    float hz = dC - 0.05;
    float xx = (fract(cu) - 0.5 - (h21(vec2(id, 5.0)) - 0.5) * 0.5) / 5.0 - lean * max(hz, 0.0) * 0.5;
    float wid = (0.032 + 0.028 * h21(vec2(id, 4.0))) * (1.0 - clamp(hz / max(th, 1e-3), 0.0, 1.0));
    float spike = step(0.0, hz) * step(hz, th) * (1.0 - smoothstep(wid * 0.7, wid, abs(xx)));
    float sh = clamp(hz / max(th, 1e-3), 0.0, 1.0);
    vec3 sc = mix(mix(steel * 0.9, cyan, smoothstep(0.0, 0.5, sh)), white * 1.2, smoothstep(0.65, 0.95, sh));
    col = mix(col, sc, spike); a = max(a, spike * 0.95);
  }
  // teeth of rime along the crest, serrated, a dark steel line at their foot (not in snow: its crest is a ledge)
  if (mode < 1.5) {
    float tu = u * 3.0 + s * 3.0, x = fract(tu), id = floor(tu);
    float th = (0.08 + 0.2 * h21(vec2(id, 3.0))) * (0.4 + 0.6 * kk) * g * keep;
    float tooth = step(-0.04, dC) * step(dC, th * (1.0 - abs(2.0 * x - 1.0)));
    col = mix(col, mix(vec3(0.62, 0.84, 0.98), white, step(0.5, x)), tooth); a = max(a, tooth * 0.9);
    float sl = exp(-abs(dC + 0.03) / 0.025) * 0.7 * g * keep;
    col = mix(col, steel, sl * 0.8); a = max(a, sl);
  }
  // the blow itself: a white burst of frost at the point, gone in a few frames
  col += white * flash * (mode > 3.5 ? 0.0 : mode > 2.5 ? 0.6 : 1.6); a = max(a, min(0.9, flash));
  // glints twinkling, stepped (Chilled's 1.7 Hz)
  vec2 gp = p * 3.0, gi2 = floor(gp);
  float glint = step(0.8, h21(gi2 + floor(uTime * 1.7))) * exp(-length(fract(gp) - h22(gi2)) * 22.0) * smoothstep(0.1, 0.4, a) * keep;
  col += vec3(1.2) * glint; a += glint * 0.4;
  return vec4(col, min(a, 0.95));
}
`;

/** The segments as uniforms for the off-glass layers: (ax, az, bx, bz), (ground, kk, vis, hold), (born t, broke t or -1, seed, len). */
const SEG_U = /* glsl */ `
uniform float uNS, uColdM;
uniform vec4 uSegA[${MAX_S}], uSegB[${MAX_S}], uSegC[${MAX_S}];
`;

/** Mist: poured off the crest down the far face and rolling out over the floor, and pooling along the seam. */
const MIST = /* glsl */ `
${SEG_U}
uniform float uTime, uMistN;
Particle emitParticle(float slot, float back) {
  if (slot >= uMistN || uNS < 0.5) return P0();
  float t = uTime - back;
  int i = int(mod(slot, uNS));
  vec4 A = uSegA[i], B = uSegB[i], C = uSegC[i];
  float L = 2.0 + 0.9 * rnd(slot, 1.0);
  float ph = (t + rnd(slot, 2.0) * L) / L, cyc = floor(ph), a = fract(ph), tb = t - a * L;
  if (tb < C.x + 0.2 || (C.y >= 0.0 && tb > C.y)) return P0();
  float key = slot * 7.0 + cyc * 131.0, kk = B.y;
  vec2 P = mix(A.xy, A.zw, rnd(key, 3.0)), dir = normalize(A.zw - A.xy), n = vec2(-dir.y, dir.x);
  float side = dot(n, P - cameraPosition.xz) >= 0.0 ? 1.0 : -1.0;   // the far face
  bool pool = rnd(key, 4.0) < (uColdM > 0.5 && uColdM < 1.5 ? 0.3 : 0.45);
  float y, o, sz, reach = uColdM > 3.5 ? 0.67 : 1.0;   // rimed glass keeps its fog nearer the foot
  if (!pool) {
    float y0 = 4.25 + 0.3 * rnd(key, 5.0);
    float fall = min(1.0, pow(a / 0.72, 1.8));            // it accelerates down the face (cold air is heavy)
    y = mix(y0, 0.22 + 0.15 * rnd(key, 6.0), fall);
    o = side * (0.14 + 0.1 * a + smoothstep(0.62, 1.0, a) * (0.5 + 1.5 * kk) * (0.4 + 0.6 * rnd(key, 7.0)) * reach);
    sz = mix(0.32, 0.85, a) * (0.8 + 0.35 * kk);
  } else {
    float sd = rnd(key, 8.0) < 0.7 ? side : -side;
    y = 0.12 + 0.22 * rnd(key, 9.0) + 0.08 * a;
    o = sd * (0.12 + (0.35 + 1.5 * kk) * pow(a, 0.7) * (0.45 + 0.55 * rnd(key, 10.0)) * reach);
    sz = mix(0.45, 1.15, a) * (0.8 + 0.35 * kk);
  }
  P += n * o + dir * (rnd(key, 11.0) - 0.5) * 0.5 * a;
  Particle p = P0(); p.alive = true;
  p.pos = vec3(P.x, B.x + y, P.y);
  p.size = sz; p.aspect = pool ? 1.6 : 1.15; p.rot = (rnd(key, 12.0) - 0.5) * 0.5;
  float env = smoothstep(0.0, 0.14, a) * (1.0 - smoothstep(0.55, 1.0, a));
  p.col = vec4(a, 0.0, 0.0, env * B.z * mix(0.35, 1.0, B.w) * (0.5 + 0.5 * kk));
  p.data = vec4(rnd(key, 13.0), rnd(key, 14.0), 0.0, 0.0);
  return p;
}`;

const LOOK_MIST = /* glsl */ `
${COLD_RAMP}
uniform float uTime, uMistA;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float n = vnoise3(vec3(uv * 1.7 + data.xy * 9.0, uTime * 0.6 + data.x * 5.0));
  float r = length(uv) * (0.72 + 0.55 * n);
  float m = smoothstep(1.0, 0.25, r);
  // white where it's thick and on top, deep steel in its thin underside: it must read on the pale stone
  vec3 c = coldRamp(clamp(0.3 + r * 0.55 - uv.y * 0.22 + (0.5 - n) * 0.4, 0.0, 1.0));
  float a = m * col.w * uMistA;
  return vec4(c * a, a);
}`;

/** Powder snow sifting down off the crest on both faces, swaying, twinkling on whole steps. */
const FLAKES = /* glsl */ `
${SEG_U}
uniform float uTime, uFlkN;
Particle emitParticle(float slot, float back) {
  if (slot >= uFlkN || uNS < 0.5) return P0();
  float t = uTime - back;
  int i = int(mod(slot, uNS));
  vec4 A = uSegA[i], B = uSegB[i], C = uSegC[i];
  float L = 2.4 + 1.4 * rnd(slot, 21.0);
  float ph = (t + rnd(slot, 22.0) * L) / L, cyc = floor(ph), a = fract(ph), tb = t - a * L;
  if (tb < C.x + 0.3 || (C.y >= 0.0 && tb > C.y)) return P0();
  float key = slot * 5.0 + cyc * 97.0;
  vec2 P = mix(A.xy, A.zw, rnd(key, 23.0)), dir = normalize(A.zw - A.xy), n = vec2(-dir.y, dir.x);
  float side = rnd(key, 24.0) < 0.5 ? -1.0 : 1.0;
  float y = mix(4.1 + 0.6 * rnd(key, 25.0), 0.04, a);
  P += n * side * (0.08 + 0.45 * a * rnd(key, 26.0) + 0.1 * sin(t * 2.1 + key)) + dir * 0.18 * sin(t * 1.6 + key * 1.3);
  Particle p = P0(); p.alive = true;
  p.pos = vec3(P.x, B.x + y, P.y);
  float tw = rnd(key * 3.0 + floor(t * 1.7 * 4.0), 27.0);
  p.size = (0.035 + 0.025 * rnd(key, 28.0)) * (tw > 0.8 ? 1.7 : 1.0);
  p.col = vec4(0.0, 0.0, 0.0, smoothstep(0.0, 0.08, a) * (1.0 - smoothstep(0.85, 1.0, a)) * B.z * mix(0.3, 1.0, B.w));
  return p;
}`;

const LOOK_FLAKE = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float r = length(uv), core = smoothstep(0.55, 0.1, r), ring = smoothstep(1.0, 0.6, r) - core;
  vec3 c = vec3(1.7, 1.85, 2.0) * core + vec3(0.05, 0.14, 0.32) * ring;   // a steel rim, or white is lost on the stone
  return vec4(c, core * 0.9 + ring * 0.55) * col.w;
}`;

/**
 * Bursts: (x, y, z, t0), (nx, nz, type, side), (dx, dz, len, ground), (kk, amp, -, -). type 0 an enemy's hit (powder
 * thrown back out of the far face), 1 an ally's shot through (a plume dragged along with it, n its way), 2 the break
 * (the pane bursts into a cloud of powder that sinks).
 */
const BURST = /* glsl */ `
uniform float uTime, uNE, uBurstM;
uniform vec4 uEvA[${MAX_E}], uEvB[${MAX_E}], uEvC[${MAX_E}], uEvD[${MAX_E}];
Particle emitParticle(float slot, float back) {
  float e = floor(slot / ${PER_E}.0), j = mod(slot, ${PER_E}.0);
  if (e >= uNE) return P0();
  int i = int(e);
  vec4 A = uEvA[i], B = uEvB[i], C = uEvC[i], D = uEvD[i];
  float age = uTime - back - A.w, type = B.z, kk = D.x, amp = D.y;
  float key = floor(A.w * 60.0 + 0.5) * 53.0 + j + e * 7.0;
  bool m4 = uBurstM > 3.5;
  bool puff = rnd(key, 1.0) < (type > 1.5 ? (m4 ? 0.3 : 0.55) : 0.4);
  if (type < 1.5 && j >= ${PER_E}.0 * (0.45 + 0.55 * kk)) return P0();
  if (m4 && type < 0.5 && j >= ${PER_E}.0 * 0.18) return P0();   // rimed glass: a small puff, the frost grows in the glass instead
  vec3 n = vec3(B.x, 0.0, B.y), d = vec3(C.x, 0.0, C.y);
  vec3 o = A.xyz, dirv; float life, spd, tau = 0.16, drop;
  if (type < 0.5) {
    float fs = dot(B.xy, A.xz - cameraPosition.xz) >= 0.0 ? 1.0 : -1.0;   // the far face: where the enemy stands
    float side = rnd(key, 3.0) < (m4 ? 0.85 : 0.55) ? fs : -fs;   // out of both faces, or (rimed glass) off the far face at the enemy
    dirv = normalize(n * side * (0.5 + 0.7 * rnd(key, 4.0)) + d * (rnd(key, 5.0) * 2.0 - 1.0) * 0.9 + vec3(0.0, (rnd(key, 6.0) - 0.1) * 1.3, 0.0));
    spd = (2.2 + 3.2 * rnd(key, 7.0)) * (0.6 + 0.4 * amp) * (0.7 + 0.4 * kk) * (m4 ? 0.55 : 1.0);
    life = puff ? 0.8 + 0.6 * rnd(key, 2.0) : 0.5 + 0.4 * rnd(key, 2.0);
    drop = puff ? 0.5 : 1.8;
  } else if (type < 1.5) {
    o += n * 0.1;
    dirv = normalize(n * (1.0 + 0.6 * rnd(key, 4.0)) + d * (rnd(key, 5.0) - 0.5) * 0.7 + vec3(0.0, (rnd(key, 6.0) - 0.5) * 0.6, 0.0));
    spd = (2.5 + 3.5 * rnd(key, 7.0)) * (0.7 + 0.4 * kk);
    life = puff ? 0.35 + 0.3 * rnd(key, 2.0) : 0.4 + 0.3 * rnd(key, 2.0);
    drop = puff ? 0.3 : 1.2;
  } else {
    o = vec3(A.x, C.w, A.z) + d * (rnd(key, 8.0) - 0.5) * C.z + vec3(0.0, 0.2 + 4.0 * rnd(key, 9.0), 0.0);
    float side = rnd(key, 3.0) < 0.5 ? -1.0 : 1.0;
    if (m4) {
      // blown out sideways, flat over the floor, and flakes falling slowly after
      dirv = normalize(n * side * (0.4 + 0.5 * rnd(key, 4.0)) + d * (rnd(key, 5.0) - 0.5) * 2.4 + vec3(0.0, (rnd(key, 6.0) - 0.6) * 0.3, 0.0));
      spd = (3.5 + 4.5 * rnd(key, 7.0)) * (0.7 + 0.4 * kk); tau = 0.18;
      life = puff ? 0.5 + 0.35 * rnd(key, 2.0) : 1.3 + 0.8 * rnd(key, 2.0);
      drop = puff ? 0.4 : 0.45;
    } else {
      dirv = normalize(n * side * (0.6 + 0.8 * rnd(key, 4.0)) + d * (rnd(key, 5.0) - 0.5) * 0.6 + vec3(0.0, rnd(key, 6.0) * 0.5, 0.0));
      spd = (2.5 + 3.5 * rnd(key, 7.0)) * (0.7 + 0.4 * kk); tau = 0.22;
      life = puff ? 0.8 + 0.6 * rnd(key, 2.0) : 1.0 + 0.6 * rnd(key, 2.0);
      drop = puff ? 0.7 : 1.4;
    }
  }
  if (age < 0.0 || age > life) return P0();
  float al = age / life;
  vec3 pos = o + dirv * spd * tau * (1.0 - exp(-age / tau)) - vec3(0.0, drop * age * age, 0.0);
  pos.y = max(pos.y, C.w + (puff ? 0.15 : 0.03));
  Particle p = P0(); p.alive = true;
  p.pos = pos;
  if (puff) {
    p.size = mix(0.3, 1.0, sqrt(al)) * (type > 1.5 ? (m4 ? 0.35 : 0.6) : type > 0.5 ? 0.55 : 1.0) * (0.8 + 0.3 * kk) * (0.6 + 0.7 * rnd(key, 14.0));
    p.aspect = type > 0.5 && type < 1.5 ? 1.8 : 1.2; p.rot = rnd(key, 10.0) * 6.28; p.stretch = (type > 0.5 && type < 1.5) || (m4 && type > 1.5) ? 0.04 : 0.0;
    p.col = vec4(al, 0.0, 0.0, smoothstep(0.0, 0.06, al) * (1.0 - smoothstep(0.2, 1.0, al)) * (type > 1.5 ? 0.7 : 1.0));
    p.data = vec4(rnd(key, 11.0), rnd(key, 12.0), 0.0, 0.0);
  } else {
    p.size = 0.03 + 0.03 * rnd(key, 13.0); p.stretch = 0.05;
    p.col = vec4(0.0, 0.0, 0.0, 1.0 - smoothstep(0.6, 1.0, al));
    p.data = vec4(0.0, 0.0, 1.0, 0.0);
  }
  return p;
}`;

const LOOK_BURST = /* glsl */ `
${COLD_RAMP}
uniform float uTime;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (data.z > 0.5) {
    float r = length(uv), core = smoothstep(0.6, 0.1, r), ring = smoothstep(1.0, 0.6, r) - core;
    return vec4(vec3(1.8, 1.9, 2.0) * core + vec3(0.05, 0.14, 0.32) * ring, core * 0.9 + ring * 0.5) * col.w;
  }
  float n = vnoise3(vec3(uv * 2.0 + data.xy * 9.0, uTime * 1.2));
  float r = length(uv) * (0.72 + 0.55 * n), m = smoothstep(1.0, 0.3, r);
  vec3 c = coldRamp(clamp(0.1 + r * 0.6 + col.x * 0.35 - uv.y * 0.2 + (0.5 - n) * 0.3, 0.0, 1.0));
  float a = m * col.w * 0.6;
  return vec4(c * a, a);
}`;

/** The floor: frost spreading from the seam (0), a glaze under the pooled mist (1), a drift banked along it (2). */
const FLOOR = /* glsl */ `
${SEG_U}
uniform float uTime;
// coatCold's cclFeather, on the floor
float cclFeatherF(float al, float ac, float S, float reach, float sd) {
  if (ac < 0.0 || reach <= 0.0) return 0.0;
  al += (vnoise3(vec3(ac * 1.3, al * 0.5, sd)) - 0.5) * 0.45 * ac;
  float c = floor(al / S), x = (fract(al / S) - 0.5) * S;
  float t = ac / (reach * (0.4 + 0.6 * fxH3(vec3(c, sd * 13.0, 1.0))));
  if (t > 1.0) return 0.0;
  float spine = exp(-abs(x) / 0.016);
  float bv = fract((ac + abs(x) * 0.85) * 3.2 / S);
  float barb = step(abs(x), S * 0.45 * (1.0 - t)) * (1.0 - smoothstep(0.0, 0.1, min(bv, 1.0 - bv)));
  return max(spine, barb * 0.75) * (1.0 - smoothstep(0.8, 1.0, t));
}
vec4 decal(vec3 wp) {
  vec2 x = wp.xz;
  float best = 1e9, along = 0.0, cap = 0.0; int bi = -1;
  for (int i = 0; i < ${MAX_S}; i++) {
    if (float(i) >= uNS) break;
    vec2 a = uSegA[i].xy, ab = uSegA[i].zw - a;
    float hr = dot(x - a, ab) / max(dot(ab, ab), 1e-4), h = clamp(hr, 0.0, 1.0), d = length(x - a - ab * h);
    if (d < best) { best = d; bi = i; along = h * length(ab) + float(i) * 7.3; cap = abs(hr - h) * length(ab); }
  }
  if (bi < 0 || best > 4.0) return vec4(0.0);
  vec4 B = uSegB[bi], C = uSegC[bi];
  float kk = B.y, hold = B.w, age = uTime - C.x;
  float grow = smoothstep(0.1, 1.0, age);
  float melt = max(C.y >= 0.0 ? smoothstep(0.0, 1.7, uTime - C.y) : 0.0, smoothstep(0.7, 0.0, hold) * 0.6);
  float n = fbm3(vec3(x * 1.1, 3.0)), n2 = vnoise3(vec3(x * 3.7, 1.0));
  float keep = smoothstep(melt - 0.05, melt + 0.1, n2 * 0.55 + n * 0.45) * B.z;
  vec3 steel = vec3(0.04, 0.11, 0.24);
  if (uColdM > 2.5) {
    // a dark damp-blue stain spreading from the seam, a pale rime rim at its broken edge
    float R = (0.55 + 1.3 * kk) * grow;
    float f = best + (n - 0.5) * 1.1 - R;
    float m = (1.0 - smoothstep(-0.3, 0.0, f)) * keep;
    float rim = smoothstep(-0.16, -0.02, f) * (1.0 - smoothstep(-0.02, 0.06, f)) * keep * step(0.05, R) * smoothstep(0.3, 0.55, vnoise3(vec3(x * 2.6, 9.0)));
    float grain = vnoise3(vec3(x * 8.0, 2.0));
    float a = m * (0.3 + 0.08 * grain);
    vec3 c = vec3(0.04, 0.1, 0.22) * a + vec3(0.9, 1.05, 1.2) * rim * 0.55;
    return vec4(c, a + rim * 0.35);
  }
  if (uColdM < 0.5) {
    float R = (0.6 + 1.6 * kk) * grow;
    float f = best + (n - 0.5) * 1.2 - R;
    float m = (1.0 - smoothstep(-0.6, 0.0, f)) * keep;
    float edge = smoothstep(-0.12, 0.0, f) * (1.0 - smoothstep(0.0, 0.12, f)) * keep * step(0.05, R) * smoothstep(0.35, 0.6, vnoise3(vec3(x * 2.3, 7.0)));
    float ac = best - 0.3;   // feathers grow out from the seam's band
    float veins = min(1.0, cclFeatherF(along, ac, 0.7, R * 1.05, C.z) + 0.6 * cclFeatherF(along + 0.2, ac, 0.31, R * 0.75, C.z + 5.0)) * smoothstep(0.0, 0.25, m) * (1.0 - smoothstep(0.0, 0.5, cap));   // none round the ends, where they'd curl into rings
    float grain = vnoise3(vec3(x * 9.0, 3.0));
    float cov = smoothstep(0.35, 0.65, n2 * 0.6 + n * 0.5) * m;
    vec3 c = vec3(0.25, 0.6, 0.95) * 1.5 * (0.24 * cov) + vec3(0.95, 1.1, 1.25) * 1.4 * veins * 0.5 + vec3(1.0) * grain * cov * 0.05;
    float a = 0.24 * cov + veins * 0.22 + 0.08 * m;
    return vec4(mix(c, steel * 0.4, edge * 0.7), max(a, edge * 0.45));
  } else if (uColdM < 1.5) {
    float R = (0.8 + 1.8 * kk) * grow;
    float m = (1.0 - smoothstep(R * 0.4, R, best + (n - 0.5) * 0.9)) * keep;
    float sheen = smoothstep(0.55, 0.8, vnoise3(vec3(x * 1.5, uTime * 0.2))) * m;
    return vec4(vec3(0.2, 0.5, 0.9) * 1.3 * 0.26 * m + vec3(1.0, 1.1, 1.2) * sheen * 0.25, 0.26 * m + sheen * 0.08);
  }
  // the drift: a bank of powder along the foot, a steel shadow at its edge, dust beyond
  float W = (0.3 + 0.55 * kk) * (0.6 + 0.8 * n) * grow;
  float m = (1.0 - smoothstep(W - 0.07, W, best)) * keep;
  float sh = exp(-max(0.0, best - W) / 0.1) * (1.0 - m) * keep * step(0.05, W);
  float dust = step(0.82, vnoise3(vec3(x * 7.0, 4.0))) * (1.0 - smoothstep(W, W + 1.2 * kk + 0.3, best)) * keep;
  vec3 c = mix(vec3(0.75, 0.9, 1.05), vec3(1.25, 1.3, 1.35), smoothstep(0.0, W, W - best + 0.1)) * m * 0.9 + vec3(1.2) * dust * 0.5;
  return vec4(c + steel * sh * 0.2, m * 0.9 + sh * 0.4 + dust * 0.4);
}`;

const v4s = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());

class ColdCoat implements CoatLook {
  readonly id = 2;
  readonly fn = 'coatCold';
  readonly glsl = GLASS;
  readonly uniforms: Record<string, THREE.IUniform> = {
    uColdMode: { get value() { return MODE.v; }, set value(_v: number) { /* the knob owns it */ } },
    uCcN: { value: 0 }, uCcHit: { value: v4s(8) },
  };
  readonly group = new THREE.Group();
  private readonly S = {
    uTime: { value: 0 }, uNS: { value: 0 }, uColdM: { value: 0 },
    uSegA: { value: v4s(MAX_S) }, uSegB: { value: v4s(MAX_S) }, uSegC: { value: v4s(MAX_S) },
  };
  private readonly E = { uNE: { value: 0 }, uEvA: { value: v4s(MAX_E) }, uEvB: { value: v4s(MAX_E) }, uEvC: { value: v4s(MAX_E) }, uEvD: { value: v4s(MAX_E) } };
  private readonly mist = new ParticleBatch({ motion: MIST, look: LOOK_MIST, cap: 900, order: 2, soft: 0.5, uniforms: { ...this.S, uMistN: { value: 0 }, uMistA: { value: 0.45 } } });
  private readonly flakes = new ParticleBatch({ motion: FLAKES, look: LOOK_FLAKE, cap: 700, order: 5, soft: 0.05, uniforms: { ...this.S, uFlkN: { value: 0 } } });
  private readonly bursts = new ParticleBatch({ motion: BURST, look: LOOK_BURST, cap: MAX_E * PER_E, order: 5, soft: 0.3, uniforms: { uTime: this.S.uTime, uBurstM: { value: 0 }, ...this.E } });
  private readonly floor = new GroundDecal({ look: FLOOR, uniforms: { ...this.S }, step: 0.5, order: -1 });

  constructor() {
    this.mist.mesh.name = 'coat.cold.mist'; this.flakes.mesh.name = 'coat.cold.flakes'; this.bursts.mesh.name = 'coat.cold.bursts'; this.floor.mesh.name = 'coat.cold.floor';
    this.group.add(this.floor.mesh, this.mist.mesh, this.flakes.mesh, this.bursts.mesh);
    this.group.name = 'coat.cold';
  }

  update(segs: CoatSeg[], hits: CoatHit[], t: number, heightAt: HeightAt, lights: SpellLights | null): void {
    const mode = Math.round(MODE.v), S = this.S;
    S.uTime.value = t; S.uColdM.value = mode;
    const list = segs.slice(0, MAX_S);
    S.uNS.value = list.length;
    // the blows the glass grows frost from (the pane's own hit list lets go of them sooner than the frost fades)
    let nc = 0;
    for (const h of [...hits].sort((a, b) => a.age - b.age)) {
      if (h.mode >= 2 || h.age > 2.4 || nc >= 8) continue;
      (this.uniforms.uCcHit.value as THREE.Vector4[])[nc++].set(h.x, heightAt(h.x, h.y) + h.h, h.y, t - h.age);
    }
    this.uniforms.uCcN.value = nc;
    this.group.visible = list.length > 0;
    if (!list.length) return;
    let len = 0, kMax = 0, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    list.forEach((s, i) => {
      const kk = Math.max(0.15, Math.min(1, (s.k - 0.4) / 0.6)), mx = (s.ax + s.bx) / 2, mz = (s.ay + s.by) / 2;
      const vis = s.broke >= 0 ? 1 : s.live * Math.max(0, Math.min(1, s.rise));
      S.uSegA.value[i].set(s.ax, s.ay, s.bx, s.by);
      S.uSegB.value[i].set(heightAt(mx, mz), kk, vis, s.hold);
      S.uSegC.value[i].set(t - s.age, s.broke >= 0 ? t - s.broke : -1, s.seed, s.len);
      len += s.len; kMax = Math.max(kMax, kk);
      x0 = Math.min(x0, s.ax, s.bx); x1 = Math.max(x1, s.ax, s.bx); z0 = Math.min(z0, s.ay, s.by); z1 = Math.max(z1, s.ay, s.by);
      // a cool spill at its foot, under the gold
      if (lights && vis > 0 && s.broke < 0) lights.add(mx, heightAt(mx, mz) + 0.5, mz, 0x9fd8ff, (0.6 + 1.2 * kk) * vis * (0.4 + 0.6 * s.hold), 3.5);
    });
    const dens = [[38, 10], [55, 6], [10, 55], [34, 9], [26 + 30 * kMax, 8]][mode] ?? [38, 10];
    this.mist.u.uMistN.value = Math.min(this.mist.spec.cap, Math.round(dens[0] * len * (0.6 + 0.4 * kMax)));
    this.mist.u.uMistA.value = mode === 2 ? 0.42 : mode === 4 ? 0.35 + 0.3 * kMax : 0.55;
    this.bursts.u.uBurstM.value = mode;
    this.flakes.u.uFlkN.value = Math.min(this.flakes.spec.cap, Math.round(dens[1] * len * (0.6 + 0.4 * kMax)));
    this.mist.count = this.mist.spec.cap; this.flakes.count = this.flakes.spec.cap;
    this.floor.heightAt = heightAt;
    this.floor.cover({ x0: x0 - 4, z0: z0 - 4, x1: x1 + 4, z1: z1 + 4 });
    // bursts: the newest hits and passes on these fields, then any break
    const byKey = new Map<string, CoatSeg[]>();
    for (const s of list) { if (!byKey.has(s.key)) byKey.set(s.key, []); byKey.get(s.key)!.push(s); }
    const E = this.E;
    let ne = 0;
    const push = (x: number, y: number, z: number, t0: number, s: CoatSeg, type: number, side: number, amp: number) => {
      if (ne >= MAX_E) return;
      const L = s.len || 1e-3, kk = Math.max(0.15, Math.min(1, (s.k - 0.4) / 0.6));
      E.uEvA.value[ne].set(x, y, z, t0);
      E.uEvB.value[ne].set(s.nx * (type === 1 ? side : 1), s.ny * (type === 1 ? side : 1), type, type === 1 ? 1 : side);
      E.uEvC.value[ne].set((s.bx - s.ax) / L, (s.by - s.ay) / L, L, heightAt(x, z));
      E.uEvD.value[ne].set(kk, amp, 0, 0);
      ne++;
    };
    for (const h of [...hits].sort((a, b) => a.age - b.age)) {
      if (h.age > 1.6) continue;
      const own = byKey.get(h.key);
      if (!own) continue;
      let s = own[0], bd = 1e9;
      for (const o of own) { const d = segDist(o, h.x, h.y); if (d < bd) { bd = d; s = o; } }
      const g = heightAt(h.x, h.y);
      push(h.x, g + h.h, h.y, t - h.age, s, h.mode >= 2 ? 1 : 0, h.mode >= 2 ? h.sign : 0, h.amp);
      if (lights && h.age < 0.2 && h.mode < 2) lights.add(h.x, g + h.h, h.y, 0xd8f4ff, (mode === 4 ? 1 : 2.2) * h.amp * (1 - h.age / 0.2), 3.5);
    }
    for (const s of list) if (s.broke >= 0 && s.broke < 2.2) {
      const mx = (s.ax + s.bx) / 2, mz = (s.ay + s.by) / 2;
      push(mx, heightAt(mx, mz) + 2, mz, t - s.broke, s, 2, 1, 1);
      if (lights && s.broke < 0.3) lights.add(mx, heightAt(mx, mz) + 1.2, mz, 0xd8f4ff, 3 * (1 - s.broke / 0.3), 5);
    }
    E.uNE.value = ne;
    this.bursts.count = ne * PER_E;
  }

  reset(): void { this.group.visible = false; }

  dispose(): void { this.mist.dispose(); this.flakes.dispose(); this.bursts.dispose(); this.floor.mesh.geometry.dispose(); this.floor.material.dispose(); }
}

/** Distance from (x, y) to segment s (sim units). */
function segDist(s: CoatSeg, x: number, y: number): number {
  const dx = s.bx - s.ax, dy = s.by - s.ay, l2 = dx * dx + dy * dy || 1e-6;
  const h = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / l2));
  return Math.hypot(x - s.ax - dx * h, y - s.ay - dy * h);
}

export const COAT_COLD: CoatLook = new ColdCoat();
