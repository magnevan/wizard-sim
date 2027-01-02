import { devicePayload } from './device-events';
import { turretZap } from './turret';
/**
 * What the stand-ins remember between frames (standins.ts draws it): the sim's events, each kept a moment as a record
 * keyed by its tick, so a replayed step doesn't add one twice and a rewind drops what it undid. This file decides what
 * is noted and which families' real effects draw it (`real`); standins.ts only draws.
 */
import { EL, EV, GUARD, MAX_SEATS, N_EL, SLEDGE_PHASE, TERRAIN, imbueLine, ringReach, specOf, warNow, type SimEvent, type SpellSpec, type World, inSeat } from '@wizard-sim/sim';
import { GeyserWatch, type GeyserGo } from './geyser';
import { blinkArea, burstSpec, selfDraws, GEYSER_STEAM, isWaterBurst, isWaterNova, isWaterRain, isShockBurst, isColdBurst, isColdFog, isColdNova, isScaldSelf, isSteamBurst, isSteamNova, isArcaneBurst, isArcaneCarried, isArcaneNova, isFireBurst, isFireNova, isFirePatch, isZoneBlast, isIceBurst, isIceNova, isIcePatch, isEarthLine, isEarthQuake, isLifeBurst, isLifeNova, isLifePalm, isLifeThrown } from './from-sim';
import { TickList } from './tick-list';
import { dashes } from './dash-time';

const TAU = Math.PI * 2;
/** How long (s) an event's stand-in stays. */
export const LIFE = { wallBreak: 0.9, burst: 0.9, imbue: 0.7, zap: 0.2, strike: 0.5, blink: 0.75, back: 0.7, ghost: 1, freeze: 0.6, shatter: 0.7, self: 1.0, blow: 0.35, slam: 0.9 } as const;

/** The rim of light on a returned player at first (0..1): faint enough that the seat's colour still shows. */
const BACK_GLOW = 0.6;

/** A remembered event: what it was, when (tick), and what it needs to be drawn. */
export interface Rec { key: string; tick: number; life: number; kind: keyof typeof LIFE; x: number; y: number; x2: number; y2: number; r: number; look: number; who: number; half: number; line: boolean; heal: boolean; /** The families whose real effects draw this one (it's drawn here only while each of them is a stand-in). */ real?: Family[]; selfs?: number; /** A Blink that is run (dash-time.ts). */ run?: boolean }

/** The spell families whose real effects can be swapped for stand-ins (each its own flag in Standins.standin). */
export const FAMILIES = ['fire', 'arcane', 'cold', 'earth', 'water', 'steam', 'lightning', 'life', 'ice', 'shield', 'sigil', 'orbit', 'aura', 'guards'] as const;
export type Family = typeof FAMILIES[number];

/** The families that are true in `o`, in FAMILIES order. */
const owners = (o: Partial<Record<Family, boolean>>): Family[] => FAMILIES.filter((f) => o[f]);

/** Which family draws a geyser's burst, by the element it carries (geyser.ts; 0, plain Earth or a blast, is decided apart). */
const GEYSER_FAMILY: Partial<Record<number, Family>> = { [EL.fire]: 'fire', [EL.cold]: 'cold', [EL.water]: 'water', [GEYSER_STEAM]: 'steam', [EL.ice]: 'ice', [EL.lightning]: 'lightning', [EL.arcane]: 'arcane' };


export class StandinNotes {
  private readonly list = new TickList<Rec>((r) => r, (r) => r.life + 0.1);
  /** The records, oldest first. */
  get recs(): Rec[] { return this.list.items; }
  private keys = new Set<string>();
  /** The geysers that went off on the last step (geyser.ts), so their bursts can step aside. */
  private readonly geysers = new GeyserWatch();
  private goneOff: GeyserGo[] = [];
  private arcShape = '';
  /** Whether the zaps being read are a Life arc's (a chain hop follows the zap before it). */
  private arcLife = false;

  /**
   * @param standin which families draw as stand-ins (Standins.standin, read as events are noted)
   * @param streamChain whether ice-stream.ts draws the Shard stream's chain hops (Standins.streamChain)
   */
  constructor(private readonly standin: Readonly<Record<Family, boolean>>, private readonly streamChain: () => boolean) {}

  /** After each sim step (shown or replayed): its events become records. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    this.goneOff = this.geysers.afterStep(w);
    for (const e of w.events) this.note(w, e, tick);
    // forget what's long gone
    if (this.recs.length > 256 || (tick % 30 === 0 && this.recs.length)) {
      this.list.prune(tick);
      this.keys = new Set(this.recs.map((r) => r.key));
    }
  }

  /** Seconds since seat `who`'s latest self-cast of element `el` (Fire: Burn; Cold: Chill) at tick `now` (fractional), or
   * Infinity: its flare is drawn on the caster's own body (fx/body-burn.ts, body-frost.ts), not by a stand-in. */
  selfAge(who: number, now: number, el: number): number {
    let age = Infinity;
    for (const r of this.recs) if (r.kind === 'self' && r.who === who && ((r.selfs ?? 0) & (1 << el)) && r.tick <= now) age = Math.min(age, (now - r.tick) / 60);
    return age;
  }

