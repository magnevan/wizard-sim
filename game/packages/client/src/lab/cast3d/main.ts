/**
 * The 3D VFX Lab (cast3d.html, dev only): any spell cast through the real sim by a real wizard on a flat paved floor,
 * drawn by the 3D game's own effects (view3d/spells3d.ts: Fire in look B, everything else as its stand-in,
 * view3d/fx/standins.ts) and bodies (view3d/bodies.ts), at the game camera (28° lens, 46° down, from the south). The
 * pixel VFX Lab's way of naming a spell carries over, so each family can be built and judged here.
 *
 *   ?spell=fire,fire/force   the runes pressed (joined by , or +; 'ice' is pressed as Water then Cold), then the cast
 *                            (demo.ts: force, area, place, self, weapon, drag, hold, holddrag, burstheld, ringheld,
 *                            guard (block a practice bolt), parry (catch it early); with nothing queued strike, heavy, special, channel, retreat, block)
 *   &form=place              the cast, when ?spell= doesn't say it
 *   &n=3                     that many presses: the spell's, then more of the first (or cut short)
 *   &t=0.4                   seconds after the spell went off (its cast event; t = 0), frozen there (default 0.4)
 *   &aim=x,y                 where the wizard aims (sim u; the caster stands at -4, 0 and the goblins round 1.5, 0)
 *   &scene=crowd             crowd (the pixel VFX Lab's: a brute and ten goblins held round the target, the default),
 *                            sparse (the old four goblins), empty, ward (incoming bolts, &wallhp=0.04 to drain), attack (a warband winding up
 *                            its attacks at the caster: the telegraphs), melee (three in a weapon's reach ahead), ring (four all round the caster), mob (a dozen round the caster, a scratch from dying), partner (a second wizard 2 u ahead: the Link), range (four 8 to 10 u ahead: the bow), ice (two goblins and a brute, apart: with &frozen=1, the ice giving after 3 s)
 *   &rings=-4,0;3:4;5:7     raiders in rings of radius r round a point, n to a ring (r:n), instead of the scene's own
 *   &cool=0.5                one of the caster's Bindings cooling, back 0.5 s into the run (its spark)
 *   &bound=1                 every Binding cooling, so a Sigil is refused
 *   &conc=0                  the caster's Concentration pinned at that share of its headroom over the reserve (0 or less:
 *                            none, so a Shield is refused)
 *   &warded=1               the second wizard (scene=partner) wears a ward, so a Siphon has something to strip
 *   &ally=1,0                where that second wizard stands (sim u; default -2,0)
 *   &worn=0.3                a coated field or rock wall starts with that share of its coat or health, of its full amount
 *   &hit=1                   the sim's hit shapes dotted over it in white (spray cones, beam lines, missiles and their
 *                            flight, zones, area rings), to check the stand-ins against
 *   &view=16                 ground in view top to bottom, u (the game shows 26)
 *   &standins=all            Fire's spray and floor, the Arcane beam and the Frost ring as stand-ins too (else fire.ts, arcane.ts, cold.ts)
 *   &impact=b                the Arcane beam's impact variant: a (restrained, the default) or b (the fuller burst)
 *   &undying=1               the goblins take hits but never die (a held beam stays on its target)
 *   &burn=1                  every goblin kept burning (and alive), whatever is cast: to judge Burning on bodies
 *   &burn=scald              the same with a scald, steam's burn
 *   &frozen=1                every goblin frozen until the cast goes off, then left to thaw: to judge a shatter (Earth on the frozen)
 *   &scene=knock             a wizard and a brute, nothing cast: &knock=0.6@0,1.5@2 knocks both down for that long at that
 *                            time (s), pushed &push=x,y (sim u/s; default 6,0); knock=out@1 is out of health for 1 s, die@1 kills the goblins;
 *                            &gear=fire,bulwark gives the wizard that conjured weapon and guard; scene=knockband has
 *                            the smaller goblins and the ally soldier instead of the brute
 *   &look=x,y                the camera centred on that point (sim u; default between the caster and the goblins)
 *   &sweep=1                 the aim swings either way of its target after the cast (a beam following a turning caster)
 *   &move=1                  the caster walks east from 0.2 s before the spell goes off (a nova follows its caster)
 *   &clip=1                  for film: the world is run to t (default -0.1) and drawn; window.__seek(t) then steps it on
 *                            to any later t and draws that (window.__ready is set after each)
 *   &sheet=channels          a contact sheet instead: one tile per spell of a group (channels, missiles, areas, places,
 *                            walls, self, sigil, weapons, previews, all), or &spells=a;b;c (a recipe each, `|t` after it
 *                            for its own moment); &cols=4, &tile=480x300
 *   &fxoff=floor.gas         named parts of the effects not drawn (dev-options.ts, view3d/fx-off.ts)
 *   &knobs=id:v,id:v         effect knobs over their saved values (view3d/fx/knobs3d.ts); window.__knobs.list() names them
 *   &floor=lawn              the floor: paving (default), cobble, plaza, road, lawn, dirt, sand, rock, deck, or a flat
 *                            grey, dark or light
 *   &puddle=1,0,1.6           water already standing on the floor: x, y, radius (to boil, freeze or wade in)
 *   &ice=1,0,1.6              the same, frozen
 *   &hill=0.4,0              the floor on a hillside: how much it rises for each u east (away from the caster, uphill)
 *                            and south; &hill=crest:1.5:8 a round hilltop that high and that wide (u) between the caster and
 *                            the goblins, a hollow with a minus. The caster always stands at height 0
 *   &mood=night              the light: day (default), dusk or night (the lab only)
 *   &loop=9                  live: the loop's length (s; default 4), for a long run of inputs (?spell=sigil+fire/weapon;pilot)
 *   &hold=2 | forever        (the Studio) a held cast's button down that long, or never let go (no loop end)
 *   &studio=1                the VFX Studio (studio.ts): a side panel to tune the live cast by hand (time, layers, knobs,
 *                            A/B, context, check views, a note to Claude)
 * Live (no ?t= and no sheet): the cast loops every 4 s. With ?t= (or ?clip=1) the page is frozen: it draws that moment
 * once and nothing moves until a script calls window.__seek(t), the same cast drawn at t (stepping on from the frame
 * shown, or again from the start for an earlier t); window.__fxoff('a,b') switches parts off and draws it again, and
 * window.__setKnobs({ id: v }) sets knobs and draws it again (it returns the ids it didn't know).
 * window.__ready is set once a frozen frame or sheet is drawn (cleared while __seek works); window.__lab holds the
 * stand-ins' triangle counts. Every step is shown to the fire floor (Spells3D.watchFloor), so a frozen frame or a tile
 * draws each cell at its true age, and each tile starts from its own world (Spells3D.reset). scripts/fx-sheet.mjs
 * drives all of this: frame sheets and clips, one server and one browser for a batch.
 */
