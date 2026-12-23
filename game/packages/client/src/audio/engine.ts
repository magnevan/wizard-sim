/**
 * The Web Audio side: clips in, sound out. It plays Plans (recipes.ts) at Places (variation.ts) and
 * knows nothing about the sim. It takes any BaseAudioContext, so the Sound Gallery's checks can
 * render the very same graph through an OfflineAudioContext.
 *
 *   layer source -> layer gain (its envelope) [-> layer lowpass] -> voice lowpass (occlusion)
 *     -> voice pan -> voice gain -> effects bus -> master -> limiter -> speakers
 *                                \-> reverb send -> convolver (the room) -> master
 *
 * A clip that isn't loaded yet (or won't decode: Safari before 18.4 can't read Ogg Vorbis) is simply
 * skipped, unless it's a code-made clip, which is rendered the first time it's asked for.
 */
import type { Layer, Plan } from './recipes';
import { SYNTH_LOOPS, SYNTH_RATE, renderSynth } from './synth';
import { CENTRE, ENVS, OPEN_HZ, clamp, impulse, type EnvName, type Place } from './variation';
import { MIX, TIER, toDrop, type Tier } from './mix';

/** Seconds a sustained sound takes to fade when it's stopped or a prediction is corrected: long enough never to click. */
export const FADE_S = 0.09;
/** Voices ringing at once. Past this the quietest, oldest one is faded to make room. */
export const MAX_VOICES = 28;

/** Code-made stand-ins for samples, by the clip id's first word: a browser that can't decode the bank still gets a rough game. */
const STAND_INS: Readonly<Record<string, string>> = {
  earth: 'y-sub', debris: 'y-sub', fire: 'y-hiss', water: 'y-flow', life: 'y-life-touch', shield: 'y-shield', sigil: 'y-sigil',
  thunder: 'y-zap-2', ice: 'y-shimmer', boom: 'y-sub', punch: 'y-sub', sword: 'y-whoosh-short', lantern: 'y-hiss', arrow: 'y-sub', slice: 'y-whoosh-short', chop: 'y-whoosh-short', cloth: 'y-whoosh-short', ui: 'y-tick',
};

/** How many distinct missing clips the engine names (and warns of, once each); the count goes on past it. */
export const MISSING_IDS_MAX = 32;

/** The Stats panel's line for missing clips: how many, how often one was asked for, and the first `show` of their ids. */
export function missingText(asks: number, ids: readonly string[], show = 4): string {
  const more = ids.length - show;
  return `${ids.length}${ids.length >= MISSING_IDS_MAX ? '+' : ''} clips missing (asked for ${asks} times): ${ids.slice(0, show).join(', ')}${more > 0 ? `, +${more} more` : ''}`;
}

export interface Volumes { master: number; effects: number; music: number; ambience: number }

/** How slowly a background layer moves to a new level (s, a time constant): a step from one place to the next is never heard as a switch. */
const AMBIENCE_EASE_S = 0.9;
/** A layer this quiet for this long (s) is let go; it starts again if you come back. */
const AMBIENCE_IDLE_S = 8;
/** One background layer: its gain and the level it's easing to, its file, the source once that's in, and since when nobody has wanted it. */
interface Bed { g: GainNode; level: number; url: string; src: AudioBufferSourceNode | null; idleSince: number | null }

interface Voice {
  out: GainNode; pan: StereoPannerNode | null; lp: BiquadFilterNode; send: GainNode;
  sources: AudioScheduledSourceNode[]; ends: number; gain: number; tier: Tier; loop: boolean; wet: number;
  /** A sustained sound's fade when stopped: its layers' longest release, at least FADE_S. */
  tail?: number;
}

const ramp = (p: AudioParam, ctx: BaseAudioContext, to: number, secs: number) => {
  const t = ctx.currentTime;
  p.cancelScheduledValues(t);
  p.setValueAtTime(p.value, t);
  p.linearRampToValueAtTime(to, t + secs);
};

