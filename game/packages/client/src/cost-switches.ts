/**
 * The F7 panel's cost switches (profile-panel.ts, Census tab): hide a category (census.ts) or turn a pass off, to see
 * what it costs by taking it away. Off unless touched: with nothing hidden, `begin` and `end` do nothing.
 *
 * A hidden category is taken out of the scenes for the world render only (View3D.render: `begin` before, `end` after),
 * so no game code that sets `visible` or adds children between frames can fight it, and so it costs nothing anywhere:
 * no matrices, no walk, no culling, no shadow, no draws. A subtree of that category alone leaves its parent's children
 * for the frame (the parent's `children` array is swapped for a filtered copy, and swapped back); a node of that
 * category with others under it (a building holding a lamp) stays in, and only it is masked out of every camera
 * (layers), so what is under it of another category still draws. Nodes marked `userData.keep` are never hidden (the sun:
 * it lights everything). why: code/2026-12-17-profiler-cost-switches
 */
import * as THREE from 'three';
import { CATEGORIES, type Category } from './census';

/** The passes that can be turned off. */
export const PASSES = ['shadows', 'effects', 'groundbake', 'msaa', 'scale'] as const;
export type Pass = (typeof PASSES)[number];
/** Each pass's name in the panel. */
export const PASS_LABEL: Record<Pass, string> = {
  shadows: 'shadow map', effects: 'effects pass', groundbake: 'ground cache', msaa: 'MSAA', scale: 'full resolution',
};
/** What turning each pass off does (the panel's hover text). */
export const PASS_HELP: Record<Pass, string> = {
  shadows: 'Off: the sun\'s shadow map is not redrawn (the last one stays on screen)',
  effects: 'Off: the spell effects\' pass, their grade mask and the heat haze are skipped',
  groundbake: 'Off: the floors\' colour is painted by their shader on every pixel instead of read from the baked cache (Tune › Ground cache)',
  msaa: 'Off: the world is drawn with no multisampling (Esc › Edge smoothing off)',
  scale: 'Off: the picture is drawn at half the pixels each way, then scaled up',
};

/** What turns a pass off and on again (View3D). `off(true)` is called once when it goes off, `off(false)` once when it comes back. */
export type PassHost = Record<Pass, (off: boolean) => void>;

/** A category's bit in a mask of categories. */
const bit = (c: Category) => 1 << CATEGORIES.indexOf(c);

/** What `begin` does, worked out by `plan`: children to leave out, by parent, and nodes to mask out of the cameras. */
interface Plan { cut: Map<THREE.Object3D, Set<THREE.Object3D>>; mask: THREE.Object3D[] }

export class CostSwitches {
  private hidden = new Set<Category>();
  private off = new Set<Pass>();
  private plan: Plan | null = null;
  private stale = true;
  private nextPlan = 0;
  private undo: (() => void)[] = [];
  /** Each cut parent's filtered children, kept while its children are the same array of the same length (no allocation a frame). */
  private kept = new Map<THREE.Object3D, { all: THREE.Object3D[]; n: number; some: THREE.Object3D[] }>();
  /** A timed frame of a measurement comes (cost-measure.ts): the plan is not redone, so no walk lands in it. */
  hold = false;

  /** `scenes`: every scene the world render draws, asked for again at each plan (a scene can be replaced). */
  constructor(private scenes: () => readonly THREE.Object3D[], private passes: PassHost) {}

  isHidden(c: Category): boolean { return this.hidden.has(c); }
  isOff(p: Pass): boolean { return this.off.has(p); }
  /** Anything switched now. */
  get any(): boolean { return this.hidden.size > 0 || this.off.size > 0; }

  hide(c: Category, on: boolean): void {
    if (on === this.hidden.has(c)) return;
    if (on) this.hidden.add(c); else this.hidden.delete(c);
    this.stale = true;
  }

  setOff(p: Pass, on: boolean): void {
    if (on === this.off.has(p)) return;
    if (on) this.off.add(p); else this.off.delete(p);
    this.passes[p](on);
  }

  /** Everything back on. */
  clear(): void {
    for (const c of [...this.hidden]) this.hide(c, false);
    for (const p of [...this.off]) this.setOff(p, false);
  }

  /**
   * Take the hidden categories out, for one render; `end` puts them back. The plan is redone on a change and once a
   * second (things are added as the game runs), except while `hold`.
   */
  begin(now = performance.now()): void {
    if (this.undo.length) this.end();
    if (!this.hidden.size) { this.plan = null; return; }
    if (this.stale || !this.plan || (!this.hold && now >= this.nextPlan)) {
      this.plan = plan(this.scenes(), this.hidden);
      this.stale = false; this.nextPlan = now + 1000;
      this.kept.clear();
    }
    for (const [parent, out] of this.plan.cut) {
      const all = parent.children;
      let k = this.kept.get(parent);
      if (!k || k.all !== all || k.n !== all.length) this.kept.set(parent, (k = { all, n: all.length, some: all.filter((c) => !out.has(c)) }));
      parent.children = k.some;
      this.undo.push(() => { parent.children = all; });
    }
    for (const o of this.plan.mask) {
      const m = o.layers.mask;
      o.layers.mask = 0;
      this.undo.push(() => { o.layers.mask = m; });
    }
  }

  end(): void {
    for (let i = this.undo.length - 1; i >= 0; i--) this.undo[i]();
    this.undo.length = 0;
  }
}

/**
 * Where the hidden categories are: each subtree all of them (and nothing kept) is cut from its parent (a scene's
 * children are cut when the scene itself is such a subtree); a node of a hidden category with other things under it is
 * masked, and its children looked at in turn.
 */
export function plan(scenes: readonly THREE.Object3D[], hidden: ReadonlySet<Category>): Plan {
  let hide = 0;
  for (const c of hidden) hide |= bit(c);
  const cut = new Map<THREE.Object3D, Set<THREE.Object3D>>(), mask: THREE.Object3D[] = [];
  // the categories in each subtree (a kept node counts as none of them, so it is never inside a cut)
  const has = new Map<THREE.Object3D, number>();
  const gather = (o: THREE.Object3D, cat: Category): number => {
    cat = o.userData.cat ?? cat;
    let m = o.userData.keep ? 1 << 30 : bit(cat);
    for (const c of o.children) m |= gather(c, cat);
    has.set(o, m);
    return m;
  };
  const visit = (o: THREE.Object3D, cat: Category, top: boolean) => {
    cat = o.userData.cat ?? cat;
    const m = has.get(o)!;
    if (!(m & hide)) return;
    if (!top && o.parent && (m & ~hide) === 0) {
      let s = cut.get(o.parent);
      if (!s) cut.set(o.parent, (s = new Set()));
      s.add(o);
      return;
    }
    if (hide & bit(cat) && !o.userData.keep && !top) mask.push(o);
    for (const c of o.children) visit(c, cat, false);
  };
  for (const s of scenes) {
    const cat: Category = s.userData.cat ?? 'other';
    gather(s, cat);
    visit(s, cat, true);
  }
  return { cut, mask };
}