import * as THREE from 'three';
import {
  AIM_UNIT, ARCH, BTN, EL, GUARD, KIND, KEYED_EL, MAX_SEATS, MISSILE, MAX_BIND, N_EL, NO_INPUT, STRUCT, WALL, WARD, concMax, PHASE, QUEUE_MAX, atan2Turns, createWorld, devRefillRunes, devSpawnAlly, devSpawnEnemy, devStage, floorDisc, restore, quantize, snapshot, specOf, step,
  type World,
  EV,
} from '@wizard-sim/sim';
import { rules, type Element } from '@wizard-sim/rules';
import { PERIOD, demoInput, parseDemo, type Demo } from '../../demo';
import { setupStage } from '../../world/kit-render';
import { Spells3D } from '../../view3d/spells3d';
import { FAMILIES } from '../../view3d/fx/standins-notes';
import { Bodies3D } from '../../view3d/bodies';
import { setSceneOrigin } from '../../view3d/scene-map';
import { dropOutline } from '../../spray-drop';
import { SCENES as PIXEL_SCENES } from '../vfx-lab/scenes';
import { FOV, PITCH } from '../../view3d/camera3d';
import { liveModel, liveSlugs, setLiveClock } from '../../art/model-pose';
import { setOpt } from '../../dev-options';
import { exposeKnobs } from '../../view3d/fx/knobs3d';
import { PANEL_W, mountStudio, type Studio } from './studio';
import { fxTexReady } from '../../view3d/fx/tex-ready';

exposeKnobs();

const q = new URLSearchParams(location.search);
const T_AT = q.has('t') ? Number(q.get('t')) : null;
// (let: the Studio changes these live, setContext below)
let HIT = q.get('hit') === '1';
let VIEW_H = Number(q.get('view') ?? 16);
let SCENE = q.get('scene') ?? 'crowd';
const ALL_STANDINS = q.get('standins') === 'all';
const IMPACT = q.get('impact') === 'b' ? 'b' : 'a';
let SWEEP = q.get('sweep') === '1', UNDYING = q.get('undying') === '1';
const SCALD = q.get('burn') === 'scald', BURN = SCALD || q.get('burn') === '1';
/** ?frozen=1: every goblin frozen up to the cast (then left to thaw or shatter): to judge a shatter. */
const ICED = q.get('frozen') === '1';
/** ?sweep=1: the aim swings this far either way (rad), this fast (rad/s of the sine), from the cast on. */
const SWEEP_AMP = 0.55, SWEEP_RATE = 2.4;
let MOVE = q.get('move') === '1';
/** ?once=1: after the cast goes off, seat 0 does nothing more (the demo would cast again), so a floor can burn out. */
const ONCE = q.get('once') === '1';
const WORN = q.has('worn') ? Number(q.get('worn')) : 1;
const WALL_HP = q.has('wallhp') ? Number(q.get('wallhp')) : 1;
/**
 * Walls ?wallhp= has scaled (slot:born), once each; a new run starts it again. A rock or ice wall gets that share of its
 * hp; a field has none, so its caster's concentration starts at that share above the reserve and isn't refilled while
 * it stands (regen would otherwise outpace the blows).
 */
const wallScaled = new Set<string>();
/** Each seat's concentration as ?wallhp= last left it: it may fall, never rise, while a field stands. */
const heldPool = new Map<number, number>();
const CLIP = q.get('clip') === '1';
/** ?hill=: the floor's height (u) at a sim point, 0 where the caster stands; level without it. */
const hillAt: (x: number, y: number) => number = (() => {
  const src = q.get('hill') ?? '';
  if (src.startsWith('crest')) {
    const [, high, wide] = src.split(':').map(Number), at = (x: number, y: number) => high * Math.exp(-(((x + 1) ** 2 + y * y) * 4) / (wide * wide)), own = at(-4, 0);
    return (x, y) => at(x, y) - own;
  }
  const [east, south] = src.split(',').map((v) => Number(v) || 0);
  return (x, y) => east * (x + 4) + (south || 0) * y;
})();
/** ?studio=1: the VFX Studio's panel beside the live cast (studio.ts). */
const STUDIO = q.get('studio') === '1';
/**
 * The Studio casts once (the demo's cycle would cast again at PERIOD) and holds a held cast's button HOLD s: null as the
 * demo holds it, Infinity never let go (a channel's steady state).
 */
let HOLD: number | null = q.get('hold') === 'forever' ? Infinity : Number(q.get('hold')) > 0 ? Number(q.get('hold')) : null;
/** The button a held cast keeps down. */
const HELD_BTN: Record<string, number> = { force: BTN.force, place: BTN.area, drag: BTN.area, heavy: BTN.force, channel: BTN.area, block: BTN.self };
const COLS = Math.max(1, Number(q.get('cols') ?? 4) | 0);
const [TW, TH] = (q.get('tile') ?? '480x300').split('x').map(Number);

/** The groups a contact sheet can show: every form × lead element, a representative each (`recipe|t`). */
const GROUPS: Record<string, string[]> = {
  channels: ['water,water,water/force|0.8', 'cold,cold,cold/force|0.8', 'water,fire,fire/force|0.8', 'fire,fire,fire/force|0.8', 'life,water/force|0.8', 'arcane,arcane/force|0.8', 'life,life/force|0.8', 'arcane,fire/force|0.8', 'lightning,lightning/force|0.6', 'lightning,arcane/force|0.6'],
  missiles: ['earth/force|0.12', 'earth,fire/force|0.12', 'earth,lightning/force|0.12', 'earth,earth,cold/force|0.12', 'ice,ice/force|0.08', 'earth,life/force|0.12'],
  areas: ['fire,fire/area|0.15', 'water,water/area|0.15', 'cold,cold/area|0.15', 'lightning,lightning/area|0.1', 'earth,earth/area|0.15', 'arcane,arcane/area|0.15', 'life,life/area|0.15', 'ice/area|0.15'],
  places: ['water,water/place|0.5', 'fire,fire/place|0.5', 'cold,cold/place|0.5', 'ice,ice/place|0.5', 'water,fire/place|0.5', 'earth,earth/place|0.3', 'arcane,arcane/place|0.3', 'lightning,lightning/place|0.05', 'life,life/place|0.5'],
  walls: ['shield,earth/drag@1,-2.5|0.5', 'shield/drag@1,-2.5|0.5', 'shield,fire/drag@1,-2.5|0.5', 'shield,ice/drag@1,-2.5|0.5', 'shield,earth/place@-1,0|0.5', 'shield,water/force|0.3', 'shield,earth/force|0.3', 'shield/force|0.1'],
  self: ['shield/self|0.5', 'shield,fire/self|0.5', 'shield,earth/self|0.5', 'life/self|0.3', 'sigil/self|0.5', 'sigil,fire/self|0.5', 'shield/area|0.5', 'sigil/area|0.5'],
  sigil: ['sigil,fire/force|1.2', 'sigil,lightning/force|1.2', 'sigil,lightning/place|1.0', 'sigil,cold/drag@1,-1|1.0', 'sigil,fire/area|1.0', 'sigil/force|1.0', 'sigil,arcane/weapon|0.5', 'sigil/place|0.75', 'sigil,fire,fire/place|1.5', 'sigil/self|0.5', 'sigil,lightning/self|0.5'],
  weapons: ['fire,fire/weapon|0.1', 'water,water/weapon|0.1', 'earth,earth/weapon|0.1', 'lightning/weapon|0.1', 'cold,cold/weapon|0.1', 'life,earth/weapon|0.1'],
  previews: ['fire,fire/hold|0.6', 'shield,earth/hold|0.6', 'shield,earth/holddrag@1,-2.5|0.6', 'sigil,fire/hold|0.6', 'fire,fire/burstheld@1,0|0.6', 'earth,earth/burstheld@1,0|0.6', 'arcane/ringheld|0.6', 'sigil,lightning/hold|0.6'],
};
GROUPS.all = Object.values(GROUPS).flat();

