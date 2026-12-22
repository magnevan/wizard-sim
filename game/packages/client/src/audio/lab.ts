/**
 * The Sound Lab (dev server only: localhost:5187/?lab=fire#practice, on the 3D page by the practice dummies). One element at a time, heard in the game
 * with its visuals. Each moment is a spell cut into the parts being judged (a flamethrower's catch, roar and
 * cut-off), and each part has its own takes: switch them while it plays, and play the whole spell or just
 * that part. Nothing plays until you ask, so you can write in peace, and while nothing plays your hands are
 * your own, to cast it yourself. Each take has its own mark and note, and each moment an overall one.
 *
 * The kits are local (vite.config.ts serves them on this machine only; they're never in a build). A part
 * whose kit entry has the reference's or today's layers too (KitLayer.set) offers them beside the takes.
 * Notes go through the dev server into content/audio/lab-notes.json, where Claude reads them.
 */
import { KIND, NO_INPUT, ZONE, type PlayerInput, type World } from '@wizard-sim/sim';
import { demoInput, parseDemo, PERIOD, type Demo } from '../demo';
import { LIFE_STUDIES, lifeStudy } from './life-studies';
import { loadBaseline } from './baseline';
import type { GameAudio } from './game-audio';
import { BUILT_IN_KITS, kitPlan, SIGIL_KIT, useKit, type Kit, type KitLayer } from './kits';
import { FULL_TAKES, LAB_ONLY, SYNTH_IDS } from './synth';
import { INFUSION_CLIPS, type ElementName, type Plan } from './recipes';
import { CENTRE } from './variation';

/**
 * A part of a spell being judged: the kit entry it is (a role like `hold`, or a spell entry like `land:missile`) and how many takes it has.
 * `other`: the entry has the reference's (or today's) layers too, under this name. `direct`: the Lab can't make it happen (nothing
 * strikes a barrier here), so a button plays the part on its own, as if beside you.
 */
interface Section { name: string; key: string; takes: number; other?: string; direct?: boolean }
/**
 * `douse`: the dummies are put out as soon as they catch, so a hit isn't followed by the burn's own small hits every half second.
 * `near`: your wizard is stood this far south of the nearest dummy as it starts, for spells that only reach what's close (the
 * dummies stand in a row, so the others are well off to the side). `hurt`: you and the dummies are kept at half health, so a heal
 * has something to heal (a heal on a full body does nothing, and makes no sound).
 */
interface Moment { id: string; name: string; spell: string; listen: string; sections: Section[]; near?: number; douse?: boolean; hurt?: boolean }

/** The choice that plays what the game plays today, beside the other versions. */
const NOW = 'In the game now';
/** What each version of an element with several is called, take 1 first. */
const VERSIONS: Partial<Record<ElementName, readonly string[]>> = { life: LIFE_STUDIES.map((s) => s.name) };
// Life and Arcane reuse one recording for several gestures. Solo by event, not clip.
const EVENTS: Record<string, RegExp> = {
  beamStart: /^(kit:beam$|beam:)/, beam: /^(kit:)?hold:beam/, place: /^(kit:place$|place:)/,
  ground: /^(kit|zone):spring/, tick: /^(kit:tick|heal)$/, burst: /^(kit:nova$|nova:)/,
};
// Arcane's blast goes off as an impact.
const BLAST = /^(kit:land$|impact:)/;
const byEvent = (el: ElementName): boolean => el === 'life' || el === 'arcane';

