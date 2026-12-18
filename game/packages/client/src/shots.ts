/**
 * The ?shot= scenes for scripts/play3d-shot.mjs and the clip scripts, loaded only when a page asks for one (main3d.ts),
 * so they stay out of the entry chunk. A shot's window.__advance(n) steps it on n ticks with the same casts and draws
 * (scripts/arcane3d-clips.mjs's clips), and with ?clip=1 a shot's spell is filmed (window.__seek,
 * scripts/cold3d-clips.mjs).
 */
import { ARCH, KIND, MAX_SEATS, NO_INPUT, PHASE, devDirectorDrill, devRefillRunes, devSpawnAlly, devSpawnEnemy, devStage, elementId, restore, snapshot, step, type World } from '@wizard-sim/sim';
import { demoInput, parseDemo } from './demo';
import { optNum, optOn } from './dev-options';
import { setSceneOrigin, simX, simY } from './view3d/scene-map';
import type { View3D } from './view3d/view3d';

/**
 * A shot's scene: its room (default the court), where the wizards and goblins stand (scene u, so it doesn't move with
 * the offset). With `spell`, seat 0 casts it (demo.ts's notation, aimed at `at`, scene u) and the sim runs `ticks`
 * before the shot, the court's no-runes rule lifted for it; with `casts`, each seat casts its own (`lag` ticks behind the
 * clock; demoInput's own lag of 37 ticks a seat is undone); otherwise nobody moves. With `hold`, the goblins stand
 * where they were put (sim dev.ts devStage) instead of walking at the caster. `ally`: soldiers on the wizards' side.
 * `drill`: the director's drill (sim director-drill.ts) staged round that spot, then `ticks` of nobody moving.
 */
export interface Shot { room?: string; wiz: [number, number][]; gob: [number, number][]; face?: number; spell?: string; at?: [number, number]; ticks?: number; hud?: boolean; casts?: ShotCast[]; hold?: boolean; ally?: [number, number][]; drill?: [number, number] }
interface ShotCast { spell: string; at: [number, number]; lag?: number }