/** Where the caster stands, where it aims by default, and the goblins (sim u). The Sanctum is 24 × 16 u round the origin. */
const AT: [number, number] = [-4, 0], TARGET: [number, number] = [1.5, 0];
const SCENES: Record<string, { gob: [number, number, number][]; hold: boolean; hp?: number; ally?: [number, number] }> = {
  empty: { gob: [], hold: true },
  // a second wizard 2 u ahead (aim=-2,0): the healing hands' Link and Mend have someone to heal
  partner: { gob: [], hold: true, ally: [-2, 0] },
  // the pixel VFX Lab's crowd (vfx-lab/scenes.ts), moved so its caster stands where this one does: the same goblins in
  // the same places, in the spells' reach, so the two labs compare like for like
  crowd: { gob: PIXEL_SCENES.crowd.enemies!.map((e) => [e.at[0] + AT[0] - PIXEL_SCENES.crowd.wizards[0].at[0], e.at[1], ARCH[e.arch]] as [number, number, number]), hold: true },
  aura: { gob: [[-1.75, 0, ARCH.swarmer], [-3, -2.35, ARCH.swarmer], [-3.4, 2.5, ARCH.swarmer]], hold: true },
  trap: { gob: [[2.45, 0, ARCH.swarmer]], hold: true },
  // goblins in a weapon's reach (the weapon pilot's clips)
  melee: { gob: [[-2.75, 0, ARCH.swarmer], [-2.95, 1.1, ARCH.swarmer], [-2.95, -1.1, ARCH.swarmer]], hold: true },
  // goblins all round the caster (the Sweep's clips: its blade reaches each in turn)
  ring: { gob: [[-2.7, 0, ARCH.swarmer], [-4, -1.3, ARCH.swarmer], [-5.3, 0, ARCH.swarmer], [-4, 1.3, ARCH.swarmer]], hold: true },
  // a dozen of the band round the caster, each a scratch from dying: how a crowd falls when a nova takes it (?spell=arcane,arcane,arcane/area)
  mob: { gob: [[-2.4, 0.2, ARCH.swarmer], [-2.6, 1.5, ARCH.swarmer], [-3.7, 2.1, ARCH.shieldbearer], [-5.1, 1.7, ARCH.swarmer], [-5.9, 0.4, ARCH.swarmer], [-5.6, -1.1, ARCH.caster], [-4.4, -1.9, ARCH.swarmer], [-3, -1.6, ARCH.grabber], [-1.3, -0.8, ARCH.swarmer], [-1.2, 1.1, ARCH.swarmer], [-4.6, 3.2, ARCH.swarmer], [-2.2, -2.6, ARCH.swarmer]], hold: true, hp: 0.02 },
  sparse: { gob: [[1.5, 0, ARCH.swarmer], [2.2, 1.6, ARCH.swarmer], [2.0, -1.7, ARCH.swarmer], [3.6, 0.6, ARCH.swarmer]], hold: true },
  // four goblins 8 to 10 u ahead of the caster: a bow's shots seen in flight (the weapon clips)
  range: { gob: [[4.2, 0, ARCH.swarmer], [4.8, 1.4, ARCH.swarmer], [4.8, -1.4, ARCH.swarmer], [6.2, 0.5, ARCH.swarmer]], hold: true },
  // the sparse four, 6.5 u further out: a long reach for the Shard stream and its mist
  far: { gob: [[8, 0, ARCH.swarmer], [8.7, 1.6, ARCH.swarmer], [8.5, -1.7, ARCH.swarmer], [10.1, 0.6, ARCH.swarmer]], hold: true },
  attack: { gob: [[-2.4, 1.3, ARCH.swarmer], [-4.6, -3.4, ARCH.brute], [0.6, -1.8, ARCH.grabber]], hold: false },
  // goblins up the screen beyond a barrier placed between them and the caster (aim -4,-2.5, so it stands broadside to the
  // camera): they come at it, the brute last, a caster shooting
  // goblins held well beyond a barrier at the wall scene's spot, so shots cross it in the open
  pass: { gob: [[-4, -10, ARCH.swarmer], [-5.6, -10.6, ARCH.swarmer], [-2.4, -10.6, ARCH.swarmer]], hold: true },
  // one of each size, apart: the ice on them (?frozen=1), giving or shattered
  ice: { gob: [[1.2, 1.2, ARCH.swarmer], [1.4, -2, ARCH.grabber], [3.8, 0, ARCH.brute]], hold: true },
  // falls and get-ups (?knock=)
  knock: { gob: [[0.5, 0, ARCH.brute]], hold: true },
  // the rest of the band and the ally soldier: raiders, archer, shieldbearer, hooker, soldier
  knockband: { gob: [[-1.4, -1.9, ARCH.swarmer], [-1.4, 0.6, ARCH.swarmer], [0.9, -1.9, ARCH.caster], [0.9, 0.6, ARCH.shieldbearer], [3.2, -1.9, ARCH.grabber], [-3.4, 3.3, ARCH.soldier]], hold: true },
  ward: { gob: [[2, 2, ARCH.caster], [-10, 3, ARCH.caster], [1, -6, ARCH.swarmer]], hold: false },
  armour: { gob: [[0, -2, ARCH.swarmer], [-10, -2, ARCH.caster], [3, 1, ARCH.caster]], hold: false },
  wall: { gob: [[-5.2, -5.5, ARCH.swarmer], [-2.8, -5.5, ARCH.swarmer], [-4, -6.6, ARCH.swarmer], [-4.5, -9.5, ARCH.brute], [-1, -9, ARCH.caster]], hold: false },
};

/** ?rings=x,y;r:n;r:n: raiders standing in rings of radius r round (x, y), n to a ring, instead of the scene's own. */
function ringsOf(src: string): [number, number, number][] {
  const [at, ...rings] = src.split(';'), [x, y] = at.split(',').map(Number);
  return rings.flatMap((ring, k) => { const [r, n] = ring.split(':').map(Number); return Array.from({ length: n }, (_, i): [number, number, number] => { const a = ((i + 0.5 * (k % 2) + 0.21) / n) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r, ARCH.swarmer]; }); });
}