export class AudioEngine {
  readonly master: GainNode;
  private effects: GainNode;
  /** Every effect that isn't the player's own goes through here, to dip under a warning at them. */
  private rest: GainNode;
  /** The same for what they send to the reverb. */
  private restSend: GainNode;
  private music: GainNode;
  private volumes: Volumes = { master: 1, effects: 1, music: 1, ambience: 1 };
  private sendBus: GainNode;
  private reverb: ConvolverNode;
  private buffers = new Map<string, AudioBuffer>();
  private loopClips = new Set<string>(SYNTH_LOOPS);
  private voices = new Set<Voice>();
  private loops = new Map<string, Voice>();
  private irs = new Map<EnvName, AudioBuffer>();
  private ambient: GainNode;
  private beds = new Map<string, Bed>();
  /** Background files by url, kept once decoded (or while on their way); null for one that won't load. */
  private bedClips = new Map<string, Promise<AudioBuffer | null>>();
  env: EnvName = 'hall';
  /** Voices started since boot, and how often a clip was asked for that wasn't there: for the Stats panel and the checks. */
  readonly stats = { voices: 0, stolen: 0, missing: 0 };
  /** Which clips those were: each id once, in the order first asked for, up to MISSING_IDS_MAX. */
  readonly missingIds: string[] = [];

  constructor(readonly ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    // a gentle safety limiter: a pile of big spells should squash, not clip
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9; limiter.knee.value = 8; limiter.ratio.value = 10; limiter.attack.value = 0.003; limiter.release.value = 0.16;
    this.master.connect(limiter).connect(ctx.destination);
    this.effects = ctx.createGain(); this.effects.connect(this.master);
    this.rest = ctx.createGain(); this.rest.connect(this.effects);
    this.music = ctx.createGain(); this.music.connect(this.master); // nothing plays through it yet
    this.ambient = ctx.createGain(); this.ambient.connect(this.master);
    this.sendBus = ctx.createGain();
    this.restSend = ctx.createGain(); this.restSend.connect(this.sendBus);
    this.reverb = ctx.createConvolver();
    this.sendBus.connect(this.reverb).connect(this.effects);
    this.setEnv(this.env);
  }

  private muted = false;

  /** All sound off and back, over a few hundredths of a second: the armillary's silence. */
  mute(on: boolean): void {
    if (on === this.muted) return;
    this.muted = on;
    this.master.gain.setTargetAtTime(on ? 0 : this.volumes.master * this.volumes.master, this.ctx.currentTime, 0.02);
  }

  setVolumes(v: Volumes): void {
    this.volumes = v;
    // squared: a slider's middle should sound like the middle
    this.master.gain.value = this.muted ? 0 : v.master * v.master;
    this.effects.gain.value = v.effects * v.effects;
    this.music.gain.value = v.music * v.music;
    this.ambient.gain.value = v.ambience * v.ambience;
  }

  /** The room's reverb. Its impulse response is made the first time the room is entered. */
  setEnv(env: EnvName): void {
    this.env = env;
    let ir = this.irs.get(env);
    if (!ir) {
      const [l, r] = impulse(env, this.ctx.sampleRate);
      ir = this.ctx.createBuffer(2, l.length, this.ctx.sampleRate);
      ir.copyToChannel(l as Float32Array<ArrayBuffer>, 0); ir.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
      this.irs.set(env, ir);
    }
    this.reverb.buffer = ir;
  }