const SHOTS: Record<string, Shot> = {
  // the plaza, south of the armillary's dais: two wizards facing an arc of six goblins
  plaza: { wiz: [[91.5, 95.5], [98.5, 95.5]], gob: [[83, 91], [86.5, 89.5], [90.5, 88.8], [99.5, 88.8], [103.5, 89.5], [107, 91]], face: 0.75 },
  // a wizard just north of the great hall (95.5, 34; 26 x 12 u, 16 m tall), with a goblin in front of the hall to compare
  wall: { wiz: [[95.5, 25.5], [104, 46]], gob: [[90, 44], [100, 45]], face: 0.25 },
  // Fire spray (three runes) at the goblins, 70 ticks in: the spray at its full length (the goblins held where they
  // stand, as the VFX Lab's crowd is), and the floor it set burning
  fire: { wiz: [[95, 96]], gob: [[90, 89.5], [95, 88.8], [100, 89.5]], face: 0.75, spell: 'fire+fire+fire/force', at: [95, 89], ticks: 70, hold: true },
  // the Arcane beam (three runes) along a file of goblins, 50 ticks in: it lands on the first, and moves on as each falls
  arcane: { wiz: [[91, 97]], gob: [[96, 93.25], [99, 91], [102, 88.75], [105, 86.5], [108, 84.25], [111, 82], [93, 88.5], [100, 95]], face: 0.9, spell: 'arcane+arcane+arcane/force', at: [96, 93.25], ticks: 38, hold: true },
  // an Earth rock (three runes, and one) tapped at a goblin (a quick throw: it breaks on what it hits), in flight; ?shotTicks= runs it on (the impact, a clip's frames)
  earth: { wiz: [[95, 97], [104, 97.5]], gob: [[91, 89.5], [95, 88.8], [99, 89.5]], face: 0.75, spell: 'earth+earth+earth/strike', at: [95, 88.8], ticks: 40 },
  earth1: { wiz: [[95, 97], [104, 97.5]], gob: [[91, 89.5], [95, 88.8], [99, 89.5]], face: 0.75, spell: 'earth/strike', at: [95, 88.8], ticks: 30 },
  // a fight on the plaza, every spell a stand-in but the Fire: an arc, a beam, ice shards and a rock wall drawn, at a warband
  fight: {
    wiz: [[87, 97], [93, 98.5], [99, 98.5], [105, 97]], gob: [[84, 89], [88, 88], [92, 88.5], [97, 88], [101, 88.5], [106, 89], [95, 85]], face: 0.75, ticks: 92,
    casts: [
      { spell: 'lightning+lightning/force', at: [86, 89] },
      { spell: 'arcane+arcane+water/force', at: [92, 88.5], lag: 6 },
      { spell: 'water+cold+water+cold/force', at: [99, 88], lag: 30 },
      { spell: 'shield+earth/drag', at: [105, 93] },
    ],
  },
  // the HUD (view3d/hud3d.ts) mid-fight: seat 0 has sprayed Fire and queues Water + Cold, hurt and burning; seat 1 and a goblin are off screen
  hud: { wiz: [[95, 96], [140, 96]], gob: [[90, 89.5], [95, 88.8], [100, 89.5], [50, 92]], face: 0.75, spell: 'fire+fire/force', at: [95, 89], ticks: 100, hud: true },
  // the practice ground (54 x 40 u; its dummies stand at 18,21 / 27,19 / 36,21): two wizards in the middle of the yard
  practice: { room: 'practice', wiz: [[23, 23.5], [31, 23.5]], gob: [], face: 0.75 },
  // Fire spray from the yard at the middle dummy, 70 ticks in
  'practice-fire': { room: 'practice', wiz: [[27, 25.5], [33, 28]], gob: [], face: 0.75, spell: 'fire+fire+fire/force', at: [27, 19], ticks: 70 },
  // the buildings yard (188 x 80 u; the gatehouses in its east part): one wizard up on stone-demo's porch landing, one on its bottom step
  buildings: { room: 'buildings', wiz: [[44, 36], [46, 40.5]], gob: [], face: 0.75 },
  // the opening's grey walk (746 x 466 u; a paper-map point (x, y) is (x + 310, y + 300) here): the start court, the armillary,
  // the gorge bridge by the battery, the cliff road's middle tier
  district: { room: 'district', wiz: [[342, 168], [344, 169]], gob: [], face: 0.75 },
  // the opening as one world (tools/kit/compose.py; scene points as the district's): the courtyard's main gate, the road
  // down to the infirmary, and the infirmary's north gate
  'opening-gate': { room: 'opening', wiz: [[412, 252], [414, 253]], gob: [], face: 0 },
  'opening-road': { room: 'opening', wiz: [[572, 262], [574, 263]], gob: [], face: 0.25 },
  'opening-infirmary': { room: 'opening', wiz: [[570, 292], [572, 293]], gob: [], face: 0.25 },
  // the start court and the drill yard set into the one world: the court's bench, and the yard's arrival on its rim
  'opening-start': { room: 'opening', wiz: [[342, 168], [344, 169]], gob: [], face: 0.25 },
  'opening-yard': { room: 'opening', wiz: [[226, 182], [228, 183]], gob: [], face: 0.5 },
  // the battery set into the one world: its rear yard and well from inside the south gate, and its wall, defences and killing
  // ground with goblins at the stakes
  // walk B half way up its lawn run: the battery's smoking stack ahead over the groves (walker pin p7)
  'opening-battery-cue': { room: 'opening', wiz: [[668, 170], [671, 171]], gob: [], face: 0.625 },
  'opening-battery': { room: 'opening', wiz: [[605, 114], [609, 115]], gob: [], face: 0.75 },
  'opening-battery-wall': { room: 'opening', wiz: [[590, 100], [594, 101]], gob: [[582, 73], [584, 72.5], [626, 71], [628, 71.5], [603, 66]], face: 0.75 },
  'district-court': { room: 'district', wiz: [[310, 310], [314, 311]], gob: [], face: 0.75 },
  'district-gorge': { room: 'district', wiz: [[520, 108], [524, 109]], gob: [], face: 0.75 },
  'district-cliff': { room: 'district', wiz: [[90, 262], [94, 263]], gob: [], face: 0.75 },
  // the pull-out test's lookouts (view3d/lookout.ts, with &lookout=3): the court's overlook bay above the plaza, and the grey
  // walk's three (the last bend above the infirmary, the harbor stair's head, the ward line's back gate)
  'lookout-plaza': { wiz: [[103, 61], [105, 61.8]], gob: [], face: 0.75 },
  'lookout-infirmary': { room: 'district', wiz: [[570, 244], [572, 244.8]], gob: [], face: 0.75 },
  'lookout-harbor': { room: 'district', wiz: [[188, 262], [190, 262.8]], gob: [], face: 0.75 },
  'lookout-ward': { room: 'district', wiz: [[310, 144], [312, 144.8]], gob: [], face: 0.25 },
  // the infirmary's lawn by the beds (the grass: kit-ground.ts), one wizard standing on it
  infirmary: { room: 'infirmary', wiz: [[150, 70], [152, 70.8]], gob: [], face: 0.75 },
  // a Fire spray by the infirmary's lantern post, for the night's light (&mood=night&runes=1)
  'infirmary-fire': { room: 'infirmary', wiz: [[150, 70], [156, 72]], gob: [[146, 63.5], [150, 62.8], [154, 63.5]], face: 0.75, spell: 'fire+fire+fire/force', at: [150, 63], ticks: 70, hold: true },
  // the infirmary's well and its lines (the fix: sim infirmary.ts; &at=free or &at=lit for after), two wizards south of it
  'infirmary-well': { room: 'infirmary', wiz: [[67, 44], [73, 44.5]], gob: [], face: 0.75 },
  // the infirmary's people (view3d/townsfolk.ts): the west ward, the north tent and triage, the field, the road out
  'folk-ward': { room: 'infirmary', wiz: [[42, 42], [44, 43]], gob: [], face: 0.75 },
  'folk-cots': { room: 'infirmary', wiz: [[34, 37], [50, 35]], gob: [], face: 0.75 },
  'folk-north': { room: 'infirmary', wiz: [[56, 30], [59, 30.5]], gob: [], face: 0.75 },
  'folk-field': { room: 'infirmary', wiz: [[32, 40], [34, 41]], gob: [], face: 0.75 },
  'folk-road': { room: 'infirmary', wiz: [[156, 75], [158, 75.5]], gob: [], face: 0.75 },
  // an ally soldier set on by three goblins on the plaza, a wizard's Life beam on him 80 ticks in (sim spawn.ts spawnAlly)
  // the director's drill on the plaza, 3.5 s in: wizard 0 near the scrum has drawn one goblin per wizard off the soldier,
  // and the skulkers, busy to the north-east, have turned on the party (with ?orders=1, each goblin's group and order)
  director: { wiz: [[93, 95], [100, 97]], gob: [], drill: [95, 89], ticks: 210 },
  ally: { wiz: [[95, 94.5], [100.5, 94]], gob: [[92.5, 90], [97.5, 89.5], [95, 87.5]], ally: [[95, 90]], face: 0.75, spell: 'life+life/force', at: [95, 90], ticks: 80 },
  // the ally fight above with a fourth goblin and no heal on him (the wizard heals itself: a cast gives the shot its __advance), for filming his
  // blows, flinches and fall (scripts/ally-film.mjs)
  'ally-fight': { wiz: [[95, 96], [130, 100]], gob: [[92.5, 90], [97.5, 89.5], [95, 87.5], [93, 87.8]], ally: [[95, 90]], face: 0.75, spell: 'life/self', at: [95, 96], ticks: 1 },
  // a three-rune Frost ring among goblins on the plaza, just after it went off (with ?clip=1, a film: scripts/cold3d-clips.mjs)
  cold: { wiz: [[95, 95], [106, 99]], gob: [[90.5, 91], [95, 90], [99.5, 91.5], [92, 98.5], [99, 98]], face: 0.75, spell: 'cold+cold+cold/area', at: [95, 95], ticks: 36 },
};