/** A scene of falls and get-ups (?knock=). */
const knocking = () => SCENE === 'knock' || SCENE === 'knockband';

/** One recipe parsed: the demo, and its moment. */
interface Recipe { label: string; demo: Demo; t: number }
function recipe(src: string, fallbackT: number): Recipe | null {
  const [body, tq] = src.split('|');
  // a sequence (?spell= only: ?spells= splits tiles on ;): the casts take turns, one a cycle (demo.ts), t from the first
  if (body.includes(';')) {
    const parts = body.split(';').map((p) => recipe(p, fallbackT)).filter((r): r is Recipe => !!r);
    if (!parts.length) return null;
    return { label: body, demo: { ...parts[0].demo, seq: parts.map((p) => p.demo) }, t: tq !== undefined ? Number(tq) : fallbackT };
  }
  let [els, cast] = body.split('/');
  if (!cast) cast = q.get('form') ?? 'force';
  const n = q.has('n') ? Number(q.get('n')) : NaN;
  if (n >= 1 && n <= 5 && !src.includes('|')) {
    const presses = els.split(/[+ ,]/).filter((e) => (rules.ALL as readonly string[]).includes(e)) as Element[];
    const out = presses.slice(0, n);
    while (out.length < n && presses.length) out.push(presses[0]);
    els = out.join(',');
  }
  const [c, at] = cast.split('@');
  const aim = at ?? q.get('aim') ?? `${TARGET[0]},${TARGET[1]}`;
  const demo = parseDemo(`${els}/${c}@${aim}`);
  return demo ? { label: `${els}/${cast}`, demo, t: tq !== undefined ? Number(tq) : fallbackT } : null;
}

// ---- the page --------------------------------------------------------------------------------------------------------
const sheetName = q.get('sheet'), list = q.get('spells')?.split(';').filter(Boolean) ?? (sheetName ? GROUPS[sheetName] ?? GROUPS.all : null);
const recipes: Recipe[] = list ? list.map((s) => recipe(s, T_AT ?? 0.4)).filter((r): r is Recipe => !!r) : [recipe(q.get('spell') ?? 'water,water,water/force', T_AT ?? 0.4)!];
const SHEET = !!list;
/** One cast held at a moment (?t= or ?clip=1) until __seek: no loop, the bodies posed on the sim's clock. */
const FROZEN = !SHEET && (CLIP || T_AT !== null);
const rows = SHEET ? Math.ceil(recipes.length / COLS) : 1;
const W = SHEET ? TW * Math.min(COLS, recipes.length) : innerWidth - (STUDIO && !FROZEN ? PANEL_W : 0), H = SHEET ? TH * rows : innerHeight;

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(SHEET ? 1 : Math.min(devicePixelRatio, 2));
renderer.setSize(W, H);
renderer.info.autoReset = false;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const sun = setupStage(renderer, scene);

// the floor (?floor=, the Studio's Floor row): one of the game's ground textures at its own tile size (tiles.json), or a
// flat tone for judging value; the kit's paving by default
const loader = new THREE.TextureLoader();
const TEX_URLS = import.meta.glob<string>('../../../../../content/generated/textures/*.png', { eager: true, query: '?url', import: 'default' });
const TEX_TILE = Object.values(import.meta.glob<Record<string, number>>('../../../../../content/generated/textures/tiles.json', { eager: true, import: 'default' }))[0] ?? {};
const FLAT: Record<string, number> = { grey: 0x7a7a7a, dark: 0x262626, light: 0xe6e6e6 };
/** The floors to choose from: the game's grounds, then the flat tones. */
export const FLOORS = [...['paving', 'cobble', 'plaza', 'road', 'lawn', 'dirt', 'sand', 'rock', 'deck'].filter((n) => TEX_URLS[`../../../../../content/generated/textures/${n}.png`]), ...Object.keys(FLAT)];
const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
const floor = new THREE.Mesh(q.has('hill') ? new THREE.PlaneGeometry(80, 80, 320, 320) : new THREE.PlaneGeometry(80, 80), floorMat);
if (q.has('hill')) { const p = floor.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, hillAt(p.getX(i), -p.getY(i))); floor.geometry.computeVertexNormals(); }
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
scene.add(floor);
const floorTex = new Map<string, Promise<THREE.Texture | null>>();
let floorNow = '';
/** Lays floor `name` (a ground texture or a flat tone); resolves once it's drawn with. */
async function setFloor(name: string): Promise<void> {
  if (!FLOORS.includes(name)) name = 'paving';
  floorNow = name;
  if (FLAT[name] !== undefined) { floorMat.map = null; floorMat.color.setHex(FLAT[name]); floorMat.needsUpdate = true; return; }
  const url = TEX_URLS[`../../../../../content/generated/textures/${name}.png`];
  if (!floorTex.has(name)) floorTex.set(name, loader.loadAsync(url).then((t) => {
    const tile = TEX_TILE[name] ?? 4;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(80 / tile, 80 / tile);
    return t;
  }).catch(() => null));
  const t = await floorTex.get(name)!;
  if (floorNow !== name) return;
  floorMat.map = t; floorMat.color.setHex(0xffffff); floorMat.needsUpdate = true;
}
// the light (?mood=, the Studio's Mood row): day as the kit lights it, or dusk or night, to judge effects in the dark.
// Lab only: the 3D game has no time of day yet. Moves the stage's sun, sky light, environment, background and exposure.
const hemi = scene.children.find((o): o is THREE.HemisphereLight => (o as THREE.HemisphereLight).isHemisphereLight) ?? null;
interface Mood3D { sun: number; sunCol: number; sunPos: [number, number, number]; sky: number; ground: number; hemi: number; env: number; bg: number; exposure: number }
const DAY_POS: [number, number, number] = [sun.position.x, sun.position.y, sun.position.z];
export const MOODS_3D: Record<string, Mood3D> = {
  day: { sun: 2.6, sunCol: 0xfff0dc, sunPos: DAY_POS, sky: 0xdfe8ff, ground: 0x5a5048, hemi: 0.9, env: 0.35, bg: 0x1d2027, exposure: 1 },
  dusk: { sun: 1.4, sunCol: 0xffa070, sunPos: [DAY_POS[0] * 2.2, Math.max(4, DAY_POS[1] * 0.35), DAY_POS[2] * 2.2], sky: 0x8a86b8, ground: 0x4a3a40, hemi: 0.55, env: 0.18, bg: 0x2a2230, exposure: 0.9 },
  night: { sun: 0.35, sunCol: 0x8aa0ff, sunPos: [-DAY_POS[0], DAY_POS[1], DAY_POS[2]], sky: 0x3a4a80, ground: 0x15141c, hemi: 0.28, env: 0.06, bg: 0x0a0c14, exposure: 0.85 },
};
let moodNow = 'day';
/** Sets the light to mood `name` (day, dusk, night). */
function setMood(name: string): void {
  const m = MOODS_3D[name] ?? MOODS_3D.day;
  moodNow = MOODS_3D[name] ? name : 'day';
  sun.intensity = m.sun; sun.color.setHex(m.sunCol); sun.position.set(...m.sunPos);
  if (hemi) { hemi.color.setHex(m.sky); hemi.groundColor.setHex(m.ground); hemi.intensity = m.hemi; }
  scene.environmentIntensity = m.env;
  (scene.background as THREE.Color | null)?.setHex?.(m.bg);
  renderer.toneMappingExposure = m.exposure;
}
setMood(q.get('mood') ?? 'day');
const pending: Promise<unknown>[] = [setFloor(q.get('floor') ?? 'paving')];
// every character model, so no body stands as a placeholder capsule in a frozen frame
pending.push(...liveSlugs().map((s) => liveModel(s).catch(() => null)));