const LABS: Readonly<Record<string, { el: ElementName; moments: Moment[] }>> = {
  charge: {
    el: 'arcane',
    moments: [
      ['arcane', 'Arcane', 'arcane,arcane/ringheld'],
      ['rock', 'Rock', 'earth,earth/force'],
      ['heal-stone', 'Heal-stone', 'earth,life/force'],
    ].map(([id, name, spell]) => ({
      id, name, spell, listen: 'Listen for the flash, then the release after a short hold.',
      sections: [{ name: 'Full charge', key: id, takes: FULL_TAKES.length, other: 'Silent' }],
    })),
  },
  // each lab's settled parts have left it: docs/explorations/2026-11-08-fire-sound.md (Fire, Sigil) and
  // docs/explorations/2026-11-14-sound-overnight.md (the rest)
  fire: {
    el: 'fire',
    moments: [
    ],
  },
  life: {
    el: 'life',
    moments: [
      { id: 'beam-synth', name: 'Healing beam', spell: 'life,life/force', hurt: true, listen: 'Compare the first contact and the stream separately.',
        sections: [{ name: 'Contact', key: 'beamStart', takes: LIFE_STUDIES.length, other: NOW }, { name: 'Stream', key: 'beam', takes: LIFE_STUDIES.length, other: NOW }] },
      { id: 'spring-synth', name: 'Healing spring', spell: 'life,life/place', hurt: true, listen: 'Listen for the light pulse each time the spring heals you.',
        sections: [{ name: 'Placement', key: 'place', takes: LIFE_STUDIES.length, other: NOW }, { name: 'Spring', key: 'ground', takes: LIFE_STUDIES.length, other: NOW }, { name: 'Pulse', key: 'tick', takes: LIFE_STUDIES.length, other: NOW }] },
      { id: 'ring-synth', name: 'Healing ring', spell: 'life,life/area', hurt: true, listen: 'Listen for how quickly the ring opens and how long it lingers.',
        sections: [{ name: 'Ring', key: 'burst', takes: LIFE_STUDIES.length, other: NOW }] },
    ],
  },
  shield: {
    el: 'shield',
    moments: [
    ],
  },
  cold: {
    el: 'cold',
    moments: [
      { id: 'spray-r2', name: 'Frost spray', spell: 'cold,cold/force', listen: 'Listen for a continuous rush of air. Loop the spell to compare the ice crackles across casts.',
        sections: [{ name: 'Onset', key: 'start', takes: 1 }, { name: 'Held spray', key: 'hold', takes: 1 }] },
      { id: 'fog-r4', name: 'Freezing fog', spell: 'cold,cold/place', listen: 'A low rush spreads along the ground. Quiet cracks continue as the frost settles.',
        sections: [{ name: 'Placement', key: 'place', takes: 1 }, { name: 'Lying fog', key: 'ground', takes: 1 }] },
      { id: 'ring-r2', name: 'Frost ring', spell: 'cold,cold/area', listen: 'A sharp break spreads into a scatter of ice.',
        sections: [{ name: 'Burst', key: 'burst', takes: 1 }] },
    ],
  },
  arcane: {
    el: 'arcane',
    moments: [
      { id: 'beam-synth', name: 'Plasma beam', spell: 'arcane,arcane/force', listen: 'A fast rupture gives way to a low roar with a tearing edge.',
        sections: [{ name: 'Ignition', key: 'beamStart', takes: 1 }, { name: 'Beam', key: 'beam', takes: 1 }] },
      { id: 'blast-synth', name: 'Arcane blast', spell: 'arcane,arcane/place', listen: 'Pressure builds for the 0.6 seconds between placement and detonation.',
        sections: [{ name: 'Fuse', key: 'place', takes: 1 }, { name: 'Blast', key: 'burst', takes: 1 }] },
      { id: 'nova-synth', name: 'Arcane nova', spell: 'arcane,arcane/area', listen: 'A sharp tear over a rolling pressure wave.',
        sections: [{ name: 'Nova', key: 'burst', takes: 1 }] },
    ],
  },
  lightning: {
    el: 'lightning',
    moments: [
      { id: 'arc-r2', name: 'Lightning arc', spell: 'lightning,lightning/force', listen: 'A snap opens into a sustained current. The shorter sparks follow the bolt as it jumps between targets.',
        sections: [{ name: 'Onset', key: 'beamStart', takes: 1 }, { name: 'Held arc', key: 'beam', takes: 1 }, { name: 'Chain hits', key: 'land', takes: 1 }] },
      { id: 'strike-r2', name: 'Lightning strike', spell: 'lightning,lightning/place', listen: 'A bolt hits the ground immediately. The low thunder rolls away behind it.',
        sections: [{ name: 'Strike', key: 'place', takes: 1 }] },
      { id: 'discharge-r2', name: 'Discharge', spell: 'lightning,lightning/area', near: 3, listen: 'A burst in all directions breaks into a short electrical sizzle.',
        sections: [{ name: 'Discharge', key: 'burst', takes: 1 }] },
      { id: 'fork-r1', name: 'Lightning fork', spell: 'lightning,lightning/weapon', near: 3, listen: 'A short snap as the bolts fan out in front of you.',
        sections: [{ name: 'Fork', key: 'force', takes: 1 }] },
      { id: 'shock-r1', name: 'Shock', spell: 'lightning/self', listen: 'A close crackle over the caster.',
        sections: [{ name: 'Shock', key: 'self', takes: 1 }] },
    ],
  },
  sigil: {
    el: 'sigil',
    moments: [
      { id: 'turret-spawn', name: 'Turret spawn', spell: 'sigil,cold/tap',
        listen: 'The plinth draws, the obelisk rises and the blades lock. Use Just the spawn to mute firing.',
        sections: [{ name: 'Spawn', key: 'turret', takes: 1 }] },
      // other elements' glyphs arming, made from the elements' round 1 clips; one Sigil rune each, as two cancel
      { id: 'glyph-arm-r2', name: 'Glyphs arming', spell: 'sigil,life/place;sigil,lightning/place;sigil,arcane/place;sigil,fire/place', listen: 'A Life, Lightning, Arcane and Fire glyph, in turn: each etches, then arms 0.8 s later. Arming played the same click for all but Cold. Each now has a small sound of its element (one take), with the click to compare: Life a soft breath of light, Lightning a zap, Arcane the thump of its beam, Fire its soft hit.',
        sections: [{ name: 'Life', key: 'glyph+life', takes: 1, other: 'Click' }, { name: 'Lightning', key: 'glyph+lightning', takes: 1, other: 'Click' }, { name: 'Arcane', key: 'glyph+arcane', takes: 1, other: 'Click' }, { name: 'Fire', key: 'glyph+fire', takes: 1, other: 'Click' }] },
      // orbitals have no row (circling is silent); one would need `near: 3.2` (an orb strikes within 1.6 u of a dummy's
      // edge, and its ring starts due east)
    ],
  },
};