/** The ?shot= scene asked for, if any (undefined for a name it doesn't know). */
export function shotNamed(name: string): Shot | undefined { return SHOTS[name]; }

/**
 * The HUD shot's state after its cast: the goblins back where they stood (scene u, in spawn order), seat 0 done casting,
 * hurt, burning and queueing Water + Cold, the east goblin chilled.
 */
function hudShot(w: World, gob: [number, number][]): void {
  const b = w.bodies, s = w.seats;
  b.hp[0] = b.maxHp[0] * 0.55; b.burn[0] = 120; b.burnPool[0] = 18;
  s.phase[0] = PHASE.idle; s.queue[0] = elementId('water'); s.queue[1] = elementId('cold'); s.queueLen[0] = 2;
  let k = 0;
  for (let i = MAX_SEATS; i < b.kind.length && k < gob.length; i++) {
    if (b.kind[i] !== KIND.enemy) continue;
    b.x[i] = simX(gob[k][0]); b.y[i] = simY(gob[k][1]); k++;
    if (b.x[i] > simX(98)) { b.chill[i] = 0.6; b.hp[i] = Math.min(b.hp[i], b.maxHp[i] * 0.7); }
  }
}

/**
 * Sets the shot's scene in `world` and runs its casts to the moment of the shot. Returns its next tick (its casts'
 * inputs, drawn), for window.__advance, or null for a shot with no casts.
 */