// the effects: the game's own, on a floor whose sim origin is the scene's
setSceneOrigin({ w: 0, h: 0 });
await fxTexReady();   // (the effects read their painted textures as they're made)
const spells = new Spells3D(scene, hillAt);
for (const f of FAMILIES) spells.standins.standin[f] = ALL_STANDINS;
spells.arcane.impact = IMPACT;
pending.push(spells.load());

// ?hit=1: the sim's own shapes, as white dots on the floor
const hitPts = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: new THREE.Color(3, 3, 3), size: 3, sizeAttenuation: false, depthTest: false, transparent: true }));
hitPts.renderOrder = 20; hitPts.frustumCulled = false; hitPts.visible = HIT;
spells.stage.scene.add(hitPts);

// ---- a world, stepped to its moment ------------------------------------------------------------------------------------
interface Run { w: World; bodies: Bodies3D; bursts: { x: number; y: number; r: number; tick: number }[]; t0: number; next: number }

function makeWorld(): World {
  const sc = { ...(SCENES[SCENE] ?? SCENES.crowd) };
  if (q.has('rings')) sc.gob = ringsOf(q.get('rings')!);
  if (sc.ally && q.has('ally')) sc.ally = q.get('ally')!.split(',').map(Number) as [number, number];
  const w = createWorld(7, sc.ally ? 2 : 1, { room: 'sanctum', dummies: false });
  w.bodies.x[0] = AT[0]; w.bodies.y[0] = AT[1]; w.bodies.face[0] = atan2Turns(TARGET[1] - AT[1], TARGET[0] - AT[0]);
  if (sc.ally) { w.bodies.x[1] = sc.ally[0]; w.bodies.y[1] = sc.ally[1]; w.bodies.face[1] = atan2Turns(AT[1] - sc.ally[1], AT[0] - sc.ally[0]); }
  for (const [x, y, arch] of sc.gob) { const i = (arch === ARCH.soldier ? devSpawnAlly : devSpawnEnemy)(w, arch, x, y); if (i >= 0) { w.bodies.face[i] = atan2Turns(AT[1] - y, AT[0] - x); w.bodies.hp[i] *= sc.hp ?? 1; } }
  const own = w.mode;
  w.mode = { ...own, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
  if (SCENE === 'ward' && WALL_HP < 1) w.mode.regen = () => 0;
  if (knocking() && q.has('gear')) {
    const [weapon, guard] = q.get('gear')!.split(',');
    if (weapon) w.seats.weapon[0] = EL[weapon as keyof typeof EL];
    if (guard) w.seats.guard[0] = GUARD[guard as keyof typeof GUARD];
  }
  if (sc.hold) devStage(w, { hold: true, puppet: -1, goal: null, aim: 0 });
  devRefillRunes(w, 0);
  if (sc.ally && q.get('warded') === '1') { w.seats.ward[1] = WARD.ward; w.seats.wardBy[1] = 1; w.seats.wardEls[1 * N_EL + EL.shield - 1] = 1; }
  // ?puddle=x,y,r: water already standing on the floor there (a puddle to boil, freeze or wade)
  if (q.has('puddle')) { const [px, py, pr] = q.get('puddle')!.split(',').map(Number); floorDisc(w, px, py, pr, EL.water); }
  if (q.has('ice')) { const [px, py, pr] = q.get('ice')!.split(',').map(Number); floorDisc(w, px, py, pr, EL.cold); }
  if (q.has('cool')) w.seats.bindCool[0] = Math.max(1, Math.round(Number(q.get('cool')) * 60));
  if (q.get('bound') === '1') w.seats.bindCool.fill(60 * 600, 0, MAX_BIND);
  return w;
}

/** ?conc=: the caster's Concentration, held at that share of its headroom over the reserve (0 or less: none at all). */
function pinConc(w: World): void {
  if (!q.has('conc')) return;
  const share = Number(q.get('conc'));
  w.seats.conc[0] = share > 0 ? STRUCT.reserve + (concMax(w, 0) - STRUCT.reserve) * share : 0;
}

/** ?knock=<s>[@<at s>],...: scene=knock's knockdowns, in ticks from t = 0 (`len` 0: out of health for a second; -1: every goblin killed), and their push. */
const KNOCKS = (q.get('knock') ?? '0.6').split(',').map((k) => { const [len, at] = k.split('@'); return { at: Math.round(Number(at ?? 0) * 60), len: len === 'out' ? 0 : len === 'die' ? -1 : Math.round(Number(len) * 60) }; });
const PUSH = (q.get('push') ?? '6,0').split(',').map(Number);
function knockAll(w: World, k: number): void {
  const b = w.bodies;
  for (const n of KNOCKS) for (let i = 0; i < b.kind.length; i++) {
    if (!b.kind[i]) continue;
    if (n.len < 0) { if (k === n.at && i >= MAX_SEATS) b.hp[i] = 0; continue; }
    if (k === n.at) { if (n.len) b.down[i] = Math.max(b.down[i], n.len); else if (i < MAX_SEATS) b.downed[i] = 1; b.kx[i] += PUSH[0]; b.ky[i] += PUSH[1]; }
    if (!n.len && k === n.at + 60) b.downed[i] = 0;
  }
}

/** Tick of the cast in the run being stepped (for ?sweep), set by runTo before it steps. */
let sweepFrom = 0;
/** One sim step of the lab's run (?undying: the goblins healed whole after it; ?move: seat 0 walks from `walkFrom`). */
function stepLab(w: World, k: number, d: Demo, walkFrom = Infinity): void {
  // Lab only (never the sim's rules): a held channel past its free 2.5 s pays upkeep from each rune's pool and ends when
  // one runs dry (sim cast.ts, RHYTHM.naturalChannel/upkeep); 5 Ice empties Water's and Cold's 5-rune pools at the cast,
  // so its stream would stop at 2.5 s. Topping the caster's runes up while it channels lets the Studio show a steady
  // stream at any rune count (round ice-2).
  if (w.seats.phase[0] === PHASE.channel) devRefillRunes(w, 0);
  // A caster's bolt, slightly off centre. Only its launch is staged. The sim decides the contact and reaction.
  const cast = d.seq ? d.seq[Math.floor(k / PERIOD) % d.seq.length].cast : d.cast;
  if ((cast === 'guard' && w.seats.guardT[0] === 27) || (cast === 'parry' && w.seats.guardT[0] === 1)) {
    const m = w.missiles, j = m.alive.indexOf(0), b = w.bodies;
    const f = b.face[0] * Math.PI * 2, x = Math.cos(f), y = Math.sin(f);
    if (j >= 0) {
      m.alive[j] = 1; m.type[j] = m.mod[j] = m.wait[j] = m.pierce[j] = m.flags[j] = 0; m.owner[j] = b.kind.indexOf(KIND.enemy); m.lastHit[j] = -1;
      const distance = cast === 'guard' ? 2.2 : 1.1;
      m.x[j] = b.x[0] + x * distance + y * 0.16; m.y[j] = b.y[0] + y * distance - x * 0.16;
      m.vx[j] = -12 * x; m.vy[j] = -12 * y; m.r[j] = 0.15; m.life[j] = 60;
      m.scale[j] = 0.25; m.look[j] = EL.arcane;
      m.els.fill(0, j * N_EL, (j + 1) * N_EL);
      m.els[j * N_EL + EL.arcane - 1] = 1;
    }
  }
  pinConc(w);
  step(w, inputs(w, k, d, walkFrom));
  if (knocking()) knockAll(w, k - sweepFrom);
  // In the armour lab the archers throw ice shards, since their usual Arcane bypasses wards.
  if (SCENE === 'armour') {
    const m = w.missiles;
    for (let j = 0; j < m.alive.length; j++) if (m.alive[j] && w.bodies.arch[m.owner[j]] === ARCH.caster && m.look[j] === EL.arcane) {
      m.els[j * N_EL + EL.arcane - 1] = 0;
      m.els[j * N_EL + EL.ice - 1] = 1;
      m.look[j] = EL.ice; m.type[j] = MISSILE.bolt;
      if (w.bodies.x[m.owner[j]] > AT[0]) m.wait[j] = 70;
    }
    // Keep the target in frame, alive and standing for successive volleys: ice shards (16) fit inside a slab, and any status a shard carries through a breaking slab is cleared.
    w.bodies.kx[0] = w.bodies.ky[0] = 0;
    w.bodies.hp[0] = w.bodies.maxHp[0];
    w.bodies.down[0] = w.bodies.stun[0] = w.bodies.frozen[0] = 0;
    w.bodies.chill[0] = 0;
  }
  if (UNDYING || BURN) for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = w.bodies.maxHp[i];
  if (ICED && k <= sweepFrom) for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.frozen[i] = Math.max(w.bodies.frozen[i], 240);
  if (BURN) for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) { w.bodies.burn[i] = Math.max(w.bodies.burn[i], SCALD ? 200 : 60); w.bodies.burnPool[i] = Math.max(w.bodies.burnPool[i], 40); w.bodies.scald[i] = SCALD ? 1 : 0; }
}
/** Every seat's input at tick k: seat 0's demo, swung by ?sweep after the cast, walking east by ?move from `walkFrom`. */
const inputs = (w: World, k: number, d: Demo, walkFrom = Infinity) => Array.from({ length: MAX_SEATS }, (_, p) => {
  if (p !== 0) return NO_INPUT;
  if (knocking()) return MOVE && k >= walkFrom ? { ...NO_INPUT, moveX: 127 } : NO_INPUT;
  if (ONCE && k > sweepFrom + 2) return NO_INPUT;
  let i = demoInput(w, k, 0, d);
  if (STUDIO && !d.seq) {
    // once: past the demo's first cycle only the aim (and a held button) carries on
    const go = 10 + d.els.length * 6, held = HELD_BTN[d.cast];
    if (k >= PERIOD) i = demoInput(w, PERIOD - 1, 0, d);
    if (held !== undefined && HOLD !== null && k >= go) i = { ...i, buttons: k - go < HOLD * 60 ? held : 0 };
  }
  if (MOVE && k >= walkFrom) i = { ...i, moveX: 127 };
  if (!SWEEP || k < sweepFrom) return i;
  const a = SWEEP_AMP * Math.sin(((k - sweepFrom) / 60) * SWEEP_RATE), c = Math.cos(a), s = Math.sin(a), ax = i.aimX * AIM_UNIT, ay = i.aimY * AIM_UNIT;
  return quantize({ ...i, aimX: (ax * c - ay * s) / AIM_UNIT, aimY: (ax * s + ay * c) / AIM_UNIT });
});

