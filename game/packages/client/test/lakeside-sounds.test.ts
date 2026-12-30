/** The lake's land as it is heard away from the Landlord's square (lakeside-sounds.ts, job-sounds.ts): the pike, the knoll's bell, the bed and the crossbows. */
import { describe, expect, it } from 'vitest';
import { AI, ARCH, KIND, KNOLL, KNOLL_DOES, MAX_BODIES, MAX_SEATS, NO_INPUT, PIKE_DOES, STOPS, WALL, createWorld, knollNow, lakeX, lakeY, loadNow, markerOf, pikeNow, squareX, squareY, step, type Room, type World } from '@wizard-sim/sim';
import { kept } from '../../sim/test/kept-land';
import { JobSounds } from '../src/audio/job-sounds';
import { LakeSounds } from '../src/audio/lake-sounds';
import { LakesideSounds } from '../src/audio/lakeside-sounds';
import { seeded } from '../src/audio/variation';

const ID = 'landb168bd3c' as Room;
const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
type Heard = { name: string; x: number; y: number }[];
const land = (): { w: World; s: LakesideSounds; jobs: JobSounds; lake: LakeSounds } => { kept(ID); return { w: createWorld(3, 1, { room: ID, dummies: false }), s: new LakesideSounds(seeded(3)), jobs: new JobSounds(seeded(3)), lake: new LakeSounds(seeded(3)) }; };
/** Seat 0 stands at a point, whole; what is heard there meanwhile. Stops early once `done`. */
function hold({ w, s, jobs, lake }: ReturnType<typeof land>, at: { x: number; y: number }, secs: number, done: () => boolean = () => false): Heard {
  const heard: Heard = [], b = w.bodies;
  for (let t = 0; t < secs * 60 && !done(); t++) {
    b.hp[0] = b.maxHp[0]; b.x[0] = at.x; b.y[0] = at.y; b.downed[0] = 0; step(w, still);
    for (const q of [...s.step(w, 1 / 60), ...jobs.step(w), ...lake.step(w, 1 / 60)]) heard.push({ name: q.make().name, x: q.x, y: q.y });
  }
  return heard;
}
const count = (heard: Heard, name: string): number => heard.filter((q) => q.name === name).length;

describe("the lake's land", () => {
  it('has the pike turn, leap and go back in, and slap about on the road where a wall has stopped it', () => {
    const q = land(), { w } = q, at = markerOf(w.def, 'lakepike')!, does = (): number => pikeNow(w)?.does ?? 0, b = w.bodies;
    hold(q, at, 1); for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.arch[i] === ARCH.caster || b.arch[i] === ARCH.swarmer) b.hp[i] = 0;
    let leapt = false;
    const heard = hold(q, at, 12, () => { leapt ||= does() === PIKE_DOES.leaps; return leapt && does() === PIKE_DOES.swims; }).filter((h) => h.name.startsWith('pike:')).map((h) => h.name);
    expect(heard).toEqual(['pike:coils', 'pike:leaps', 'pike:dives']);
    // a wall of rock along the road
    hold(q, at, 12, () => does() === PIKE_DOES.coils);
    const wl = w.walls; wl.type[0] = WALL.rock; wl.owner[0] = 0; wl.hp[0] = wl.maxHp[0] = 200; wl.born[0] = w.clock[0]; wl.x1[0] = at.x - 6; wl.x2[0] = at.x + 6; wl.y1[0] = wl.y2[0] = at.y;
    const down = hold(q, { x: at.x - 9, y: at.y }, 10, () => does() === PIKE_DOES.swims);
    expect(count(down, 'pike:lands')).toBe(1); expect(count(down, 'pike:slaps')).toBeGreaterThanOrEqual(5); expect(count(down, 'pike:slaps')).toBeLessThanOrEqual(6); expect(count(down, 'pike:dives')).toBe(1);
  });
  it('has the bell toll for the knoll within earshot of it, and the water come in', () => {
    const q = land(), { w } = q, foot = { x: lakeX(w, KNOLL.foot.x), y: lakeY(w, -8) };
    hold(q, foot, 1);
    const heard = hold(q, foot, 25, () => knollNow(w).does === KNOLL_DOES.in);
    expect(knollNow(w).does).toBe(KNOLL_DOES.in);
    expect(count(heard, 'church:bell')).toBe(4); expect(count(heard, 'wave:rolls')).toBe(1);
    for (const h of heard) if (h.name === 'church:bell') expect(Math.hypot(h.x - foot.x, h.y - foot.y)).toBeLessThan(18);
  });
  it('has the bed come down once', () => {
    const q = land(), { w } = q, b = w.bodies, at = markerOf(w.def, 'bedbearers')!;
    hold(q, { x: at.x, y: at.y + 45 }, 4);
    const k = STOPS.findIndex((s) => s.id === 'bedbearers') + 1, archer = Array.from(b.kind.keys()).find((i) => i >= MAX_SEATS && w.trip!.stop[i] === k && b.arch[i] === ARCH.caster)!;
    b.hp[archer] -= 1;
    const heard = hold(q, { x: b.x[archer], y: b.y[archer] + 8 }, 5);
    expect(loadNow(w, 'bedbearers')).toBeUndefined(); expect(count(heard, 'bed:drops')).toBe(1);
  });
  it('has the Landlord heard where he is on this land', () => {
    const q = land(), { w } = q, at = { x: squareX(w) - 3, y: squareY(w) - 4 };
    const heard = hold(q, at, 12, () => false).filter((h) => h.name === 'church:bell' || h.name.startsWith('wave:'));
    expect(heard.length).toBeGreaterThan(1);
    for (const h of heard) expect(Math.hypot(h.x - at.x, h.y - at.y)).toBeLessThan(40);
  });
  it('has a highwayman draw his string back once after each shot', () => {
    const q = land(), { w } = q, b = w.bodies;
    const at = markerOf(w.def, 'lakestreet')!, near = { x: at.x - 6, y: at.y };
    hold(q, near, 1);
    let shots = 0, was = 0;
    const i = Array.from(b.kind.keys()).find((n) => b.kind[n] === KIND.enemy && b.arch[n] === ARCH.highwayman && Math.abs(b.x[n] - at.x) < 2)!, door = b.x[i];
    const heard = hold(q, near, 20, () => { if (was === AI.windup && b.ai[i] === AI.cooldown) shots++; was = b.ai[i]; return shots === 2 && b.ai[i] === AI.windup; });
    expect(shots).toBe(2); expect(count(heard.filter((h) => Math.abs(h.x - door) < 2), 'crossbow:reload')).toBe(2);
  });
});