export function stageShot(world: World, view: View3D, shot: Shot): (() => void) | null {
  let shotStep: (() => void) | null = null;
  setSceneOrigin(world.def);
  shot.wiz.forEach(([x, y], s) => { world.bodies.x[s] = simX(x); world.bodies.y[s] = simY(y); world.bodies.face[s] = shot.face ?? 0.75; });
  for (const [x, y] of shot.ally ?? []) { const i = devSpawnAlly(world, ARCH.soldier, simX(x), simY(y)); if (i >= 0) world.bodies.face[i] = ((shot.face ?? 0.75) + 0.5) % 1; }
  for (const [x, y] of shot.gob) { const i = devSpawnEnemy(world, ARCH.swarmer, simX(x), simY(y)); if (i >= 0) world.bodies.face[i] = ((shot.face ?? 0.75) + 0.5) % 1; }
  view.beforeStep(world);
  if (shot.drill) {
    devDirectorDrill(world, simX(shot.drill[0]), simY(shot.drill[1]));
    const inputs = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
    for (let k = 0, n = optNum('shotTicks', optNum('ticks', shot.ticks ?? 0)); k < n; k++) { view.beforeStep(world); step(world, inputs); view.afterStep(world); }
  }
  const casts = shot.casts ?? (shot.spell ? [{ spell: shot.spell, at: shot.at! }] : []);
  if (casts.length) {
    world.mode = { ...world.mode, runeMax: () => 5 };   // the court (and the party's pools) give no runes: five each, for this shot only
    casts.forEach((_, p) => devRefillRunes(world, p));
    if (shot.hold) devStage(world, { hold: true, puppet: -1, goal: null, aim: 0 });   // `hold`: the goblins stand where they were put
    const ds = casts.map((c) => parseDemo(`${c.spell}@${simX(c.at[0])},${simY(c.at[1])}`)!);
    let k = 0;
    const stepShot = (withView: boolean) => {
      const inputs = Array.from({ length: MAX_SEATS }, (_, p) => (ds[p] && k >= (casts[p].lag ?? 0) ? demoInput(world, k - (casts[p].lag ?? 0) + p * 37, p, ds[p]) : NO_INPUT));
      if (withView) view.beforeStep(world);
      step(world, inputs);
      if (withView) view.afterStep(world);
      k++;
    };
    // ?clip=1: the tick seat 0's spell goes off (found on a scratch run), and __seek(t) to step on to t s after it
    let end = optNum('shotTicks', optNum('ticks', shot.ticks ?? 60));
    if (optOn('clip')) {
      const start = snapshot(world);
      let castAt = -1;
      while (castAt < 0 && k < 600) { stepShot(false); if (world.events.some((e) => e.who === 0 && e.kind === 'cast')) castAt = world.clock[0]; }
      restore(world, start); k = 0;
      end = Math.max(0, castAt - world.clock[0] - 30);   // the film starts half a second before the spell
      const film = window as unknown as { __ready: boolean; __seek: (t: number) => void };
      film.__seek = (t) => {
        film.__ready = false;
        while (k < 2000 && world.clock[0] < castAt + Math.round(t * 60)) stepShot(true);
        // posed on the sim's clock, so a frame looks the same however long it took
        view.draw(world, 0, (world.clock[0] * 1000) / 60);
        film.__ready = true;
      };
    }
    shotStep = () => stepShot(true);
    while (k < end) stepShot(true);
  }
  if (shot.hud) { hudShot(world, shot.gob); view.beforeStep(world); }
  return shotStep;
}