export type Notes = Record<string, { mark?: string; note?: string; level?: number }>;
/** A take counts as reviewed once it has a mark or a note. */
const reviewed = (n: Notes, key: string): boolean => !!(n[key]?.mark || n[key]?.note?.trim());
/** Each of our takes in a lab (not the reference): its notes key. */
const takeKeys = (el: string): string[] => (LABS[el]?.moments ?? []).flatMap((m) => m.sections.flatMap((s) => Array.from({ length: s.takes }, (_, i) => `${el}/${m.id}/${s.key}/take${i + 1}`)));
/** How many of a lab's takes are still waiting for a mark or a note. */
export const toReview = (el: string, n: Notes): number => takeKeys(el).filter((k) => !reviewed(n, k)).length;

/** The page's tabs, in order: every lab. */
const TABS: readonly [string, string][] = [['life', 'Life'], ['charge', 'Full charge'], ['shield', 'Shield'], ['cold', 'Frost'], ['arcane', 'Arcane'], ['lightning', 'Lightning'], ['sigil', 'Sigil'], ['fire', 'Fire'], ['infusion', 'Infusion']];
/** The infusion's takes, kept as `infusion/<beat>/take<n>` (infusion-lab.ts). */
const infusionKeys = (): string[] => INFUSION_CLIPS.flatMap(([b, n]) => Array.from({ length: n }, (_, i) => `infusion/${b}/take${i + 1}`));
/** Where a tab's lab runs: the Infusion's at the freed well in the infirmary, the rest by the practice ground's dummies. */
const tabHref = (id: string): string => (id === 'infusion' ? '/index.html?lab=infusion&at=free#infirmary' : `/index.html?lab=${id}#practice`);
export const TABS_CSS = `.labtabs{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 10px}.labtabs a{flex:0 0 auto;padding:3px 7px;border:1px solid #4a4257;border-radius:5px;
  color:#ece6d8;text-decoration:none;font-size:12px;background:#2a2535}.labtabs a.on{background:#d9772b;border-color:#f0a35e;color:#1b1209;font-weight:600}
.labtabs a i{font-style:normal;margin-left:4px;padding:0 5px;border-radius:8px;background:#e0a23a;color:#1b1209;font-size:11px;font-weight:700}
.labtabs a b{font-weight:400;margin-left:4px;color:#8fc98f}.labtabs a.on b{color:#1b1209}`;

/**
 * One page for every lab: a tab each, with how many takes are still to review (amber) or a check when none are. A tab reloads the
 * page on that lab.
 */
export function labTabs(parent: HTMLElement, current: string, n: Notes): HTMLElement {
  const row = document.createElement('div'); row.className = 'labtabs';
  for (const [id, label] of TABS) {
    const a = document.createElement('a'); a.textContent = label; a.href = tabHref(id);
    a.classList.toggle('on', id === current);
    const left = id === 'infusion' ? infusionKeys().filter((k) => !reviewed(n, k)).length : toReview(id, n);
    const badge = document.createElement(left ? 'i' : 'b'); badge.textContent = left ? String(left) : '✓';
    badge.title = left ? `${left} takes to review` : 'Nothing left to review';
    a.appendChild(badge);
    row.appendChild(a);
  }
  parent.prepend(row);
  return row;
}

/** With no lab named, the first one with takes still to review (else Life). */
export const firstToReview = (n: Notes): string => TABS.map(([id]) => id).find((id) => id !== 'infusion' && toReview(id, n) > 0) ?? 'life';

/** Your wizard with no statuses: not burning, wet, frozen, stunned or chilled. */
function calm(w: World): void {
  const b = w.bodies;
  b.burn[0] = b.burnPool[0] = b.wet[0] = b.frozen[0] = b.stun[0] = b.chill[0] = 0;
}

/** One take of a kit layer: its clips ending in n, else its first. A layer with only one clip keeps it. */
function pickTake(clips: readonly string[], n: number): readonly string[] {
  const these = clips.filter((c) => c.endsWith(`-${n}`));
  return these.length ? these : clips.slice(0, 1);
}

/**
 * The kit with each entry at its chosen take: 0 is the other set (KitLayer.set 'ref'), else take n of ours. Entries nobody chose play
 * take 1. `level` scales an entry, for mixing in the Lab: 0 keeps its layers at no gain (an empty entry would fall back to the old
 * placeholder sound, not silence).
 */
function kitAt(kit: Kit, take: (key: string) => number, level: (key: string) => number = () => 1): Kit {
  const one = (key: string, ls: readonly KitLayer[]) => {
    const n = take(key), g = level(key);
    // Numbered clips in a settled layer are random variations, not separate review takes.
    return ls.filter((l) => !l.set || (l.set === 'ref') === (n === 0)).map((l) => ({
      ...l, clips: l.set === 'takes' ? pickTake(l.clips, n || 1) : l.clips, gain: l.gain * g,
    }));
  };
  const all = (ls: Readonly<Record<string, readonly KitLayer[]>>) => Object.fromEntries(Object.entries(ls).map(([k, v]) => [k, one(k, v)]));
  const { spells, ...roles } = kit;
  return { ...all(roles), spells: all(spells ?? {}) };
}

