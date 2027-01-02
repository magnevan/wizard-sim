/**
 * What the HUD says, read from the world each frame, with nothing drawn here: `info` for the painted HUD (painted-hud.ts),
 * `device` for the bar of a defence you drive (device-panel.ts; the painted HUD hides then) and `prompt` for a lesson's
 * prompt (prompt-panel.ts). view3d/hud3d.ts hands them on.
 */
import type { Element } from '@wizard-sim/rules';
import { BSTEP, EL, bindMax, blinkLocked, blinkSlowed, concMax, siteOf, CAMPAIGN, infused, crystalGivesOut, shutDown, ARMS, GUARD_NAME, guardDown, guardSize, paidShield, FRONT, SHIELD, N_EL, PHASE, QUEUE_MAX, RHYTHM, T, elementId, fullMask, normalHp, possessed, USED, runeRate, runeMax, sigilWaits, specOf, type World, unasked } from '@wizard-sim/sim';
import { HEAL, downPrompt, fireComes, HURT, lessonPrompt } from './battery-text';
import type { YardPrompt } from './yard-text';
import type { DeviceInfo } from './device-panel';
import { roomView, type BannerKit } from './room-views';

/** What element `id` has to give: runes for most, Concentration for Shield (E), Bindings for Sigil (D); 0 means locked. */
export const styleCap = (w: World, i: number, id: number): number => (id === elementId('shield') ? concMax(w, i) : id === elementId('sigil') ? bindMax(w, i) : runeMax(w, i, id));

/** How far (px) a prompt keeps from the keys, and how much of the painted HUD's height is under its line. */
const ASK_GAP = 5, ASK_FOOT = 0.16;
/**
 * Where a lesson's prompt `wd` x `h` goes (its top left, in the px of `paint`): left of the rune keyboard and the numbers beside it, on a line with its foot, so it covers neither
 * the ground at the wizard's feet nor the runes queued there. `paint` is where the painted HUD lies, shown or not. A prompt too long for
 * the room there goes above the whole painted HUD instead.
 */
export const promptAt = (paint: { x: number; y: number; w: number; h: number }, wd: number, h: number): { x: number; y: number } => {
  const x = Math.round(paint.x - ASK_GAP - wd), clear = x >= 3;
  return { x: Math.max(3, x), y: Math.max(3, Math.floor(paint.y + (clear ? paint.h * (1 - ASK_FOOT) : -2)) - h) };
};

/** The element ids of seat i's loaded runes. */
export const queueIds = (w: World, i: number): number[] => Array.from(w.seats.queue.subarray(i * QUEUE_MAX, i * QUEUE_MAX + w.seats.queueLen[i]));

/** s Space's cap stands beside runes that did nothing with another gesture. */
const SPACE_S = 2;

/** What the painted HUD reads from the HUD core each frame (HudCore.info). */
export interface PaintInfo {
  /** The bar shows: a rune is given and the wizard is not driving a defence. */
  show: boolean;
  /** What stands under the wizard's feet: the spell being cast, its title fading after, the queue being built, or nothing. */
  mode: 'none' | 'cast' | 'fade' | 'queue';
  title: string;
  /** The runes there (element ids), and which of the queue's are ghosts (queued before they were paid). */
  els: number[];
  ghosts: boolean[];
  /** A channelled spell and how much of its free time is left, 0..1. */
  channel: boolean;
  chanLeft: number;
  /** The queue's element ids (their caps show pressed) and the element whose upkeep is draining the pool, else 0. */
  queue: number[];
  upkeep: number;
  /** The guard in your hands, its colour element and its health left, 0..1. */
  guard: { el: string; k: number; /** Beaten down, on its way back (FRONT.back). */ down: boolean } | null;
  /** How many casts have done nothing so far: one more shakes the runes once. */
  refused: number;
  /** One just did nothing, and the same runes work with Space: its cap stands beside them. */
  space: boolean;
  /** Seconds until you can Blink again, while Shield is queued or the lock slows you too (CASTING.blinkLock); 0 when nothing keeps you from it. */
  barred: number;
  /** That lock slows your walk as well (CASTING.blinkLockPace). */
  slowed: boolean;
}

export class HudCore {
  /** A lesson's prompt now asked of this seat (a mode's banner: the battery's, the yard's, the infirmary's); undefined for none. */
  prompt: YardPrompt | undefined;
  /** The defence you drive, for its bar (device-panel.ts); null on foot, and once it shuts. */
  device: DeviceInfo | null = null;
  /** Seconds (sim time) when each element last ran dry or was spent, for seat 0. */
  readonly dryAt = new Float64Array(N_EL + 1).fill(-9);
  readonly spentAt = new Float64Array(N_EL + 1).fill(-9);
  /** Which elements had a pool last frame, and when each was last given (a chapter fills its sockets one by one). */
  private unlocked = new Uint8Array(N_EL + 1);
  private unlockAt = new Float64Array(N_EL + 1).fill(-9);
  private lastTitle = '';
  private lastCastAt = -9;
  /**
   * Whether this seat's current recovery follows a spell. Weapon moves recover too, but castQueue still holds the
   * last spell, so without this the chip showed that old combo on every swing (#2). Kept per sim step (noteStep).
   */
  private spellRecovery = false;

