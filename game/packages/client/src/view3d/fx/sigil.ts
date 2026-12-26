import * as THREE from 'three';
import { socketHeight, turretDry, turretZap } from './turret';
import { DEVICE, EL, EV, MAX_DEVICES, N_EL, STRUCT, T, glyphFull, glyphRadiusOf, workAdd, type World } from '@wizard-sim/sim';
import { sigilKnobs as K } from './knobs3d';
import { hash, type V3 } from './math';
import { addedEls } from '../../art/infuse';
import type { Batch, RGB } from './standins-batch';
import type { Pal } from './standins';

// Coordinates in hundredths of the seal radius. Stroke the entire drawing
// in passes so crossing cuts share a single bed, without internal borders. Its figure is the leading element's; the
// frame round it, and a line's rails, carry the elements added to it (the canvas's blue).
function engraving(id: number, span: number) {
  const canvas = document.createElement('canvas');
  const extent = 106 + span;
  canvas.width = Math.min(2048, Math.ceil(extent * 4));
  canvas.height = 424;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, 212);
  ctx.scale(canvas.width / (2 * extent), 2);
  ctx.miterLimit = 3;
  const paths: [Path2D, number, boolean, boolean][] = [];
  function cut(path: string, width = 11, copies = 1, frame = false) {
    const p = new Path2D();
    for (let i = 0; i < copies; i++)
      p.addPath(new Path2D(path), new DOMMatrix().rotate(360 * i / copies));
    paths.push([p, width, !width, frame]);
  }
  const diamond = 'M0 -87L87 0 0 87 -87 0Z';
  const ring = 'M10 -89A89 89 0 0 1 89 -10';
  if (span) {
    for (const side of [-1, 1]) {
      const start = Math.min(83, span);
      cut(`M${side * start} 0H${side * span}`, 15, 1, true);
      for (let x = 125; x < span; x += 84)
        cut(`M${side * (x - 23)} -29L${side * x} 0 ${side * (x - 23)} 29`, 10, 1, true);
    }
  }
  switch (id) {
    case EL.fire:
      cut(ring, 11, 4, true);
      cut('M-13 6C-30 -42 8 -43 24 -91C21 -54 -7 -31 13 3L2 13Z', 0, 3);
      cut('M-46 41Q-10 45 13 27L-5 49Q9 56 30 56Q-7 68 -46 41Z', 0, 3);
      break;
    case EL.lightning:
      cut('M-87 -13L-48 -80H-6 M11 -80H47L84 -17 M88 -3L48 80H-43L-69 36', 10, 1, true);
      cut('M24 -99L-26 -36 -1 -39 -26 -12 -55 6 -36 -24 -98 0 -55 -6 -88 52 -17 4 22 -53 0 -49Z M-13 2L53 -30 36 -3 98 -19 30 12 -19 63 26 -10Z', 0);
      break;
    case EL.cold:
      cut(diamond, 9, 1, true);
      cut('M0 0V-43M-16 -56L0 -43 16 -56', 9, 6);
      cut('M-10 -68L0 -60 10 -68', 7, 2);
      break;
    case EL.arcane:
      cut(diamond, 9, 1, true);
      cut('M-55 38L-19 -16 22 0 52 -39', 15);
      cut('M-55 38l23 -3 -25 15 -8 -26Z M-52 -1Q-63 -47 -11 -43Q-46 -36 -52 -1Z', 0, 2);
      cut('M-1 -55l10 -12 M9 -46l10 -12', 6, 2);
      break;
    case EL.water:
      cut(ring, 10, 4, true);
      cut('M-76 10C-38 -58 2 46 76 -10C24 62 -12 -26 -76 10Z', 0);
      cut('M-54 -25Q-19 -65 28 -34L13 -59', 11, 2);
      break;
    case EL.earth:
      cut('M-86 -22L-47 -78H47L86 -22 M86 -7L47 78H-47L-86 -7', 12, 1, true);
      cut('M-69 12L-37 -24 -16 -3 12 -51 62 19 M-36 28L-5 -12 33 27Z M-21 48H21', 11);
      break;
    case EL.life:
      cut(ring, 10, 4, true);
      cut('M0 77V-26L-17 -47 0 -70 17 -47 0 -26 M-36 57L0 35 36 57', 10);
      cut('M0 26Q-51 18 -63 -34Q-12 -30 0 26 M0 26Q51 18 63 -34Q12 -30 0 26', 9);
      break;
    case EL.steam:
      cut(ring, 10, 4, true);
      cut('M-61 32Q0 94 61 32 M-36 17C-69 -21 -17 -22 -34 -50 M0 36C-26 -10 24 -18 1 -73 M36 17C5 -19 58 -25 37 -49', 12);
      break;
    case EL.ice:
      cut(diamond, 10, 1, true);
      cut('M0 -67L21 -13 0 59 -21 -13Z M-51 -17L-24 29 M51 -17L24 29', 10);
      break;
    default:
      cut(diamond, 10, 1, true);
      cut('M0 -64V64 M-43 -23L0 11 43 -23 M-29 29H29', 12);
  }
  // Red is the aperture, green measures distance into the cut, blue marks the frame. Keep
  // the tapered silhouettes at their native width without extra padding.
  ctx.fillRect(-extent, -106, extent * 2, 212);
  ctx.lineJoin = 'round';
  for (const [path, , solid] of paths) {
    if (!solid) continue;
    ctx.fillStyle = 'yellow';
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    for (let i = 8; i >= 1; i--) {
      ctx.strokeStyle = 'rgb(255,' + (60 + i * 24) + ',0)';
      ctx.lineWidth = i * 1.2;
      ctx.stroke(path);
    }
    ctx.restore();
  }
  for (let i = 0; i <= 10; i++) {
    for (const [path, width, solid, frame] of paths) {
      const w = width + (width >= 10 ? (id === EL.earth ? 6 : 11) : 6) - i * 2;
      if (solid || w <= 0) continue;
      ctx.strokeStyle = `rgb(255,${i * 25},${frame ? 255 : 0})`;
      ctx.lineWidth = w * .49;
      ctx.stroke(path);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  return map;
}

const hues: Record<number, number> = {
  [EL.fire]: 0xff2602, [EL.lightning]: 0x414cff, [EL.cold]: 0x00eaff,
  [EL.arcane]: 0xff0059, [EL.water]: 0x008aff, [EL.life]: 0x47eb54,
  [EL.earth]: 0xf69024, [EL.steam]: 0xbacfff, [EL.ice]: 0x63adff,
};

const carvingShader = `
varying vec2 st;
varying vec3 world;
uniform sampler2D cuts;
uniform vec2 axis, size;
uniform vec3 hues[4];
uniform ivec4 kinds; // the lead, then the elements added to it (0 none)
uniform float seed, age, alpha, power, flare, charge;
float rand(vec2 p) {
  vec3 a = fract(p.xyx * vec3(.1031,.1030,.0973));
  a += dot(a, a.yzx + 33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),
             mix(rand(i+vec2(0,1)),rand(i+1.),f.x),f.y);
}
void main(){
  vec2 p=(st-.5)*size;
  // Whose cut this is: the figure's the lead's, the frame shared out between the added elements (frameShare).
  int element=kinds.x; vec3 hue=hues[0]; bool added=false;
  if(kinds.y>0){
    vec3 whose=textureLod(cuts,st,2.6).rgb;
    if(whose.b>.5*whose.r){
      int n=kinds.z==0 ? 1 : kinds.w==0 ? 2 : 3;
      float share=size.x>2.13 ? st.x : fract(atan(-p.x,p.y)/6.2831853);
      int k=1+clamp(int(share*float(n)),0,n-1);
      element=kinds[k]; hue=hues[k]; added=true;
    }
  }
  vec3 eye=cameraPosition-world;
  vec2 slope=vec2(dot(axis,eye.xz),dot(vec2(-axis.y,axis.x),eye.xz))/max(.01,eye.y);
  // Refract the whole cut coherently, with slower independent depth motion.
  float breath=sin(age*1.85+seed);
  vec2 detail=p*1.4;
  vec2 ripple=sin(detail.yx*15.+detail*5.+age*vec2(4.,-3.)+seed);
  if(element==${EL.fire}) ripple+=sin(detail.yx*31.-age*8.+seed)*.65;
  vec2 shift=.066*(1.+.12*breath)*slope/sqrt(1.+dot(slope,slope));
  float chip=smoothstep(.76,.96,noise(detail*35.));
  vec2 uv=st+.003*ripple/size+(.006+.021*chip)*(vec2(noise(detail*29.),noise(detail*32.+4.))-.5)/size;
  vec2 lip=texture2D(cuts,uv).rg;
  float spill=textureLod(cuts,uv,3.6).r;
  if(max(lip.r,spill)<.01) discard;
  // Sample down the sightline. The fraction inside the cut gives
  // the height of the visible stone face above the flowing bed.
  float depth=0.;
  for(int i=1;i<=6;i++)
    depth+=texture2D(cuts,uv-shift/size*(float(i)/6.)).r/6.;
  vec2 bed=texture2D(cuts,uv-shift/size).rg;
  vec2 q=p-shift;
  float t=age;
  float r=length(q);
  float along=abs(q.x)>1. ? q.x*12. : r>.76 ? atan(q.y,q.x)*10. : r*13.;
  if(element==${EL.water} || element==${EL.arcane}) along=q.x*13.-q.y*5.;
  float phase=along-t*(element==${EL.lightning} ? 9. : 3.);
  float wave=.5+.5*sin(phase+1.3*sin(phase*.5+t*.6));
  float core=smoothstep(.02,.57,bed.g/max(.01,bed.r));
  float ridge=abs(bed.g-.58-.18*sin(phase)-.14*sin(phase*2.+q.y*9.));
  float vein=1.-smoothstep(.02,.23,ridge);
  vec3 hot=mix(hue,vec3(1.),.71);
  float mist=0.;
  if(element==${EL.fire}){
    hot=added ? vec3(2.1,.3,.008) : vec3(2.4,.86,.045);   // (redder on a frame, beside Earth's ochre)
    vein+=core*(.09+.28*wave);
  } else if(element==${EL.lightning}){
    vein=vein*.72+core*pow(wave,10.)*1.6;
    hot=vec3(.72,1.,2.);
  } else if(element==${EL.cold} || element==${EL.ice}){
    float facet=abs(fract((q.x+abs(q.y)*.58)*9.)-.5);
    vein=.65*vein+core*(1.-smoothstep(.01,.16,facet));
    mist=spill*noise(p*5.+vec2(t,-t))*.21;
  } else if(element==${EL.arcane}){
    hot=vec3(.95,.18,.32);
    float swirl=noise(q*14.+vec2(-t*1.7,t));
    vein=vein*(.23+wave)+core*swirl*wave*wave;
  }
  float light=power*(1.65+3.*flare);
  vec2 stone=p-shift*depth;
  float seam=fract((stone.x+stone.y*.66)*11.);
  // Project the daytime sun through the aperture in local glyph coordinates.
  vec2 sun=vec2(-.075,.055);
  vec2 ray=vec2(dot(axis,sun),dot(vec2(-axis.y,axis.x),sun));
  float direct=texture2D(cuts,uv+(ray-shift)*depth/size).r;
  vec3 rock=vec3(.78,.41,.19)*(.62+.64*noise(stone*19.))
    *(.58+.42*smoothstep(.01,.12,seam))*(.28+.72*direct);
  vec3 tint=hue;
  if(element==${EL.arcane}) tint=vec3(.64,.024,.13);
  if(element==${EL.lightning}) tint=vec3(.044,.112,.58);
  if(element==${EL.fire}) tint=added ? vec3(.95,.035,.002) : vec3(1.,.115,.006);
  if(element==${EL.earth} && added) tint*=.55;
  vec3 current=tint*(.52+.68*wave)+hot*vein;
  // Bounce the moving current onto the lower stone, leaving the lip sunlit.
  vec3 wall=rock*(1.-.86*depth)+light*depth*depth*(.32*tint+.24*current);
  vec3 pool=vec3(.026,.014,.014)+direct*vec3(.07,.038,.017)
    +light*(.38+.62*core)*current;
  float floorMix=bed.r*smoothstep(.60,.95,depth);
  vec3 color=mix(wall,pool,floorMix);
  color+=light*(mist*vec3(.54,.91,1.)+flare*.32);
  float sheen=smoothstep(.78,1.,sin(dot(detail,vec2(4.,3.))-age*2.3+seed));
  color+=sheen*vec3(.065,.026,.14);
  float edge=mix(lip.r,texture2D(cuts,uv,1.25).r,.32);
  gl_FragColor=vec4(color,alpha*max(edge,spill*.65)*(1.-.07*sheen));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Compensate for the final HDR pass compressing bright currents. Keep sunlit stone steady.
  gl_FragColor.rgb*=mix(1.,pow(charge,1.65),max(floorMix,smoothstep(.22,.93,depth)));
}`;

const engravings = new Map<string, { cuts: THREE.CanvasTexture; samples: [number, number, boolean][] }>();

function cachedEngraving(element: number, span: number) {
  const key = `${element}/${span}`;
  const cached = engravings.get(key);
  if (cached) return cached;
  const cuts = engraving(element, span);
  // Sample the green channel inside the grooves once, including the drag rails.
  const canvas = cuts.image as HTMLCanvasElement;
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
  const samples: [number, number, boolean][] = [];
  for (let j = 5; j < canvas.height; j += 11) {
    for (let i = 5; i < canvas.width; i += 11) {
      const at = 4 * (j * canvas.width + i);
      if (pixels[at + 1] < 118) continue;
      samples.push([(i + .5) / canvas.width - .5, (j + .5) / canvas.height - .5, pixels[at + 2] > 127]);
    }
  }
  const result = { cuts, samples };
  engravings.set(key, result);
  return result;
}

const carvingTemplate = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: `
    varying vec2 st;
    varying vec3 world;
    void main(){
      st=uv;
      world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
  fragmentShader: carvingShader,
});

// Three only acquires a program on render. Keep the first rendered clone alive.
let programOwner: THREE.ShaderMaterial | undefined;

/** One element's cuts: the places it can rise from, and its share of all that rises. */
interface Rising { id: number; pal: Pal; at: V3[]; share: number }
/** Which of `n` added elements the frame carries at (su, sv) from its middle: halves or thirds round a glyph, along a line. carvingShader does the same. */
const frameShare = (su: number, sv: number, line: boolean, n: number): number => {
  const turn = Math.atan2(-su, sv) / (2 * Math.PI), share = line ? su + .5 : turn - Math.floor(turn);
  return Math.min(n - 1, Math.floor(share * n));
};

function carve(d: Device, radius: number, B: Batch) {
  const line = d.type === DEVICE.lineglyph;
  const dx = d.x2 - d.x, dy = d.y2 - d.y;
  const length = line ? Math.hypot(dx, dy) : 0;
  const scale = length ? Math.min(radius * .62, length * .45) : radius;
  const axis = length ? new THREE.Vector2(dx, dy).normalize() : new THREE.Vector2(1, 0);
  const size = new THREE.Vector2(2.12 + length / scale, 2.12);
  const geometry = new THREE.PlaneGeometry(1, 1, Math.ceil(size.x * 5), 10);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = (uv.getX(i) - .5) * size.x * scale + length / 2;
    const v = (uv.getY(i) - .5) * size.y * scale;
    const x = d.x + u * axis.x - v * axis.y, y = d.y + u * axis.y + v * axis.x;
    position.setXYZ(i, x, B.ground(x, y) + .003, y);
  }
  const { cuts, samples } = cachedEngraving(d.lead, length * 50 / scale);
  // What rises from a cut is the element it carries.
  const added = addedEls(d.lead, d.elements.map((e) => e.id)).slice(0, 3);
  const roots: Rising[] = [d.lead, ...added].map((id, k) => ({ id, pal: d.elements.find((e) => e.id === id)?.pal ?? d.palette, at: [], share: !added.length ? 1 : k ? .75 / added.length : .5 }));
  for (const [su, sv, frame] of samples) {
    const u = su * size.x * scale + length / 2;
    const v = sv * size.y * scale;
    const x = d.x + u * axis.x - v * axis.y, y = d.y + u * axis.y + v * axis.x;
    roots[frame && added.length ? 1 + frameShare(su, sv, !!length, added.length) : 0].at.push([x, NaN, y]);
  }
  const material = carvingTemplate.clone();
  material.uniforms = {
    axis: { value: axis }, size: { value: size }, cuts: { value: cuts },
    hues: { value: [0, 1, 2, 3].map((k) => new THREE.Color(hues[k ? added[k - 1] : d.lead] ?? 0xd400ff)) },
    kinds: { value: new THREE.Vector4(d.lead, added[0] ?? 0, added[1] ?? 0, added[2] ?? 0) },
    age: { value: 0 }, alpha: { value: 0 }, power: { value: 0 },
    seed: { value: d.slot * 2.4 },
    charge: { value: 1 }, flare: { value: 0 },
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sigil.carving';
  if (!programOwner) mesh.onAfterRender = () => { programOwner ??= material; };
  return { mesh, radius, roots, dispose() {
    mesh.removeFromParent();
    geometry.dispose();
    if (material !== programOwner) material.dispose();
  } };
}

const FADE_TICKS = 18;
const POWER = { ready: 0, dryChannel: 1, dryIdle: 2 } as const;
const tau = 2 * Math.PI;
const violet: RGB = [0.66, 0, 1],
  lilac: RGB = [2.3, 1.1, 3.5],
  ink: RGB = [0.09, 0.003, 0.17];
const sat = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => sat(v) ** 2 * (3 - 2 * sat(v));
const lit = (c: RGB, k = 1): RGB => {
  const l = k * K.uKBrightness.v;
  return [c[0] * l, c[1] * l, c[2] * l];
};

function glyphRunes(w: World, k: number): number {
  let count = 0;
  for (let i = 0; i < N_EL; i++) if (i !== EL.sigil - 1) count += w.devices.els[k * N_EL + i];
  return count;
}

export function glyphProgress(w: World, k: number): number {
  const v = w.devices;
  const duration = v.charges[k] < glyphFull(w, k) ? STRUCT.glyphRearm : STRUCT.glyphArm;
  return sat(1 - v.timer[k] / T(duration));
}

interface Device {
  carving?: ReturnType<typeof carve>;
  charges: number;
  elements: { id: number; pal: Pal }[];
  /** Element runes in it, and how many times it goes off when new. */
  runes: number; full: number;
  snared?: number;
  powerHistory?: Uint8Array;
  shots?: number[];
  slot: number;
  born: number;
  type: number;
  x: number;
  y: number;
  x2: number;
  y2: number;
  palette: Pal;
  lead: number;
  end: number;
  triggered: boolean;
  radius: number;
}

/** The sim clears the slot on the firing step. Keep the geometry across that edge,
 * including when another device immediately takes the same slot. */
export class Sigil {
  readonly group = new THREE.Group();
  private records: Device[] = [];

  rewind(tick: number): void {
    for (const d of this.records) if (d.born >= tick) d.carving?.dispose();
    this.records = this.records.filter((d) => d.born < tick);
    for (const d of this.records) {
      if (d.shots) d.shots = d.shots.filter(s => s <= tick);
      if (d.end > tick) {
        d.end = Infinity;
        d.triggered = false;
        d.snared = undefined;
      }
    }
  }

  afterStep(w: World, palette: (id: number) => Pal, steam: Pal): void {
    const tick = w.clock[0],
      v = w.devices;
    for (const d of this.records) {
      const k = d.slot;
      if (d.end !== Infinity) continue;
      if (v.type[k] === d.type && v.born[k] === d.born) {
        d.charges = v.charges[k];
        continue;
      }
      d.end = tick;
      d.triggered =
        d.type !== DEVICE.turret && w.events.some((e) => e.kind === 'burst' && e.ev !== EV.dismiss && e.x === d.x && e.y === d.y);
      if (d.triggered && !d.runes) {
        // Javelin pins share the root timer. Match only the body held by this trap.
        const b = w.bodies;
        for (let i = 0; i < b.kind.length; i++) {
          if (!b.kind[i] || b.root[i] < T(STRUCT.snareTime) - 1) continue;
          const dx = d.x2 - d.x,
            dy = d.y2 - d.y;
          const u = d.type === DEVICE.lineglyph ? sat(((b.x[i] - d.x) * dx + (b.y[i] - d.y) * dy) / (dx * dx + dy * dy || 1)) : 0;
          if (Math.hypot(b.x[i] - d.x - u * dx, b.y[i] - d.y - u * dy) <= d.radius + b.r[i]) {
            d.snared = i;
            break;
          }
        }
      }
    }
    for (let k = 0; k < MAX_DEVICES; ++k) {
      const type = v.type[k];
      if (type !== DEVICE.turret && type !== DEVICE.glyph && type !== DEVICE.lineglyph) continue;
      if (this.records.some((d) => d.slot === k && d.end === Infinity)) continue;
      const has = (id: number) => v.els[k * N_EL + id - 1];
      // Snapshot the payload for the dismissal fade, even if the slot is reused.
      const elements = [];
      const pairs = Math.min(has(EL.water), has(EL.fire));
      for (let id = 1; id <= N_EL; id++) {
        if (id === EL.sigil) continue;
        const paired = id === EL.water || id === EL.fire ? pairs : 0;
        if (has(id) > paired || (id === EL.steam && pairs)) {
          elements.push({ id, pal: id === EL.steam ? steam : palette(id) });
        }
      }
      const look = v.look[k] || EL.sigil, lead = pairs && (look === EL.water || look === EL.fire) ? EL.steam : look;
      this.records.push({
        elements,
        charges: v.charges[k],
        slot: k,
        type,
        runes: glyphRunes(w, k), full: glyphFull(w, k),
        born: v.born[k],
        x: v.x[k],
        y: v.y[k],
        x2: v.x2[k],
        y2: v.y2[k],
        lead,
        palette: lead === EL.steam ? steam : palette(lead),
        end: Infinity,
        triggered: false,
        radius: glyphRadiusOf(w, v.owner[k]),
      });
    }
    for (const d of this.records) {
      if (d.type !== DEVICE.turret || d.end !== Infinity) continue;
      // Replayed ticks overwrite predictions. Keep the same rollback margin as shot cues.
      const history = (d.powerHistory ??= new Uint8Array(180 + FADE_TICKS));
      history[tick % history.length] = turretDry(w, d.slot)
        ? (v.chan[d.slot] ? POWER.dryChannel : POWER.dryIdle)
        : POWER.ready;
    }
    for (const e of w.events) {
      if (e.kind !== 'zap') continue;
      const shot = turretZap(w, e);
      if (!shot) continue;
      for (const d of this.records) {
        if (d.type !== DEVICE.turret || d.end !== Infinity || v.owner[d.slot] !== e.who || d.x !== e.x) continue;
        if (d.y === (shot === 'cue' ? e.y2 : e.y)) (d.shots ??= []).push(tick);
      }
    }
    if (!(tick % 60)) {
      for (const d of this.records) if (d.shots) d.shots = d.shots.filter(s => s > tick - 180);
      for (const d of this.records) if (d.end <= tick - 180) d.carving?.dispose();
      this.records = this.records.filter((d) => d.end > tick - 180);
    }
  }

  draw(w: World, B: Batch, time: number, at: (i: number) => [number, number]): void {
    for (const d of this.records) {
      const spent = Math.max(0, time - d.end / 60);
      const i = d.snared;
      if (i !== undefined && spent < STRUCT.snareTime && w.bodies.kind[i] && w.bodies.root[i]) {
        const remaining = w.bodies.root[i] / 60;
        new Chalk(B, ease(remaining / 0.32), 0).bind(...at(i), w.bodies.r[i], spent);
      }
      if (d.carving && spent >= .32) {
        d.carving.dispose();
        d.carving = undefined;
      }
      if (spent > 0.86) continue;
      const age = Math.min(time, d.end / 60) - d.born / 60;
      const turret = d.type === DEVICE.turret,
        line = d.type === DEVICE.lineglyph;
      const live = d.end === Infinity;
      const radius = turret ? 0.94 : live ? glyphRadiusOf(w, w.devices.owner[d.slot]) : d.radius;
      const draw = turret ? sat(age / 0.23) : live ? glyphProgress(w, d.slot) : sat(age / STRUCT.glyphArm);
      const rearming = live && !turret && w.devices.charges[d.slot] < d.full && draw < 1;
      const since = rearming ? draw * STRUCT.glyphRearm : d.triggered ? spent : Infinity;
      const spring = since < 0.31 ? Math.sin((Math.PI * since) / 0.31) : 0;
      const fade = 1 - ease((spent - (turret ? 0.21 : 0.08)) / 0.24);
      const chalk = new Chalk(B, rearming ? 0.48 + 0.52 * draw : fade, spring);
      if (fade && !turret) {
        if (!d.carving || radius !== d.carving.radius) {
          d.carving?.dispose();
          d.carving = carve(d, radius, B);
          this.group.add(d.carving.mesh);
        }
        const u = d.carving.mesh.material.uniforms;
        u.age.value = age + spent;
        u.alpha.value = fade * ease(age / .18);
        const charges = d.charges + (rearming ? 1 - ease((since - .045) / .32) : 0);
        u.charge.value = d.full <= 1 ? 1 : .78 + .22 * sat((charges - 1) / (d.full - 1));
        u.power.value = K.uKBrightness.v * (.48 + .52 * ease(age / STRUCT.glyphArm));
        u.flare.value = spring;
        for (const r of d.carving.roots) riseFromCuts(B, d, r, age + spent, u.alpha.value * u.power.value * u.charge.value);
      }
      if (fade && turret) {
        // Average the last 0.3 s of affordability, independent of render cadence.
        const history = d.powerHistory!;
        const end = Math.min(w.clock[0], d.end - 1);
        let count = 0, idle = 0;
        for (let j = end; j > Math.max(d.born, end - FADE_TICKS); --j) {
          const sample = history[j % history.length];
          if (sample !== POWER.ready) count++;
          if (sample === POWER.dryIdle) idle++;
        }
        const dry = ease(count / FADE_TICKS);
        chalk.plinth(d, radius, draw, dry, time);
        const rise = ease((age - 0.19) / 0.21) * (1 - ease(spent / 0.3));
        chalk.obelisk(d, rise, time, live ? w.devices.chan[d.slot] : 0, dry, ease(idle / FADE_TICKS));
      }
      if (spent || since < 0.86) chalk.dust(d, radius, spent || since, line);
    }
  }
}

function riseFromCuts(B: Batch, d: Device, { id, pal, at: roots, share }: Rising, time: number, power: number): void {
  if (!roots.length || !power) return;
  const seed = d.slot * 137 + d.born * 31 + (id === d.lead ? 0 : id * 53);
  const arc = id === EL.lightning, fire = id === EL.fire;
  const rate = arc ? 1.85 : fire ? 1.25 : id === EL.arcane ? .46 : .68;
  const count = Math.max(1, Math.round(((arc ? 2 : fire ? 4 : 6) + (d.type === DEVICE.lineglyph ? 3 : 0)) * share));
  const pick = (n: number) => roots[Math.floor(hash(n) * roots.length)];
  // Cache terrain height only for points that actually emit.
  const ground = (p: V3) => {
    if (Number.isNaN(p[1])) p[1] = B.ground(p[0], p[2]) + .014;
    return p;
  };
  workAdd('sigil.rise', count);
  for (let i = 0; i < count; i++) {
    const clock = time * rate + hash(seed) + i / count;
    const cycle = Math.floor(clock), key = seed + cycle * 113 + i * 17;
    const f = (clock - cycle) * (arc ? 1.32 : 1.14);
    if (f >= 1) continue;
    const pulse = Math.sin(Math.PI * f), a = Math.sqrt(pulse) * power;
    const [x, h, z] = ground(pick(key));
    const height = .42 + .09 * hash(key + 1);
    const phase = tau * hash(key + 2);
    const at = (u: number, side = 0): V3 => [x + B.right.x * side, h + height * u, z + B.right.z * side];
    if (arc) {
      // Prefer a nearby second cut, with a fresh kink pattern each flash.
      let target = pick(key + 3), error = Infinity;
      for (let j = 0; j < 16; j++) {
        const p = pick(key + 3 + j);
        const delta = Math.abs(Math.hypot(p[0] - x, p[2] - z) - .96);
        if (delta < error) { target = p; error = delta; }
      }
      ground(target);
      const frame = Math.floor(time * 17) * 37 + key;
      const path = Array.from({ length: 9 }, (_, j): V3 => {
        const t = j / 8, lift = Math.sin(t * Math.PI);
        const jitter = (k: number) => (hash(frame + j * 3 + k) - .5) * .21 * lift;
        return [x + (target[0] - x) * t + jitter(0), h + (target[1] - h) * t + height * lift + jitter(1),
          z + (target[2] - z) * t + jitter(2)];
      });
      B.ribbon(B.veilBuf, path, .27, [.032, .11, 1.6], a);
      B.ribbon(B.glowBuf, path, .036, [2, 3, 6], a);
      continue;
    }
    const curl = (t: number) => .085 * Math.sin(phase + t * 7 - f * 6) * Math.sqrt(t);
    const tip = at(f, curl(f));
    if (fire || id === EL.arcane || id === EL.sigil) {
      const hot: RGB = fire ? [3, 1.1, .06] : id === EL.arcane ? [.94, .006, .15] : violet;
      const tint: RGB = fire ? [1.45, .065, .001] : hot;
      const path = Array.from({ length: 10 }, (_, j) => {
        const t = j / 9;
        return at(t * (fire ? .55 + .45 * pulse : .35 + .65 * f), curl(t));
      });
      B.ribbon(B.veilBuf, path, fire ? .41 : .29, tint, a, tint, a * .62, .055);
      B.ribbon(B.glowBuf, path, fire ? .12 : .047, hot, a, tint, a * .58, 0);
      B.blob(B.glowBuf, ...tip, fire ? .041 : .071, hot, a * 2, .55);
      continue;
    }
    if (id === EL.cold || id === EL.ice || id === EL.steam) {
      const mist: RGB = id === EL.steam ? [1, .94, .89] : [.47, 1, 1.45];
      const path = Array.from({ length: 8 }, (_, j) => at(j / 8, curl(j / 8)));
      B.ribbon(B.veilBuf, path, .25, [.08, .58, 1], a, mist, .18 * a, .48);
      B.blob(B.glowBuf, ...tip, .16, mist, a * .8);
      if (id === EL.steam || (id === EL.cold && i % 2)) continue;
      const r = id === EL.ice ? .081 : .063;
      B.quad(B.glowBuf, at(f + r / height, curl(f)), at(f, curl(f) + .035),
        at(f - r / height, curl(f)), at(f, curl(f) - .035), [2, 3, 4], a, [.1, .72, 1], a);
      B.blob(B.glowBuf, ...tip, .065, mist, a * .48);
    } else if (id === EL.water) {
      const drop = (t: number) => at(4 * t * (1 - t), .14 * t * Math.cos(phase));
      B.ribbon(B.glowBuf, [drop(Math.max(0, f - .12)), drop(f)], .003, pal.mid, 0, pal.light, a, .029);
      B.blob(B.glowBuf, ...drop(f), .022, pal.light, a);
    } else if (id === EL.earth) {
      B.tri(B.glowBuf, tip, at(f - .12, curl(f) + .026), at(f - .16, curl(f) - .015),
        pal.light, a, pal.mid, a, pal.deep, a);
    } else {
      B.blob(B.glowBuf, ...tip, .084, pal.mid, a * .6);
      B.blob(B.glowBuf, ...tip, .024, pal.light, a, .4);
    }
  }
}

class Chalk {
  constructor(
    private B: Batch,
    private fade: number,
    private spring: number,
  ) {}

  floor(x: number, y: number): V3 {
    return [x, this.B.gy(x, y) + this.spring * 0.37, y];
  }

  stroke(path: V3[], width = 0.028, strength = 1, color = lilac): void {
    const B = this.B,
      a = strength * this.fade,
      w = width * K.uKWidth.v;
    B.filament(path, w * 0.69, a, lit(color, 1 + this.spring));
  }

  node(p: V3, size: number, color = lilac, strength = 1): void {
    const B = this.B,
      a = this.fade * strength;
    B.blob(B.glowBuf, ...p, size * 3.6, lit(violet), 0.55 * a);
    B.blob(B.glowBuf, ...p, size * 0.73, lit(color, 2), a, 0.26);
  }

  bind(x: number, y: number, size: number, age: number): void {
    const B = this.B, snap = ease(age / 0.21);
    const r = size + 0.64 - 0.55 * snap;
    const h = B.gy(x, y);
    B.ring(B.tintBuf, x, y, 0, r * 1.5, violet, 0.65 * this.fade, ink, 0);
    for (let i = 0; i < 9; i++) {
      const a = i * tau / 9 + age;
      const point = (f: number): V3 => [
        x + r * Math.cos(a + f), h + f * snap, y + r * Math.sin(a + f),
      ];
      const path = [point(0), point(0.32), point(0.64), point(0.96)];
      B.ribbon(B.glowBuf, path, 0.23, lit(violet), this.fade, lilac, 0, 0);
      this.node(point((age + hash(i)) % 1), 0.067);
    }
  }

  plinth(d: Device, r: number, draw: number, dry: number, time: number): void {
    const { x, y, palette } = d, B = this.B, floor = B.floorBuf;
    const power = this.fade * draw * (1 - 0.92 * dry);
    const phase = time * 0.85 + d.slot;
    const pulse = 0.5 + 0.5 * Math.sin(phase * 4);
    const radius = r * ease(draw);
    if (!radius) return;
    B.ring(floor, x, y, 0, radius * 1.18, palette.deep, 0.74 * power, violet, 0);
    B.ring(floor, x, y, 0, radius * (0.36 + 0.09 * pulse), lit(palette.light), power, palette.mid, 0);
    // Counter-rotating broken rings. All edges sample terrain, including the
    // width of the strokes, so they stay flat at shallow camera angles.
    for (let i = 0; i < 4; ++i) {
      const a = i * tau / 4 + phase * 0.46;
      const b = i * tau / 4 - phase;
      const color = d.elements.length ? d.elements[i % d.elements.length].pal : palette;
      B.circle(floor, x, y, radius, 0.036 * K.uKWidth.v, lit(lilac), power * 0.78, a + 0.16, a + tau / 4 - 0.16);
      B.circle(floor, x, y, radius * 0.85, 0.065 * K.uKWidth.v, lit(color.mid, 2), power, b, b + 1.12);
      B.circle(floor, x, y, radius * 0.85, 0.045 * K.uKWidth.v, lit(color.light), power, b, b + 0.24);
      const at = (u: number, v: number): V3 => this.floor(
        x + radius * (u * Math.cos(a) - v * Math.sin(a)),
        y + radius * (u * Math.sin(a) + v * Math.cos(a)),
      );
      const tip = at(1.16, 0), left = at(1, -0.11), right = at(1, 0.11), base = at(0.78, 0);
      B.quad(floor, tip, left, base, right, lit(color.light), power, color.deep, power);
      const p = at(0.65, 0), q = at(0, 0.65);
      B.strip(floor, p[0], p[2], q[0], q[2], 0.033, lit(lilac), power * (0.45 + 0.35 * pulse));
    }
  }

  // Work in the same projected coordinates as the clamps, so the effects
  // follow recoil and remain visible on both sides of the socket.
  aura(d: Device, point: (x: number, y: number, z: number) => V3, scale: number, t: number, spread: number, power: number): void {
    const B = this.B, elements = d.elements;
    if (!power || !elements.length) return;
    for (let i = 0; i < Math.max(2, elements.length); i++) {
      const { id, pal } = elements[i % elements.length];
      const side = i % 2 ? 1 : -1;
      const clock = t + hash(d.slot * 7 + i) * 5;
      const at = (x: number, y: number) => point(side * (x + 12 * spread), y + (i >= 2 ? -48 : 0), 9);
      const mid = lit(pal.mid, 1.7), light = lit(pal.light, 2);
      const puff = (p: V3, r: number, c: RGB, a: number) => B.blob(B.glowBuf, ...p, scale * r, c, a * power);
      if (id === EL.lightning) {
        const frame = Math.floor(clock * 13);
        const jitter = (j: number) => hash(frame * 17 + j) * 24 - 12;
        const path = [at(48, 4), at(72, 21 + jitter(1)), at(57 + jitter(2), 36),
          at(70 + jitter(3), 53), at(42, 63 + jitter(4)), at(22, 83)];
        const a = power * (0.55 + 0.45 * hash(frame));
        B.ribbon(B.veilBuf, path, scale * 28, mid, a);
        B.ribbon(B.glowBuf, path, scale * 4, light, a, light, a, scale);
        B.ribbon(B.glowBuf, [path[2], at(84, 43), at(92 + jitter(5), 31)], scale * 2, light, a, mid, 0);
        continue;
      }
      for (let j = 0; j < 4; j++) {
        const f = (clock * (id === EL.fire ? 1.8 : 0.72) + j / 4) % 1;
        const a = Math.sin(Math.PI * f), sway = Math.sin(clock * 6 + j * 4);
        const x = 52 + 20 * a + 6 * sway;
        if (id === EL.fire) {
          const h = 48 + 51 * a, u = 40 + j * 7;
          const flame = [at(u, 3), at(u + 7, h * 0.33), at(u + 9 * sway, h * 0.64), at(u - 14 + 13 * sway, h)];
          B.ribbon(B.glowBuf, flame, scale * 17, light, power * a, mid, power * a, 0);
          puff(flame[1], 31, mid, a * 0.58);
          puff(at(x + 17 * Math.sin(11 * f + i), 50 + 74 * f), 2 + 3 * a, light, a);
        } else if (id === EL.cold || id === EL.steam) {
          const y = id === EL.cold ? 10 - 63 * f : 18 + 83 * f;
          const p = at(44 + 42 * f + 7 * sway, y);
          puff(p, 23 + 25 * f, mid, a * 0.68);
          puff(p, 15 + 16 * f, light, a * 0.42);
          if (id === EL.cold) puff(at(x, 55 - 115 * f), 4, light, a);
        } else if (id === EL.water) {
          const drop = (u: number) => at(46 + 34 * u, 9 + 140 * u * (1 - u) - 54 * u);
          B.ribbon(B.glowBuf, [drop(f - 0.16), drop(f)], scale, mid, 0, mid, a * power, scale * 10);
          puff(drop(f), 7, light, a);
        } else {
          const y = 117 * f - 52;
          const p = (u: number, v: number) => at(x + u * a, y + v * a);
          if (id === EL.life) {
            for (const [u, v] of [[8, 0], [0, 8]])
              B.ribbon(B.glowBuf, [p(-u, -v), p(u, v)], scale * 5, light, power * a);
            puff(p(0, 0), 21, mid, a);
          } else if (id === EL.arcane) {
            const trail = Array.from({ length: 6 }, (_, k) => at(x - k * k, y - 6 * k));
            B.ribbon(B.glowBuf, trail, scale * 8, mid, power * a, mid, 0);
            puff(trail[0], 8, light, a);
          } else {
            // Long ice splinters and squat, tumbling chips of stone.
            const h = id === EL.ice ? 23 : 9;
            const tip = p(6 * sway, h), base = p(-4 * sway, -h);
            B.tri(B.glowBuf, tip, p(-9, 2), base, light, power, mid, power, pal.deep, power);
            B.tri(B.glowBuf, tip, p(8, -3), base, mid, power, pal.deep, power);
          }
        }
      }
    }
  }

  obelisk(d: Device, rise: number, t: number, channel: number, dry: number, settled: number): void {
    if (!rise) return;
    const B = this.B,
      solid = B.solidBuf,
      pal = d.palette;
    const hover = socketHeight(d.x, d.y, t);
    // Keep a paid channel anchored to its socket until the stream ends.
    const rest = channel ? 0 : settled;
    const height = B.ground(d.x, d.y) + (hover + (1.39 - hover) * rest) * rise;
    const charge = 1 - dry;
    const since = Math.max(0, t - (d.shots?.at(-1) ?? -Infinity) / 60);
    // The blades spring apart at discharge, overshoot on return and brace during a stream.
    const flash = 1 - ease(since / 0.19);
    const kick = ease(since / 0.065) * (1 - ease((since - 0.065) / 0.22))
      - 0.18 * ease((since - 0.21) / 0.1) * (1 - ease((since - 0.31) / 0.17));
    const hold = channel ? ease(channel / 12) * ease(since / 0.16) : 0;
    const spread = kick + hold * (0.45 + 0.09 * Math.sin(13 * t));
    // Build the relief in camera axes so the aperture stays square even at
    // the edge of the view. Its centre is the channel's world-space origin.
    const normal = B.eye.clone().sub({ x: d.x, y: height, z: d.y }).normalize();
    const scale = 0.011 * Math.sqrt(rise);
    // Follow the projected vertical down to the foot on perspective cameras.
    const lean = Math.max(-0.055, Math.min(0.055, (normal.dot(B.right) * normal.y) / B.up.y));
    const tilt = lean + 0.035 * charge * Math.sin(3.25 * t + d.slot) + 0.13 * kick;
    const point = (u: number, y: number, z = 0): V3 => {
      const x = u - tilt * y;
      return [
        d.x + scale * (B.right.x * x + B.up.x * y + normal.x * z),
        height + scale * (B.right.y * x + B.up.y * y + normal.y * z),
        d.y + scale * (B.right.z * x + B.up.z * y + normal.z * z),
      ];
    };
    this.aura(d, point, scale, t, spread, charge * rise);
    const edge = (path: V3[], width = 1, power = 0.8) =>
      B.ribbon(B.glowBuf, path, width * scale, lit(lilac), power * charge, lit(lilac), power * charge);
    const glow = (p: V3, r: number, color: RGB, a: number) => B.blob(B.glowBuf, ...p, scale * r, lit(color), a * charge);
    const cool = (c: RGB, stone: RGB): RGB => dry ? [
      c[0] * charge + stone[0] * dry, c[1] * charge + stone[1] * dry, c[2] * charge + stone[2] * dry,
    ] : c;
    const amethyst = cool(lit(pal.deep, 0.7), [0.055, 0.044, 0.09]),
      pink = cool(lit(pal.light, 1.4), [0.47, 0.43, 0.57]),
      crystal = cool(lit(pal.mid, 1.35), [0.18, 0.145, 0.25]);
    const breath = (hover - 1.76) * 5 * charge;
    for (const sign of [1, -1]) {
      const top = sign > 0;
      const h = top ? 128 : 89;
      const shoulder = h - 42;
      const p = (x: number, y: number, z = 0) => point(x, sign * (y + 9 * spread - 6 * dry), z);
      glow(p(0, shoulder, -12), 55, crystal, 0.35);
      for (const side of [-1, 1]) {
        const cut = (x: number, y: number, z = 0) => p(side * x, y, z);
        const left = side < 0;
        // The inset face has a chevron at both ends. A raised ridge
        // separates it from the long polished facets and split crown.
        const a = cut(0, 29),
          b = cut(23, 8),
          c = cut(17, shoulder - 7),
          e = cut(0, h - 23);
        const f = cut(31, 12, -6),
          g = cut(25, shoulder, -6),
          tip = cut(0, h, -6);
        B.quad(solid, a, b, c, e, amethyst, 1, ink, 1);
        const ridge = cut(24, shoulder * 0.64, -2);
        B.tri(solid, b, f, ridge, ink, 1, crystal, 1, amethyst, 1);
        B.tri(solid, f, g, ridge, amethyst, 1, left ? pink : ink, 1, ink, 1);
        B.tri(solid, g, c, ridge, left ? crystal : ink, 1, pink, 1, amethyst, 1);
        B.tri(solid, c, b, ridge, amethyst, 1, left ? pink : ink, 1, crystal, 1);
        edge([b, ridge, g], 0.65, 0.54);
        B.quad(solid, c, g, tip, e, left ? crystal : ink, 1, left ? pink : crystal, 1);
        B.tri(solid, b, f, cut(27, 4, -5), pink, 1, amethyst, 1, ink, 1);
        edge([b, c, e], 0.85, left ? 0.93 : 0.56);
        edge([f, g, tip], 0.85, 0.55);
        edge([b, a], 1.7);
        // Split side clamps leave a sliver of daylight beside the blade.
        const clamp = (x: number, y: number, z = 0) =>
          point(side * (x + 3 + 3 * breath + 14 * spread - 6 * dry), sign * y, z);
        const u = clamp(34, 20),
          v = clamp(36, 39),
          w = clamp(47, 28),
          k = clamp(41, 24, 4);
        B.tri(solid, u, v, k, ink, 1, crystal, 1, amethyst, 1);
        B.tri(solid, v, w, k, pink, 1, crystal, 1, ink, 1);
        B.quad(solid, k, w, clamp(51, 0), clamp(41, 0, 4), crystal, 1, ink, 1);
        B.quad(solid, u, k, clamp(41, 0, 4), clamp(37, 0), ink, 1, amethyst, 1);
        edge([v, k, clamp(41, 0, 5)], 0.9);
        B.tri(solid, clamp(35, 0, 6), clamp(48, 10, 6), clamp(59, 0, 6), ink, 1, top ? pink : crystal, 1, crystal, 1);
        edge([clamp(40, 0, 7), clamp(48, 5, 7), clamp(56, 0, 7)], 1.2);
        edge([clamp(35, 0, 7), clamp(48, 10, 7), clamp(59, 0, 7)]);
      }
      const power = 0.85 + breath * 0.13 + flash * 0.9 + hold * 0.24;
      const rune = (y: number, r: number, closed: boolean) => {
        const path = [p(-r, y, 1), p(0, y + r, 1), p(r, y, 1)];
        if (closed) path.push(p(0, y - r, 1), path[0]);
        this.stroke(path, 2.8 * scale, power * charge);
        glow(p(0, y, 2), 19, pink, 0.19);
      };
      if (top) {
        rune(46, 9, true);
        rune(73, 7, true);
        rune(79, 7, false);
        edge([p(-10, 31, 1), p(0, 39, 1), p(10, 31, 1)], 2);
        glow(p(0, 60, 2), 3, lilac, 1);
      } else {
        rune(34, 8, false);
        rune(41, 8, false);
        rune(54, 6, false);
      }
    }

    // Four mitred rails around the open socket. The jewel turns about
    // its vertical axis, keeping its poles aligned with the two blades.
    const spin = t * 2.4 + d.slot;
    const radius = 21 + breath + (channel ? 1 : 0) - 6 * dry;
    if (dry) B.quad(solid, point(0, 24, -2), point(24, 0, -2), point(0, -24, -2), point(-24, 0, -2), ink, dry);
    const ember = 0.14 + 0.12 * Math.sin(4 * t + d.slot);
    const mid = cool(pal.mid, [0.035, 0.02, 0.06]), deep = cool(pal.deep, [0.01, 0.005, 0.02]);
    for (let i = 0; i < 4; i++) {
      const corner = (j: number, r: number, z: number) => point(Math.cos((j * tau) / 4) * r, Math.sin((j * tau) / 4) * r, z);
      const rail = (r: number, z: number, inner: number, depth: number, color: RGB, shade: RGB) =>
        B.quad(solid, corner(i, r, z), corner(i + 1, r, z), corner(i + 1, inner, depth), corner(i, inner, depth), color, 1, shade, 1);
      rail(35, 2, 29, 7, ink, i < 2 ? pink : amethyst);
      rail(29, 7, 23, 2, i < 2 ? amethyst : pink, ink);
      edge([corner(i, 29, 8), corner(i + 1, 29, 8)], 1.35);
      const equator = (j: number) => {
        const a = spin + (j * tau) / 4;
        return point(radius * Math.cos(a), 0, radius * Math.sin(a));
      };
      // A narrow reflection travels across the front as each edge turns past.
      const front = Math.sin(spin + (i * tau) / 4);
      if (front > 0) {
        const ridge = point(radius * Math.cos(spin + (i * tau) / 4), 0, radius * front + 1);
        B.ribbon(B.glowBuf, [point(0, radius, 1), ridge, point(0, -radius, 1)], scale * 1.5, lit(pal.light, 2), front * charge);
      }
      const shine = Math.max(0, Math.sin(spin + ((i + 0.5) * tau) / 4 - 0.56)) ** 6;
      for (const sign of [-1, 1]) {
        const pole = point(0, sign * radius);
        const a = equator(i),
          b = equator(i + 1);
        const facet: V3 = [(a[0] + b[0] + pole[0]) / 3, (a[1] + b[1] + pole[1]) / 3, (a[2] + b[2] + pole[2]) / 3];
        const light = lit(pal.light, (0.27 + shine * 3) * charge + ember * dry);
        B.tri(solid, a, b, facet, deep, 1, mid, 1, light, 1);
        B.tri(solid, a, pole, facet, mid, 1, deep, 1, lit(pal.mid, (1.3 + shine * 4) * charge + ember * dry), 1);
        B.tri(solid, b, pole, facet, deep, 1, mid, 1, light, 1);
      }
    }
    const spark = point(0, 0, 26);
    if (dry) B.blob(B.glowBuf, ...spark, scale * 9, lit(pal.mid, 2), dry * ember * 2);
    glow(spark, 49 + flash * 44, pal.mid, 0.22 + hold * 0.2 + flash * 0.72);
    glow(spark, 6 + hold * 3 + 15 * flash, lit(pal.light, 3), 1);
    glow(spark, 3.5, [5, 5, 5], 1);
    if (rise < 1) glow(spark, 86, lilac, Math.sin(Math.PI * rise));
  }

  dust(d: Device, r: number, t: number, line: boolean): void {
    for (let i = 0; i < 36; ++i) {
      const f = hash(i),
        a = tau * f,
        progress = sat((t - hash(i + 71) * 0.2) / 0.66);
      const x = d.x + (line ? f * (d.x2 - d.x) : Math.cos(a) * r) + progress * (0.65 - hash(i + 15));
      const y = d.y + (line ? f * (d.y2 - d.y) : Math.sin(a) * r) + progress * (hash(i + 42) - 0.5);
      const h = this.B.gy(x, y) + progress * (0.36 + hash(i + 50));
      if (progress < 0.6)
        this.stroke(
          [
            [x, h, y],
            [x - 0.11 * Math.sin(a), h + 0.05 * progress, y + 0.11 * Math.cos(a)],
          ],
          0.021,
          1 - progress / 0.6,
        );
      this.B.blob(this.B.glowBuf, x, h, y, 0.026, lit(i % 2 ? violet : lilac), Math.sin(progress * Math.PI), 0.6);
    }
  }
}