/** The clips a kit entry plays, for hearing just that part. */
function clipsOf(kit: Kit, key: string): Set<string> {
  const ls = (kit as unknown as Record<string, readonly KitLayer[] | undefined>)[key] ?? kit.spells?.[key] ?? [];
  return new Set(ls.flatMap((l) => l.clips));
}

export const CSS = `
#lab{position:fixed;top:12px;right:12px;width:350px;max-height:calc(100vh - 24px);overflow:auto;z-index:50;background:#14121bf2;color:#ece6d8;
  border:1px solid #4a4257;border-radius:8px;padding:12px;font:13px/1.4 system-ui,sans-serif}
#lab h2{margin:0 0 2px;font-size:15px}#lab p{margin:0 0 8px;color:#a9a1b5;font-size:12px}
#lab .row{display:flex;gap:4px;margin-bottom:6px;align-items:center}
#lab button{flex:1;background:#2a2535;color:inherit;border:1px solid #4a4257;border-radius:5px;padding:5px 6px;font:inherit;cursor:pointer}
#lab button:hover{background:#393246}#lab button.on{background:#d9772b;border-color:#f0a35e;color:#1b1209;font-weight:600}
#lab button:disabled{opacity:.4;cursor:default}
#lab .lbl{flex:0 0 auto;color:#a9a1b5;font-size:12px;min-width:74px}
#lab .m{border-top:1px solid #3a3346;padding:8px 0}#lab .m>button{width:100%;text-align:left;margin-bottom:4px}
#lab .m small{display:block;color:#a9a1b5;margin-bottom:6px}#lab .m .more{display:none}#lab .m.open .more{display:block}
#lab .sec{border-left:3px solid #4a4257;padding:4px 0 2px 8px;margin:8px 0}#lab .sec.solo{border-left-color:#d9772b}
#lab .sec h3{margin:0 0 5px;font-size:13px}
#lab .r b{display:block;font-size:12px;margin-bottom:3px}
#lab .marks{display:flex;gap:4px}#lab .marks button{font-size:12px;padding:3px}
#lab textarea{box-sizing:border-box;width:100%;height:40px;margin-top:4px;background:#0f0d14;color:inherit;border:1px solid #4a4257;border-radius:5px;padding:5px;font:inherit;resize:vertical}
#lab .saved{color:#8fc98f;font-size:11px;height:14px}
#lab .st{font-size:11px;font-weight:600}#lab .st.todo{color:#e0a23a}#lab .st.done{color:#8fc98f}#lab button.on .st{color:#1b1209}
#lab button:has(.st.todo){border-color:#e0a23a;box-shadow:inset 0 0 0 1px #e0a23a}#lab .m>button:has(.st.done){opacity:.75}`;

/** The switchable kinds of sound around the spell, by the director's group: rune blips and steps start off, so what you hear is the spell. */
type Extra = 'runes' | 'other';
const EXTRAS: readonly [Extra, string][] = [['runes', 'Rune sounds'], ['other', 'Steps and the rest']];
// heal (a heal's ticks), zone (a spring or fog lying on the floor) and move (the Blink) are part of the spells that make them
const SPELL_GROUPS = new Set(['cast', 'chan', 'charge', 'flight', 'aura', 'orbit', 'hit', 'zap', 'orbstrike', 'impact', 'burst', 'floorfire', 'burn', 'heal', 'zone', 'move']);
const extraOf = (group: string): Extra | null => (group === 'ui' ? 'runes' : SPELL_GROUPS.has(group) ? null : 'other');
/** The Now playing line's names. */
const SAYS: readonly [RegExp, string][] = [
  [/^queue:/, 'rune'], [/^kit:tick|^heal/, 'heal tick'], [/^kit:spring|^zone:spring/, 'spring'], [/^kit:fog/, 'lying fog'], [/^kit:blink|^blink/, 'blink'], [/^kit:blocked|^blocked/, 'blocked'], [/^kit:aura/, 'aura loop'], [/^kit:orbstrike/, 'orb strike'], [/^kit:hold|^hold:/, 'held loop'], [/^kit:stop/, 'dying breath'], [/^kit:charge|^charge/, 'charge'], [/^kit:flight|^flight/, 'in flight'],
  [/^kit:land|^impact|^hit/, 'hit'], [/^kit:ground|^floorfire/, 'burning ground'], [/^kit:burn|^burn/, 'burning body'], [/^kit:|^(spray|beam|missile|nova|force|self|place):/, 'cast'],
];
const MARKS = ['Right', 'Close', 'Wrong'];

