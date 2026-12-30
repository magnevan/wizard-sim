/**
 * The battery: stepping up to a defence and casting from it (docs/campaign/01-opening, beats 4 to 6).
 *
 * While you drive a defence your body is moved to the muzzle, the lotus centre or a point just outside the wall, so
 * every spell, the camera and whatever comes for you work from there unchanged. Only wall mounts leave your wizard visible at the
 * pedestal. A lotus takes you inside and returns you to (homeX, homeY). You can't be hurt or moved there, only wall mounts limit the turn, and
 * the pool on your bar is the defence's: Fire only. Your hands are put away.
 */
import { BSTEP } from './battery-waves';
import { len } from './geom';
import { markerOf, markersTagged, propsTagged, type Pt, type RoomDef } from './room';
import { BTN, type PlayerInput } from './input';
import { CAMPAIGN, RUNES, T, WELL } from './config';
import { EL, KEYED_EL, N_EL } from './elements';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { MAX_SEATS, PHASE, QUEUE_MAX, alive, concMax, infused, runeMax, wellDry, type World } from './world';

export const BATTERY = {
  /** How near a possession circle's middle you have to stand: inside it (its radius is 1.6, client art/feed-lines.ts), and a little. */
  reach: 2.0,
  baseRadius: 1.9,
  /** The battery room's wall line, world y (tools/segments/01-opening/battery-level.py: WALL_Y); the opening uses shield endpoints (siteOf). */
  wallY: -1,
  /** The battery room's gate fire spans x from -gate to gate on the wall's line. */
  gate: 3,
  /** In a world of places (the opening), the battery's lesson starts when a wizard comes this near its well: as they come up through its south gate. */
  arriveReach: 24,
  /** How far outside the wall's line the muzzle is: a body's radius and the wall's half-thickness, and a little. */
  muzzleGap: 0.9,
  /** The flamethrower's reach from there where a unit is widest on screen, against a wizard's 4.5. */
  sprayRange: 7.5,
  /** Its reach where the screen squashes it most. */
  sprayMax: 12,
  /**
   * What each rune past the first adds to a defence's own spells, whose sizes were set for its lane and don't grow like a wizard's:
   * its ring's reach and a placed spell's radius (u), and its spray's width (the bulb's share of its reach). why: design/2026-12-24-more-runes-more-ground
   */
  perRune: { ring: 0.6, place: 0.4, spray: 0.02 },
  /** A placed spell's reach, from the same point. */
  placeRange: 18,
  /** How far outside the wall's line a placed spell has to land. */
  placeClear: 1,
  /** A defence's ring: a half-ring on the enemy's side. The wall hides about 4 units of ground behind it, so it has to reach past that. */
  ringRadius: 7,
  /**
   * A lotus stands in the open, so it aims its close blast as a wizard on foot does. With the cursor on it (within `at` u, its
   * plinth) that is a whole ring; aimed out it is a fan of fire from its open petals, this long (u), this much longer a rune, and this far to either side (turns).
   * It reaches past the ring and stops short of the archers. why: design/2026-12-24-lotus-arc
   */
  lotus: { at: 1.9, reach: 10, perRune: 0.6, half: 0.17, line: 0.45 },
  /** The head swings this far either way of straight out, in turns: 70 degrees. Further round, the barrel's line stays inside the wall. */
  swing: 0.194,
  /** The flamethrower lands at least this far outside the wall's line, where enemies batter it. */
  landClear: 1.2,
  /** And burns whatever is this near where it lands, as well as along its cone. */
  splash: 1.7,
} as const;

/** Straight out from the wall, north, as a facing in turns. */
const STRAIGHT_OUT = 0.75;

/**
 * Where a battery's parts stand. The battery room names them with tagged props and its portals; a kit scene (the
 * battery set into the opening's one world) has only markers, so they are its markers with the same tags, the gaps its
 * `gap` markers beside them (the same place's: the towers' id prefix, `battery--` there), and the defence line from two shield endpoints. You possess a defence from the glyph circle at its foot (magic, not
 * knobs and levers), in the towers' order. Code, not state: fixed by the room, like `def`.
 */
