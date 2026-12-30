/**
 * A face that moves without bones or shapes of its own (face-look.ts): the paint, seen flat from the front in the rest pose (`faceMap`), is bent in the
 * fragment shader (lids, lips, brows), and the lips and the chin follow it in the vertex shader. why: code/2026-12-30-faces-bend-their-paint
 *
 * All in the picture's own measure, 0..1 across and down it; a curve is five heights at even steps from its left end to its right.
 * faceAt: the picture's middle and half its size in the model's units, and how far back it is still face. jawZ: how far back it is still mouth;
 * jawDrop: how far the chin goes down, 1 for most, less where few points round the mouth would pull its line crooked.
 * faceMove: shut eyes 0..1, open mouth 0..1.2, its width (1 as painted). faceMood: smile, brows up. lid: how much skin over the eye comes
 * down with the lid, how much of that is lashes, and how far forward it is still eye (a thick cheek can hide the lower lid); 0: a plain dark eye, which is squeezed to a line.
 */
export const FACE_VERT = /* glsl */ `uniform vec4 faceAt; uniform vec3 faceMove; uniform vec3 mouthAt; uniform vec2 faceMood, lipX; uniform float jawZ, jawDrop; varying vec3 vFace;
vec3 faceLips(vec3 p) {
  float c = 0.5 * (lipX.x + lipX.y), h = 0.5 * (lipX.y - lipX.x), w = faceMove.z * (1.0 + 0.1 * faceMood.x), wide = 1.6, y = 0.5 - (p.y - faceAt.y) / (2.0 * faceAt.z);
  float t = ((p.x - faceAt.x) / (2.0 * faceAt.z) + 0.5 - c) / h, a = abs(t);
  if (a >= wide || p.z < jawZ) return p;
  float k = 1.0 - smoothstep(0.07, 0.13, abs(y - mouthAt.y)), to = a < 1.0 ? a * w : w + (a - 1.0) * (wide - w) / (wide - 1.0);
  p.x += k * sign(t) * (to - a) * h * 2.0 * faceAt.z;
  p.y += k * faceMood.x * 0.035 * (min(a * a, 1.3) - 0.35) * (1.0 - smoothstep(1.0, wide, a)) * 2.0 * faceAt.z;
  return p;
}
vec3 faceJaw(vec3 p) {
  float x = (p.x - faceAt.x - (mouthAt.x - 0.5) * faceAt.z * 2.0) / (faceAt.z * 0.62), y = (faceAt.y + faceAt.z - p.y) / (2.0 * faceAt.z);
  float k = exp(-x * x * 0.7) * smoothstep(mouthAt.y, mouthAt.y + 0.12, y) * (1.0 - smoothstep(mouthAt.z, mouthAt.z + 0.1, y)) * smoothstep(jawZ, jawZ + 0.2 * faceAt.z, p.z);
  k *= jawDrop;
  p.y -= k * faceMove.y * 0.24 * faceAt.z; p.z -= k * faceMove.y * 0.1 * faceAt.z;
  return p;
}`;
export const FACE_FRAG = /* glsl */ `varying vec3 vFace; uniform sampler2D faceMap; uniform vec4 faceAt; uniform vec3 faceMove; uniform vec3 lid; uniform vec2 faceMood, eyeX[2], lipX; uniform float lidUp[10], lidLow[10], lips[5], browY;
float curve5(float c[5], float u) {
  float f = clamp(u, 0.0, 1.0) * 4.0; int i = int(min(floor(f), 3.0)); float t = f - float(i);
  float a = c[i], b = c[i + 1], m0 = i > 0 ? 0.5 * (b - c[i - 1]) : b - a, m1 = i < 3 ? 0.5 * (c[i + 2] - a) : b - a, t2 = t * t, t3 = t2 * t;
  return a * (2.0 * t3 - 3.0 * t2 + 1.0) + m0 * (t3 - 2.0 * t2 + t) + b * (3.0 * t2 - 2.0 * t3) + m1 * (t3 - t2);
}
/** The colour at p of a face as it is held now, and how much of it goes over the model's own paint. */
vec4 face(vec3 p) {
  vec2 q = vec2((p.x - faceAt.x) / (2.0 * faceAt.z) + 0.5, 0.5 - (p.y - faceAt.y) / (2.0 * faceAt.z)), gx = dFdx(q), gy = dFdy(q), s = q;
  // (a face at rest, and all of the body that is no face, are done here)
  if (faceMove.x + faceMove.y + abs(faceMove.z - 1.0) + faceMood.x + faceMood.y == 0.0 || p.z < faceAt.w || abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5) return vec4(0.0);
  float px = max(0.004, length(vec2(gx.y, gy.y)) * 1.2), inside = 0.0; vec3 in3 = vec3(0.0);
  float bx = abs(q.x - 0.5), by = (q.y - browY) / 0.05;
  s.y += exp(-by * by) * (1.0 - smoothstep(0.24, 0.29, bx)) * faceMood.y * 0.05;
  for (int e = 0; e < 2; e++) {
    float u = (q.x - eyeX[e].x) / (eyeX[e].y - eyeX[e].x);
    if (u <= 0.0 || u >= 1.0 || faceMove.x == 0.0 || (lid.x > 0.0 && p.z > lid.z)) continue;
    float up[5], lo[5]; for (int k = 0; k < 5; k++) { up[k] = lidUp[e * 5 + k]; lo[k] = lidLow[e * 5 + k]; }
    float U = curve5(up, u), L = max(curve5(lo, u), U);
    if (lid.x == 0.0) {
      // a plain dark eye is squeezed to a line, with the cheek's skin where it was
      if (q.y < U || q.y > L) continue;
      float mid = mix(U, L, 0.6), at = mid + (q.y - mid) / (1.0 - 0.84 * faceMove.x);
      s.y = at > U && at < L ? at : L + 0.012 + 0.1 * (L - q.y);
      continue;
    }
    float top = U - lid.x, E = mix(U, L + 0.004, faceMove.x);
    if (q.y > top && q.y < E) {
      // the lashes keep their thickness on the way down, and the clean skin over them stretches after them
      float band = lid.y, clean = U - band, b1 = mix(band, min(band, 0.024), faceMove.x), edge = E - b1;
      s.y = q.y > edge ? clean + (q.y - edge) * band / b1 : top + (q.y - top) * (clean - top) / (edge - top);
    }
  }
  float c = 0.5 * (lipX.x + lipX.y), h = 0.5 * (lipX.y - lipX.x), w = faceMove.z * (1.0 + 0.1 * faceMood.x), ax = abs(q.x - c) / h, wide = 1.6;
  if (ax < wide) {
    // the painted corners come along as the mouth narrows, and the cheek stretches after them
    float from = ax < w ? ax / w : 1.0 + (ax - w) * (wide - 1.0) / (wide - w), t = from * sign(q.x - c), far = abs(t), small = clamp(h * 7.0, 0.55, 1.15);
    float M0 = curve5(lips, 0.5 + 0.5 * t), even = curve5(lips, 0.5 - 0.5 * t), side = 1.0 - smoothstep(1.0, wide, far), bend = -faceMood.x * 0.035 * (min(t * t, 1.3) - 0.35) * side;
    // a wry line opens to an even mouth, a grin or a frown to a flatter one, and one seen from far off opens further, or nobody would see it
    float opens = min(1.0, faceMove.y * 1.5), M = mix(mix(M0, 0.5 * (M0 + even), opens * 0.7), curve5(lips, 0.5) - 0.004, opens * 0.45 * side) + bend;
    float gap = small * min(0.17, faceMove.y * 0.105 * (1.0 + clamp((px - 0.008) * 40.0, 0.0, 0.9))) * pow(max(0.0, 1.0 - t * t), mix(0.45, 0.62, smoothstep(0.65, 0.95, faceMove.z)));
    float gu = M - gap * 0.22, gl = M + gap * 0.78, reach = 0.18 * min(1.0, small + 0.2), dy = q.y - M, sx = mix(q.x, c + t * h, 1.0 - smoothstep(0.07, reach, abs(dy)));
    if (q.y > gu && q.y < gl && gap > 0.002) {
      float v = (q.y - gu) / (gl - gu), d = min(q.y - gu, gl - q.y);
      in3 = mix(vec3(0.38, 0.11, 0.10), vec3(0.26, 0.06, 0.06), smoothstep(0.0, 0.5, v));
      in3 = mix(in3, vec3(0.93, 0.88, 0.78), (1.0 - smoothstep(0.0, 0.003, q.y - gu - 0.018 * sqrt(max(0.0, 1.0 - pow(far / 0.72, 4.0))))) * smoothstep(0.030, 0.05, gap) * (1.0 - smoothstep(0.66, 0.72, far)));   // teeth, rounded off at the ends
      in3 = mix(in3, vec3(0.74, 0.28, 0.25), smoothstep(0.0, 0.012, q.y - (gl - 0.028 * (1.0 - t * t * 1.6))) * smoothstep(0.04, 0.07, gap));   // tongue
      inside = smoothstep(0.0, max(0.004, px * 0.4), d) * smoothstep(0.0, max(0.006, px * 0.6), gap);
      s = vec2(sx, M0);
    } else if (abs(dy) < reach) {
      // the painted lips are pushed off the line, and what is further away less so (added to what the lids and brows did: big mouths reach up to them)
      float at = q.y <= gu ? gu : gl, end = q.y <= gu ? M - reach : M + reach;
      s += vec2(sx, mix(q.y, mix(end, M0, (q.y - end) / (at - end)), side)) - q;
    }
  }
  vec3 col = textureGrad(faceMap, vec2(s.x, 1.0 - s.y), gx, gy).rgb;
  float moved = smoothstep(0.0, 0.002, max(abs(s.x - q.x), max(abs(s.y - q.y), inside)));
  return vec4(mix(col, in3, inside), moved * smoothstep(faceAt.w, faceAt.w + 0.07 * faceAt.z, p.z));
}`;