  /** Whose runes and queue the HUD shows: the local player's seat (online it isn't always 0). */
  constructor(public seat = 0) {}

  /** What a mode's banner may draw with (room-views.ts). */
  private readonly bannerKit: BannerKit = { lesson: (w) => this.lesson(w), prompt: (p) => { this.prompt = p; }, seat: () => this.seat };

  /**
   * The battery's lesson (battery-text.ts): what to do now and the keys for it, in place of any wave count or timer.
   * Away from the defences it asks you to step up to one; driving, it teaches the step's cast.
   */
  private lesson(w: World): void {
    const step = w.enc.state[1], driving = possessed(w, this.seat);
    // hurt on your own feet: heal yourself first (the Life you brought from the infirmary)
    const b = w.bodies, low = b.hp[this.seat] < HURT * normalHp(w, this.seat);
    const healing = !driving && low && !(w.seats.used[this.seat] & USED.healSelf) && runeMax(w, this.seat, elementId('life')) > 0 ? HEAL : undefined;
    const lotus = siteOf(w.def).lotus;
    const down = driving ? undefined : downPrompt(w, this.seat, step >= BSTEP.after);
    const p = down ?? fireComes(w) ?? healing ?? lessonPrompt(w, this.seat, driving, lotus);
    // (nothing is asked of anybody while the crystal gives out: they should see it)
    this.prompt = w.enc.state[0] !== 0 && !crystalGivesOut(w) ? p : undefined;
  }

  /** A mode's own banner (the battery's lesson, the yard's), where it has one; the waves' is wave-panel.ts. */
  private banner(w: World, t: number): void {
    this.prompt = undefined;
    roomView(w).banner?.(this.bannerKit, w, t);
  }

  /** Feed it each tick's events (dry runes, casts). */
  onEvent(kind: string, who: number, look: number | undefined, text: string | undefined, t: number): void {
    if (who !== this.seat) return;
    if (kind === 'dry' && look) this.dryAt[look] = t;
    if (kind === 'dry' && text === 'rest') { this.lastCastAt = t; this.lastTitle = 'Land a blow to hop back again'; }
    if (kind === 'dry' && text === 'far') { this.lastCastAt = t; this.lastTitle = 'Too far off to open'; }
    if (kind === 'dry' && text === 'runeless') { this.lastCastAt = t; this.lastTitle = 'No runes there to open'; }
    if (kind === 'cast') { this.lastCastAt = t; this.spellRecovery = true; if (text) this.lastTitle = text; }
  }

  private refusals = 0;
  /** Does the prompt now up show Space already? */
  private promptsSpace(): boolean { return !!this.prompt?.keys.some((k) => typeof k !== 'string' && k.key === 'space'); }
  private spaceAt = -9;
  private spaceFor = '';
  /** This seat's cast did nothing (its runes, `queue`, stay loaded); `self`: they'd work with Space. */
  refuse(t: number, queue: string, self: boolean): void { this.refusals++; this.spaceAt = self ? t : -9; this.spaceFor = queue; }

  /** Call after each sim step, before its events: a spell phase marks the coming recovery as a spell's; idle clears it. */
  noteStep(w: World): void {
    const ph = w.seats.phase[this.seat];
    if (ph === PHASE.idle) this.spellRecovery = false;
    else if (ph !== PHASE.recover) this.spellRecovery = true;
    else if (!this.spellRecovery) this.lastCastAt = -9; // a weapon move also ends the last spell's fading title
  }

  /** Where the painted HUD says element id's cap is on the view (HUD px), set by the 3D view; the infusion's rune lands there. */
  capCentre: (id: number) => { x: number; y: number } | null = () => null;
  /** Where the painted HUD lies on the view (HUD px) and whether it shows, set by the 3D view. */
  paintRect: () => { x: number; y: number; w: number; h: number; shown: boolean } = () => ({ x: 0, y: 0, w: 0, h: 0, shown: false });

  /** The middle of element id's socket on the view (HUD px): where the infusion's rune lands. */
  slotCentre(id: number): { x: number; y: number } {
    const c = this.capCentre(id);
    if (c) return c;
    const r = this.paintRect();
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }

  /** Element id's socket flashes in its colour from t (sim seconds): the infusion's rune landing in it. */
  flashSlot(id: number, t: number): void { this.unlockAt[id] = t; }

  /** Seconds since element id was given this beat (the battery's infusion), else 9. */
  unlockAge(w: World, id: number, t: number): number { return w.battery || w.inf ? t - this.unlockAt[id] : 9; }

