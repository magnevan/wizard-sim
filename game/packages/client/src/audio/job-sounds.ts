/**
 * What the goblins with a job sound like beyond their blows (enemy-voices.ts has those): the war drum struck and broken, the
 * great crossbow winched back, the highwaymen's, the rider's bow, the chief's chair, and the bees round you. Pure, like the set pieces: it reads the sim's state
 * against the last shown step. why: design/2026-12-26-the-road-has-sounds, design/2026-12-29-the-land-stories-are-heard
 */
import { AI, ARCH, CHAIR_PHASE, chairNow, KIND, MAX_MISSILES, MAX_SEATS, MISSILE, T, marchNow, moment, landDrum, type World } from '@wizard-sim/sim';
import { sinceBeat } from '../view3d/war-beat';
import { CROSSBOW } from '../scene-times';
import { composeBees, composeChair, composeCrossbowReload, composeDrumBeat, composeReload, composeStrike } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Listener, Rand } from './variation';

/** s after its shot that a crossbow is heard being drawn back: the great one on its cart, and a highwayman's, once its kick is over. */
const WINCHES: Readonly<Partial<Record<number, number>>> = { [ARCH.boltcart]: 0.9, [ARCH.highwayman]: CROSSBOW.kicks - CROSSBOW.looses, [ARCH.crossbow]: CROSSBOW.kicks - CROSSBOW.looses };
/** u from you that bees are heard, and how many swarms at once. */
const BEES = { near: 16, most: 2, /** One that is sounding counts as this much nearer, so that two at the same distance don't take turns. */ stays: 0.7 };

export class JobSounds {
  /** What the last shown step saw: s since each drum's last blow, each crossbow's ticks since its shot, and which arrows flew. Null before the first. */
  private beats: Float64Array | null = null;
  private wound: Int32Array | null = null;
  private swarms: number[] = [];
  private flew = new Uint8Array(MAX_MISSILES);
  /** The phase the chief's chair was in, and s since he had thrown. */
  private chair = 0;
  private fell = false;
  private threw = 0;
  /** Per block of the dead king's army, s since its drum was struck. */
  private army: number[] = [];
  /** s since the one at the small barrows struck his, on the land of the oath. */
  private alone = 0;

  constructor(private rand: Rand) {}

  reset(): void { this.beats = this.wound = null; }

  step(w: World): Beat[] {
    const b = w.bodies, m = w.missiles, r = this.rand, out: Beat[] = [], first = !this.beats;
    const beats = this.beats ??= new Float64Array(b.kind.length).fill(Infinity), wound = this.wound ??= new Int32Array(b.kind.length);
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      const up = b.kind[i] === KIND.enemy && b.hp[i] > 0;
      const n = up && b.arch[i] === ARCH.wardrum ? sinceBeat(w, i) : Infinity;
      if (n < beats[i] && n < 0.2 && !first) out.push({ x: b.x[i], y: b.y[i], make: () => composeDrumBeat(r) });
      beats[i] = n;
      const after = WINCHES[b.arch[i]], s = up && after && b.ai[i] === AI.cooldown ? b.aiT[i] : 0, great = b.arch[i] === ARCH.boltcart;
      if (after && s >= T(after) && wound[i] < T(after) && wound[i] > 0) out.push({ x: b.x[i], y: b.y[i], group: 'attack', make: () => (great ? composeReload(r) : composeCrossbowReload(r)) });
      wound[i] = s;
    }
    // the dead army's drums, by the blow the picture shows (sim oath-march.ts)
    const army = marchNow(w);
    this.army = army?.blocks.map((q, k) => { if (army.on && !q.halted && q.drummer >= 0 && q.beat < this.army[k] && !first) out.push({ x: b.x[q.drummer], y: b.y[q.drummer], make: () => composeDrumBeat(r) }); return q.beat; }) ?? [];
    const alone = landDrum(w);
    if (alone?.on && alone.beat < this.alone && !first) out.push({ x: b.x[alone.drummer], y: b.y[alone.drummer], make: () => composeDrumBeat(r) });
    this.alone = alone?.beat ?? 0;
    // the chief: his chair comes down with a crash and is heaved up again, he grunts as he throws, and in the end he sits down and sulks
    const c = chairNow(w), chair = c?.phase ?? 0;
    // (the first time it hangs there for a while, and as the world stands still for that scene-sounds.ts has the crash)
    const fell = c && chair === CHAIR_PHASE.down && c.t > 0;
    if (fell && !this.fell && moment(w)?.name !== 'hangs' && !first) out.push({ x: c.x, y: c.y, make: () => composeChair('falls', r) });
    if (c && this.chair === CHAIR_PHASE.down && (chair === CHAIR_PHASE.borne || chair === CHAIR_PHASE.flees) && !first) out.push({ x: c.x, y: c.y, make: () => composeChair('up', r) });
    if (c && chair === CHAIR_PHASE.sulks && this.chair && this.chair !== chair && !first) out.push({ x: c.x, y: c.y, make: () => composeChair('sulks', r) });
    if (c && c.threw < this.threw && !first) out.push({ x: c.x, y: c.y, group: 'attack', make: () => composeStrike('brute', r) });
    this.chair = chair; this.fell = !!fell; this.threw = c?.threw ?? 0;
    for (let j = 0; j < MAX_MISSILES; j++) {
      const flies = m.alive[j] && m.type[j] === MISSILE.arrow ? 1 : 0, o = m.owner[j];
      if (flies && !this.flew[j] && !first && o >= MAX_SEATS && b.arch[o] === ARCH.carrier) out.push({ x: m.x[j], y: m.y[j], group: 'attack', make: () => composeStrike('caster', r) });
      this.flew[j] = flies;
    }
    return out;
  }

  /** The swarms nearest you. */
  hums(w: World, l: Listener): Hum[] {
    const b = w.bodies, near: { i: number; d: number }[] = [];
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.bees || b.hp[i] <= 0) continue;
      const d = Math.min(Math.hypot(b.x[i] - l.cx, b.y[i] - l.cy), Math.hypot(b.x[i] - l.earX, b.y[i] - l.earY));
      if (d < BEES.near) near.push({ i, d: this.swarms.includes(i) ? d * BEES.stays : d });
    }
    this.swarms = near.sort((p, q) => p.d - q.d).slice(0, BEES.most).map(({ i }) => i);
    return this.swarms.map((i) => ({ id: `bees:${i}|swarm`, x: b.x[i], y: b.y[i], gain: 1, plan: () => composeBees(this.rand) }));
  }
}