export class SoundLab {
  private demo: Demo | null = null;
  private tick = 0;
  /** Stop after one cycle, rather than looping. */
  private once = false;
  /** What's playing, for its buttons: called with nothing when it stops. */
  private played: (() => void) | null = null;
  /** Take away what the last moment left standing: a turret would go on firing over the next one. */
  private clear = false;
  /** Where the open moment stands your wizard, once, as it starts playing. */
  private near: number | null = null;
  private douse = false;
  private hurt = false;
  private stand = false;
  private ref: Kit | null = null;
  /** The kit as it plays now, at the chosen takes. */
  private live: Kit | null = null;
  private lab: typeof LABS[string] = LABS.life;
  private notes: Notes = {};
  /** Every badge that says whether something is reviewed, redrawn when a mark or note changes; and the tabs. */
  private badges: (() => void)[] = [];
  private tabs: HTMLElement | null = null;
  /** Each kit entry's chosen take: 0 is the other set (reference or today). */
  private takes = new Map<string, number>();
  /** The kit entry being heard on its own, or null for the whole spell. */
  private solo: string | null = null;
  /** What the loops playing were started for (takes and solo), so they restart only when it changes. */
  private heard = '';
  private soloClips = new Set<string>();
  private extras: Record<Extra, boolean> = { runes: false, other: false };
  private recent: { name: string; at: number }[] = [];
  private loops = new Map<string, string>();
  private now: HTMLElement | null = null;
  private status: HTMLElement | null = null;
  /** Lights the version chosen for the whole element. */
  private drawPreset?: () => void;
  /** Redraws the open moment's buttons after a change. */
  private redraw: (() => void) | null = null;

  constructor(private audio: GameAudio, private name: string) {
    (window as unknown as { __lab?: SoundLab }).__lab = this; // for headless checks of what plays
    const d = audio.director;
    d.hear = (k) => { const x = extraOf(k); return this.solo !== null || !x || this.extras[x]; };
    d.hearPlan = (p: Plan) => {
      if (this.solo === null) return true;
      if (this.name === 'charge') return p.name === `full:${this.solo}`;
      if (byEvent(this.lab.el)) return EVENTS[this.solo].test(p.name) || (this.lab.el === 'arcane' && this.solo === 'burst' && BLAST.test(p.name));
      return p.layers.some((l) => this.soloClips.has(l.clip));
    };
    d.punches = false;
    d.onPlan = (name, looped, id) => {
      const say = SAYS.find(([re]) => re.test(name))?.[1] ?? name;
      if (!looped) this.recent.push({ name: say, at: performance.now() });
      else if (name && id) this.loops.set(id, say);
      else if (id) this.loops.delete(id);
    };
    setInterval(() => this.showNow(), 150);
    void this.boot();
  }

  /** Seat 0's input while a moment plays. Off a loop like this nothing should wear out, so runes and health are topped up. */
  input(w: World): PlayerInput | null {
    for (let k = 0; k < 9; k++) w.seats.runes[k] = 5;
    w.bodies.hp[0] = 100;
    if (this.hurt) for (let i = 0; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.wizard || w.bodies.kind[i] === KIND.dummy) w.bodies.hp[i] = w.bodies.maxHp[i] / 2;
    // Clear lingering zones before the next audition.
    const zone = this.lab.el === 'cold' ? ZONE.frost : this.lab.el === 'life' ? ZONE.spring : null;
    if (zone !== null && (this.clear || (this.demo && this.tick % PERIOD === 0))) {
      for (let i = 0; i < w.zones.type.length; i++) if (w.zones.type[i] === zone) w.zones.type[i] = ZONE.none;
    }
    if (this.clear) { w.devices.type.fill(0); w.devices.chan.fill(0); w.seats.aura.fill(0); this.clear = false; }
    // a single play ends with the wizard put out, so the burn's loop ends with it and the next play starts from quiet
    // a moment of several spells in turn (a;b) plays each of them once
    if (this.once && this.tick >= PERIOD * (this.demo?.seq?.length ?? 1)) { this.stop(); calm(w); }
    if (!this.demo) return null;
    if (this.douse) for (let i = 1; i < w.bodies.burn.length; i++) w.bodies.burn[i] = 0;
    // every play starts the same: still burning or wet from the last one, a Fire cast on yourself only dries you,
    // or carries on a fire that's already going
    if (this.stand) calm(w);
    if (this.stand && this.near !== null) {
      this.stand = false;
      const b = w.bodies;
      let d = -1;
      for (let i = 0; i < b.kind.length; i++) if (b.kind[i] === KIND.dummy && (d < 0 || Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < Math.hypot(b.x[d] - b.x[0], b.y[d] - b.y[0]))) d = i;
      if (d >= 0) { b.x[0] = b.x[d]; b.y[0] = b.y[d] + this.near; }
    }
    this.stand = false;
    const phase = this.tick % PERIOD;
    const input = demoInput(w, this.tick++, 0, this.demo) ?? NO_INPUT;
    // Release a second after demoInput starts holding. Keep ringheld's self aim.
    if (this.name === 'charge' && phase >= 10 + this.demo.els.length * 6 + 60) return { ...input, buttons: 0 };
    return input;
  }

  private play(spell: string, once: boolean, solo: string | null, done: () => void): void {
    this.stop();
    this.solo = solo;
    this.demo = parseDemo(spell);
    this.once = once;
    this.tick = 0;
    this.stand = true;
    this.played = done;
    this.apply();
  }

  private stop(): void {
    this.demo = null;
    this.played?.();
    this.played = null;
  }

  private showNow(): void {
    if (!this.now) return;
    const t = performance.now();
    this.recent = this.recent.filter((r) => t - r.at < 900);
    const names = [...new Set([...this.loops.values(), ...this.recent.map((r) => r.name)])];
    this.now.textContent = `Now playing: ${names.join(', ') || 'nothing'}`;
  }