  /**
   * The background: every layer that should be sounding, by key, with its file, rate and level. Call it as often as you like;
   * each layer eases to its level, one not named eases out, and one that stays out is let go. Layers start at a random point,
   * so two visits never open the same way. A file that won't load is silent.
   */
  ambience(want: ReadonlyMap<string, { url: string; rate: number; gain: number }>): void {
    const t = this.ctx.currentTime;
    for (const [key, w] of want) {
      let bed = this.beds.get(key);
      if (!bed) {
        const made: Bed = bed = { g: this.ctx.createGain(), level: 0, url: w.url, src: null, idleSince: null };
        made.g.gain.value = 0;
        made.g.connect(this.ambient);
        this.beds.set(key, made);
        void this.bedClip(w.url).then((b) => {
          if (!b || this.beds.get(key) !== made) return; // no file, or let go while it loaded
          const s = this.ctx.createBufferSource();
          s.buffer = b; s.loop = true; s.playbackRate.value = w.rate;
          s.connect(made.g);
          // it was eased up while there was nothing to hear: come in from silence
          const n = this.ctx.currentTime;
          made.g.gain.cancelScheduledValues(n); made.g.gain.setValueAtTime(0, n); made.g.gain.setTargetAtTime(made.level, n, AMBIENCE_EASE_S);
          s.start(0, Math.random() * b.duration);
          made.src = s;
        });
      }
      bed.idleSince = null;
      this.easeBed(bed, w.gain);
    }
    for (const [key, bed] of this.beds) {
      if (want.has(key)) continue;
      this.easeBed(bed, 0);
      bed.idleSince ??= t;
      if (t - bed.idleSince < AMBIENCE_IDLE_S) continue;
      bed.src?.stop(); bed.src?.disconnect(); bed.g.disconnect();
      this.beds.delete(key);
      // decoded, a layer is megabytes: the browser's cache has the file if it's wanted again, and one that failed gets another try
      if (![...this.beds.values()].some((b) => b.url === bed.url)) this.bedClips.delete(bed.url);
    }
  }

  private easeBed(bed: Bed, level: number): void {
    if (Math.abs(bed.level - level) < 0.002 && (level > 0 || bed.level === 0)) return; // standing still: nothing to schedule
    bed.level = level;
    bed.g.gain.setTargetAtTime(level, this.ctx.currentTime, AMBIENCE_EASE_S);
  }