export interface BatterySite {
  readonly lotus: boolean;
  readonly towers: readonly Pt[];
  readonly circles: readonly Pt[];
  readonly stakes: readonly Pt[];
  readonly well: Pt | undefined;
  /** Where each lane's groups come out of the trees. */
  readonly gaps: readonly Pt[];
  /** World y of the academy shield or the standalone gate. */
  readonly wallY: number;
  /** Extent of the shield or gate fire along x. */
  readonly gate: readonly [number, number];
  /** The battery's end, in the opening only (battery-glass.ts): the last pylon the glass reaches, the stores raiders loot, and the west gate they leave by. */
  readonly end: Pt | undefined;
  /** The ravine the line crosses, if any: x of the pylon on its west brink and its east one. No glass stands between them. */
  readonly brink: readonly [number, number] | undefined;
  readonly loot: readonly Pt[];
  readonly west: Pt | undefined;
  /** Where the log road crosses the dark shield line, for the raiders' way out; undefined without one. */
  readonly logs: Pt | undefined;
  /** The south gate, where the party comes in and the sergeant after it (battery-guard.ts). */
  readonly south: Pt | undefined;
}

/** The last room asked about and its site: read from the room once, not every time a lane enemy looks for its wall. */
let lastDef: RoomDef | undefined, lastSite: BatterySite | undefined;

export function siteOf(def: RoomDef): BatterySite {
  if (def === lastDef && lastSite) return lastSite;
  let s: BatterySite;
  const parts = (tag: string): Pt[] => [...propsTagged(def, tag), ...markersTagged(def, tag)].map((p) => [p.x, p.y] as const);
  const towerMarks = markersTagged(def, 'tower'), cut = towerMarks.length ? towerMarks[0].id.lastIndexOf('--') : -1;
  const prefix = cut >= 0 ? towerMarks[0].id.slice(0, cut + 2) : '';
  const shield = markersTagged(def, 'shield-line');
  const point = (id: string): Pt | undefined => { const m = markerOf(def, id); return m && [m.x, m.y]; };
  const banks = [point('glass-brink-w'), point('glass-brink-e')];
  const line = shield.length ? shield : markersTagged(def, 'gate-fire');
  s = {
    lotus: shield.length === 2, towers: parts('tower'), circles: parts('circle'), stakes: parts('stakes'), well: parts('well')[0],
    gaps: def.portals.length ? def.portals : markersTagged(def, 'gap').filter((m) => m.id.startsWith(prefix)).map((m) => [m.x, m.y] as const),
    wallY: line.length ? line[0].y : BATTERY.wallY,
    gate: line.length >= 2 ? [Math.min(line[0].x, line[1].x), Math.max(line[0].x, line[1].x)] : [-BATTERY.gate, BATTERY.gate],
    end: point('glass-end'), brink: banks[0] && banks[1] ? [banks[0][0], banks[1][0]] : undefined, loot: markersTagged(def, 'loot-spot').map((m) => [m.x, m.y] as const), west: point(`${prefix}gate-west`), south: point(`${prefix}gate-south`), logs: point('log-cart'),
  };
  lastDef = def; lastSite = s;
  return s;
}

/** Does this room have a battery (its defences' towers)? */
export const hasBattery = (def: RoomDef): boolean => siteOf(def).towers.length > 0;
const siteW = (w: World): BatterySite => siteOf(w.def);

export const driving = (w: World, i: number): boolean => !!w.battery && i >= 0 && i < MAX_SEATS && w.battery.drive[i] >= 0;

/** The last group is beaten and the crystal is about to give out: the defences shut, and nobody takes one or casts from one. */
const shutting = (w: World): boolean => w.enc.state[0] !== 0 && w.enc.state[1] === BSTEP.breath;