  private async boot(): Promise<void> {
    try { this.notes = await (await fetch('/__lab/notes')).json(); } catch { /* none yet */ }
    // ?lab on its own (or a name that isn't a lab): the first lab with takes still to review
    if (!LABS[this.name]) this.name = firstToReview(this.notes);
    this.lab = LABS[this.name];
    this.build();
    if (this.name === 'charge') {
      this.audio.director.fullStudy = (voice) => {
        const take = FULL_TAKES[(this.takes.get(voice) ?? 1) - 1];
        if (!take) return null;
        return kitPlan(`full:${voice}`, [{
          clips: [`y-full-${take}-${voice}`], gain: 0.8 * this.levelOf(voice), fixedRate: true,
        }], Math.random);
      };
      this.apply();
      void this.warm();
      return;
    }
    if (this.lab.el === 'cold' || this.lab.el === 'lightning' || this.lab.el === 'life' || this.lab.el === 'arcane') {
      this.ref = BUILT_IN_KITS[this.lab.el];
      this.apply();
      if (this.lab.el === 'life') void this.warm();
      return;
    }
    const kits = await loadBaseline(this.audio);
    this.ref = kits?.[this.lab.el] ?? null;
    if (this.status) this.status.textContent = this.ref ? '' : 'The local kits are not on this machine, so there is nothing to compare.';
    // Older local kits have their own summon. Audition the built-in spawn even without a reference folder.
    if (this.lab.el === 'sigil') {
      if (!this.ref && this.status) this.status.textContent = 'Turret spawn is available. Glyph comparisons need a local kit.';
      const kit = this.ref ?? SIGIL_KIT;
      this.ref = { ...kit, spells: { ...kit.spells, turret: SIGIL_KIT.spells!.turret } };
    }
    this.apply();
  }

  /** Renders the clips the game skips, one at a time, so the first play of a version doesn't stall. */
  private async warm(): Promise<void> {
    for (let tries = 0; !this.audio.engine && tries < 300; tries++) await new Promise((f) => setTimeout(f, 100));
    for (const id of SYNTH_IDS.filter((x) => LAB_ONLY.test(x) && x.startsWith('y-full-') === (this.name === 'charge'))) {
      this.audio.engine?.warm([id]);
      await new Promise((f) => setTimeout(f, 12));
    }
  }

  /**
   * A part's level in the Lab's mix (1 as it is, 0 off), kept in the notes as `<el>/level/<kit key>` so it lasts and Claude can read
   * the level set.
   */
  private levelKey(key: string): string {
    if (this.name === 'charge') return `charge/level/${key}`;
    // Keep trims for old recordings separate from the synthesized kits.
    return ['cold', 'life', 'arcane'].includes(this.lab.el) ? `${this.lab.el}/level/synth/${key}` : `${this.lab.el}/level/${key}`;
  }
  private levelOf(key: string): number { return this.notes[this.levelKey(key)]?.level ?? 1; }
  private notesLevels(): number[] { return this.lab.moments.flatMap((m) => m.sections.map((s) => this.levelOf(s.key))); }

  /** The element's kit at the chosen takes, and what "just this part" lets through. */
  private apply(): void {
    if (this.ref) {
      const source = this.lab.el === 'life' ? lifeStudy(this.takes) : this.ref;
      const kit = kitAt(source, (k) => this.takes.get(k) ?? 1, (k) => this.levelOf(k));
      useKit(this.lab.el, kit);
      this.live = kit;
      this.soloClips = this.solo === null ? new Set() : clipsOf(kit, this.solo);
    }
    this.drawPreset?.();
    // a loop already going would carry on as the old take; but restarting one that hasn't changed is heard as a new start
    const was = this.heard;
    this.heard = `${JSON.stringify([...this.takes])}|${this.solo}|${JSON.stringify(this.notesLevels())}`;
    if (was !== this.heard) this.audio.director.restartLoops();
    this.redraw?.();
  }

  private save(key: string, saved: HTMLElement): void {
    void fetch('/__lab/notes', { method: 'POST', body: JSON.stringify({ id: key, ...this.notes[key] }) })
      .then((r) => { saved.textContent = r.ok ? 'Saved' : 'Not saved: is the dev server running?'; })
      .catch(() => { saved.textContent = 'Not saved: is the dev server running?'; });
  }

  /** Redraws everything that says what's reviewed: badges and tabs. */
  private refresh(): void {
    for (const b of this.badges) b();
    const root = this.tabs?.parentElement;
    this.tabs?.remove();
    if (root) this.tabs = labTabs(root, this.name, this.notes);
  }

  /** A small status beside a label: amber while something's waiting for review, green once it's done. */
  private badge(parent: HTMLElement, left: () => number, words: (left: number) => string): void {
    const st = document.createElement('span'); st.className = 'st';
    parent.appendChild(st);
    const draw = () => { const k = left(); st.textContent = words(k); st.classList.toggle('todo', k > 0); st.classList.toggle('done', k === 0); };
    draw();
    this.badges.push(draw);
  }