/** The tick whose step casts the spell (its cast event, or a hands move), found on a scratch run. */
function findCast(d: Demo): number {
  if (knocking()) return 30;
  const w = makeWorld(), start = snapshot(w);
  const hands = d.els.length === 0, keep = sweepFrom;
  sweepFrom = Infinity;   // the search runs the demo's own inputs (no ?once cut-off, no ?sweep)
  for (let k = 0; k < 600; k++) {
    pinConc(w);
    step(w, inputs(w, k, d));
    if (w.events.some((e) => e.who === 0 && (e.kind === 'cast' || e.ev === EV.weather || (hands && e.kind === 'move')))) { restore(w, start); sweepFrom = keep; return k + 1; }
  }
  sweepFrom = keep;
  // nothing went off (a held preview): t counts from the button press
  return 10 + d.els.length * 6;
}

/** A fresh world run to `t` s after its spell went off, the view told round every step as the game's loop does. */
function runTo(r: Recipe): Run {
  const w = makeWorld(), bodies = new Bodies3D(scene), bursts: Run['bursts'] = [];
  const t0 = findCast(r.demo), end = Math.max(0, t0 + Math.round(r.t * 60));
  sweepFrom = t0;
  spells.reset();
  wallScaled.clear(); heldPool.clear();
  const run: Run = { w, bodies, bursts, t0, next: 0 };
  stepTo(run, r.demo, end);
  return run;
}

