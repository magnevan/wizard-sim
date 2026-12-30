/**
 * The robbers of the drowned street, on the lake's land (lakeside.ts): highwaymen with crossbows, who rent the good side of it, and goblins across
 * from them. They can't stand each other. What either looses hurts the other, and whoever is hurt starts a quarrel: for a while each goes for
 * the nearest of the other gang, or for a wizard who is nearer. So the way through the street is to stand where a bolt for you goes past a neighbour.
 * w.lake.quarrel has the state.
 * why: design/2026-12-30-neighbours-who-shoot-each-other
 */
import { ARCH } from './archetypes';
import { T } from './config';
import type { FolkLine } from './folk';
import type { Mode } from './mode';
import { markerOf } from './room';
import { STOPS } from './trip-stops';
import { TEAM, alive, type World } from './world';

export const TENANTS = {
  /** s that a quarrel goes on, and before another can begin. */
  quarrel: 7, rest: 4,
  /** s that whoever was hurt is heard. */
  says: 2.6,
} as const;
/** Slots of w.lake.quarrel: the tick it ends, who was hurt first (+ 1), and how many there have been. */
export const QUARREL = { ends: 0, by: 1, n: 2, size: 3 } as const;
const STREET = STOPS.findIndex((s) => s.id === 'lakestreet');

/** Does body i belong to the drowned street? */
const ofStreet = (w: World, i: number): boolean => w.trip?.stop[i] === STREET + 1;
export const quarrelling = (w: World): boolean => !!w.lake && w.clock[0] < w.lake.quarrel[QUARREL.ends];

/** Enemy t, of the other gang, has caught what src meant for somebody else. */
function hurt(w: World, src: number, t: number): void {
  if (!w.lake || !ofStreet(w, src) || !ofStreet(w, t) || !alive(w, t)) return;
  const q = w.lake.quarrel;
  if (q[QUARREL.n] && w.clock[0] < q[QUARREL.ends] + T(TENANTS.rest)) return;
  q[QUARREL.ends] = w.clock[0] + T(TENANTS.quarrel); q[QUARREL.by] = t + 1; q[QUARREL.n]++;
}

/** What the first one hurt has to say to the neighbours. */
export function quarrelLine(w: World): FolkLine | undefined {
  if (!quarrelling(w)) return undefined;
  const q = w.lake!.quarrel, i = q[QUARREL.by] - 1, began = q[QUARREL.ends] - T(TENANTS.quarrel);
  if (w.clock[0] - began > T(TENANTS.says) || !alive(w, i)) return undefined;
  const them = w.bodies.team[i] === TEAM.robbers, n = (q[QUARREL.n] - 1) % 3;
  const text = (them ? ['That was my good coat!', 'Goblins! I said this street would go downhill!', 'You there! Mind the neighbours!'] : ['He shot me! The posh one shot me!', "That's it! Get next door!", 'Right! Who was that?'])[n];
  return { key: `quarrel-${q[QUARREL.n]}`, who: them ? 'The highwayman' : 'The goblin across the street', text, body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
}

/** The highwaymen keep to their doors. */
function door(w: World, i: number): [number, number] | undefined {
  if (w.bodies.arch[i] !== ARCH.highwayman || !ofStreet(w, i)) return undefined;
  const s = STOPS[STREET], n = w.trip!.place[i], more = n - s.who.length;
  const m = markerOf(w.def, (more < 0 ? s.who[n] : s.more[more % s.more.length])[0]);
  // (a big party meets more of them, who share a door: one beside the other)
  return m && [m.x + (more < 0 ? 0 : 1.4 * (Math.floor(more / s.more.length) % 4)), m.y];
}

/** A lake's mode with its tenants in it. */
export const withTenants = (m: Mode): Mode => ({
  ...m,
  enemies: {
    ...m.enemies,
    standoff: (w, i, t) => door(w, i) ?? m.enemies?.standoff?.(w, i, t),
    feuds: (w, i, t) => (quarrelling(w) && ofStreet(w, i) && ofStreet(w, t)) || m.enemies?.feuds?.(w, i, t) === true,
    strayed: (w, src, t) => { hurt(w, src, t); m.enemies?.strayed?.(w, src, t); },
  },
});