  /** A mark and a note, kept under `key`. Saves as you type. */
  private rating(parent: HTMLElement, key: string, label: string, hint: string): HTMLElement {
    const n = (this.notes[key] ??= {});
    const box = document.createElement('div'); box.className = 'r';
    const name = document.createElement('b'); name.textContent = label;
    const marks = document.createElement('div'); marks.className = 'marks';
    const t = document.createElement('textarea'); t.placeholder = hint; t.value = n.note ?? '';
    const saved = document.createElement('div'); saved.className = 'saved';
    const mb = MARKS.map((m) => {
      const b = document.createElement('button'); b.textContent = m;
      b.classList.toggle('on', n.mark === m);
      b.onclick = () => { n.mark = n.mark === m ? undefined : m; for (const x of mb) x.classList.toggle('on', x.textContent === n.mark); this.save(key, saved); this.refresh(); };
      marks.appendChild(b);
      return b;
    });
    let wait = 0;
    const write = () => { window.clearTimeout(wait); if ((n.note ?? '') !== t.value) { n.note = t.value; this.save(key, saved); this.refresh(); } };
    t.oninput = () => { saved.textContent = ''; window.clearTimeout(wait); wait = window.setTimeout(write, 700); };
    t.onblur = write;
    box.append(name, marks, t, saved);
    parent.appendChild(box);
    return box;
  }