/** Step a run on to tick `end`, the view told round every step. */
function stepTo(run: Run, d: Demo, end: number): void {
  const { w, bodies, bursts } = run;
  for (; run.next < end; run.next++) {
    bodies.beforeStep(w);
    stepLab(w, run.next, d, run.t0 - 12);
    // Start the lab ward at a fraction of the pool above reserve. The sim still pays upkeep and decides when to break.
    if (SCENE === 'ward' && WALL_HP < 1 && w.seats.ward[0]) {
      const start = STRUCT.reserve + (concMax(w, 0) - STRUCT.reserve) * WALL_HP;
      w.seats.conc[0] = Math.min(w.seats.conc[0], heldPool.get(0) ?? start);
      heldPool.set(0, w.seats.conc[0]);
    }
    // ?wallhp=0.2: so a break comes within a clip's length
    if (WALL_HP !== 1) for (let k = 0; k < w.walls.type.length; k++) {
      const id = `${k}:${w.walls.born[k]}`, ty = w.walls.type[k], o = w.walls.owner[k];
      if (!ty) continue;
      const field = (ty === WALL.barrier || ty === WALL.curtain) && o >= 0 && o < MAX_SEATS;
      if (wallScaled.has(id) && !field) continue;
      wallScaled.add(id);
      if (field) {
        const r = STRUCT.reserve, max = concMax(w, o);
        w.seats.conc[o] = Math.min(w.seats.conc[o], heldPool.get(o) ?? r + (max - r) * WALL_HP);
        heldPool.set(o, w.seats.conc[o]);
      } else w.walls.hp[k] = w.walls.maxHp[k] *= WALL_HP;
    }
    if (WORN < 1) for (let k = 0; k < w.walls.type.length; k++) if (w.walls.type[k] && w.walls.born[k] === w.clock[0] - 1) w.walls.hp[k] = w.walls.maxHp[k] * WORN;
    bodies.afterStep(w);
    spells.afterStep(w);
    // every step, not only the frame drawn: each floor cell then shows its true age (Spells3D.watchFloor)
    spells.watchFloor(w);
    // the fluid's air too, every third: what hangs in it comes from the steps before (the last 4 s: it holds no more)
    if ((FROZEN || SHEET) && end - run.next < 240 && run.next % 3 === 0) { pose(run, 1); spells.watchAir(renderer); }
    for (const e of w.events) if (e.kind === 'burst' && e.who >= 0) bursts.push({ x: e.x, y: e.y, r: e.amount ?? 0, tick: w.clock[0] });
  }
}

function drawHits(run: Run): void {
  const w = run.w, pts: number[] = [];
  const dots = (a: [number, number], b: [number, number], gap = 0.2) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d <= L; d += gap) pts.push(a[0] + ((b[0] - a[0]) * d) / (L || 1), 0.06, a[1] + ((b[1] - a[1]) * d) / (L || 1));
  };
  const circle = (x: number, y: number, r: number) => { for (let k = 0; k < 64; k++) { const a = (k / 64) * Math.PI * 2; pts.push(x + Math.cos(a) * r, 0.06, y + Math.sin(a) * r); } };
  const s = w.seats;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i] || s.phase[i] !== PHASE.channel) continue;
    const spec = specOf(w, i), x = w.bodies.x[i], y = w.bodies.y[i];
    if (spec.shape === 'beam') { dots([x, y], [s.chanEndX[i], s.chanEndY[i]]); continue; }
    if (spec.shape !== 'spray') continue;
    const face = Math.atan2(s.aimY[i], s.aimX[i]), outline = dropOutline(x, y, face, spec.sizeN || 1);
    for (let k = 1; k < outline.length; k++) dots(outline[k - 1], outline[k]);
  }
  const m = w.missiles;
  for (let j = 0; j < m.alive.length; j++) if (m.alive[j]) { circle(m.x[j], m.y[j], m.r[j]); dots([m.x[j], m.y[j]], [m.x[j] + m.vx[j] * m.life[j] / 60, m.y[j] + m.vy[j] * m.life[j] / 60], 0.4); }
  const z = w.zones;
  for (let k = 0; k < z.type.length; k++) if (z.type[k]) circle(z.x[k], z.y[k], z.r[k]);
  for (const b of run.bursts) if (w.clock[0] - b.tick <= 30) circle(b.x, b.y, b.r);
  for (let k = 0; k < pts.length; k += 3) pts[k + 1] += hillAt(pts[k], pts[k + 2]);
  hitPts.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
}

// ---- the camera: the game camera ---------------------------------------------------------------------------------------
const cam = new THREE.PerspectiveCamera(FOV, W / H, 0.5, 500);
const LOOK = (q.get('look') ?? '').split(',').map(Number);
const look = LOOK.length === 2 && LOOK.every(Number.isFinite) ? new THREE.Vector3(LOOK[0], 0.8, LOOK[1]) : new THREE.Vector3(-0.5, 0.8, 0.3);
look.y += hillAt(look.x, look.z);
function place(aspect: number): void {
  cam.aspect = aspect; cam.updateProjectionMatrix();
  const dist = (VIEW_H * Math.sin(PITCH)) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
  cam.position.set(look.x, look.y + Math.sin(PITCH) * dist, look.z + Math.cos(PITCH) * dist); cam.lookAt(look);
  cam.updateMatrixWorld();
  sun.position.copy(look).add(new THREE.Vector3(-30, 40, 22)); sun.target.position.copy(look);
}

const stats = { glow: 0, tint: 0, solid: 0 };
(window as unknown as { __lab: typeof stats }).__lab = stats;

/** The bodies and the effects as they are now, the bodies' poses eased `settle` times. */
function pose(run: Run, settle: number): void {
  for (let k = settle; k > 0; k--) run.bodies.update(spells.statusView(run.w, run.w.clock[0] / 60), 0, FROZEN || SHEET || STUDIO ? (run.w.clock[0] * 1000) / 60 : performance.now(), (x, y) => new THREE.Vector3(x, hillAt(x, y), y));
  spells.frame(run.w, run.w.clock[0] / 60, { alpha: 0, localSeat: 0, cam,
    bearersOf: i => run.bodies.bearersOf(i),
    weaponAt: i => run.bodies.weaponAt(i),
    weaponBase: i => run.bodies.weaponBase(i),
    guardAt: i => run.bodies.guardAt(i),
    staffTip: i => run.bodies.staffTip(i),
    wardMesh: (i) => run.bodies.wardMesh(i),
    castAt: (i) => { const p = run.bodies.castAt(i); return p ? [p.x, p.y, p.z] : null; } });
}

function draw(run: Run, box?: { x: number; y: number; w: number; h: number }): void {
  place(box ? box.w / box.h : W / H);
  renderer.info.reset();
  // the live models' own clips (idle sway, the staff) on the sim's clock too, or a frozen frame depends on when it was drawn
  if (FROZEN || SHEET || STUDIO) { const s = run.w.clock[0] / 60; setLiveClock(() => s); }
  // a film's frames pose the bodies on the sim's clock, so every frame is the same however long it took to draw
  // (a frozen frame or a tile updates them until they settle: the casting pose eases a step each draw, bodies-track.ts
  // castS, so one draw would depend on how many came before)
  pose(run, FROZEN || SHEET ? 16 : 1);
  if (HIT) drawHits(run);
  spells.render(renderer, scene, cam, box);
  // for scripts (fx-sheet --metrics): what the last draw cost, and the effects' top names (all of them off = no effect)
  Object.assign(window, { __cost: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }, __fxroots: () => [...spells.stage.scene.children.map((o) => o.name).filter(Boolean), 'lights'] });
  Object.assign(stats, spells.standins.batch.counts);
}