  /** Reads the world for time t (sim seconds). */
  update(w: World, t: number): void {
    this.banner(w, t);
    const s = w.seats, i = this.seat;
    // Locked elements (a chapter's gating: max 0) show as empty sockets in the whole bar, filling in as
    // they're given; the bar shows once any rune is.
    let unlocked = 0;
    for (let e = 1; e <= N_EL; e++) {
      const open = styleCap(w, i, e) > 0;
      if (open) unlocked++;
      // an element this beat gives (the last one didn't): its socket fills with a flash
      if (open && !this.unlocked[e] && infused(w) && !possessed(w, i)) this.unlockAt[e] = t; // the battery's infusion: your own first rune
      this.unlocked[e] = open ? 1 : 0;
    }
    const driven = possessed(w, i);
    const channel = s.phase[i] === PHASE.channel, spec = s.phase[i] !== PHASE.idle && (s.phase[i] !== PHASE.recover || this.spellRecovery) ? specOf(w, i) : null;
    const upkeep = channel && spec && s.chanTicks[i] >= T(RHYTHM.naturalChannel) ? spec.form : 0;
    this.device = driven && !shutDown(w) ? this.deviceInfo(w, i, t, 'fire', 'Flame turret', upkeep) : null;
    // (nobody casts by a camp's fire: its panel is all there is to do)
    this.info = this.paintInfo(w, i, t, !driven && unlocked > 0 && !unasked(w, i) && !w.night?.sit[i], spec, channel, upkeep);
  }

  /** What a defence's bar shows: your runes of its one element. Rate and flow are shares of a full well's, so the bar shortens as the well fails. */
  private deviceInfo(w: World, i: number, t: number, el: Element, name: string, upkeep: number): DeviceInfo {
    const id = elementId(el);
    return {
      el, name, max: Math.round(runeMax(w, i, id)), held: w.seats.runes[i * N_EL + id - 1],
      rate: runeRate(w, i, id, fullMask(w, i)) / CAMPAIGN.guns, flow: w.battery!.flow[0], drain: upkeep === id,
      dry: t - this.dryAt[id] < 0.5 && Math.floor(t * 8) % 2 === 0, spent: t - this.spentAt[id] < 0.25,
    };
  }

  /** What the painted HUD needs besides the world: whether it shows, the queue or the spell, the guard. */
  private paintInfo(w: World, i: number, t: number, show: boolean, spec: ReturnType<typeof specOf> | null, channel: boolean, upkeep: number): PaintInfo {
    const s = w.seats, queue = queueIds(w, i);
    const out: PaintInfo = { show, mode: 'none', title: '', els: [], ghosts: [], channel: false, chanLeft: 0, queue, upkeep, guard: null, refused: this.refusals, space: false, barred: 0, slowed: blinkSlowed(w, i) && !w.bodies.downed[i] };
    if (out.slowed) out.barred = Math.ceil(blinkLocked(w, i) / T(1));
    if (s.guard[i]) {
      const GE = ['shield', 'earth', 'shield', 'fire', 'cold', 'lightning', 'water', 'arcane', 'life'][s.guard[i]] ?? 'shield';
      const name = GUARD_NAME[s.guard[i]] ?? 'mirror';
      const whole = ((ARMS.hp as Record<string, number>)[name] || 70) * guardSize(w, i);
      // one that is beaten down fills with grey up to the half it comes back with
      const down = guardDown(w, i);
      out.guard = { el: GE, k: Math.max(0, Math.min(1, paidShield(w, i) ? (down ? s.conc[i] / SHIELD.rises : 1) : down ? 0.5 * (1 - s.guardCd[i] / T(FRONT.back)) : s.guardHp[i] / whole)), down };
    }
    if (spec || t - this.lastCastAt < 1.0) {
      out.mode = spec ? 'cast' : 'fade';
      out.title = (spec ? spec.title : this.lastTitle).replace(/[^A-Za-z0-9 +\-/.!']/g, ' ').trim();
      if (spec) for (let k = 0; k < s.castLen[i]; k++) { out.els.push(s.castQueue[i * QUEUE_MAX + k]); out.ghosts.push(false); }
      if (channel && spec) { out.channel = true; out.chanLeft = Math.max(0, 1 - s.chanTicks[i] / T(RHYTHM.naturalChannel)); }
    } else if (queue.length) {
      out.mode = 'queue'; out.title = 'Queued'; out.space = t - this.spaceAt < SPACE_S && t >= this.spaceAt && queue.join() === this.spaceFor && !this.promptsSpace();
      if (queue.includes(EL.shield)) out.barred = Math.ceil(blinkLocked(w, i) / T(1));
      queue.forEach((id, k) => { out.els.push(id); out.ghosts.push(s.owe[i * QUEUE_MAX + k] > 0 || (id === EL.sigil && sigilWaits(w, i))); }); // grey until its rune is paid, or a Sigil's Binding is back
    }
    return out;
  }

  /** What the painted HUD reads each frame (set by update). */
  info: PaintInfo = { show: false, mode: 'none', title: '', els: [], ghosts: [], channel: false, chanLeft: 0, queue: [], upkeep: 0, guard: null, refused: 0, space: false, barred: 0, slowed: false };

  /** A rune was spent from the pool (a cast): its icon hops. */
  spent(id: number, t: number): void { this.spentAt[id] = t; }
}