  private build(): void {
    const style = document.createElement('style');
    style.textContent = CSS + TABS_CSS;
    const root = document.createElement('div');
    root.id = 'lab';
    // typing a note mustn't cast runes, and a click here mustn't cast a spell
    for (const ev of ['keydown', 'keyup']) root.addEventListener(ev, (e) => { if ((e.target as HTMLElement).tagName === 'TEXTAREA') e.stopPropagation(); });
    for (const ev of ['pointerdown', 'pointerup']) root.addEventListener(ev, (e) => e.stopPropagation());
    // and a button keeps no focus, so the keys go back to the game
    root.addEventListener('click', (e) => { if ((e.target as HTMLElement).tagName === 'BUTTON') (e.target as HTMLElement).blur(); });
    const el = (tag: string, text = '', parent: HTMLElement = root, cls = '') => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; parent.appendChild(n); return n; };
    const button = (text: string, parent: HTMLElement) => el('button', text, parent) as HTMLButtonElement;
    el('h2', `Sound Lab: ${this.name}`);
    this.tabs = labTabs(root, this.name, this.notes);
    el('p', 'Amber: takes you haven\'t marked or written on yet; green: done. Open a moment. Play the whole spell, or just the part you are judging, and switch that part\'s takes while it plays. With nothing playing, your keys cast as usual.');
    const versions = this.name === 'charge' ? FULL_TAKES : VERSIONS[this.lab.el];
    if (versions) {
      el('p', this.name === 'charge' ? 'Choose a sound for all three spells or compare them below.' : 'Current is the first version, Pulse a double heartbeat, Canopy unfurling leaves and Grace bowed strings. The game mixes them: choose one for all three spells here, then mix parts below.');
      const presets = el('div', '', root, 'row');
      const keys = this.lab.moments.flatMap((m) => m.sections.map((s) => s.key));
      const picks = [[0, this.name === 'charge' ? 'Silent' : NOW] as const, ...versions.map((name, i) => [i + 1, name] as const)].map(([n, name]) => {
        const b = button(name, presets);
        b.onclick = () => { for (const key of keys) this.takes.set(key, n); this.apply(); };
        return [n, b] as const;
      });
      this.drawPreset = () => { for (const [n, b] of picks) b.classList.toggle('on', keys.every((k) => (this.takes.get(k) ?? 1) === n)); };
    }
    this.status = el('p');
    const extras = el('div', '', root, 'row');
    el('span', 'Also hear:', extras, 'lbl');
    for (const [k, label] of EXTRAS) {
      const b = button(label, extras);
      b.onclick = () => { this.extras[k] = !this.extras[k]; b.classList.toggle('on', this.extras[k]); if (k === 'other') this.audio.director.punches = this.extras[k]; };
    }
    this.now = el('p', 'Now playing: nothing');
    const rows: HTMLElement[] = [];
    for (const m of this.lab.moments) {
      const key = `${this.name}/${m.id}`;
      const row = el('div', '', root, 'm'); rows.push(row);
      const open = button(m.name, row);
      const keysOf = (s: Section) => Array.from({ length: s.takes }, (_, i) => `${key}/${s.key}/take${i + 1}`);
      const momentKeys = m.sections.flatMap(keysOf);
      this.badge(open, () => momentKeys.filter((k) => !reviewed(this.notes, k)).length, (k) => (k ? ` · ${k} to review` : ' · reviewed ✓'));
      const more = el('div', '', row, 'more');
      el('small', m.listen, more);
      // every play button, to light the one playing
      const plays: [HTMLButtonElement, string | null, boolean][] = [];
      const idle = () => { for (const [b] of plays) b.classList.remove('on'); };
      const player = (parent: HTMLElement, label: string, solo: string | null) => {
        const line = el('div', '', parent, 'row');
        el('span', label, line, 'lbl');
        for (const [text, once] of [['Once', true], ['Loop', false]] as const) {
          const b = button(text, line);
          plays.push([b, solo, once]);
          b.onclick = () => { this.play(m.spell, once, solo, idle); b.classList.add('on'); };
        }
        button('Stop', line).onclick = () => { this.stop(); this.clear = true; };
      };
      player(more, 'Whole spell', null);
      const draws: (() => void)[] = [];
      for (const s of m.sections) {
        const sec = el('div', '', more, 'sec');
        const h = el('h3', m.sections.length > 1 || s.takes > 1 ? s.name : `${s.name} (one take)`, sec);
        this.badge(h, () => keysOf(s).filter((k) => !reviewed(this.notes, k)).length, (k) => (k ? ` · ${k} of ${s.takes} to review` : ' · reviewed ✓'));
        if (s.direct) {
          // a part the Lab can't stage: played on its own, at the take chosen
          const line = el('div', '', sec, 'row');
          el('span', `Just the ${s.name.toLowerCase()}`, line, 'lbl');
          button('Play it', line).onclick = () => {
            const ls = (this.live as unknown as Record<string, readonly KitLayer[] | undefined>)?.[s.key] ?? this.live?.spells?.[s.key];
            if (ls?.length) this.audio.play(kitPlan(`kit:${s.key}`, ls, Math.random), CENTRE, 1);
          };
        } else player(sec, `Just the ${s.name.toLowerCase()}`, s.key);
        const choices: [number, string][] = [...Array.from({ length: s.takes }, (_, i): [number, string] => [i + 1, versions?.[i] ?? `Take ${i + 1}`]), ...(s.other ? [[0, s.other] as [number, string]] : [])];
        const pick = el('div', '', sec, 'row');
        const picks = choices.length > 1 ? choices.map(([n, label]) => {
          const b = button(label, pick); b.onclick = () => { this.takes.set(s.key, n); this.apply(); };
          // each take of ours says if it's reviewed, and how; the reference needs no review
          if (n) { const tk = `${key}/${s.key}/take${n}`; this.badge(b, () => (reviewed(this.notes, tk) ? 0 : 1), (k) => (k ? ' · new' : ` · ${this.notes[tk]?.mark ?? 'noted'}`)); }
          return [n, b] as const;
        }) : [];
        if (!picks.length) pick.remove();
        // its level in the whole spell, to mix it yourself: all the way down turns this part off
        const mix = el('div', '', sec, 'row'), lk = this.levelKey(s.key);
        const lvl = el('span', '', mix, 'lbl');
        const say = (v: number) => { lvl.textContent = v === 0 ? 'Level: off' : `Level: ${Math.round(v * 100)}%`; };
        const slider = el('input', '', mix) as HTMLInputElement;
        slider.type = 'range'; slider.min = '0'; slider.max = '1.5'; slider.step = '0.05'; slider.value = String(this.levelOf(s.key)); slider.style.flex = '1';
        say(this.levelOf(s.key));
        slider.oninput = () => say(Number(slider.value));
        slider.onchange = () => { (this.notes[lk] ??= {}).level = Number(slider.value); this.save(lk, el('span')); this.apply(); };
        // one note per take, the chosen one shown, so a note is plainly about what you're hearing
        const boxes = choices.map(([n, label]) => {
          const b = this.rating(sec, `${key}/${s.key}/${n ? `take${n}` : 'other'}`, choices.length > 1 ? `${s.name}, ${label}` : s.name, `${label}: what is off, in your own words`);
          return [n, b] as const;
        });
        // what the chosen take was asked for, so a sound that went wrong can be traced to its words
        const said = el('small', '', sec);
        said.style.margin = '4px 0';
        draws.push(() => {
          const n = this.takes.get(s.key) ?? 1;
          const ls = (this.ref as unknown as Record<string, readonly KitLayer[] | undefined>)?.[s.key] ?? this.ref?.spells?.[s.key] ?? [];
          const ours = ls.find((l) => l.about?.length);
          said.textContent = n === 0 ? (s.other === 'Reference' ? 'Reference: Magicka\'s own sound (the dev baseline).' : s.other === 'Silent' ? 'Silent: what the game does today.' : `${s.other}: the sound it would replace, to compare.`) : ours?.about ? `Prompt: ${ours.about[Math.min(n, ours.about.length) - 1]}` : '';
          for (const [k, b] of picks) b.classList.toggle('on', k === n);
          for (const [k, b] of boxes) b.style.display = k === n || boxes.length === 1 ? '' : 'none';
          sec.classList.toggle('solo', this.solo === s.key && !!this.demo);
        });
      }
      this.rating(more, key, 'Overall', 'The spell as a whole');
      const draw = () => { for (const d of draws) d(); };
      open.onclick = () => {
        const was = row.classList.contains('open');
        this.stop();
        this.clear = true;
        for (const r of rows) { r.classList.remove('open'); r.querySelector('button')!.classList.remove('on'); }
        if (!was) { row.classList.add('open'); open.classList.add('on'); }
        this.near = was ? null : m.near ?? null;
        this.douse = !was && !!m.douse;
        this.hurt = !was && !!m.hurt;
        this.redraw = was ? null : draw;
        draw();
      };
    }
    document.body.append(style, root);
  }
}