function label(x: number, y: number, text: string): void {
  const d = document.createElement('div');
  d.className = 'tag'; d.style.left = `${x + 8}px`; d.style.top = `${y + 6}px`; d.textContent = text;
  document.body.appendChild(d);
}

await Promise.all(pending);
const info = document.getElementById('info')!;
if (SHEET) {
  for (let i = 0; i < recipes.length; i++) {
    const r = recipes[i], col = i % COLS, row = Math.floor(i / COLS);
    const run = runTo(r);
    // FxStage's box is from the canvas's bottom left
    draw(run, { x: col * TW, y: (rows - 1 - row) * TH, w: TW, h: TH });
    scene.remove(run.bodies.group);
    label(col * TW, row * TH, `${r.label}  t=${r.t}`);
  }
  info.textContent = `${sheetName ?? 'spells'} · scene ${SCENE} · view ${VIEW_H} u${HIT ? ' · hit shapes' : ''}`;
  (window as unknown as { __ready: boolean }).__ready = true;
} else if (FROZEN) {
  // frozen (?t= or ?clip=1): nothing moves until a script calls __seek(t), which steps the cast on (or runs it again
  // from the start, for an earlier t) and draws that moment
  const r = recipes[0];
  const lab = window as unknown as {
    __ready: boolean; __seek: (t: number) => void; __fxoff: (list: string) => void;
    __setKnobs: (vals: Record<string, number>) => string[]; __knobs: { set: (vals: Record<string, number>) => string[] };
  };
  let run = runTo({ ...r, t: T_AT ?? -0.1 }), shownT = T_AT ?? -0.1;
  lab.__seek = (t: number) => {
    lab.__ready = false;
    const end = run.t0 + Math.round(t * 60);
    if (end < run.next) { scene.remove(run.bodies.group); run = runTo({ ...r, t }); }
    stepTo(run, r.demo, end);
    draw(run);
    shownT = t;
    info.textContent = `${r.label} · t = ${t.toFixed(2)} s · stand-ins: ${stats.glow + stats.tint + stats.solid} tris`;
    lab.__ready = true;
  };
  // ?fxoff= changed live (view3d/fx-off.ts), the moment drawn again
  lab.__fxoff = (list: string) => { setOpt('fxoff', list || null, false); lab.__seek(shownT); };
  // knobs set live (view3d/fx/knobs3d.ts), the moment drawn again
  lab.__setKnobs = (vals) => { const miss = lab.__knobs.set(vals); lab.__seek(shownT); return miss; };
  label(0, 0, r.label);
  lab.__seek(shownT);
} else {
  // live: the cast loops; the effects' clock is the sim's
  let r = recipes[0];
  /** The loop (ticks from the cast): 4 s, or in the Studio a held cast's hold and 2.5 s after it; held forever, no end. */
  const loopLen = (): number => (STUDIO && HOLD === Infinity ? Infinity : Math.round(60 * (q.has('loop') ? Number(q.get('loop')) : !STUDIO || HOLD === null ? 4 : HOLD + 2.5)));
  let run = runTo({ ...r, t: -99 }), tick = 0, last = performance.now(), acc = 0, frames = 0;
  /** The cast run again from the start to the moment shown (after a change of what's cast or how). */
  const rerun = (): void => {
    const t = (tick - run.t0) / 60;
    scene.remove(run.bodies.group);
    run = runTo({ ...r, t: -99 });
    stepTo(run, r.demo, Math.max(0, run.t0 + Math.round(t * 60)));
    tick = run.next; acc = 0;
  };
  // the Studio (?studio=1): pause, speed, loop and seek on the sim's clock; a seek back runs the cast again from the start
  let studio: Studio | null = null;
  if (STUDIO) {
    studio = mountStudio({
      t: () => (tick - run.t0) / 60, tMin: () => -run.t0 / 60, tMax: () => (loopLen() === Infinity ? Math.max(8, (tick - run.t0) / 60 + 1) : loopLen() / 60),
      seek: (t) => {
        const end = Math.max(0, Math.min(run.t0 + loopLen(), run.t0 + Math.round(t * 60)));
        if (end < run.next) { scene.remove(run.bodies.group); run = runTo({ ...r, t: (end - run.t0) / 60 }); } else stepTo(run, r.demo, end);
        tick = run.next; acc = 0;
      },
      draw: (box) => draw(run, box),
      size: () => ({ w: W, h: H }),
      canvas: renderer.domElement,
      layers: spells.stage.scene,
      floors: FLOORS, floor: () => floorNow, setFloor,
      moods: Object.keys(MOODS_3D), mood: () => moodNow, setMood,
      hold: () => HOLD,
      setHold: (s) => {
        HOLD = s;
        if (s === null) q.delete('hold'); else q.set('hold', s === Infinity ? 'forever' : String(s));
        history.replaceState(null, '', `${location.pathname}?${q}`);
        rerun();
      },
      presets: GROUPS,
      elements: [...new Set<string>(rules.ALL)],
      context: (k) => q.get(k),
      // what's cast and how, changed live: the URL kept in step (a reload shows the same), the cast run again to the moment
      setContext: (c) => {
        for (const [k, v] of Object.entries(c)) { if (v === null || v === '') q.delete(k); else q.set(k, v); }
        history.replaceState(null, '', `${location.pathname}?${q}`);
        HIT = q.get('hit') === '1'; hitPts.visible = HIT;
        SWEEP = q.get('sweep') === '1'; MOVE = q.get('move') === '1'; UNDYING = q.get('undying') === '1';
        SCENE = q.get('scene') ?? 'crowd'; VIEW_H = Number(q.get('view') ?? 16);
        const nr = recipe(q.get('spell') ?? 'water,water,water/force', 0.4);
        if (!nr) return false;
        r = nr; rerun();
        return true;
      },
      stats: () => `${renderer.info.render.calls} draw calls · ${(renderer.info.render.triangles / 1000).toFixed(0)}k triangles · ${vfxMs.toFixed(1)} ms a frame`,
    });
  }
  let vfxMs = 0;
  const loop = (): void => {
    const now = performance.now();
    const dt = Math.min(0.25, (now - last) / 1000); last = now;
    if (!studio?.paused) acc += dt * (studio?.speed ?? 1);
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      if (tick >= run.t0 + loopLen()) {
        if (studio && !studio.loop) { studio.paused = true; acc = 0; break; }
        scene.remove(run.bodies.group); run = runTo({ ...r, t: -99 }); tick = 0;
      }
      stepTo(run, r.demo, tick + 1);
      tick++;
    }
    const d0 = performance.now();
    if (studio) { studio.render(); studio.tick(); } else draw(run);
    vfxMs = 0.9 * vfxMs + 0.1 * (performance.now() - d0);
    info.textContent = `${r.label} · t = ${((tick - run.t0) / 60).toFixed(2)} s · stand-ins: ${stats.glow + stats.tint + stats.solid} tris`;
    if (++frames === 3) (window as unknown as { __ready: boolean }).__ready = true;
    requestAnimationFrame(loop);
  };
  loop();
}