/** The possession circle (the old pedestal's place) within reach of this seat that nobody is using, or -1. */
export function pedestalNear(w: World, i: number): number {
  // the well's dry: the defences are dead, till the repair has relit them
  if (!w.battery || shutting(w) || (wellDry(w) && w.battery.wellT[2] < T(WELL.relit))) return -1;
  const b = w.bodies, pads = siteW(w).circles;
  let best = -1, bd: number = BATTERY.reach;
  for (let k = 0; k < pads.length; k++) {
    if (w.battery.drive.includes(k)) continue;
    const d = len(pads[k][0] - b.x[i], pads[k][1] - b.y[i]);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/** Whatever a wizard has queued, or is casting, is put away. */
export function clearHands(w: World, i: number): void {
  const s = w.seats;
  s.queueLen[i] = 0; s.phase[i] = PHASE.idle; s.timer[i] = 0; s.chanTicks[i] = 0; s.chanTimer[i] = 0; s.handT[i] = 0; s.blowT[i] = 0; s.blowK[i] = 0;
}

function takeDefence(w: World, i: number, k: number): void {
  const b = w.bodies, d = w.battery!, site = siteW(w), tower = site.towers[k];
  if (site.lotus) {
    b.burn[i] = 0;
    w.events.push({ tick: w.clock[0], kind: 'blink', who: i, x: b.x[i], y: b.y[i], x2: tower[0], y2: tower[1] });
  }
  d.drive[i] = k; d.homeX[i] = b.x[i]; d.homeY[i] = b.y[i];
  b.x[i] = tower[0]; b.y[i] = site.lotus ? tower[1] : site.wallY - BATTERY.muzzleGap; b.vx[i] = b.vy[i] = 0;
  clearHands(w, i);
  w.seats.runes.fill(0, i * N_EL, i * N_EL + N_EL);
  w.seats.runes[i * N_EL + EL.fire - 1] = RUNES.max.fire - d.spent[k]; // the defence's pool, as it was left
}

/**
 * Back to where you stepped up from, with your own pools: in a campaign area none until the infusion, its Fire pool
 * after (a defence relit by the repair); in free play and the opening's one world your pools full.
 */
export function stepAway(w: World, i: number): void {
  const b = w.bodies, d = w.battery!;
  if (siteW(w).lotus) w.events.push({ tick: w.clock[0], kind: 'blink', look: EL.fire, who: i, x: b.x[i], y: b.y[i], x2: d.homeX[i], y2: d.homeY[i] });
  b.x[i] = d.homeX[i]; b.y[i] = d.homeY[i]; b.vx[i] = b.vy[i] = 0;
  // runes queued and paid for but never cast stay in the defence (only Fire can be queued there)
  let left = w.seats.runes[i * N_EL + EL.fire - 1];
  for (let q = 0; q < w.seats.queueLen[i]; q++) if (!w.seats.owe[i * QUEUE_MAX + q]) left++;
  d.spent[d.drive[i]] = Math.max(0, RUNES.max.fire - left);
  d.drive[i] = -1;
  clearHands(w, i);
  w.seats.runes.fill(0, i * N_EL, i * N_EL + N_EL);
  w.seats.conc[i] = 0;
  if (!w.mode.campaign || w.mode.possession?.refill) { for (let id = 1; id <= KEYED_EL; id++) w.seats.runes[i * N_EL + id - 1] = runeMax(w, i, id); w.seats.conc[i] = concMax(w, i); return; }
  if (infused(w)) w.seats.runes[i * N_EL + EL.fire - 1] = WELL.own;
}

/** The Use button, on the press edge: step up to the nearest free defence, or step away from yours. Runs before the seats. */
export function batteryPress(w: World, inputs: readonly PlayerInput[]): void {
  const s = w.seats, d = w.battery!;
  // the well feeds a defence nobody is driving as well, so leaving one and coming back gains nothing
  for (let k = 0; k < MAX_SEATS; k++) if (!d.drive.includes(k)) d.spent[k] = Math.max(0, d.spent[k] - (CAMPAIGN.guns * d.flow[0]) / 60);
  for (let i = 0; i < MAX_SEATS; i++) {
    const inp = inputs[i];
    if (!inp || !s.active[i] || !alive(w, i) || !(inp.buttons & ~s.prevButtons[i] & BTN.use)) continue;
    if (d.drive[i] >= 0) { if (!shutting(w)) stepAway(w, i); continue; }
    const k = pedestalNear(w, i);
    if (k >= 0 && w.bodies.heldBy[i] < 0 && !w.bodies.downed[i]) takeDefence(w, i, k);
  }
}

/**
 * What a seat's buttons do while driving: spells only. With nothing queued and nothing going, your hands stay put away.
 * The Weapon cast is let through for its imbued burst: a wall defence's half-ring, a lotus's fan or ring (BATTERY.lotus).
 */
export function driveButtons(w: World, i: number, buttons: number): number {
  const s = w.seats;
  if (shutting(w)) return 0;
  return s.queueLen[i] > 0 || s.phase[i] !== PHASE.idle ? buttons & (BTN.force | BTN.area | BTN.weapon | BTN.clear | BTN.use) : buttons & (BTN.clear | BTN.use);
}

/**
 * The way a driven defence's head points, as a ground direction from its tower (not normalized): at the ground under
 * the cursor. The aim is measured from the body at the muzzle, about 4 units further out, so it's moved back onto the
 * tower. The stream lands where you aim (driveSpray), so what you point at is what burns; the barrel, high over the
 * ground, points down at it rather than through the cursor on the screen (aiming through the
 * cursor leaves a dead zone at the wall's foot, where the head swings away instead of down).
 */
export function aimFromTower(w: World, i: number): [number, number] {
  const s = w.seats, b = w.bodies, tower = siteW(w).towers[w.battery!.drive[i]];
  return [b.x[i] + s.aimX[i] - tower[0], b.y[i] + s.aimY[i] - tower[1]];
}

/** The way the head points, in turns: from the tower at the cursor, and no further round than the swing either side of straight out from the wall. */
export function driveFace(w: World, i: number): number {
  const [ax, ay] = aimFromTower(w, i);
  if (len(ax, ay) < 1e-6) return STRAIGHT_OUT;
  if (siteW(w).lotus) return atan2Turns(ay, ax);
  const a = atan2Turns(ax, -ay); // 0 is straight out, north; positive turns east; in (-0.5, 0.5]
  return STRAIGHT_OUT + Math.max(-BATTERY.swing, Math.min(BATTERY.swing, a));
}

/**
 * A driven defence's flamethrower: the way it goes from the muzzle (your body) and how far.
 *
 * It's drawn from the head as a jet along the barrel, so it does its work along that line too. It lands where you aim
 * along it (so it reaches what's close to the wall), never short of the ground
 * just outside the wall and never past its reach (measured from the tower, plus the muzzle's distance out along the
 * barrel); the spray runs from the muzzle to there, and splashes round where it lands (effects.ts). The muzzle is
 * outside the wall, so a jet aimed far enough round that its line stays inside the wall runs from the muzzle back
 * into the wall, and the wall stops it: the drawn jet stays inside too.
 */
export function driveSpray(w: World, i: number): { face: number; range: number } {
  const b = w.bodies, s = w.seats, site = siteW(w), [tx, ty] = site.towers[w.battery!.drive[i]], f = driveFace(w, i), dx = cosTurns(f), dy = sinTurns(f);
  if (site.lotus) return { face: f, range: Math.max(BATTERY.landClear, Math.min(sprayReach(dx, dy), len(s.aimX[i], s.aimY[i]))) };
  const out = (b.x[i] - tx) * dx + (b.y[i] - ty) * dy, most = out + sprayReach(dx, dy);
  const aimed = (b.x[i] + s.aimX[i] - tx) * dx + (b.y[i] + s.aimY[i] - ty) * dy;
  const least = Math.min(most, -dy > 0.05 ? (ty - (site.wallY - BATTERY.landClear)) / -dy : most);
  const d = Math.max(least, Math.min(most, aimed));
  const lx = tx + dx * d - b.x[i], ly = ty + dy * d - b.y[i];
  return { face: atan2Turns(ly, lx), range: len(lx, ly) };
}

/**
 * How far a defence's flamethrower reaches along (dx, dy). The camera squashes the ground 2:1 and is turned 45 degrees, so a
 * unit up the screen is half the pixels of one across it. Reach is set by how long the flame looks, up to a limit.
 */
export function sprayReach(dx: number, dy: number): number {
  const across = dx - dy, along = dx + dy;
  const onScreen = Math.sqrt(0.5 * across * across + 0.125 * along * along);
  return Math.min(BATTERY.sprayMax, BATTERY.sprayRange / Math.max(0.1, onScreen));
}

/** Where a defence's placed spell lands: the aim point on the enemy's side of the wall, within its own range. */
export function driveTarget(w: World, i: number): [number, number] {
  return drivePlace(w.bodies.x[i], w.bodies.y[i], w.seats.aimX[i], w.seats.aimY[i], siteW(w).lotus ? Infinity : siteW(w).wallY);
}

/** The same from a body at (x, y) aiming (ax, ay), in the real world's axes, against a wall's line at `wallY`: the client's reticle uses it too. */
export function drivePlace(x: number, y: number, ax: number, ay: number, wallY: number = BATTERY.wallY): [number, number] {
  const d = len(ax, ay), k = d > BATTERY.placeRange ? BATTERY.placeRange / d : 1;
  return [x + ax * k, Math.min(wallY - BATTERY.placeClear, y + ay * k)];
}
