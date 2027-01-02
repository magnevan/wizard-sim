/* Spell tree, Proposal D: proposal C ("form × payload") with the element identities and the casting styles.
 * The game's rules since 2026-12-13 (synced by game/scripts/sync-rules.mjs; rules-c.js is the old set, kept for the Atlas).
 * Built in full (docs/threads/spell-rules-d.md); its player text got the plain-text pass (docs/presentation/game-text.md). Written down on 2026-11-28 from docs/world/elements.md, docs/ideas/casting-styles.md,
 * docs/explorations/2026-11-28-spell-ramifications.md and the spell pass (docs/explorations/2026-11-27-spell-pass.md).
 * Building it into the game is docs/threads/spell-rules-d.md. Audit: node tools/spell-atlas/audit-c.js rules-d.js
 *
 * What D changes from C:
 * - Shield and Sigil are casting styles: still keys and a queue slot, but no runes. Shield spends Concentration
 *   (held against pressure), Sigil and everything made spends Bindings (rock and ice walls, guards included).
 * - Steam is one rune (Water + Fire), as Ice is (Water + Cold): cover; Cold and Ice cancel it.
 * - Arcane is damage plus disruption (Expose is gone); on yourself a dispel; the Arcane aura is opening yourself.
 * - Wards are general (Shield alone) or specific (with elements); nothing reflects but the parry; barriers only block.
 * - The spell pass: Haste is pure Sigil on yourself (the Double is cut), a Lightning aura, the stored spell cut,
 *   a snare glyph on pure Sigil Place (proposed), glyph charges, the Shift casts swapped. The Lens it put on pure
 *   Sigil Force was cut too (the user, 2026-12-14): that cast is no spell.
 *
 * The rule in one line: the dominant element picks the FORM, the cast picks the
 * GEOMETRY, and every other element adds its PAYLOAD trait. So any element you add
 * changes the spell, and every spell is a cell in one grid.
 *
 *   addElement(queue, el) -> { queue, event, kind }  (Magicka's cancels; Water + Cold combine into Ice)
 *   resolve(queue, cast, { drag, onAlly }) -> spell descriptor
 * cast: 'force' | 'area' | 'place' (hold Area) | 'self' | 'conjure' (the Weapon cast, Shift+RMB)
 * drag: Place was dragged before letting go (Shield draws a wall, Sigil a line glyph).
 * Works in the browser (window.SpellTreeC) and in node (module.exports).
 */
