/**
 * The Tune panel's Now page: what the player is in the middle of, as subjects (reach.ts) with a line on why each is
 * here. Pure: the noted play (tune-context.ts) and the world in, a list out.
 */
import { ARCHETYPES, CAMPAIGN, KIND, PHASE_ENC, elementName, isHarbor, rallyOf, roadRunes, sinkOf, type World } from '@wizard-sim/sim';
import type { Element } from '@wizard-sim/rules';
import { TuneContext } from '../tune-context';
import { GUARD_NAMES, WEAPON_NAMES, spellSubject, type Subject, type Uses } from './reach';

export interface Live { subject: Subject; why: string; rank: number }

/** Sim steps a second. */
const HZ = 60;
/** What you did longer ago than this isn't "lately". */
const LATELY = 600 * HZ;
/** How near (u) an enemy counts as around you: about a screen. */
const AROUND = 20;

export const ago = (steps: number): string => {
  const s = Math.round(steps / HZ);
  return s < 5 ? 'just now' : s < 90 ? `${s} s ago` : `${Math.round(s / 60)} min ago`;
};

/** Which rules are in force in this world, for the knobs that only count under some (reach.ts `in:`). */
export function usesOf(w: World, seat: number): Uses {
  const own = w.mode.regen?.(w, seat), survive = w.run !== null, campregen = !survive && own === CAMPAIGN.regen, openregen = w.mode.id === 'opening';
  const plenty = (w.mode.runeMax === undefined || (w.mode.id === 'foes' && !roadRunes(w))) && w.party === null;
  return {
    survive, campregen, ownregen: !campregen && !openregen && !w.lengths, openregen, guns: w.battery !== null, lengths: !!w.lengths, hardy: w.mode.wizardHp !== undefined, storm: isHarbor(w), hunts: !!w.mode.hunts, tired: w.tired !== null,
    waves: w.enc.state[0] !== PHASE_ENC.off && w.battery === null && !survive,
    // a possessed defence draws on the Fire pool too
    firepool: plenty || w.battery !== null, ownstyle: !survive, rally: rallyOf(w) !== null, sink: sinkOf(w) !== null,
    pools: plenty,
  };
}

/** Spells first, then what is in your hands, then who is around, each newest (or nearest) first. */
export function liveSubjects(ctx: TuneContext, w: World, seat: number): Live[] {
  const out: Live[] = [], b = w.bodies, s = w.seats;
  const lately = (at: number): boolean => ctx.now - at <= LATELY;
  for (const c of ctx.casts) {
    if (!lately(c.at)) continue;
    const subject = spellSubject(c.ids.map(elementName) as Element[], c.cast);
    if (subject && !out.some((o) => o.subject.name === subject.name)) out.push({ subject, why: `cast ${ago(ctx.now - c.at)}`, rank: 0 });
  }
  const held = TuneContext.heldEls(w, seat).map(elementName) as Element[];
  for (const [id, at] of [...ctx.weapons].sort((x, y) => y[1] - x[1])) {
    if (!lately(at) || !WEAPON_NAMES[id]) continue;
    const inHand = ctx.now === at && s.weapon[seat] > 0;
    out.push({ subject: { kind: 'weapon', name: WEAPON_NAMES[id], id, els: inHand ? held : id === 'staff' || id === 'blade' ? [] : [id as Element] }, why: inHand ? 'in your hands' : `used ${ago(ctx.now - at)}`, rank: 1 });
  }
  for (const [id, at] of [...ctx.guards].sort((x, y) => y[1] - x[1])) {
    if (lately(at) && GUARD_NAMES[id]) out.push({ subject: { kind: 'guard', name: GUARD_NAMES[id], id }, why: ctx.now === at ? 'on your arm' : `used ${ago(ctx.now - at)}`, rank: 1 });
  }
  // enemies on the screen, then those you fought lately
  const near = new Map<number, { n: number; d: number }>();
  for (let i = 0; i < b.kind.length; i++) {
    if (b.kind[i] !== KIND.enemy) continue;
    const d = Math.hypot(b.x[i] - b.x[seat], b.y[i] - b.y[seat]);
    if (d > AROUND) continue;
    const was = near.get(b.arch[i]);
    near.set(b.arch[i], { n: (was?.n ?? 0) + 1, d: Math.min(d, was?.d ?? d) });
  }
  const foe = (arch: number, why: string): void => {
    const a = ARCHETYPES[arch];
    if (a && a.hp < 999) out.push({ subject: { kind: 'enemy', name: a.name, id: a.id }, why, rank: 2 });
  };
  for (const [arch, { n }] of [...near].sort((x, y) => x[1].d - y[1].d)) foe(arch, `${n} near you${ctx.foes.has(arch) && lately(ctx.foes.get(arch)!) ? `, fought ${ago(ctx.now - ctx.foes.get(arch)!)}` : ''}`);
  for (const [arch, at] of [...ctx.foes].sort((x, y) => y[1] - x[1])) if (!near.has(arch) && lately(at)) foe(arch, `fought ${ago(ctx.now - at)}`);
  return out;
}