  /** How strongly the rim of light shows on seat `who`, just back where they had walked to (0..1, BodyFx's flash). */
  backGlow(who: number, now: number): number {
    let k = 0;
    for (const r of this.recs) if (r.kind === 'back' && r.who === who && r.tick <= now) k = Math.max(k, BACK_GLOW * (1 - (now - r.tick) / 60 / LIFE.back));
    return k;
  }

  /** A rewind dropped the steps after `tick`: their records go (the replay makes them again). */
  rewind(tick: number): void {
    this.list.rewind(tick);
    this.keys = new Set(this.recs.map((r) => r.key));
  }

  /** Forget every record (a lab drawing another world). */
  reset(): void { this.rewind(-1); }

  private note(w: World, e: SimEvent, tick: number): void {
    const add = (kind: keyof typeof LIFE, o: Partial<Rec>): void => {
      const key = `${tick}:${kind}:${e.who}:${Math.round(e.x * 20)}:${Math.round(e.y * 20)}:${Math.round((e.x2 ?? 0) * 20)}`;
      if (this.keys.has(key)) return;
      this.keys.add(key);
      this.recs.push({ key, tick, life: LIFE[kind], kind, x: e.x, y: e.y, x2: e.x2 ?? e.x, y2: e.y2 ?? e.y, r: 0, look: e.look ?? 0, who: e.who, half: 0, line: false, heal: false, ...o });
    };
    const seatSpec = (): SpellSpec | null => (e.who >= 0 && e.who < MAX_SEATS && inSeat(w, e.who) ? specOf(w, e.who) : null);
    switch (e.kind) {
      case 'burst': {
        if (e.ev === EV.dismiss || e.ev === EV.wellDry || e.ev === EV.gutter) return;
        if (w.doors && e.who === TERRAIN && !e.ev) return;   // the doors, the king and his hands draw their own (oath-people.ts, oath-marks.ts): a ring here reads as a warning
        if (w.sun && e.who === TERRAIN && !e.ev) return;   // the same for the pit and its mirrors (view3d/sun.ts)
        if (w.bell && e.who === TERRAIN && !e.ev) return;   // and for the troll's blows, the stew and the tower (bell-marks.ts)
        if (w.sledge && warNow(w)!.phase !== SLEDGE_PHASE.waits && e.who === TERRAIN && !e.ev) return;   // the same for the wagon, its ice and the gate (war-wagon.ts)
        if (e.ev === EV.boil && !this.standin.water && !this.standin.steam) return;   // boil.ts
        const cast = seatSpec(), sp = cast && burstSpec(w, e, cast);
        // a geyser going off bursts with its extra, drawn by that element's own effect (geyser.ts)
        const go = this.goneOff.find((g) => g.x === e.x && g.y === e.y);
        if (go) {
          const gx = go.extra;
          const fam = gx === 0 ? (go.blast ? 'arcane' : 'earth') : GEYSER_FAMILY[gx];
          const standin = fam ? this.standin[fam] : true;
          // a blast's Arcane wave goes off beside its extra's burst
          if (!standin && !(go.blast && this.standin.arcane)) return;
        }
        // a stone or ice wall broken, or crumbled or melted away at the end of its life, sheds debris (solid-walls.ts)
        // why: code/2026-12-14-wall-break-events
        if (!this.standin.shield && (e.ev === EV.wallBreak || e.ev === EV.wallExpired) && (e.look === EL.ice || e.look === EL.earth)) {
          add('wallBreak', {});
          return;
        }
        // a barrier breaking, or its coat spent: force-field.ts shatters the one and runs the other off (the burst sits at the wall's middle)
        if (e.look === EL.shield && !this.standin.shield && (e.ev === EV.wallBreak || e.ev === EV.coatSpent)) return;
        add(e.who >= MAX_SEATS ? 'slam' : 'burst', { r: e.amount ?? 1, look: e.look ?? (sp ? sp.look || sp.form : 0), heal: !!sp?.heal, real: owners({
          cold: e.who < MAX_SEATS && (isColdNova(sp) || isColdFog(sp)),   // cold.ts
          fire: e.who < MAX_SEATS && (isFireNova(sp) || isFirePatch(sp)),   // fire-wave.ts
          arcane: (e.who < MAX_SEATS && (isArcaneNova(sp) || isArcaneCarried(sp))) || (e.look === EL.arcane && isZoneBlast(w, e)),   // arcane-nova.ts (its circle too when it carries an element)
          earth: e.who < MAX_SEATS && (isEarthQuake(sp) || (e.look === EL.earth && isZoneBlast(w, e))),   // earth-ground.ts (the Earthquake); a brute's or the sergeant's slam is the ring here
          water: e.who < MAX_SEATS && (isWaterNova(sp) || isWaterRain(sp)),   // water.ts (the Splash ring, Rain)
          // Steam's ring (steam.ts), and its cloud's landing (the cloud is zone-fog.ts's)
          steam: e.who < MAX_SEATS && (isSteamNova(sp) || (!!sp && sp.scald && !sp.heal && sp.shape === 'patch')),
          life: e.who < MAX_SEATS && (isLifeNova(sp) || isLifePalm(sp) || isLifeThrown(sp)),   // life.ts (the Healing ring)
          ice: e.who < MAX_SEATS && (isIceNova(sp) || isIcePatch(sp)),   // ice-spikes.ts (the Ice ring)
        }) });
        return;
      }
      case 'zap': {
        if (e.text === 'aura') {
          if (this.standin.lightning) add('zap', { look: EL.lightning });
          return;
        }
        if (e.ev === EV.orbital && !this.standin.orbit) return;
        const shot = devicePayload(e) ?? turretZap(w, e);
        if (shot === 'cue' && !this.standin.sigil) return;
        const cast = shot && shot !== 'cue' ? shot : seatSpec(), sp = blinkArea(w, e.who, cast)?.spec ?? cast, x2 = e.x2 ?? e.x;
        if (sp?.shape === 'strike' && Math.abs(x2 - e.x) < 1e-6) { add('strike', { x: x2, y: e.y2 ?? e.y }); return; }
        if (sp) { this.arcShape = sp.shape; this.arcLife = !!sp.heal && sp.form === EL.life && sp.shape === 'arc'; }   // a chain hop has no caster: it follows the zap before it
        if (this.arcLife && !this.standin.lightning) return;   // the Life arc (arc-life.ts, via lightning.ts)
        if ((e.look === EL.fire || e.look === EL.cold) && (this.arcShape === 'arc' || this.arcShape === 'discharge') && !this.standin.lightning) return;   // arc-flame.ts, arc-frost.ts (via lightning.ts)
        if (e.look === EL.ice && !this.standin.ice && this.streamChain()) return;   // the Shard stream's chain (ice-stream.ts, stream-extra.ts)
        add('zap', { look: e.look ?? EL.lightning, heal: !!sp?.heal || e.look === EL.life });
        return;
      }
      // the Spark guard's Retreat blinks too: guards.ts draws it in Lightning's bolts, not as Shield's blink
      // (only the guard's own blink, which comes with its 'spark' move: a Shield Blink cast while holding the Spark is still Shield's)
      case 'blink':
        if (e.ev === EV.back) { add('back', { r: w.bodies.face[e.who] }); return; }
        add('blink', e.who >= 0 && e.who < MAX_SEATS && w.seats.guard[e.who] === GUARD.spark && w.events.some(m => m.kind === 'move' && m.who === e.who && m.text === 'spark') ? { real: ['guards'] } : { run: dashes(w, e) }); return;
      case 'dry': // a Blink refused: you, where it could have gone
        if (e.x2 !== undefined) add('ghost', { r: Math.hypot(e.x2 - e.x, e.y2! - e.y) });
        return;
      case 'freeze': add('freeze', {}); return;
      case 'shatter': add('shatter', {}); return;
      case 'cast': {
        const sp = seatSpec();
        // A self-cast has no form or look. `selfs` holds a bit per element whose own Self draws it (from-sim.ts selfDraws), bit 0
        // Scald; Burn and Chill are drawn on the caster's own body (selfAge), the rest by their own effects.
        if (sp?.shape === 'self') {
          let selfs = isScaldSelf(sp) ? 1 : 0;
          for (let el = 1; el <= N_EL; el++) if (selfDraws(sp, el)) selfs |= 1 << el;
          add('self', { look: sp.counts[EL.fire - 1] > 0 ? EL.fire : sp.counts[EL.cold - 1] > 0 ? EL.cold : sp.counts[EL.arcane - 1] > 0 ? EL.arcane : sp.counts[EL.lightning - 1] > 0 && !sp.heal ? EL.lightning : sp.look || sp.form, heal: sp.heal, selfs });
        }
        // a Discharge's reach (effects.ts ringReach), shown even when it finds nobody to zap
        if (sp?.shape === 'discharge' && this.standin.lightning) add('burst', { r: ringReach(sp), look: EL.lightning });   // else lightning.ts
        return;
      }
      case 'move': {
        if (e.text === 'imbue') {
          const sp = { form: e.look ?? 0, counts: new Uint8Array(N_EL) } as unknown as SpellSpec;
          if (e.els) for (let id = 1; id <= N_EL; id++) if (e.els & (1 << id)) sp.counts[id - 1] = 1;
          add('imbue', { r: e.amount ?? 2, half: (e.half ?? 0.1) * TAU, line: imbueLine(sp), real: owners({ fire: isFireBurst(e), arcane: isArcaneBurst(e), cold: isColdBurst(e), earth: isEarthLine(e), water: isWaterBurst(e), steam: isSteamBurst(e), life: isLifeBurst(e), ice: isIceBurst(e), lightning: isShockBurst(e) }) });
          return;
        }
        if (!e.look && !w.seats.wand[e.who] && e.text && /^(strike|sweep|heavy|lash|thrust|slam|cleave|smash|spin)/.test(e.text)) add('blow', {});
        return;
      }
      default:
    }
  }
}