(function (root) {
  const ELEMENTS = {
    water: { name: 'Water', key: 'Q', color: '#3fa1ff' },
    life: { name: 'Life', key: 'W', color: '#5fe07a' },
    shield: { name: 'Shield', key: 'E', color: '#ffe08a' },
    cold: { name: 'Cold', key: 'R', color: '#aeefff' },
    lightning: { name: 'Lightning', key: 'A', color: '#c7a8ff' },
    arcane: { name: 'Arcane', key: 'S', color: '#ff4f9b' },
    earth: { name: 'Earth', key: 'G', color: '#b5895a' },
    fire: { name: 'Fire', key: 'F', color: '#ff7b39' },
    sigil: { name: 'Sigil', key: 'D', color: '#d400ff' }, // working name: Shield's offensive opposite, under it on the keys like the other opposites
    // A combined element (back on 2026-11-11): Water + Cold pressed into one rune. It has no key and no pool of its own.
    ice: { name: 'Ice', key: 'Q+R', color: '#cdf3ff', combined: true, of: ['water', 'cold'] },
    // D: Steam is one rune too (the user, 2026-11-28: "yes, lets just do it"). Water's gas state: it hides.
    steam: { name: 'Steam', key: 'Q+F', color: '#e8e4dc', combined: true, of: ['water', 'fire'] },
  };
  const BASE = ['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth']; // key order: QWER / ASDFG
  const ALL = BASE.concat('ice', 'steam'); // every element a queue can hold
  // D: the casting styles. Keys and a queue slot, but no rune pools: Shield spends Concentration, Sigil spends Bindings.
  const STYLES = ['shield', 'sigil'];
  const MAX = 5;
  // Shield and Sigil cancel each other, so a barrier and a device never share a spell.
  // Neither stacks: Sigil + Sigil cancel like Shield + Shield.
  // Fire melts Ice as it cancels Cold. Ice keeps no wet, so it sits beside Lightning and Earth.
  // D: Cold cancels Steam as it cancels Fire, and Ice and Steam cancel each other. Steam never soaks, so it sits beside
  // Lightning (Lightning cancels only liquid Water).
  const CANCEL = [['fire', 'cold'], ['water', 'lightning'], ['life', 'arcane'], ['earth', 'lightning'], ['shield', 'shield'], ['sigil', 'sigil'], ['shield', 'sigil'], ['ice', 'fire'], ['steam', 'cold'], ['steam', 'ice']];
  // Pairs that merge into one combined rune when the second is added (in either order).
  const COMBINE = [['water', 'cold', 'ice'], ['water', 'fire', 'steam']];
  const pairIs = (p, a, b) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a);

  // Cancels are checked first, from the newest rune back; then combines; then the rune is added.
  // So Fire, Water then Cold cancels the Fire, and a second Cold makes the Ice (as in Magicka).
  // kind: 'cancel' | 'combine' | 'full' | null (added)
  function addElement(queue, el) {
    for (let i = queue.length - 1; i >= 0; i--) {
      if (CANCEL.find((p) => pairIs(p, queue[i], el))) return { queue: queue.filter((_, j) => j !== i), event: `${ELEMENTS[el].name} cancels ${ELEMENTS[queue[i]].name}`, kind: 'cancel' };
    }
    for (let i = queue.length - 1; i >= 0; i--) {
      const c = COMBINE.find((p) => pairIs(p, queue[i], el));
      if (c) { const q = queue.slice(); q[i] = c[2]; return { queue: q, event: `${ELEMENTS[queue[i]].name} + ${ELEMENTS[el].name} make ${ELEMENTS[c[2]].name}`, kind: 'combine' }; }
    }
    if (queue.length >= MAX) return { queue, event: 'Queue is full (5)', kind: 'full' };
    return { queue: queue.concat(el), event: null, kind: null };
  }
  // The runes a queue element is made of: Ice is a Water and a Cold.
  const runesOf = (e) => ELEMENTS[e].of || [e];

  // ---------------------------------------------------------------------------
  // 1. Which element is the form. Magicka's priority, made explicit.
  // Shield / Sigil > Life > Earth > Ice > Arcane > Lightning > the spray elements.
  // Among the spray elements the most numerous wins; ties go Water, Fire, Cold.
  // Life leads (decided 2026-11-04, direction L3): a spell with Life in it is a support
  // spell, and the other elements lend it their shape, never their harm.
  // Ice is matter like Earth (shards), so the two sit together above the magic forms: Ice +
  // Arcane is a stream of bursting shards, Ice + Lightning shards that chain. Earth outranks it
  // and takes its look: an ice boulder (2026-12-02, Ice above Arcane; there is no Ice beam).
  // D: Steam leads the sprays it's in (Steam + Fire is a hotter scalding spray), below Lightning.
  const PRIORITY = ['shield', 'sigil', 'life', 'earth', 'ice', 'arcane', 'lightning', 'steam'];
  const SPRAY = ['water', 'fire', 'cold'];
  function dominant(queue) {
    for (const e of PRIORITY) if (queue.includes(e)) return e;
    let best = null, n = 0;
    for (const e of SPRAY) { const c = queue.filter((x) => x === e).length; if (c > n) { best = e; n = c; } }
    return best;
  }

  // 2. What each element adds when it is NOT the form: one status (what it leaves on
  // whatever it hits) and, for four elements, a shape change. One spell has at most one
  // shape change: the leading shape element (most runes; ties in SHAPE order) bends it, the
  // others only add their status (S2, decided 2026-11-04). Fire and Life are status elements.
  const PAYLOAD = {
    water: { trait: 'Soak', hit: 'is soaked and put out if burning, and freezes if it was already chilled enough', why: 'Water is the medium: wet targets take more from lightning, and it jumps further through them. With fire it becomes Steam; with cold it becomes Ice.' },
    fire: { trait: 'Burn', hit: 'catches fire, and dries out or thaws', why: 'Burning spreads to grass and oil. Fire dries the wet and thaws the chilled and frozen.' },
    cold: { trait: 'Chill', hit: 'is chilled and put out if burning. The colder it gets, the slower it moves and attacks, and a wet target freezes solid', why: 'A frozen target shatters from a heavy hit.' },
    lightning: { trait: 'Shock', hit: 'is shocked and stunned for a moment (a stun breaks a cast, a wind-up or a channel, but you can still walk)', why: 'More lightning, more jumps, and each jump goes to the wettest body in reach, then the nearest. Rock grounds it: chains don\'t jump through rock walls.' },
    // D: Expose is gone (a switch). Arcane is damage plus disruption, as Fire is damage plus burn.
    arcane: { trait: 'Disrupt', hit: 'takes raw damage, and the magic it holds is disrupted: its wards and fields drain faster, its devices lose strength or charges, its buffs and imbues weaken. Stone, ice and flesh take only the damage', why: 'Raw magic overloads shaped magic, by amounts: more Arcane runes, more disruption. It can\'t touch what\'s been released into the world (burning, wet, stone).' },
    earth: { trait: 'Weight', hit: 'is hit harder and often knocked down', why: 'Earth is really the body: it outranks every form but Shield, Sigil and Life, so with them it becomes the material.' },
    life: { trait: 'Mend', hit: 'is healed', why: 'Life heals whatever it touches, friend or foe, as in Magicka; only the Life beam passes enemies by. It leads every spell it is in except Shield and Sigil ones: in those it makes healing zones and healing devices.' },
    shield: { trait: 'Barrier', hit: '', why: 'Shield always takes the form, so it is never a payload.' },
    sigil: { trait: 'Device', hit: '', why: 'Sigil always takes the form, so it is never a payload.' },
    ice: { trait: 'Spike', hit: 'is pierced by ice, a physical hit, and chilled a little, and put out if burning; it is frozen if it was already wet. The water is frozen into the spell, so it never soaks. A frozen target shatters from a heavy hit', why: 'Ice is Water\'s solid state, two runes pressed into one sharp one: matter like stone, but harder-hitting and more frail, and it pierces where stone knocks back. A shield refuses its chill and takes its impact in full; Arcane can\'t disrupt it; Fire melts it. It carries no wet, so it sits beside Lightning, and one ice spell can\'t set up its own freeze: soak them first.' },
    // D: Steam is Water's gas state, one rune. It never soaks or shoves: it scalds and hides.
    steam: { trait: 'Scald', hit: 'is scalded', why: 'Steam scalds, and a cloud, a veil or a coated field of it is cover. It\'s no set-up: it never soaks, so it sets up neither Lightning nor a freeze. It\'s released into the world, so Arcane can\'t dispel it. Cold condenses it (they cancel).' },
  };
  // Steam is not an element. When water meets fire in one spell, both stay in the queue
  // and the spell gains a mixed effect on top of their two traits. (Ice is: Water + Cold combine.)
  // aura: the mix inside a Sigil + Self aura; coat: the same when Earth makes it a bulldoze.
  const MIX = [
    { id: 'scald', els: ['water', 'fire'], trait: 'Scald', hit: 'is scalded', aura: ['Steam veil', 'scalding steam around {w} hides {w} from enemies'], coat: 'whoever is shoved is scalded', self: 'The steam scalds {w}. Only a placed cloud or a veil hides {w}.',
      titles: { force: 'Scalding spray', area: 'Steam burst', place: 'Steam cloud', conjure: 'Scalding burst' },
      // the mix's own Area and Place, whichever of the two leads (the plain cells describe rain, a fire patch...)
      texts: { area: 'A ring of scalding steam bursts from you.', place: 'A cloud of steam sits at the cursor for about 8 seconds and hides whoever stands in it. It hurts nobody.' } },
  ];
  const mixesOf = (q) => MIX.filter((m) => m.els.every((e) => q.includes(e)));

  // The shape changes (S2: only the leading one applies). [name, what the spell does]
  const SHAPE = {
    water: ['Push', 'shoves whatever it hits'],
    cold: ['Frost puff', 'bursts into a puff of frost where it ends, chilling everything near it'],
    lightning: ['Chain', 'jumps on to a neighbour'],
    arcane: ['Burst', 'bursts in a small explosion where it lands'],
    ice: ['Shatter', 'splits into ice shards on impact, and they fly on'],
  };
  const SHAPE_ORDER = ['arcane', 'lightning', 'ice', 'cold', 'water'];
  // Steam is vapour (spell audit, 2026-11-11): with Fire in the spell, Water lends no Push, as it lends no soak.
  function leadShape(restQ, steam = false) {
    let best = null, n = 0;
    for (const e of SHAPE_ORDER) { if (steam && e === 'water') continue; const c = count(restQ, e); if (c > n) { best = e; n = c; } }
    return best;
  }
  // Inside a Life spell (or a Sigil device led by Life) the other elements lend their shape
  // or a helpful interaction, never their harm. lend: [title for Force, what it adds]
  const LIFE_LEND = {
    lightning: ['Chain heal', 'The heal jumps on from ally to ally.'],
    cold: ['Cooling spray', 'The heal comes out as a cone of cool mist that puts out the burning.'],
    ice: ['Healing stream', 'The heal pours out as a stream of bright shards, each healing whoever it strikes.'],
    water: ['Rescue spray', 'The heal comes out as a spray that shoves enemies back and puts out the burning. Allies are only healed.'],
    earth: ['Heal-stone', 'The heal is a lobbed stone that bursts where it lands.'],
    fire: ['Healing spray', 'The heal comes out as a cone that dries and thaws whoever it heals.'],
    steam: ['Healing mist', 'The heal comes out as a cone of warm mist.'],
  };
  const LIFE_LEND_ORDER = ['earth', 'ice', 'lightning', 'steam', 'cold', 'fire', 'water'];
  // What each element lends a heal's target to resist: its guard's strengths (the sim's guards.ts bless).
  const LIFE_RESIST = { earth: 'blows (and fire and cold, a little)', fire: 'fire and cold', cold: 'cold (and blows, a little)', ice: 'cold (and blows, a little)', lightning: 'lightning', water: 'fire', steam: 'fire' };
  function lendOf(restQ) {
    let best = null, n = 0;
    for (const e of LIFE_LEND_ORDER) { const c = count(restQ, e); if (c > n) { best = e; n = c; } }
    return best;
  }

  // The look, as in Magicka: the form element picks the shape, but the element it carries is
  // what the spell is made of. Arcane + Fire is a fire beam, Earth + Fire a fireball.
  // Applies to the Earth, Arcane and Lightning forms (Shield and Sigil already take their
  // name from what they carry; Life keeps its healing look while the Life review is open).
  // The most numerous carried element sets the look; ties go in LOOK_ORDER. Steam (a water mix) is its own look.
  const LOOK_FORMS = ['earth', 'arcane', 'lightning'];
  const LOOK_ORDER = ['ice', 'steam', 'fire', 'cold', 'water', 'lightning', 'arcane', 'life', 'earth'];
  const LOOK = { fire: 'Fire', cold: 'Frost', water: 'Water', lightning: 'Lightning', arcane: 'Arcane', life: 'Life', earth: 'Stone', ice: 'Ice', steam: 'Steam', scald: 'Steam' };
  const LOOK_NOUN = { earth: { force: 'boulder', area: 'quake', place: 'geyser' }, arcane: { force: 'beam', area: 'nova', place: 'blast' }, lightning: { force: 'arc', area: 'discharge', place: 'strike' } };
  const LOOK_SPECIAL = { 'earth/force/fire': 'Fireball', 'earth/force/water': 'Mud ball', 'lightning/force/fire': 'Flame arc' };
  function lookOf(restQ) {
    const m = mixesOf(restQ)[0];
    if (m) return m.id;
    let best = null, n = 0;
    for (const e of LOOK_ORDER) { const c = count(restQ, e); if (c > n) { best = e; n = c; } }
    return best;
  }

  // 3. Self. Shield makes a ward (it protects you), Sigil an aura (it affects those around you;
  // spells are boosted by adding runes, never by an aura). Without either, the elements simply
  // hit the target, as in Magicka. {w} = you / the ally, {s} = your / their.
  // Stacking: Earth is the material and the other elements coat it, as Shield + rock + fire makes
  // a burning boulder in the world. Without Earth, each element adds its own aura or resistance.
  const AURA = { // Sigil + element on yourself
    fire: ['Fire aura', 'flames around {w} burn enemies close by, and friends who stand right beside {w}'],
    cold: ['Frost aura', 'cold around {w} slows enemies close by'],
    water: ['Mist aura', 'a mist around {w} soaks enemies close by, ready for lightning, and puts out burning allies'],
    life: ['Regeneration', 'health slowly comes back to {w}, and only to {w}'],
    earth: ['Bulldoze', 'walking into enemies shoves them aside, and nothing can grab {w} or knock {w} down'],
    // D (the spell pass): Haste moves to pure Sigil on yourself; Sigil + Lightning is a Lightning aura.
    lightning: ['Lightning aura', 'about every half second an arc jumps from {w} to the wettest enemy close by, or the nearest, and another to a friend right beside {w}'],
    // D: opening yourself replaces the glass cannon (the user, 2026-11-28).
    arcane: ['Opening', '{w} open to the deep field, and {s} field runes regenerate faster. Each hit on {w} also costs the caster a quarter of it, and no ward stops that part. The magic held on {w} is easier to disrupt'],
    steam: ['Steam veil', 'a scalding steam around {w} scalds enemies close by and hides {w} from enemies that aim'],
    ice: ['Spike aura', 'ice spikes jut around {w} and stab enemies close by, and friends right beside {w}. They chill a little and freeze anyone already wet, though not anyone wet from {s} own Mist aura'],
  };
  // With Earth, an aura element coats the bulldoze instead: [adjective, what it does, as its own aura]
  const AURA_COAT = {
    fire: ['Burning', AURA.fire[1]], cold: ['Freezing', AURA.cold[1]],
    water: ['Soaking', AURA.water[1]], arcane: ['Arcane', AURA.arcane[1]],
    life: ['Mending', AURA.life[1]],
    ice: ['Spiked', AURA.ice[1]],
    steam: ['Scalding', AURA.steam[1]],
    lightning: ['Shocking', AURA.lightning[1]],
  };
  // With Earth, a ward element coats the stone armour: melee attackers get it.
  const WARD_COAT = { fire: 'catch fire', cold: 'are chilled', water: 'are soaked', arcane: 'take a burst', life: 'are healed', ice: 'are stabbed by ice spikes', steam: 'are scalded', lightning: 'are shocked' };
  // D (the spell pass): the Double is cut; pure Sigil on yourself (or the ally under the cursor) is Haste.
  const HASTE = ['Haste', '{w} walk and cast twice as fast while it lasts. It holds one of your Bindings. Cast it again to add time.'];
  const SELF_HIT = { // no Shield or Sigil: Magicka's self casts
    water: ['Douse', 'puts out flames and leaves {w} wet'],
    life: ['Heal', 'heals {w} at once'],
    cold: ['Chill', 'chills {w} and puts out flames'],
    lightning: ['Shock', 'shocks {w}, worse when wet'],
    // D: a plain dispel (the user, 2026-11-28): no sting, no regen. Opening yourself is the Arcane aura now.
    arcane: ['Dispel', 'strips magic held on {w}, wards, auras, Haste, imbues and hostile effects alike, a little for each rune. It doesn\'t dry {w} or put out flames'],
    steam: ['Steam', 'scalds {w}'],
    earth: ['Bruise', 'hits {w} like a thrown rock, without knocking {w} down'],
    fire: ['Burn', 'sets {w} alight and dries {w} off'],
    ice: ['Impale', 'stabs {w} with ice and puts out flames, and freezes {w} solid if wet'],
  };
  const who = (s, ally) => s.replace(/\{W\}/g, ally ? 'The ally' : 'You').replace(/\{w\}/g, ally ? 'the ally' : 'you').replace(/\{s\}/g, ally ? 'their' : 'your');
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  // 4. The grid: form × geometry. CELLS[form][cast](p, o) -> [title, what it does]
  // p = the set of other elements, o = { drag, sub } (sub = Sigil's leading other element).
  // What Sigil conjures, picked by its leading other element: the game's weapons (its hands.ts), used
  // with nothing queued: RMB Strike (hold for the Heavy), Shift+LMB the Special. The other elements ride on every blow.
  const WEAPON = {
    earth: ['Stone maul', 'A slow, heavy hammer that often knocks down what it hits, small bodies most. Its Heavy splits the ground down one lane, and its Special is a Sweep round you.'],
    arcane: ['Arcane wand', 'A wand that shoots light arcane bolts that disrupt a little. Hold to charge a bolt that pierces. Its Special, Siphon, is held: aimed at someone holding magic, it disrupts that magic and turns what it strips into your regen, and aimed at nothing, you stand rooted while your runes come back faster.'],
    life: ['Healing hands', 'Your hands glow, and a Strike heals whoever is in front of you. Hold for the Healing link, which heals the ally under the cursor while you hold. The held Special, Mend, heals the allies around you as you walk slowly.'],
    lightning: ['Lightning whip', 'A long whip that shocks. Its Heavy lashes the first target and chains on to up to 3 more, and its Special is a Sweep round you.'],
    water: ['Tide trident', 'A trident with a long, narrow thrust that shoves hard. Its Heavy sends a wave rolling along the floor that shoves and soaks, and its Special is a Sweep round you.'],
    fire: ['Flame sword', 'A blade that sets what it hits alight. Its Heavy sends a crescent of flame rolling forward, and its Special is a Sweep round you.'],
    cold: ['Frost spear', 'A long spear with a chilling thrust. Its Heavy is an impaling dash that shatters frozen targets on the way, and its Special throws a javelin that pins and frosts.'],
  };
  // Ice conjures a bow: the second ranged weapon after the Arcane wand (the user: "another ranged design"). Ice's guard is the Spike kite.
  WEAPON.ice = ['Ice bow', 'A bow that looses quick icicles, the quickest shot of any weapon. Hold to draw a lance, one big icicle that pierces everyone in its line and grows the longer you draw. Its Special is Hail. An arrow lobbed at the cursor marks a circle, and icicles then rain down on everyone inside it, allies too.'];
  // D: Steam has no weapon or guard of its own yet; it conjures Water's, scalding (a placeholder until it gets its own).
  WEAPON.steam = ['Steam trident', 'The Tide trident wreathed in steam. Its thrusts scald instead of soaking, its wave scalds too, and its Special is a Sweep round you.'];
  // D: pure Sigil conjures a plain blade (the user, 2026-11-28). Spell shaping (the sculpting wand) becomes a technique
  // unlocked in the campaign, outside the spell grid.
  const PLAIN_BLADE = ['Plain blade', 'A conjured sword with no element. It has a Strike, a Heavy and a Sweep, and all its hits are physical.'];
  // What Shield conjures, picked by its leading other element as a spell's form is (Life, Earth,
  // Ice, Arcane, Lightning, then the most of Water, Fire and Cold): the game's eight guards (its guards.ts),
  // used with nothing queued: hold Space to block, tap it as a hit lands to parry, Shift+RMB to Retreat.
  const GUARD = {
    // D: the plain guard, to learn the guard with (the user, 2026-11-28). Turning a shot back is the parry's timing skill.
    none: ['Mirror buckler', 'A plain conjured shield. Hold Space to block a narrow arc, and tap it as a shot lands to parry and send the shot back. Its Retreat is a quick backstep, and you block at full speed.'],
    earth: ['Bulwark', 'A conjured tower shield that blocks a wide arc, melee too, and a parry bashes the attacker down. Its Retreat is a shove step. While you carry it nothing knocks you back, but you walk slower.'],
    fire: ['Ember targe', 'A burning shield. Blocking burns melee attackers, and a parry sends a burst of flame. Its Retreat is a flame step that leaves a line of fire. You can\'t be chilled, frozen or set alight while you carry it.'],
    cold: ['Rime kite', 'A shield of ice. Blocking chills melee attackers, and a parry freezes them. Its Retreat is an ice slide, and you never slip on ice while you carry it.'],
    lightning: ['Spark ring', 'A ring of sparks, the weakest block. A parry discharges into the enemies near you. Its Retreat is a blink that leaves a spark, and chain lightning skips you while you carry it.'],
    water: ['Tide shield', 'A shield of water. Blocking shoves and soaks attackers, and a parry sends a shoving wave. Its Retreat is a surge behind a wave, and you can\'t burn while you carry it.'],
    // D: the anti-magic guard (the user, 2026-11-28): good against Arcane and magic, nothing special against blows.
    arcane: ['Prism', 'A guard against magic. It is the only block that stops beams and sprays, it holds off Arcane and disruption, and it stores what it blocks as charge. Lower it charged to fire the Lance, which carries Arcane. A parry returns the shot. Its Retreat phases you back through bodies, and allies\' beams and sprays don\'t hurt you.'],
    life: ['Leaf aegis', 'A living shield. Blocking heals the allies around you, and a parry is a burst heal. Its Retreat is a seed step that leaves a healing bloom, and you heal slowly while you carry it.'],
  };
  GUARD.ice = ['Spike kite', 'A shield of ice spikes. It blocks melee too and stabs whoever hits it, and a parry bursts into spikes and leaves more on the ground. Its Retreat is a spike step that leaves a strip of spikes, and melee attackers that hit you are stabbed while you carry it.'];
  GUARD.steam = ['Steam shield', 'A shield of steam. Blocking scalds attackers and a parry sends a shoving wave. Its Retreat is a surge behind a cloud, and you can\'t burn while you carry it.'];
  const SWING = { earth: 'Stone burst', arcane: 'Arcane burst', life: 'Healing burst', lightning: 'Shock burst', water: 'Water burst', fire: 'Fire burst', cold: 'Frost burst', ice: 'Ice burst', steam: 'Steam burst' };
  // the imbued burst: the staff imbued with the queue and released, as in Magicka
  // Earth's is a line through the ground, and Lightning's forks (the user, 2026-11-11); the others are a cone
  const SWING_TEXT = {
    earth: 'A tremor runs through the ground in a straight line toward the cursor and hits whoever stands on it with every queued element at full power. The line reaches about 4.5 units, almost one more per extra rune, and up to about three times as far the further out you aim. Aim at yourself for the Earthquake.',
    lightning: 'Bolts fork from your staff to the three nearest targets in front of you, plus one per extra Lightning. Each lands at once and jumps on to one more. It reaches about 4 units, a little more per extra rune, and further but narrower the further out you aim. Aim at yourself for the Discharge.',
  };
  const swing = (f) => () => [SWING[f], (SWING_TEXT[f] ?? 'Your staff blasts every queued element in a cone toward the cursor, at full power. The cone reaches about 2.5 units, plus about 0.6 per extra rune, and up to about three times as far, but narrower, the further out you aim. Aim at yourself for the ring.') + ' Add Sigil to conjure a weapon instead, or Shield for a guard.'];
  const glyphName = (o) => o.sub ? ELEMENTS[o.sub].name + ' ' : '';
  // D: every charged cast (the Rock, the Arcane ring and burst, the Ice bow's draw) works the same way (the user, 2026-11-28).
  const CHARGE = 'Let go early and it spends only the share you charged and gives back the rest. More runes take longer to charge fully, though not in proportion (about 0.4 s for one rune, 0.9 s for five). You walk slowly while you charge.';
  // D: shared texts for the walls and fields.
  const STONE_NOTE = (p) => (p.has('life') ? ' Life makes it a hedge that regrows its own strength, and Fire burns it fast.' : '')
    + (p.has('arcane') ? ' Arcane charges it. Magic that hits it (not blows or rocks) is stored and the wall glows as it fills. When it breaks or is dismissed it bursts with what it stored, damaging and disrupting whoever is near.' : '')
    + ' Arcane can’t disrupt stone.';
  const FIELD_HOLD = 'Every blow on it drains your Concentration, about half of what a ward pays per point, and when Concentration runs dry it breaks piece by piece. Arcane drains it harder.';
  // the first thing a coat does, in one line
  const coatDoes = (p) => { const bites = [...p].some((e) => e !== 'life' && e !== 'arcane'); return [bites && 'strikes enemies who press on it with its elements', p.has('life') && 'heals your team as they pass through', p.has('arcane') && !bites && 'resists disruption'].filter(Boolean).join(' and '); };
  const FIELD_COAT = 'Its coat is ammunition. Enemies pressing on it or battering it are bitten by its elements, each bite spends some of the coat, and when the coat is spent it\u2019s a plain barrier. While the coat lasts, each rune resists its own element, so hits of it drain less, and your team\u2019s shots through it carry it. An Arcane coat resists disruption and doesn\u2019t bite. ' + FIELD_HOLD;

  const CELLS = {
    shield: {
      // Force: a wave that sweeps forward. Area: a closed ring. Place: an arc around you, or a wall you draw.
      // Force: Blink (the user, 2026-11-11, moved from Sigil). With elements it leaves their Area spell where you stood.
      force: (p, o) => {
        const cost = 'It spends a lump of Concentration, so every blink takes from what keeps your fields and wards up.';
        if (!p.size) return ['Blink', `You blink to the cursor at once, however far. ${cost}`];
        const ring = plainTitle(o.lead, 'area', o.restQ);
        const steam = o.restQ.includes('water') && o.restQ.includes('fire');
        const a = `${/^[aeiou]/i.test(ring) ? 'an' : 'a'} ${ring.toLowerCase()}`;
        return [`${steam ? 'Steam' : ELEMENTS[o.lead].name} blink`, `You blink to the cursor at once, and ${a} ${o.lead === 'life' ? 'goes off where you land. It heals everyone there, you and enemies too' : 'goes off where you stood'}, a little weaker than a cast one. ${cost}`];
      },
      // D: stone and ice are matter: a Binding, paid in their runes, never drained. Fields hold on Concentration.
      // An Arcane rune in stone makes a charged wall; Life in stone a living hedge (the user, 2026-11-28).
      area: (p) => p.has('earth') ? [p.has('life') ? 'Ring of hedge' : p.has('arcane') ? 'Charged ring of stone' : 'Ring of stone', `A ${p.has('life') ? 'living hedge' : 'rock wall'} rises in a closed ring around you, with no gaps. It holds a Binding.${STONE_NOTE(p)}`] : p.has('ice') ? ['Ring of ice', 'A closed ring of ice spikes rises around you. It blocks bodies and shots and stabs whoever presses against it. It hits harder than stone but is weaker, and fire melts it. It holds a Binding.'] : p.size ? ['Ring of coated fields', `A closed force field around you that ${coatDoes(p)}. ${FIELD_COAT}`] : ['Ring of barriers', `A closed force field around you that keeps enemies, their shots and their beams out while your team walks and shoots through. ${FIELD_HOLD}`],
      place: (p, o) => {
        const what = p.has('earth') ? [p.has('life') ? 'living hedge' : p.has('arcane') ? 'charged rock wall' : 'rock wall', `Blocks bodies and shots, everyone\u2019s. It holds a Binding.${STONE_NOTE(p)}`, p.has('life') ? 'Hedge arc' : 'Stone arc']
          : p.has('ice') ? ['ice wall', 'A spike barrier that blocks bodies and shots like stone but is weaker and stands about 10 seconds. Fire melts it fast, and whoever presses against it is stabbed by its spikes, which break off as they stab. It holds a Binding.', 'Ice arc']
          : p.size ? ['coated field', `It ${coatDoes(p)}. It stops the other side, while your team walks and shoots through it and their shots and beams pick up its elements on the way out. A Fire field sets your partner\u2019s rock alight. ${FIELD_COAT}`, 'Coated arc'] : ['barrier', `A force field that stops the other side, their bodies, shots and beams, and lets your team walk and shoot through. Nothing turns back except by a parry. ${FIELD_HOLD}`, 'Barrier arc'];
        if (o.drag) return [`Drawn ${what[0]}`, `Drag and let go, and the ${what[0]} rises in a straight line from where you pressed to the cursor. ${what[1]}`];
        return [what[2], `An arc of ${what[0]} rises at the cursor, curved round you. ${what[1]} Drag before letting go to draw a straight wall instead.`];
      },
      conjure: (p, o) => {
        const [t, x] = GUARD[o.guard || 'none'];
        const more = [...p].some((e) => e !== o.guard && e !== 'sigil') ? ` The other elements mix in their passives and resistances, and coat it${p.has('arcane') && o.guard !== 'arcane' ? ', though Arcane doesn’t bite and only adds resistance to Arcane and disruption' : ''}.` : '';
        return [t, `${x}${more} It holds a Binding until it breaks or you conjure another.`];
      },
    },
    sigil: {
      // Sigil makes things in the world: Force plants a turret, Area raises orbitals, Place writes a glyph.
      // Alone, it shapes your own magic (Shield alone turns theirs around): rune motes, the snare glyph, Haste, a wand.
      force: (p, o) => {
        // (swapped with Place on the user's note: placing the lens is more intuitive, and a teleport needn't be a glyph)
        // Blink moved to Shield; Sigil alone stores a spell (the user chose it, 2026-11-11: the stored spell of ideas/spell-preparation)
        // Sigil alone: a light and nothing more (the user, 2027-01-02). It took the place the Lens left empty (2026-12-14).
        if (!o.sub) return ['Floating light', 'Conjures a light that floats to the cursor and stays there. It holds no Binding, and you keep three: a fourth puts out the oldest. A spell that passes through it gives it its colour and pushes it about.'];
        const shot = o.subTitle.force, target = o.sub === 'life' ? 'whoever is hurt and nearest, you included' : 'the nearest enemy';
        return [`${shot} turret`, `Casts the ${shot.toLowerCase()} by itself at ${target}. Hold Force to aim it, and let go to plant it at the cursor. It carries all its elements. It holds a Binding, and each shot draws its elements from your runes, so it stalls only when you run dry of them and picks up again as they come back. Release fires one big shot, drawing a full queue.`];
      },
      area: (p, o) => {
        if (!o.sub) return ['Rune motes', 'Three motes circle you. Each cast spends one and gives back part of one of its runes, never a whole rune. It is slow to set up and holds a Binding while it lasts.'];
        const name = o.sub === 'earth' ? 'Stone orbitals' : o.sub === 'life' ? (o.subLend ? `Healing orbitals (${LIFE_LEND[o.subLend][0].toLowerCase()})` : 'Healing orbitals') : `${ELEMENTS[o.sub].name} orbitals`;
        const hit = o.sub === 'life' ? 'heals the first hurt ally that comes close' : 'strikes the first enemy that comes close';
        return [name, `Orbs circle you, one for each element rune. Each ${hit}, once, and together they strike harder than the spell would once. Your ring is one device that holds one Binding, and casting orbitals again adds orbs to it, up to 4, for their elements alone. Release flings what is left at the cursor at once.`];
      },
      place: (p, o) => {
        // D (the spell pass, proposed, the user leaning yes): pure Sigil placed away from you is a snare glyph.
        if (!o.sub) return ['Snare glyph', 'A plain glyph on the ground at the cursor that holds whoever steps on it in place for a moment. It holds a Binding, and goes off once.'];
        const as = ` as ${/^(rain|caltrops|freezing fog)$/i.test(o.subTitle.place) ? '' : /^[aeiou]/i.test(o.subTitle.place) ? 'an ' : 'a '}${o.subTitle.place.toLowerCase()}`;
        const by = o.sub === 'life' ? 'an ally' : o.sub === 'arcane' ? 'something holding magic (a warded body, a caster, a device; plain bodies walk over it)' : 'an enemy';
        // D (the spell pass): every glyph has the same few charges, with a re-arm delay; Arcane glyphs wait for magic.
        const charges = ' It holds a Binding, and goes off three times, at half strength each, re-arming after a moment between them. More runes make each one stronger.';
        if (o.drag) return [cap(`${glyphName(o)}line glyph`), `Hold at the cursor, drag, and let go to write a glyph along the line. When ${by} crosses it, it goes off${as} along its whole length.${charges} Release sets it off at once.`];
        return [cap(`${glyphName(o)}glyph`), `A glyph on the ground at the cursor. It arms after a moment and goes off${as} when ${by} steps on it.${charges} Release sets it off at once. Drag before letting go to write a line glyph.`];
      },
      conjure: (p, o) => {
        if (!o.sub) return [PLAIN_BLADE[0], `${PLAIN_BLADE[1]} It holds a Binding until it breaks or you conjure another.`];
        const [t, x] = WEAPON[o.sub];
        return [t, `${x}${o.sub !== 'arcane' && p.has('arcane') ? ' Arcane in it makes every blow disrupt a little.' : ''} It holds a Binding until it breaks or you conjure another.`];
      },
    },
    earth: {
      // D: every charged cast spends only the share you charged and refunds the rest; more runes, a longer full charge (0.4 × √n s; Arcane 0.6).
      force: () => ['Rock', `Hold to charge and let go to throw. ${CHARGE} A full charge also splashes whoever stands near where it lands.`],
      area: () => ['Earthquake', 'A shockwave ring that hurts everyone around you and usually knocks them down.'],
      place: () => ['Geyser', 'The ground at the cursor rumbles, then erupts.'],
      conjure: swing('earth'),
    },
    arcane: {
      // D: Arcane concentrates: the beam, a charge and release on the ring and burst, a delayed blast.
      force: () => ['Arcane beam', 'A beam that lasts as long as you hold. It drains a field or ward more steadily than any other spell.'],
      area: () => ['Arcane nova', `Hold, then let go for a blast ring around you, as big and strong as you charged it. ${CHARGE}`],
      place: () => ['Arcane blast', 'A delayed explosion at the cursor. The magic gathers, then goes off, and nothing lingers.'],
      conjure: (p, o) => { const [t, x] = swing('arcane')(); return [t, `${x} Hold to charge it like the ring. ${CHARGE}`]; },
    },
    life: {
      // o.lend: the element lending its shape (LIFE_LEND). Life heals whoever it touches;
      // spell shaping (a technique, once unlocked) makes your heals spare enemies.
      force: (p, o = {}) => {
        const L = o.lend;
        if (L === 'lightning') return ['Chain heal', 'A heal that leaps from you to the nearest hurt ally, then on from ally to ally.'];
        if (L === 'ice') return ['Healing stream', 'Hold Force to pour out a stream of healing shards that curve down onto the cursor. Each heals the first body it meets, so sweep it across your team. Every extra Ice sends more shards, and more healing.'];
        if (L === 'cold') return ['Cooling spray', 'A cone of cool mist that heals everyone in it and puts out the burning.'];
        if (L === 'water') return ['Rescue spray', 'A cone of healing water. It heals, shoves back the enemies it touches, and puts out the burning.'];
        if (L === 'earth') return ['Heal-stone', 'Hold to charge, let go to lob a stone that bursts where it lands and heals everyone around it. It flies over walls to your front line.'];
        if (L === 'steam') return ['Healing mist', 'A cone of warm mist that heals everyone in it.'];
        if (L === 'fire') return ['Healing spray', 'A cone of warm light that heals everyone in it, and dries and thaws them.'];
        return ['Life beam', 'A beam that heals the first friend in its line, for as long as you hold. It passes through enemies without healing them.'];
      },
      area: () => ['Healing ring', 'Heals everyone around you, enemies included. Spell shaping, once unlocked, spares them.'],
      place: (p, o = {}) => o.lend === 'lightning' ? ['Healing bolt', 'A bolt of healing lightning strikes at the cursor, then leaps on to hurt allies nearby. Each extra Lightning adds a leap.'] : ['Healing spring', 'A lingering patch at the cursor that heals whoever stands in it. Each extra Life makes it wider and heal more. Spell shaping, once unlocked, spares enemies.'],
      // A one-off with some reach (the conjured Healing hands are the long-lasting, short-reach one).
      // Earth lends its line (the user, 2026-11-11: "some sort of healing thunder wave")
      conjure: (p, o = {}) => o.lend === 'earth' ? ['Healing tremor', 'A wave of healing runs through the ground in a line in front of you. Aim further out and it reaches further. It is 4.5 units long, longer with each extra rune, and up to about three times as far the further out you aim. Green light breaks from the crack and heals whoever stands on it, enemies too. Spell shaping spares them.'] : ['Healing palm', 'A narrow wave of healing in front of you, at once. Aim further out and it reaches further. It is about 3 units long, and up to about three times that, and heals everyone it meets, but not you. Add Sigil for Healing hands, a healer\'s touch that lasts.'],
    },
    lightning: {
      force: () => ['Lightning arc', 'An arc that chains between nearby targets, jumping to the wettest body in reach, then the nearest.'],
      area: () => ['Discharge', 'Lightning lashes out to everything near you.'],
      place: () => ['Lightning strike', 'A bolt strikes from above at the cursor. On water it runs through the whole surface.'],
      conjure: swing('lightning'),
    },
    water: {
      force: () => ['Water spray', 'A cone of water that soaks and pushes.'],
      area: () => ['Splash ring', 'A splash that pushes everything away from you.'],
      place: () => ['Rain', 'Rain falls at the cursor for about 7 seconds, a second longer and a little wider for each extra Water. It soaks whoever stands under it, puts out the burning and floods the ground, ready to freeze or electrify.'],
      conjure: swing('water'),
    },
    fire: {
      force: () => ['Flamethrower', 'A cone of fire that sets alight whoever it hits.'],
      area: () => ['Fire ring', 'A ring of flame bursts from you.'],
      place: () => ['Fire patch', 'Sets the ground at the cursor burning for about 12 seconds.'],
      conjure: swing('fire'),
    },
    cold: {
      force: () => ['Frost spray', 'A cone of cold that chills, slows, and freezes the wet.'],
      area: () => ['Frost ring', 'A ring of cold bursts from you, chilling hard and freezing the wet.'],
      place: () => ['Freezing fog', 'A low, bitter fog sits at the cursor for about 8 seconds. It chills whoever stands in it and freezes the puddles under it. With Water in the spell, it freezes the ground to ice instead.'],
      conjure: swing('cold'),
    },
    // Ice: a missile form, fast and spiky. A freezing spray was too strong, so Ice throws shards, not a cone.
    ice: {
      // the Shard stream (rules C, 2026-11-22, merged into D 2026-11-30); D keeps its own piercing shards (Ice is matter)
      force: () => ['Shard stream', 'Hold Force to pour out a stream of jagged ice shards. Each bows out to one side and curves down onto the cursor. Every extra Ice fires them faster and in more lanes, two, four, six, then eight and ten. A shard goes through the first body it meets into one more, weaker, and a wall or shield stops it, so sweep the stream across a crowd. Each chills a little, enough of them freeze a wet target, and a frozen target shatters from a heavy hit.'],   // regular shards stop; empowered ones (the bow's full draw) pierce (the user, 2026-11-30)
      area: () => ['Ice ring', 'A ring of ice spikes bursts from you. It hurts, chills a little, and freezes whoever was already wet.'],
      place: () => ['Caltrops', 'Ice spikes cover the ground at the cursor for about 10 seconds. They hurt nobody where they land, but whoever walks through them is stabbed with every step, so the further they walk the more it hurts, and standing still is safe. The spikes chill a little.'],
      conjure: swing('ice'),
    },
    // D: Steam is one rune, Water's gas state: a spray form that scalds and hides, never soaks or shoves.
    steam: {
      force: () => ['Scalding spray', 'A cone of scalding steam that scalds whoever it hits. It hides nobody: place a cloud for that.'],
      area: () => ['Steam burst', 'A ring of scalding steam bursts from you and scalds everyone near. It hides nobody: place a cloud for that.'],
      place: () => ['Steam cloud', 'A cloud of steam at the cursor for about 8 seconds. It hurts nobody and hides whoever stands in it, so enemies that aim can only fire where they last saw you and melee walks toward that spot. Cold through it condenses it into a soaking drizzle.'],
      conjure: swing('steam'),
    },
  };
  const FORMS = ['shield', 'sigil', 'life', 'earth', 'arcane', 'ice', 'lightning', 'steam', 'water', 'fire', 'cold'];
  const FORM_NAME = { shield: 'Barrier', sigil: 'Device', earth: 'Heavy missile', arcane: 'Beam', life: 'Heal', ice: 'Shard stream', lightning: 'Arc', steam: 'Spray', water: 'Spray', fire: 'Spray', cold: 'Spray' };
  // D (the spell pass): Shift+LMB is Place, Shift+RMB the burst, weapon or guard. What stays around you is a Place on
  // yourself, so the elemental ring is Shift+RMB released on you and Shield and Sigil's ring Shift+LMB on you.
  const CASTS = [
    ['force', 'Force', 'RMB', 'from you, along your aim'],
    ['area', 'Ring', 'Shift+RMB on you', 'around you (Shield, Sigil: Shift+LMB on you)'],
    ['place', 'Place', 'Shift+LMB', 'at the cursor (or drag to draw)'],
    ['self', 'Self', 'MMB / Space', 'on you, or on the ally under the cursor'],
    ['conjure', 'Weapon', 'Shift+RMB', 'a conjured weapon, or a burst toward the cursor (held: its shape shows)'],
  ];
  // Not in the grid: world spells (held Shift+Space), see docs/ideas/world-spells.md (pure Arcane is Nullify, Cold's
  // layer is the slow).

  const names = (els) => els.map((e) => ELEMENTS[e].name);
  const list = (arr) => arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
  const count = (q, e) => q.filter((x) => x === e).length;

  // A cell's title for a plain (non-structure) form, with the water mix renaming spray cells.
  function plainTitle(form, cast, queue) {
    if (form === 'life') return CELLS.life[cast](new Set(), { lend: lendOf(queue) })[0];
    const m = SPRAY.includes(form) ? mixesOf(queue)[0] : null;
    return m ? m.titles[cast] : CELLS[form][cast](new Set())[0];
  }

  function resolve(queue, cast, opts = {}) {
    const out = { cast, drag: !!opts.drag, onAlly: !!opts.onAlly, form: null, formName: '', title: '', text: '', payload: [], mix: [], power: queue.length, id: '', sub: null };
    if (!queue.length) {
      return Object.assign(out, { title: 'Nothing', text: 'Queue some elements first.', id: 'none' });
    }
    if (cast === 'self') resolveSelf(queue, out);
    else {
      const form = dominant(queue);
      const restQ = queue.filter((e) => e !== form);
      const rest = [...new Set(restQ)];
      const p = new Set(rest);
      const o = { drag: !!opts.drag && cast === 'place' && (form === 'shield' || (form === 'sigil' && rest.length > 0)), iced: queue.includes('ice') };
      if (form === 'sigil' && rest.length) {
        o.sub = dominant(restQ);
        if (o.sub === 'life') o.subLend = lendOf(restQ);
        o.subTitle = { force: plainTitle(o.sub, 'force', restQ), place: plainTitle(o.sub, 'place', restQ) };
      }
      if (form === 'shield') { o.restQ = restQ.filter((e) => e !== 'sigil'); o.lead = o.restQ.length ? dominant(o.restQ) : null; }
      if (form === 'shield' && cast === 'conjure') { const g = restQ.filter((e) => e !== 'sigil'); o.guard = g.length ? dominant(g) : null; }
      if (form === 'life') o.lend = lendOf(restQ);
      else if (form !== 'shield' && form !== 'sigil') o.shape = leadShape(restQ, queue.includes('fire') && queue.includes('water'));
      else if (form === 'sigil' && o.sub && o.sub !== 'life') o.shape = leadShape(restQ.filter((e) => e !== o.sub), queue.includes('fire') && queue.includes('water'));
      // A ring or burst already hits everything round it, so a carried Chain or Burst would scale with the square of
      // the crowd: it has none, Ice's included (design/2026-12-10-no-chain-burst-on-rings, design/2026-12-10-ice-rings-no-spread).
      o.noShape = (cast === 'area' || cast === 'conjure') && form !== 'sigil' && (o.shape === 'lightning' || o.shape === 'arcane');
      let [title, text] = CELLS[form][cast](p, o);
      if (title === null) { Object.assign(out, { form, formName: FORM_NAME[form], title: 'Nothing', text, id: 'none' }); out.cost = null; return out; }
      if (form !== 'shield' && form !== 'sigil' && form !== 'life') title = plainTitle(form, cast, queue);
      const fm = SPRAY.includes(form) ? mixesOf(queue)[0] : null;
      if (fm && fm.texts && fm.texts[cast]) text = fm.texts[cast];
      if (LOOK_FORMS.includes(form) && rest.length && cast !== 'conjure') {
        out.look = lookOf(restQ);
        title = LOOK_SPECIAL[`${form}/${cast}/${out.look}`] || `${LOOK[out.look]} ${LOOK_NOUN[form][cast]}`;
        text += ` It has ${ELEMENTS[form].name}'s shape, made of ${out.look === 'scald' ? 'steam' : ELEMENTS[out.look].name.toLowerCase()}.`;
      }
      Object.assign(out, { form, formName: FORM_NAME[form], title, text, id: `${form}/${cast}`, sub: o.sub || null, drag: o.drag });
      out.payload = rest.map((e) => ({ el: e, n: count(queue, e), trait: PAYLOAD[e].trait, text: payloadLine(form, cast, e, o) }));
      const healing = form === 'life' || o.sub === 'life';   // a support spell: no harmful mixes
      out.mix = healing ? [] : mixesOf(queue).map((m) => ({ els: m.els, trait: m.trait, text: `Water and ${ELEMENTS[m.els[1]].name.toLowerCase()} make steam. Whatever it hits ${m.hit}.` }));
      if (o.shape && !o.noShape) out.shape = o.shape;
      const n = count(queue, form);
      if (n > 1 && form !== 'sigil') out.text += ` ${['', '', 'Two', 'Three', 'Four', 'Five'][n]} ${ELEMENTS[form].name} runes make it ${['', '', 'bigger', 'much bigger', 'huge', 'enormous'][n]}.`;
    }
    out.cost = cost(out, queue);
    return out;
  }

  // 5. What a spell costs beyond its queue. Stuff costs once, energy costs upkeep, Sigil binds.
  // Made things (stone and ice, guards, weapons, devices) hold a Binding until they go off, break or are dismissed: Bindings are
  // the count (Shield's Concentration is endurance). Held fields and wards drain Concentration per hit. Glyphs and
  // orbitals are paid once; a turret draws each shot from the runes.
  // D: the casting styles (docs/ideas/casting-styles.md). Who is still paying for it? Released (runes once, the world's
  // now), Concentration (held against pressure) or a Binding (a made thing). The resource follows what's made, not the key.
  const COST = {
    binding: ['Binding', 'Holds one of your Bindings until it goes off, breaks or is dismissed, and the Binding comes back after a short cooldown. The runes in it are spent when you cast it. Your Bindings are how many things you can keep made. A turret also draws each shot\'s elements from your runes.'],
    concentration: ['Concentration', 'Drains your Concentration while it stands, and more for every hit it holds off; a barrier also takes a lump to raise. A general ward costs about one point per point it absorbs and a barrier about half; a specific ward costs as much Concentration as the health you lose through it. The elements in it are paid once, when you cast it. When Concentration runs dry, the oldest gives way.'],
    lump: ['Concentration, at once', 'Spends a lump of Concentration when cast.'],
    sustain: ['Sustain', 'Free for its natural duration (about 2.5 s). Keep holding and every rune in it costs upkeep from its own element\'s regen.'],
    cast: ['Released', 'Paid once from your queue, when you cast it. Once it leaves your hands Arcane can\'t dispel it.'],
  };
  function cost(s, queue) {
    if (s.id === 'none') return null;
    let k = 'cast';
    const matter = queue.includes('earth') || (queue.includes('ice') && s.cast !== 'self');
    if (s.form === 'sigil') k = s.cast === 'force' && !s.sub ? 'cast' : 'binding'; // (the floating light holds none)
    else if (s.form === 'shield' && s.cast === 'conjure') k = 'binding'; // guards are Bindings, like weapons
    else if (s.form === 'shield' && s.cast === 'force') k = 'lump'; // Blink
    else if (s.form === 'shield' && s.cast === 'self') k = queue.includes('earth') ? 'binding' : 'concentration'; // stone armour is made
    else if (s.form === 'shield') k = matter ? 'binding' : 'concentration'; // rock and ice walls are made; fields are held
    else if (s.cast === 'force' && (s.form === 'arcane' || (s.form === 'life' && s.title === 'Life beam'))) k = 'sustain';
    return { kind: k, title: COST[k][0], text: COST[k][1] };
  }

  function payloadLine(form, cast, e, o) {
    // Water in an ice spell freezes into it: it still douses, but never soaks (one spell can't set up its own freeze).
    const verb = e === 'water' && o.iced ? 'is put out if burning but not soaked, since the water freezes into the ice' : PAYLOAD[e].hit;
    // a support spell: the element lends its shape or a helpful interaction, never its harm
    if (form === 'life' || (form === 'sigil' && o.sub === 'life' && e !== 'life')) {
      // every element in a heal also lends its guard's strengths to whoever it heals, for a few seconds (Life preserves)
      const keeps = LIFE_RESIST[e] ? ` Whoever it heals resists ${LIFE_RESIST[e]} for a few seconds.` : '';
      const lead = o.lend || o.subLend;
      return LIFE_LEND[e] ? `${e === lead ? LIFE_LEND[e][1] : `${ELEMENTS[lead].name} sets the shape.`}${keeps} It never harms.` : 'It never harms.';
    }
    // S2: the leading shape element bends the spell; the others only add their status
    const shape = SHAPE[e] && form !== 'shield' && e !== o.sub ? (e === o.shape && o.noShape ? ` No ${SHAPE[e][0].toLowerCase()}, since the ${cast === 'conjure' ? 'cone already reaches everything in front of you' : 'ring already reaches everything around it'}.` : e === o.shape ? ` The spell ${SHAPE[e][1]} (${SHAPE[e][0]}).` : o.shape ? ` ${ELEMENTS[o.shape].name} sets the shape, so no ${SHAPE[e][0].toLowerCase()}.` : e === 'water' ? ' No push, since with Fire the water turns to steam.' : '') : '';
    if (form === 'shield') {
      if (e === 'life') return cast === 'force' ? 'Heals where you land: the partners you blink to, and you.' : 'Heals your team as they pass through or stand against it; never the enemies held at it.';
      if (cast === 'conjure') return `Whatever it blocks or bashes ${verb}.`;
      if (cast === 'force') return `It is left where you stood, and whoever is caught there ${verb}.`;
      if (e === 'earth' || e === 'ice') return `Makes it ${e === 'earth' ? 'stone' : 'ice'}, which Arcane can\u2019t disrupt.`;
      if (e === 'arcane') return 'Resists Arcane and disruption with each rune; it doesn\u2019t bite.';
      return `While its coat lasts, each enemy pressing on it or battering it ${verb}, and each bite spends some of the coat. It resists ${ELEMENTS[e].name.toLowerCase()} more with each rune, and your team\u2019s shots and beams through it carry ${ELEMENTS[e].name.toLowerCase()} too.`;
    }
    if (form === 'sigil') {
      const lead = e === o.sub ? 'Sets the shape. ' : '';
      if (cast === 'force') return `${lead}Whatever each shot hits ${verb}.${shape}`;
      if (cast === 'area') return `${lead}Whatever an orbital strikes ${verb}.${shape}`;
      if (cast === 'place') return `${lead}When it goes off, whatever it hits ${verb}.${shape}`;
      return `${lead}Whatever it hits ${verb}.${shape}`;
    }
    // the Weapon cast's burst names only a shape it drops (o.noShape), as a ring does
    if (cast === 'conjure') return `Whatever the burst hits ${verb}.${e === o.shape && o.noShape ? shape : ''}`;
    return `Whatever it hits ${verb}.${shape}`;
  }

  function resolveSelf(queue, out) {
    const ally = out.onAlly, w = ally ? 'the ally' : 'you';
    const uniq = [...new Set(queue)];
    const mixes = mixesOf(queue);
    if (queue.includes('shield')) {
      const rest = uniq.filter((e) => e !== 'shield');
      out.id = 'shield/self'; out.form = 'shield'; out.formName = 'Ward';
      const lo = (e) => e === 'arcane' ? 'disruption' : ELEMENTS[e].name.toLowerCase();
      if (rest.includes('earth')) { // Earth is the material; the other elements coat the stone
        const coats = rest.filter((e) => e !== 'earth'), bites = coats.filter((e) => e !== 'life'); // Life strengthens the wearer and never reaches the attacker
        const life = coats.includes('life') ? ` It raises ${ally ? 'their' : 'your'} max health while it holds, by half for each Life. The new health starts empty, and any healing fills it. Each Life costs the caster Concentration as long as it holds. Going down ends it, and so does running out of Concentration, but the stone stays.` : '';
        out.title = (coats.length ? `Stone armour coated in ${list(coats.map(lo))}` : 'Stone armour') + (ally ? ' (tossed)' : '');
        out.text = bites.length
          ? `Stone armour around ${w}, coated in ${list(coats.map(lo))}. It stops every kind of hit except Arcane, and anyone who hits ${w} in melee gets the coating.${life} The other elements coat it instead of adding resistances of their own. It breaks as it takes damage, and it holds a Binding. It stands beside any other ward.`
          : `Stone armour around ${w} that stops every kind of hit except Arcane, and breaks as it takes damage.${life} It holds a Binding, and stands beside any other ward.${life ? '' : ' Add elements to coat it.'}`;
        out.payload = rest.map((e) => e === 'earth'
          ? { el: e, n: count(queue, e), trait: 'Stone', text: 'Stops every kind of hit except Arcane.' }
          : e === 'life' ? { el: e, n: count(queue, e), trait: 'Vigour', text: `Raises ${ally ? 'their' : 'your'} max health by half for each Life. It starts empty until healed.` }
          : { el: e, n: count(queue, e), trait: 'Coat', text: `Resists ${lo(e)}, and melee attackers ${WARD_COAT[e]}.` });
        return;
      }
      out.title = (rest.includes('life') ? 'Life ward' : 'Ward') + (ally ? ' (tossed)' : '');
      const res = rest.filter((e) => e !== 'life');
      // D: wards are general (Shield alone) or specific (with elements); none reflects; blows and arrows pass every ward.
      out.text = rest.length ? `A specific ward, a shimmering skin around ${w}${res.length ? ` that resists ${list(res.map(lo))}` : ''}${rest.includes('life') ? `${res.length ? ', and' : ' that'} raises ${ally ? 'their' : 'your'} max health while it holds, by half for each Life` : ''}.${rest.includes('life') ? ' The new health starts empty, and any healing fills it. Each Life costs the caster Concentration as long as it holds, and going down ends it.' : ''}${res.length ? ' Each element is its own resistance: one rune lets a quarter of the damage through, two an eighth, three a twelfth, and what is left is split evenly between health and the caster\u2019s Concentration.' : ''} If Concentration runs dry it breaks. Blows and arrows pass through.` : `A general ward, a shimmering skin around ${w} that turns away three quarters of all damage, magic, blows and arrows alike, except Arcane. Everything it holds off drains the caster\u2019s Concentration in full, so it costs the most. Nothing is turned back.`;
      out.payload = rest.map((e) => e === 'life' ? { el: e, n: count(queue, e), trait: 'Vigour', text: 'Half again the max health for each Life, empty until healed.' } : { el: e, n: count(queue, e), trait: 'Resist', text: `Resist ${lo(e)}.` });
      return;
    }
    if (queue.includes('sigil')) {
      const rest = uniq.filter((e) => e !== 'sigil');
      out.id = 'sigil/self'; out.form = 'sigil';
      if (!rest.length) {
        out.formName = 'Aura'; out.title = HASTE[0] + (ally ? ' (on ally)' : '');
        out.text = cap(who(HASTE[1], ally));
        return;
      }
      out.formName = 'Aura';
      if (rest.includes('earth')) { // Earth is the material: the other elements coat the bulldoze
        const coats = rest.filter((e) => e !== 'earth');
        out.payload = rest.map((e) => e === 'earth'
          ? { el: e, n: count(queue, e), trait: AURA.earth[0], text: `${cap(who(AURA.earth[1], ally))}.` }
          : { el: e, n: count(queue, e), trait: 'Coat', text: `${cap(who(AURA_COAT[e][1], ally))}.` });
        out.mix = mixes.map((m) => ({ els: m.els, trait: m.aura[0], text: `${cap(m.coat)}.` }));
        out.title = coats.length ? cap(coats.map((e) => AURA_COAT[e][0]).join(', ').toLowerCase() + ' bulldoze') : AURA.earth[0];
        out.text = coats.length ? `Bulldoze on ${w}, with the other elements working as their own auras.` : `Bulldoze on ${w}.`;
      } else {
        out.payload = rest.map((e) => ({ el: e, n: count(queue, e), trait: AURA[e][0], text: `${cap(who(AURA[e][1], ally))}.` }));
        out.mix = mixes.map((m) => ({ els: m.els, trait: m.aura[0], text: `${cap(who(m.aura[1], ally))}.` }));
        if (ally && rest.includes('arcane')) out.payload.find((p) => p.el === 'arcane').text += ' It ends if the two of you are more than about a screen apart.';
        out.title = rest.map((e) => AURA[e][0]).join(' + ');
        out.text = rest.length > 1 ? `Each element adds its own aura around ${w}, and each is weaker for the split.` : `${AURA[rest[0]][0]} on ${w}.`;
      }
      if (ally) out.title += ' (on ally)';
      out.text += ' Auras work on whoever is close by and don\'t strengthen spells. Several work side by side, each holding a Binding, and the same one twice is stronger. The ones that hurt reach friends too, but only those right beside you.';
      return;
    }
    out.id = 'elements/self'; out.form = null; out.formName = 'On yourself';
    // With Life it's a heal: the other elements lend their resistance (the imbue) instead of hitting (2026-11-11)
    const healing = uniq.includes('life');
    out.payload = uniq.map((e) => ({ el: e, n: count(queue, e), trait: SELF_HIT[e][0], text: healing && e !== 'life' ? (LIFE_RESIST[e] ? `Lends ${w} resistance to ${LIFE_RESIST[e]} for a few seconds.` : `Adds nothing to a heal.`) : `${cap(who(SELF_HIT[e][1], ally))}.` }));
    out.mix = mixes.map((m) => ({ els: m.els, trait: m.trait, text: who(m.self, ally) }));
    out.title = uniq.map((e) => SELF_HIT[e][0]).join(' + ') + (ally ? ' (on ally)' : '');
    out.text = healing
      ? `A heal. Life heals ${w}, and most other elements in it lend a resistance that fades after a few seconds.`
      : `Without Shield or Sigil the elements simply hit ${w}. Water douses, Fire dries you off, Arcane dispels the magic held on ${w}, and the rest are mostly mistakes. With Life in it, it\u2019s a heal instead.`;
  }

  // Liked leaves (gallery ★ / ?) and where they live in C. [name, mark, queue, cast, opts]
  const LEAVES = [
    ['Geyser', '★', ['earth', 'arcane'], 'place', {}],
    ['Trap Glyph', '★', ['sigil', 'fire', 'earth'], 'place', {}],
    ['Primed Orbitals', '★', ['sigil', 'earth', 'earth'], 'area', {}],
    ['Ward Toss', '★', ['shield', 'fire'], 'self', { onAlly: true }],
    ['Yank (ally or enemy)', '★', ['sigil', 'arcane'], 'conjure', {}],
    ['Sustained Circle', '★', ['life', 'life'], 'place', {}],
    ['Surface Surge', '★', ['lightning'], 'place', {}],
    ['Shatter Bulwark', '★', ['shield', 'earth'], 'place', { drag: true }],
    ['Bulwark Shield', '★', ['shield', 'earth'], 'conjure', {}],
    ['Healing Orbitals', '★', ['sigil', 'life', 'life'], 'area', {}],
    ['Puddle Glyph', '★', ['sigil', 'water', 'water'], 'place', {}],
    ['Frost Bridge', '★', ['ice'], 'place', {}],
    ['Alpha Strike', '★', ['sigil', 'earth', 'fire'], 'area', {}],
    ['Prism / Lens', '?', ['sigil'], 'place', {}],
    ['Attuned Blast', '★', ['sigil'], 'conjure', {}],
    ['Pinning Javelin', '?', ['earth', 'earth', 'earth'], 'force', {}],
    ['Spell Quiver', '?', ['sigil', 'arcane', 'fire'], 'area', {}],
    ['Tripwire', '?', ['sigil', 'lightning', 'arcane'], 'place', { drag: true }],
    ['Detonation Lattice', '?', ['sigil', 'fire', 'arcane'], 'place', {}],
    ['Cage', 'new', ['shield', 'earth'], 'place', { drag: true }],
    ['Fire turret', 'new', ['sigil', 'fire', 'fire'], 'force', {}],
    ['Beam emplacement', 'new', ['sigil', 'arcane', 'fire'], 'force', {}],
    ['Tidal Wave', '★', ['shield', 'water', 'water'], 'force', {}],
    ['Fault Line', '?', ['shield', 'earth'], 'force', {}],
  ];
  // The structures, in one place: what builds what, and how it is paid for. [name, queue, cast, opts, how]
  const STRUCTURES = [
    ['Drawn rock wall', ['shield', 'earth'], 'place', { drag: true }, 'Hold, drag, let go. A wall along your line; curve the drag and it bends.'],
    ['Drawn barrier', ['shield'], 'place', { drag: true }, 'The same, as energy: it costs upkeep while it stands.'],
    ['Quick arc wall', ['shield', 'earth'], 'place', {}, 'The same keys, but let go without dragging: an arc around you, facing the cursor.'],
    ['Tidal wave', ['shield', 'water', 'water'], 'force', {}, 'Shield + Force: a wave that sweeps forward and breaks. Water soaks everyone it passes; Earth often knocks them down.'],
    ['Ring of stone', ['shield', 'earth'], 'area', {}, 'A closed ring around you, no gaps.'],
    ['Flamethrower turret', ['sigil', 'fire', 'fire'], 'force', {}, 'Sigil + Force plants a turret that casts the Force spell of the other elements. Each shot draws those elements from your pool; it stalls only when you run dry.'],
    ['Stone orbitals', ['sigil', 'earth', 'fire'], 'area', {}, 'Orbs circle you and strike whatever comes close. Release flings what is left.'],
    ['Glyph', ['sigil', 'fire', 'earth'], 'place', {}, 'A trap at the cursor. It goes off when an enemy steps on it.'],
    ['Line glyph', ['sigil', 'lightning', 'arcane'], 'place', { drag: true }, 'Drag while placing: whatever crosses the line sets it off.'],
  ];
  const DROPPED = [
    ['Stored Spell', '★', 'Seal is gone, and Sigil can\'t store a spell (would Fire + Sigil store "Fire + Sigil" or just "Fire"?). Preparing a spell becomes its own mechanism, deferred.'],
    ['Sentinel wall', '+', 'It was a sealed wall. Seal is gone, and Shield + Sigil cancel.'],
    ['Ricochet Bolt', '★', 'Dropped with Steam and Ice (2026-11-03). Ice came back on 2026-11-11 as piercing shards, not bouncing ones. Earth stays the heavy missile.'],
    ['Ice Shrapnel', '★', 'Ice walls came back on 2026-11-11 as spike barriers. Bursting one into shrapnel on Release, as Shatter Bulwark does with rock, is open.'],
    ['Contingency', '?', 'Auto-triggers removed ("too many meaning collisions"). Could come back as a Magick or a staff upgrade.'],
    ['Payload Effigy', '?', 'Same: it was an auto-trigger.'],
    ['Stay of Death', '?', 'Shield + Life is now a healing curtain or ward, not a "cannot die" lantern. Could be a Magick.'],
    ['Loaded Blow', '✗', 'Cut by you. Sigil + Weapon conjures reusable weapons instead.'],
    ['Ethereal Shift', '?', 'Moved to Magicks: Shield + Arcane on yourself is now just a ward against arcane.'],
  ];

  const api = { ELEMENTS, BASE, ALL, MAX, CANCEL, COMBINE, runesOf, MIX, SHAPE, LIFE_LEND, addElement, resolve, dominant, PAYLOAD, AURA, AURA_COAT, WARD_COAT, HASTE, STYLES, SELF_HIT, WEAPON, CELLS, FORMS, FORM_NAME, CASTS, COST, LEAVES, DROPPED, STRUCTURES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SpellTreeC = api;
})(typeof window !== 'undefined' ? window : globalThis);
