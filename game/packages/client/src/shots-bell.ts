/**
 * The supper bell, played for a still (shots.ts `bell`, sim bell.ts). Which part: `knock` (a goblin at the hammer), `comes` (the troll on its way), `batters` (its fists
 * land on whoever stood there), `ring` (seat 0 at the hammer by the gate), `gate` (the troll at the gate), `falls` (the gate goes, and everything
 * stops), `tower` (stew on its way), `down` (the tower has come down a storey), `empty` (the troll out of the larder), `smell` (it is after seat 0), `bare` (it has
 * knocked the Cook's lid off), `sits` (it sits down in the gateway), `shake` and `rush` (under the lids), `swat` (into the troll), `shut` (it is won).
 */
import { ARCH, BELL, BELL_SPOT, COOK, EL, KIND, MAX_SEATS, NO_INPUT, RUSHES, TROLL, archesNow, bellSite, cookNow, moment, quantize, rushNow, splashesNow, step, trollNow, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

/** Whose places and set-up a film borrows. */
const FILMS: Record<string, string> = { 'film-comes': 'batters', 'film-batter': 'batters', 'film-sniff': 'batters', 'film-sulk': 'batters', 'film-splash': 'tower', 'film-drop': 'down', 'film-swing': 'foot', 'film-struck': 'bare', 'film-pleads': 'sits', 'film-take': 'sits', 'film-sits': 'sits', 'film-rush': 'swat', 'film-shut': 'shut', 'film-wash': 'smell' };
export function stageBell(world: World, view: View3D, asked: string, ticks: number): () => void {
  const part = FILMS[asked] ?? asked;
  const b = world.bodies, site = bellSite(world), g = site.arches[2], home = site.arches[0];
  const troll = () => trollNow(world), cook = () => cookNow(world)!, rush = () => rushNow(world), m = () => moment(world);
  let stripped = false, tick = 0, washes = 0;
  /** Where the wizards stand until it has come to that. */
  const spots = (): readonly (readonly [number, number])[] => {
    if (part === 'knock' || part === 'comes' || part === 'batters') return [[home.x + 7, home.y + 5], [home.x + 9, home.y + 3]];
    if (part === 'ring') return [[g.x + BELL_SPOT.x, g.y + BELL_SPOT.y], [g.x - 4, g.y + 6]];
    if (part === 'gate' || part === 'falls') return troll()?.arch === 2 || (troll()?.victim ?? -1) >= 0 ? [[-4.5, 7], [-6.5, 8]] : [[g.x + BELL_SPOT.x, g.y + BELL_SPOT.y], [-6.5, 8]];
    if (asked === 'film-splash' || asked === 'film-drop') return [[-2, -13], [9, -12]];
    if (asked === 'film-pleads' || asked === 'film-take') return [[-1, -7], [0.5, -4.5]];
    if (part === 'tower' || part === 'down') return [[1.5, -9.5], [8.5, -8.5]];
    if (part === 'foot') return [[b.x[cook().i] - 2, b.y[cook().i] + 0.6], [8.5, -6]];
    if (part === 'sits') return [[-5, -7], [4, -8]];
    if (part === 'shake' || part === 'rush') return [[-2, -6], [6, -3]];
    if (part === 'swat') return rush()?.does === RUSHES.run ? [[6.5, -2.5], [8, -5]] : [[0, -3.7], [8, -5]];
    if (part === 'bare') return [[1, -16.5], [-3, -14]];
    if (part === 'smell') return [[-3, -12], [3, -9]];
    return [[cook().i >= 0 ? b.x[cook().i] - 5.5 : 0, -5], [3, -7]];
  };
  const next = (): void => {
    if (tick++ >= 0 && !reached()) spots().forEach(([x, y], s) => { if (world.seats.active[s]) { b.x[s] = x; b.y[s] = y; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; b.downed[s] = 0; b.face[s] = 0.75; } });
    if ((part === 'ring' || part === 'gate' || part === 'falls') && !stripped && tick > 8) for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.bellLink) stripped = true;
    // (the goblins keep off, for a clear picture of the wizard at the hammer)
    if (part === 'ring' || part === 'gate' || part === 'falls') for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.swarmer && (part !== 'ring' || Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 5)) b.stun[i] = 4;
    if (part === 'down' && tick === 40) for (let i = MAX_SEATS, n = 0; i < b.kind.length && n < 2; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.bellLeg) { b.hp[i] = 0; n++; }
    if (part === 'empty' && tick === 60) world.bell!.at[0] = 0;
    if (asked === 'film-sulk' && troll()?.does === TROLL.batters) world.bell!.at[4] = 0;
    if (part === 'foot' && tick === 40) { world.bell!.state[25] = 0; world.bell!.state[21] = COOK.foot; b.x[cook().i] = 3; b.y[cook().i] = -9; }
    if (part === 'shut' && tick === 90) world.bell!.at[0] = 0;
    if (part === 'bare') world.bell!.state.fill(0, 60, 64);
    if (part === 'smell') { if (asked === 'film-wash' && was) { if (!washes++) world.bell!.state[60] = 400; if (washes === 20) b.wet[0] = 90; } else world.bell!.state[60] = 400; }
    const inputs = Array.from({ length: MAX_SEATS }, (_, s) => (s === 0 && part !== 'ring' && part !== 'gate' && part !== 'falls') || !world.seats.active[s] ? NO_INPUT : s === 0 && archesNow(world, site)[2].wrapped ? quantize({ ...NO_INPUT, aimX: (g.x - 1 - b.x[0]) * 32, aimY: (g.y + 0.5 - b.y[0]) * 32, press0: tick === 5 ? EL.water : 0, buttons: tick > 8 && tick < 40 ? 1 : 0 }) : NO_INPUT);
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
  };
  let was = false;
  const at = (): boolean => {
    const t = troll(), c = cook(), r = rush();
    switch (asked) {
      case 'knock': { const a = archesNow(world, site)[0]; return a.by >= MAX_SEATS && a.knocks > 0.5; }
      case 'comes': return t?.does === TROLL.comes && t.t > 2.6;
      case 'batters': return t?.does === TROLL.batters && t.t > BELL.troll.batter.lands;
      case 'ring': { const a = archesNow(world, site)[2]; return a.by === 0 && a.knocks > 0.52; }
      case 'gate': return t?.does === TROLL.batters && t.arch === 2 && t.t > BELL.troll.batter.lands;
      case 'falls': return (m()?.name === 'gateFalls') && m()!.t > 1.4;
      case 'tower': return splashesNow(world).some((q) => q.k > 0.62) && tick > 260;
      case 'down': return c.does === COOK.open;
      case 'empty': return m()?.name === 'larderEmpty' && m()!.t > 1.6;
      case 'smell': return t?.does === TROLL.swats && t.t > 0.6;
      case 'bare': return c.does === COOK.open;
      case 'sits': return m()?.name === 'sitsDown' && m()!.t > 1.5;
      case 'shake': return t?.does === TROLL.licks && !m() && r?.does === RUSHES.shake && r.k > 0.6;
      case 'rush': return t?.does === TROLL.licks && !m() && r?.does === RUSHES.run && r.t > 0.3;
      case 'swat': return c.does === COOK.open;
      // films, from where a move begins
      case 'film-comes': return t?.does === TROLL.comes;
      case 'film-batter': return t?.does === TROLL.batters;
      case 'film-sniff': return t?.does === TROLL.sniffs;
      case 'film-sulk': return t?.does === TROLL.staggers;
      case 'film-splash': return tick > 200 && c.move === 'splash';
      case 'film-drop': return c.does === COOK.open;
      case 'film-swing': return c.move === 'swing';
      case 'film-struck': return t?.does === TROLL.swats && t.victim === c.i;
      case 'film-pleads': return c.move === 'plead';
      case 'film-sits': return t?.does === TROLL.licks;
      case 'film-take': return t?.does === TROLL.gateway;
      case 'film-rush': return t?.does === TROLL.licks && !m() && r?.does === RUSHES.shake && r.k > 0.3;
      case 'film-wash': return tick > 90;
      case 'film-shut': return c.does === COOK.beaten;
      default: return m()?.name === 'kitchenShut' && m()!.t > 1.4;
    }
  };
  const reached = (): boolean => (was ||= at());
  for (let k = 0; k < 4800 && !reached(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return next;
}