  private bedClip(url: string): Promise<AudioBuffer | null> {
    let c = this.bedClips.get(url);
    if (!c) {
      c = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => this.ctx.decodeAudioData(b)).catch((e) => { console.warn(`ambience: ${url} did not load`, e); return null; });
      this.bedClips.set(url, c);
    }
    return c;
  }

  /** The background layers now up, whether each has its sound, and the level it's heading for: for the checks. */
  get backgrounds(): { key: string; playing: boolean; level: number }[] { return [...this.beds].map(([key, b]) => ({ key, playing: !!b.src, level: b.level })); }

  has(clip: string): boolean { return this.buffers.has(clip); }
  addClip(id: string, b: AudioBuffer, loop = false): void { this.buffers.set(id, b); if (loop) this.loopClips.add(id); }

  /** The clip's buffer, rendering a code-made one on first use. A sample that isn't here yet borrows its stand-in. */
  private clip(id: string): AudioBuffer | null {
    let b = this.buffers.get(id);
    if (b) return b;
    if (!id.startsWith('y-')) {
      const stand = STAND_INS[id.split('-')[0]];
      this.miss(id, stand ? `${stand} plays instead` : 'nothing plays');
      return stand ? this.clip(stand) : null;
    }
    const x = renderSynth(id);
    if (!x) { this.miss(id, 'no such code-made clip: nothing plays'); return null; }
    b = this.ctx.createBuffer(1, x.length, SYNTH_RATE);
    b.copyToChannel(x as Float32Array<ArrayBuffer>, 0);
    this.buffers.set(id, b);
    return b;
  }

  /** Counts a clip that wasn't there, and names it once: in missingIds and as a console warning. */
  private miss(id: string, effect: string): void {
    this.stats.missing++;
    if (this.missingIds.length >= MISSING_IDS_MAX || this.missingIds.includes(id)) return;
    this.missingIds.push(id);
    console.warn(`sound: clip "${id}" is missing (${effect})`);
  }

  /** Code-made clips, rendered ahead of use a few at a time, so the first cast of the session doesn't hitch. */
  warm(ids: readonly string[]): void { for (const id of ids) this.clip(id); }

  private voice(place: Place, gain: number, wet: number, loop: boolean, tier: Tier): Voice {
    const c = this.ctx, lp = c.createBiquadFilter(), out = c.createGain(), send = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = place.lowpass; lp.Q.value = 0.5;
    out.gain.value = gain * place.gain;
    send.gain.value = (ENVS[this.env].send + wet) * place.wet;
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) { pan.pan.value = place.pan; lp.connect(pan).connect(out); } else lp.connect(out);
    out.connect(tier === TIER.you ? this.effects : this.rest);
    out.connect(send).connect(tier === TIER.you ? this.sendBus : this.restSend);
    return { out, pan, lp, send, sources: [], ends: 0, gain: gain * place.gain, loop, wet, tier };
  }

  private layer(v: Voice, l: Layer, t0: number): void {
    const b = this.clip(l.clip);
    if (!b) return;
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), start = t0 + l.at;
    src.buffer = b;
    src.playbackRate.value = l.rate;
    const natural = b.duration / Math.max(0.1, Math.min(l.rate, l.rateTo ?? l.rate));
    // An explicit hold can also fade a one-shot early, e.g. the rain after a thunderclap.
    const sustained = !!l.loop && this.loopClips.has(l.clip);
    src.loop = sustained;
    const body = l.hold > 0 ? l.hold : sustained ? 1e6 : natural - l.attack;
    const stop = start + l.attack + body + l.release;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(l.gain, start + l.attack);
    if (body < 1e5) {
      g.gain.setValueAtTime(l.gain, start + l.attack + body);
      g.gain.linearRampToValueAtTime(0, stop);
      if (l.rateTo && l.rateTo !== l.rate) { src.playbackRate.setValueAtTime(l.rate, start); src.playbackRate.linearRampToValueAtTime(l.rateTo, stop); }
    } else if (l.rateTo && l.rateTo !== l.rate) {
      src.playbackRate.setValueAtTime(l.rate, start); src.playbackRate.linearRampToValueAtTime(l.rateTo, start + 2.5);
    }
    src.connect(g);
    if (l.lowpass) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.setValueAtTime(l.lowpass, start);
      if (l.lowpassTo && body < 1e5) f.frequency.exponentialRampToValueAtTime(l.lowpassTo, stop);
      g.connect(f).connect(v.lp);
    } else g.connect(v.lp);
    src.start(start, sustained && l.offset ? l.offset * b.duration : 0);
    if (body < 1e5) { src.stop(stop + 0.01); v.ends = Math.max(v.ends, stop + 0.01); }
    v.sources.push(src);
  }

  private close(v: Voice): void {
    this.voices.delete(v);
    for (const s of v.sources) { s.onended = null; try { s.stop(); } catch { /* it never started, or already stopped */ } s.disconnect(); }
    v.out.disconnect(); v.send.disconnect(); v.lp.disconnect(); v.pan?.disconnect();
  }

  /**
   * Makes room: the least important one-shot goes (with a short fade), the quietest as heard among equals, the oldest if they tie.
   * False when everything sounding matters more than the newcomer: then that one isn't played.
   */
  private makeRoom(tier: Tier): boolean {
    if (this.voices.size < MAX_VOICES) return true;
    const worst = toDrop(this.voices, tier);
    if (worst === 'refuse') return false;
    if (!worst) return true;
    this.stats.stolen++;
    this.fadeOut(worst, 0.03);
    return true;
  }

  /** Everything but the player's own drops for a moment, and comes back. Again before it's over: it stays down longer. */
  dip(): void {
    const t = this.ctx.currentTime;
    for (const g of [this.rest.gain, this.restSend.gain]) {
      ramp(g, this.ctx, MIX.dip, MIX.dipIn);
      g.setValueAtTime(MIX.dip, t + MIX.dipIn + MIX.dipHold);
      g.linearRampToValueAtTime(1, t + MIX.dipIn + MIX.dipHold + MIX.dipOut);
    }
  }

  private fadeOut(v: Voice, secs: number): void {
    ramp(v.out.gain, this.ctx, 0, secs);
    v.loop = false;
    v.ends = this.ctx.currentTime + secs + 0.02;
    const end = () => this.close(v);
    // stop the sources after the fade; the last one's end cleans up
    for (const s of v.sources) { try { s.stop(v.ends); } catch { /* stopped */ } }
    if (v.sources.length) v.sources[0].onended = end; else end();
  }

  private trim(): void {
    const t = this.ctx.currentTime;
    for (const v of this.voices) if (!v.loop && v.ends && v.ends + 0.05 < t) this.close(v);
  }

  /** Plays a one-shot plan. `when` delays it, in seconds. */
  play(plan: Plan, place: Place = CENTRE, gain = 1, when = 0, tier: Tier = TIER.you): void {
    this.trim();
    if (!this.makeRoom(tier)) return;
    const v = this.voice(place, gain, plan.wet, false, tier), t0 = this.ctx.currentTime + when;
    for (const l of plan.layers) this.layer(v, l, t0);
    if (!v.sources.length) { this.close(v); return; }
    this.voices.add(v);
    this.stats.voices++;
  }

  /** Starts a sustained plan under a key. A key already sounding is left alone: use place() to move it. */
  loop(key: string, plan: Plan, place: Place = CENTRE, gain = 1, tier: Tier = TIER.you): void {
    if (this.loops.has(key)) return;
    this.trim();
    const v = this.voice(place, gain, plan.wet, true, tier), t0 = this.ctx.currentTime;
    for (const l of plan.layers) this.layer(v, l, t0);
    if (!v.sources.length) { this.close(v); return; }
    v.tail = Math.min(1, Math.max(FADE_S, ...plan.layers.filter((l) => l.loop).map((l) => l.release)));
    this.loops.set(key, v);
    this.voices.add(v);
    this.stats.voices++;
  }

  /** Moves a sustained sound, smoothly. */
  place(key: string, place: Place, gain = 1): void {
    const v = this.loops.get(key);
    if (!v) return;
    const t = this.ctx.currentTime, tc = 0.05, wall = 0.15; // stepping behind a wall fades the sound, and doesn't switch it
    v.gain = gain * place.gain;
    v.out.gain.setTargetAtTime(gain * place.gain, t, wall);
    v.pan?.pan.setTargetAtTime(place.pan, t, tc);
    v.lp.frequency.setTargetAtTime(clamp(place.lowpass, 60, OPEN_HZ), t, wall);
    v.send.gain.setTargetAtTime((ENVS[this.env].send + v.wet) * place.wet, t, tc);
  }

  /** Fades a sustained sound out. Never instant: a corrected prediction must not click. */
  stop(key: string, secs?: number): void {
    const v = this.loops.get(key);
    if (!v) return;
    this.loops.delete(key);
    // a loop's own release (a flamethrower dying away over half a second), unless the caller sets the fade
    this.fadeOut(v, Math.max(0.02, secs ?? v.tail ?? FADE_S));
  }

  stopAll(secs = FADE_S): void { for (const k of [...this.loops.keys()]) this.stop(k, secs); }

  get active(): number { return this.voices.size; }
  get looping(): number { return this.loops.size; }
}

/** Decodes the bank's files. `get` returns a clip's bytes; a clip that fails is skipped (the game plays on without it). */
export async function loadBank(engine: AudioEngine, ids: readonly { id: string; loop?: boolean }[], get: (id: string) => Promise<ArrayBuffer>): Promise<number> {
  let n = 0;
  await Promise.all(ids.map(async ({ id, loop }) => {
    try {
      const b = await engine.ctx.decodeAudioData(await get(id));
      engine.addClip(id, b, loop);
      n++;
    } catch { /* no such file, or a browser that can't read Ogg Vorbis */ }
  }));
  return n;
}
