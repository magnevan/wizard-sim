/* Spell tree, Proposal C ("form × payload"): a compositional resolver.
 * See docs/explorations/2026-11-03-full-tree.md and 2026-11-03-structures-review-and-elements.md.
 *
 * The rule in one line: the dominant element picks the FORM, the cast picks the
 * GEOMETRY, and every other element adds its PAYLOAD trait. So any element you add
 * changes the spell, and every spell is a cell in one grid.
 *
 *   addElement(queue, el) -> { queue, event, kind }  (Magicka's cancels; Water + Cold combine into Ice)
 *   resolve(queue, cast, { drag, onAlly }) -> spell descriptor
 * cast: 'force' | 'area' | 'place' (hold Area) | 'self' | 'conjure' (the Weapon cast, Shift+LMB)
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
    // A combined element: Water + Cold pressed into one rune. It has no key and no pool of its own.
    ice: { name: 'Ice', key: 'Q+R', color: '#cdf3ff', combined: true, of: ['water', 'cold'] },
  };
  const BASE = ['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth']; // key order: QWER / ASDFG
  const ALL = BASE.concat('ice'); // every element a queue can hold (ids in the game: ALL order + 1)
  const MAX = 5;
  // Shield and Sigil cancel each other, so a barrier and a device never share a spell.
  // Neither stacks: Sigil + Sigil cancel like Shield + Shield (a Sigil caster's depth is its device count, see Bind).
  // Fire melts Ice as it cancels Cold. Ice keeps no wet, so it sits beside Lightning and Earth.
  const CANCEL = [['fire', 'cold'], ['water', 'lightning'], ['life', 'arcane'], ['earth', 'lightning'], ['shield', 'shield'], ['sigil', 'sigil'], ['shield', 'sigil'], ['ice', 'fire']];
  // Pairs that merge into one combined rune when the second is added (in either order). Steam stays a mix.
  const COMBINE = [['water', 'cold', 'ice']];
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
  // Life leads (direction L3): a spell with Life in it is a support
  // spell, and the other elements lend it their shape, never their harm.
  // Ice is matter like Earth (shards), so the two sit together above the magic forms: Ice +
  // Arcane is a stream of bursting shards, Ice + Lightning shards that chain. Earth outranks it
  // and takes its look: an ice boulder (2026-12-02, Ice above Arcane; there is no Ice beam).
  const PRIORITY = ['shield', 'sigil', 'life', 'earth', 'ice', 'arcane', 'lightning'];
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
  // others only add their status (S2). Fire and Life are status elements.
  const PAYLOAD = {
    water: { trait: 'Soak', hit: 'is soaked and put out if burning, and freezes if it was already chilled enough', why: 'Wet targets take more from lightning, and it jumps further through them. With fire in the spell it scalds; with cold it becomes Ice.' },
    fire: { trait: 'Burn', hit: 'catches fire, and dries out or thaws', why: 'Burning spreads to grass and oil. Fire dries the wet and thaws the chilled and frozen.' },
    cold: { trait: 'Chill', hit: 'is chilled and put out if burning. The colder it gets, the slower it moves and attacks, and a wet target freezes solid', why: 'A frozen target shatters from a heavy hit.' },
    lightning: { trait: 'Shock', hit: 'is shocked and stunned for a moment. A stun breaks a cast or wind-up but doesn\'t stop anyone walking', why: 'More lightning, more jumps. Wet targets carry it further. Rock grounds it: chains don\'t jump through rock walls.' },
    arcane: { trait: 'Expose', hit: 'is exposed, so for a moment its wards and resistances count for nothing, and structures take extra damage', why: 'Raw damage. Arcane breaks barriers and wards.' },
    earth: { trait: 'Weight', hit: 'is hit harder and knocked down', why: 'Earth is really the body: it outranks every form but Shield, Sigil and Life, so with them it becomes the material.' },
    life: { trait: 'Mend', hit: 'is healed', why: 'Life heals whatever it touches, friend or foe, as in Magicka. It leads every spell it is in except Shield and Sigil ones: in those it makes healing zones and healing devices.' },
    shield: { trait: 'Barrier', hit: '', why: 'Shield always takes the form, so it is never a payload.' },
    sigil: { trait: 'Device', hit: '', why: 'Sigil always takes the form, so it is never a payload.' },
    ice: { trait: 'Spike', hit: 'takes a hard hit of ice, is chilled a little and put out if burning, and freezes if it was already wet. Ice brings no water of its own, so it can\'t freeze a dry target. A frozen target shatters from a heavy hit', why: 'Ice is a Water and a Cold, two low-damage elements, pressed into one sharp rune: two runes in one slot for real damage, quick flight and spikes. Some chill comes with it, less than Cold\'s. Fire melts it. It carries no wet, so it sits beside Lightning, and one ice spell can\'t set up its own freeze: soak them first.' },
  };
  // Steam is not an element. When water meets fire in one spell, both stay in the queue
  // and the spell gains a mixed effect on top of their two traits. (Ice is: Water + Cold combine.)
  // aura: the mix inside a Sigil + Self aura; coat: the same when Earth makes it a bulldoze.
  const MIX = [
    { id: 'scald', els: ['water', 'fire'], trait: 'Scald', hit: 'is scalded and wrapped in a mist that blocks sight', aura: ['Steam veil', 'scalding steam around {w} hides {w} from enemies'], coat: 'whoever is shoved is scalded', self: 'The steam scalds {w}, but the mist hides {w}.',
      titles: { force: 'Scalding spray', area: 'Steam burst', place: 'Steam cloud', conjure: 'Scalding burst' },
      // the mix's own Area and Place, whichever of the two leads (the plain cells describe rain, a fire patch...)
      texts: { area: 'A ring of scalding steam bursts from you.', place: 'A cloud of scalding steam sits at the cursor for about 8 seconds. It scalds whoever stands in it and hides them.' } },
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
  // Steam is vapour: with Fire in the spell, Water lends no Push, as it lends no soak.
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
    ice: ['Healing shards', 'The heal flies as a volley of bright ice shards, each healing whoever it strikes.'],
    water: ['Rescue spray', 'The heal comes out as a spray that shoves enemies back and puts out the burning. Allies are only healed.'],
    earth: ['Heal-stone', 'The heal is a lobbed stone that bursts where it lands.'],
    fire: ['Healing spray', 'The heal comes out as a cone that dries and thaws whoever it heals.'],
  };
  const LIFE_LEND_ORDER = ['earth', 'ice', 'lightning', 'cold', 'fire', 'water'];
  // What each element lends a heal's target to resist: its guard's strengths (the sim's guards.ts bless).
  const LIFE_RESIST = { earth: 'blows (and fire and cold, a little)', fire: 'fire and cold', cold: 'cold (and blows, a little)', ice: 'cold (and blows, a little)', lightning: 'lightning', water: 'fire' };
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
  const LOOK_ORDER = ['ice', 'fire', 'cold', 'water', 'lightning', 'arcane', 'life', 'earth'];
  const LOOK = { fire: 'Fire', cold: 'Frost', water: 'Water', lightning: 'Lightning', arcane: 'Arcane', life: 'Life', earth: 'Stone', ice: 'Ice', scald: 'Steam' };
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
    fire: ['Fire aura', 'flames around {w} burn enemies close by'],
    cold: ['Frost aura', 'cold around {w} slows enemies close by'],
    water: ['Mist aura', 'a mist around {w} soaks enemies close by, ready for lightning, and puts out burning allies'],
    life: ['Regeneration', 'health slowly comes back to {w}, and only to {w}'],
    earth: ['Bulldoze', 'walking into enemies shoves them aside, and small ones fall over'],
    // D's Sigil part, built 2026-12-13: Haste moves to Sigil alone on yourself; Sigil + Lightning is a Lightning aura.
    lightning: ['Lightning aura', 'about every half second an arc jumps from {w} to the nearest enemy close by, the wettest first'],
    arcane: ['Glass cannon', '{s} hits deal more damage, but anything knocks {w} down easily'],
    ice: ['Spike aura', 'ice spikes jut around {w} and stab enemies close by. They chill a little and freeze anyone already wet, though not anyone wet from {s} own Mist aura'],
  };
  // With Earth, an aura element coats the bulldoze instead: [adjective, what the shove does]
  const AURA_COAT = {
    fire: ['Burning', 'whoever is shoved catches fire'], cold: ['Freezing', 'whoever is shoved is chilled and slowed'],
    water: ['Soaking', 'whoever is shoved is soaked'], arcane: ['Arcane', 'each shove bursts in a small explosion'],
    life: ['Mending', 'each shove heals {w} a little, and never the enemy'],
    ice: ['Spiked', 'whoever is shoved is stabbed by ice'],
  };
  // With Earth, a ward element coats the stone armour: melee attackers get it.
  const WARD_COAT = { fire: 'catch fire', cold: 'are chilled', water: 'are soaked', arcane: 'take a burst', life: 'are healed', ice: 'are stabbed by ice spikes' };
  const HASTE = ['Haste', 'Faster movement and casting for {w} while it lasts. It binds a Sigil rune.'];
  const SELF_HIT = { // no Shield or Sigil: Magicka's self casts
    water: ['Douse', 'puts out flames and leaves {w} wet'],
    life: ['Heal', 'heals {w} at once'],
    cold: ['Chill', 'chills {w} and puts out flames'],
    lightning: ['Shock', 'shocks {w}, worse when wet'],
    // raw magic run through yourself refills your runes
    arcane: ['Attune', 'hurts, then for a moment {s} runes come back twice as fast and every hit on {w} lands harder'],
    earth: ['Bruise', 'hits {w} like a thrown rock, without knocking {w} down'],
    fire: ['Burn', 'sets {w} alight and dries {w} off'],
    ice: ['Impale', 'stabs {w} with ice and puts out flames, and freezes {w} solid if wet'],
  };
  const who = (s, ally) => s.replace(/\{W\}/g, ally ? 'The ally' : 'You').replace(/\{w\}/g, ally ? 'the ally' : 'you').replace(/\{s\}/g, ally ? 'their' : 'your');
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  // 4. The grid: form × geometry. CELLS[form][cast](p, o) -> [title, what it does]
  // p = the set of other elements, o = { drag, sub } (sub = Sigil's leading other element).
  // What Sigil conjures, picked by its leading other element: the game's weapons (its hands.ts), used
  // with nothing queued: RMB Strike (hold for the Heavy), Shift+RMB the Special. The other elements ride on every blow.
  const WEAPON = {
    earth: ['Stone maul', 'A slow, heavy hammer that knocks down whatever it hits. Its Heavy splits the ground down one lane and knocks down everyone in it; its Special sweeps all around you.'],
    arcane: ['Arcane wand', 'A wand that shoots light arcane bolts. Hold to charge a bolt that pierces. Hold its Special, Siphon, to stand rooted while your runes come back fast.'],
    life: ['Healing hands', 'Your hands glow, and a Strike heals whoever is in front of you. Hold it for the Healing link, which heals the ally under the cursor for as long as you hold. Hold the Special, Mend, to heal the allies around you while you walk slowly.'],
    lightning: ['Lightning whip', 'A long whip that shocks. Its Heavy lashes one target and chains on to up to 3 more; its Special sweeps all around you.'],
    water: ['Tide trident', 'A trident whose long, narrow thrust shoves hard. Its Heavy sends a wave rolling along the floor that shoves and soaks; its Special sweeps all around you.'],
    fire: ['Flame sword', 'A sword that sets what it cuts alight. Its Heavy sends a crescent of flame rolling forward; its Special sweeps all around you.'],
    cold: ['Frost spear', 'A long spear whose thrust chills. Its Heavy is a dash that impales, and frozen targets in the way shatter; its Special throws the spear as a javelin that pins and chills.'],
  };
  // Ice conjures a bow: the second ranged weapon after the Arcane wand. Ice's guard is Cold's Rime kite.
  WEAPON.ice = ['Ice bow', 'A bow that looses quick icicles, the quickest shot of any weapon. Hold to draw a lance, one big icicle that pierces everyone in its line and grows the longer you draw. Its Special fires a splinter shot at the cursor that bursts into flying shards.'];
  // What Shield conjures, picked by its leading other element as a spell's form is (Life, Earth,
  // Ice, Arcane, Lightning, then the most of Water, Fire and Cold): the game's eight guards (its guards.ts),
  // used with nothing queued: hold Space to block, tap it as a hit lands to parry, Shift+LMB to Retreat.
  const GUARD = {
    none: ['Mirror buckler', 'A light shield. Hold Space to block a narrow arc that shots glance off, or tap it as a shot lands to send the shot back. Its Retreat is a quick backstep, and you walk at full speed while blocking.'],
    earth: ['Bulwark', 'A tower shield that blocks a wide arc, melee included, and a parry bashes the attacker down. Its Retreat is a shove step. While you carry it nothing knocks you back, but you walk slower.'],
    fire: ['Ember targe', 'A burning shield. Melee attackers who hit your block catch fire, and a parry sends out a burst of flame. Its Retreat is a step back that leaves a line of fire. While you carry it you can\'t be chilled, frozen or set alight.'],
    cold: ['Rime kite', 'A shield of ice. Blocking chills melee attackers, and a parry freezes them. Its Retreat is a slide back on ice, and while you carry it you never slip on ice.'],
    lightning: ['Spark ring', 'A ring of sparks, the weakest block of any guard, but a parry discharges into the enemies near you. Its Retreat is a blink that leaves a spark behind, and chain lightning skips you while you carry it.'],
    water: ['Tide shield', 'A shield of water. Blocking shoves and soaks attackers, and a parry sends out a shoving wave. Its Retreat is a surge back behind a wave, and you can\'t burn while you carry it.'],
    arcane: ['Prism', 'A prism that stores what it blocks as charge, and the only guard that stops beams and sprays. Lower it while charged to fire the Lance, or parry to send a shot back. Its Retreat phases you back through bodies, and while you carry it, allies\' beams and sprays don\'t hurt you.'],
    life: ['Leaf aegis', 'A living shield. Blocking heals the allies around you, and a parry is a burst heal. Its Retreat is a step back that leaves a healing bloom, and you heal slowly while you carry it.'],
  };
  GUARD.ice = GUARD.cold;
  const SWING = { earth: 'Stone burst', arcane: 'Arcane burst', life: 'Healing burst', lightning: 'Shock burst', water: 'Water burst', fire: 'Fire burst', cold: 'Frost burst', ice: 'Ice burst' };
  // the imbued burst: the staff imbued with the queue and released, as in Magicka
  // Earth's is a line through the ground, and Lightning's forks; the others are a cone
  const SWING_TEXT = {
    earth: 'A tremor runs through the ground in a straight line toward the cursor and hits whoever stands on it with every queued element at full power. The line reaches about 4.5 units, almost one more per extra rune, and up to twice as far the further out you aim. Aim at yourself for the Earthquake.',
    lightning: 'Bolts fork from your staff to the three nearest targets in front of you, plus one per extra Lightning. Each lands at once and jumps on to one more. It reaches about 4 units, a little more per extra rune, and further but narrower the further out you aim. Aim at yourself for the Discharge.',
  };
  const swing = (f) => () => [SWING[f], (SWING_TEXT[f] ?? 'Your staff blasts every queued element in a cone toward the cursor, at full power. The cone reaches about 2.5 units, plus about 0.6 per extra rune, and up to twice as far, but narrower, the further out you aim. Aim at yourself for the ring.') + ' Add Sigil to conjure a weapon instead, or Shield for a guard.'];
  const glyphName = (o) => o.sub ? ELEMENTS[o.sub].name + ' ' : '';

  const CELLS = {
    shield: {
      // Force: a wave that sweeps forward. Area: a closed ring. Place: an arc around you, or a wall you draw.
      // Force: Blink. With elements it leaves their Area spell where you stood.
      force: (p, o) => {
        const how = 'You blink to the cursor instantly. Each blink spends a Shield rune, so your Shield pool sets how many you can chain, and it is the same pool that keeps your walls and wards up.';
        if (!p.size) return ['Blink', how];
        const ring = plainTitle(o.lead, 'area', o.restQ);
        const steam = o.restQ.includes('water') && o.restQ.includes('fire');
        return [`${steam ? 'Steam' : ELEMENTS[o.lead].name} blink`, `${how} The other elements go off where you stood as ${/^[aeiou]/i.test(ring) ? 'an' : 'a'} ${ring.toLowerCase()}, a little weaker than a cast one.${o.lead === 'life' ? ' It heals everyone there, enemies too.' : ''}`];
      },
      area: (p) => p.has('earth') ? ['Ring of stone', 'A rock wall rises in a closed ring around you, with no gaps.'] : p.has('ice') ? ['Ring of ice', 'A closed ring of ice spikes rises around you. It blocks bodies and shots and stabs whoever presses against it. It is weaker than stone, and fire melts it.'] : p.size ? ['Ring of coated fields', 'A closed force field rises around you, coated in its elements. It keeps enemies out, and its elements bite whoever presses on it or hits it. Your team walks and shoots through, and their shots pick up its elements. Hits of an element it carries drain your Shield pool less. Life in it heals your team as they pass or stand against it.'] : ['Ring of barriers', 'A closed force field rises around you. It keeps out enemies, their shots and their beams, and turns the shots back, while your team walks and shoots through. Every blow on it drains your Shield pool, and as the pool runs dry it breaks piece by piece.'],
      place: (p, o) => {
        const what = p.has('earth') ? ['rock wall', 'It blocks bodies and shots.', 'Stone arc']
          : p.has('ice') ? ['ice wall', 'It blocks bodies and shots like stone but is weaker, stands about 15 seconds and melts fast in fire. Its spikes stab whoever presses against it.', 'Ice arc']
          : p.size ? ['coated field', 'A force field coated in its elements. It stops enemies, and its elements bite whoever presses on it or hits it. Your team walks and shoots through, and their shots and beams pick up its elements on the way (a Fire field sets your partner\u2019s rock alight). Hits of an element it carries drain your Shield pool less. Life in it heals your team as they pass or stand against it.', 'Coated arc'] : ['barrier', 'A force field that stops enemies, their shots and their beams, and lets your team walk and shoot through. Enemy shots that hit it turn back. Every blow on it drains your Shield pool.', 'Barrier arc'];
        if (o.drag) return [`Drawn ${what[0]}`, `The ${what[0]} rises along the line you drag. Curve the drag to bend the wall${p.has('earth') ? ' (curl it round an enemy for a cage)' : ''}. ${what[1]}`];
        return [what[2], `An arc of ${what[0]} rises around you, facing the cursor. ${what[1]} Drag before you let go to draw the wall yourself.`];
      },
      conjure: (p, o) => {
        const [t, x] = GUARD[o.guard || 'none'];
        const more = [...p].some((e) => e !== o.guard && e !== 'sigil') ? ' The other elements coat it and add their resistances.' : '';
        return [t, `${x}${more} Lasts until it breaks or you conjure another.`];
      },
    },
    sigil: {
      // Sigil makes things in the world: Force plants a turret, Area raises orbitals, Place writes a glyph.
      // Alone, it shapes your own magic (Shield alone turns theirs around): a lens, rune motes, a snare, a wand.
      force: (p, o) => {
        // D's Sigil part (the spell pass, built 2026-12-13): the Lens moves here and the stored spell is cut.
        if (!o.sub) return ['Lens', 'A floating lens at the cursor. Any spell cast through it, yours or an ally\'s, comes out bigger and stronger. It binds a Sigil rune until it breaks or you plant another.'];
        const shot = o.subTitle.force, target = o.sub === 'life' ? 'the nearest hurt ally' : 'the nearest enemy';
        return [`${shot} turret`, `Plants a turret at the cursor when you let go of Force. It casts the ${shot.toLowerCase()} at ${target} by itself, with all its elements. Each shot draws its elements from your runes, so it stalls only when you run dry and starts again as they come back. Release fires one big shot that costs a full queue.`];
      },
      area: (p, o) => {
        if (!o.sub) return ['Rune motes', 'Three motes circle you. Each spell you cast spends one mote, which gives back part of one of that spell\'s runes. They give back more than they cost, but slowly, and they bind a Sigil rune while they last.'];
        const name = o.sub === 'earth' ? 'Stone orbitals' : o.sub === 'life' ? (o.subLend ? `Healing orbitals (${LIFE_LEND[o.subLend][0].toLowerCase()})` : 'Healing orbitals') : `${ELEMENTS[o.sub].name} orbitals`;
        const hit = o.sub === 'life' ? 'heals the first hurt ally that comes close' : 'strikes the first enemy that comes close';
        return [name, `Orbs circle you, one for each element rune in the cast. Each ${hit} and is spent, and together they hit harder than the spell cast once. The ring binds one Sigil rune. Cast orbitals again to top it up to 4 orbs, paying only for their elements. Release flings the rest at the cursor.`];
      },
      place: (p, o) => {
        // D's Sigil part (proposed in the spell pass, the user leaning yes; built 2026-12-13): Sigil alone placed away is a snare glyph.
        if (!o.sub) return ['Snare glyph', 'A plain glyph at the cursor. Whoever steps on it is held in place for a moment. It binds a Sigil rune, and has charges and a re-arm delay like other glyphs.'];
        const as = ` as ${/^[aeiou]/i.test(o.subTitle.place) ? 'an' : 'a'} ${o.subTitle.place.toLowerCase()}`;
        const by = o.sub === 'life' ? 'an ally' : 'an enemy';
        // D's Sigil part: glyphs get charges by payload runes, with a re-arm delay.
        const charges = ' It binds a Sigil rune and has one charge per element rune in it, re-arming after a moment between charges.';
        if (o.drag) return [cap(`${glyphName(o)}line glyph`), `A glyph written along the line you drag. When ${by} crosses it, the whole line goes off${as}.${charges} Release sets it off at once.`];
        return [cap(`${glyphName(o)}glyph`), `A glyph on the ground at the cursor. It arms after a moment and goes off${as} when ${by} steps on it.${charges} Release sets it off at once. Drag before you let go to write a line glyph.`];
      },
      conjure: (p, o) => {
        if (!o.sub) return ['Sculpting wand', 'A wand that keeps your magic off the wrong targets. While you hold it, your harmful spells spare allies and your heals spare enemies. It takes the place of a weapon and lasts until it breaks or you conjure another.'];
        const [t, x] = WEAPON[o.sub];
        return [t, `${x} Lasts until it breaks or you conjure another.`];
      },
    },
    earth: {
      force: () => ['Rock', 'Hold to charge, let go to throw. A rock stops at the first body it hits; a full charge hits hardest and carries that body back.'],
      area: () => ['Earthquake', 'A shockwave ring that knocks everything around you down.'],
      place: () => ['Geyser', 'The ground at the cursor rumbles, then erupts.'],
      conjure: swing('earth'),
    },
    arcane: {
      force: () => ['Arcane beam', 'A beam that lasts as long as you hold.'],
      area: () => ['Arcane nova', 'A ring of force bursts out around you.'],
      place: () => ['Arcane blast', 'An explosion at the cursor, after a short delay.'],
      conjure: swing('arcane'),
    },
    life: {
      // o.lend: the element lending its shape (LIFE_LEND). Life heals whoever it touches;
      // the sculpting wand makes your heals spare enemies.
      force: (p, o = {}) => {
        const L = o.lend;
        if (L === 'lightning') return ['Chain heal', 'A heal that leaps from you to the nearest hurt ally, then on from ally to ally.'];
        if (L === 'ice') return ['Healing shards', 'A volley of bright ice shards along your aim. Each curves toward the hurt ally nearest its path and heals whoever it strikes, so one volley can reach a scattered team.'];
        if (L === 'cold') return ['Cooling spray', 'A cone of cool mist that heals everyone in it and puts out the burning.'];
        if (L === 'water') return ['Rescue spray', 'A cone of healing water. It heals, shoves back the enemies it touches, and puts out the burning.'];
        if (L === 'earth') return ['Heal-stone', 'Hold to charge, let go to lob a stone that bursts where it lands and heals everyone around it. It flies over walls to your front line.'];
        if (L === 'fire') return ['Healing spray', 'A cone of warm light that heals everyone in it, and dries and thaws them.'];
        return ['Life beam', 'A beam that heals whatever it touches, for as long as you hold.'];
      },
      area: () => ['Healing ring', 'Heals everyone around you, enemies included (hold the sculpting wand to spare them).'],
      place: () => ['Healing spring', 'A patch at the cursor that heals whoever stands in it for a while. Hold longer to make it last longer. Placed with the sculpting wand in hand, it spares enemies.'],
      // A one-off with some reach (the conjured Healing hands are the long-lasting, short-reach one).
      // Earth lends its line: a healing tremor
      conjure: (p, o = {}) => o.lend === 'earth' ? ['Healing tremor', 'Healing runs through the ground in a line in front of you, about 4.5 units long and longer per extra rune. It heals whoever stands on it, enemies too (the sculpting wand spares them).'] : ['Healing palm', 'A pulse of healing from your open hand reaches the ally a few steps in front of you. Add Sigil instead to conjure Healing hands, which keep on healing.'],
    },
    lightning: {
      force: () => ['Lightning arc', 'An arc of lightning that jumps between nearby targets.'],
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
      force: () => ['Flamethrower', 'A cone of fire.'],
      area: () => ['Fire ring', 'A ring of flame bursts from you.'],
      place: () => ['Fire patch', 'Sets the ground at the cursor burning for about 12 seconds.'],
      conjure: swing('fire'),
    },
    cold: {
      force: () => ['Frost spray', 'A cone of cold.'],
      area: () => ['Frost ring', 'A ring of cold around you.'],
      place: () => ['Freezing fog', 'A low, bitter fog sits at the cursor for about 8 seconds. It chills whoever stands in it and freezes the puddles under it. With Water in the spell, it freezes the ground to ice instead.'],
      conjure: swing('cold'),
    },
    // Ice: a missile form, fast and spiky. Ice throws shards, not a cone (a freezing spray is too strong): a channelled stream of them (issue #9).
    ice: {
      force: () => ['Shard stream', 'Hold Force to pour out a stream of jagged ice shards. Each bows out to one side and curves down onto the cursor, faster than any other missile. Every extra Ice fires them faster and in more lanes: two, four, six, then eight and ten. A shard stops at the first body, wall or shield it meets, so sweep the stream across a crowd. Each chills a little; enough of them freeze a wet target, and a frozen target shatters from a heavy hit.'],
      area: () => ['Ice ring', 'A ring of ice spikes bursts from you. It hurts, chills a little, and freezes whoever was already wet.'],
      place: () => ['Caltrops', 'Ice spikes cover the ground at the cursor for about 10 seconds. They hurt nobody where they land, but whoever walks through them is stabbed with every step, so the further they walk the more it hurts, and standing still is safe. The spikes chill a little.'],
      conjure: swing('ice'),
    },
  };
  const FORMS = ['shield', 'sigil', 'life', 'earth', 'arcane', 'ice', 'lightning', 'water', 'fire', 'cold'];
  const FORM_NAME = { shield: 'Barrier', sigil: 'Device', earth: 'Heavy missile', arcane: 'Beam', life: 'Heal', ice: 'Shard stream', lightning: 'Arc', water: 'Spray', fire: 'Spray', cold: 'Spray' };
  const CASTS = [
    ['force', 'Force', 'RMB', 'from you, along your aim'],
    // The ring is part of the burst, with no button of its own. It's the Weapon cast released with the cursor on
    // you; for Shield and Sigil (whose Weapon cast conjures) a Place released on you.
    ['area', 'Ring', 'Shift+LMB on you', 'around you (Shield, Sigil: Shift+RMB on you)'],
    ['place', 'Place', 'Shift+RMB', 'at the cursor (or drag to draw)'],
    ['self', 'Self', 'MMB / Space', 'on you, or on the ally under the cursor'],
    ['conjure', 'Weapon', 'Shift+LMB', 'a conjured weapon, or a burst toward the cursor (held: its shape shows)'],
  ];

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
      if (form !== 'shield' && form !== 'sigil' && form !== 'life') title = plainTitle(form, cast, queue);
      const fm = SPRAY.includes(form) ? mixesOf(queue)[0] : null;
      if (fm && fm.texts && fm.texts[cast]) text = fm.texts[cast];
      if (LOOK_FORMS.includes(form) && rest.length && cast !== 'conjure') {
        out.look = lookOf(restQ);
        title = LOOK_SPECIAL[`${form}/${cast}/${out.look}`] || `${LOOK[out.look]} ${LOOK_NOUN[form][cast]}`;
        text += ` It has ${ELEMENTS[form].name}'s shape, made of ${out.look === 'scald' ? 'steam' : ELEMENTS[out.look].name.toLowerCase()}.`;
        // the sim's splash (effects.ts splash): not the Ice volley, whose three shards spread the hit already
        if (form === 'earth' && cast === 'force' && !queue.includes('ice')) text += ' Where it lands it bursts in three rings, all wider for a full charge: the full blow at the centre (wider with more Earth), then part of the damage and the element, then the element alone in a wide outer ring that grows with each carried rune.';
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
  // Stuff (earth walls, Shield's conjured shields) is paid when cast and lasts until it
  // breaks, capped by how much you can keep standing. Energy (pure or elemental Shield
  // structures) costs regen debt while it works. Every Sigil spell binds one Sigil rune
  // until it goes off, breaks or runs out: the Sigil pool is the device count (Shield is
  // endurance, Sigil is count). Glyphs and orbitals are paid once; a turret draws each shot from the pool.
  const COST = {
    stuff: ['Stuff', 'Paid once from your queue. It lasts until it breaks or times out (rock, ice), and you can only keep so much standing.'],
    // Model A, with a low idle drain
    energy: ['Energy', 'Drains your Shield pool while it stands, a trickle when idle and more for every hit it takes. The elements in it are paid once, at cast. All your shields fade as the pool runs down, and when it reaches its reserve your oldest shield breaks first. A ward drains twice as fast as an idle wall, plus what it holds off, and each wizard wears one ward at a time.'],
    bind: ['Bind', 'Binds one Sigil rune until it goes off, breaks or is dismissed. Your Sigil pool is how many devices you can keep. One-shot devices (glyphs, orbitals) are paid once at cast. A turret draws each shot\'s elements from your pool, so it only stalls when you run dry.'],
    sustain: ['Sustain', 'Free for about 2.5 seconds. Keep holding and it costs upkeep from each element\'s regen.'],
    cast: ['One-off', 'Paid once from your queue, when cast.'],
  };
  function cost(s, queue) {
    if (s.id === 'none') return null;
    let k = 'cast';
    if (s.form === 'sigil') k = 'bind';
    else if (s.form === 'shield' && s.cast === 'conjure') k = 'stuff';
    else if (s.form === 'shield' && ['area', 'place', 'self'].includes(s.cast)) k = queue.includes('earth') || (queue.includes('ice') && s.cast !== 'self') ? 'stuff' : 'energy'; // rock and ice walls are stuff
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
      if (cast === 'force') return `Whoever is caught where you stood ${verb}.`;
      return `Each enemy pressing on it or hitting it ${verb}. Each rune makes it resist ${ELEMENTS[e].name.toLowerCase()} more, and your team\u2019s shots and beams through it carry ${ELEMENTS[e].name.toLowerCase()} too.`;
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
      const lo = (e) => ELEMENTS[e].name.toLowerCase();
      if (rest.includes('earth')) { // Earth is the material; the other elements coat the stone
        const coats = rest.filter((e) => e !== 'earth');
        out.title = (coats.length ? `Stone armour coated in ${list(coats.map(lo))}` : 'Stone armour') + (ally ? ' (tossed)' : '');
        out.text = coats.length
          ? `Stone armour forms around ${w}, coated in ${list(coats.map(lo))}. It resists physical hits and ${list(coats.map(lo))}, and anyone who hits ${w} in melee gets the coating.`
          : `Stone armour forms around ${w} and resists physical hits. Add elements to coat it.`;
        out.payload = rest.map((e) => e === 'earth'
          ? { el: e, n: count(queue, e), trait: 'Stone', text: 'Resists physical hits.' }
          : e === 'life' ? { el: e, n: count(queue, e), trait: 'Mend', text: `The armour heals ${w} slowly while it holds, and never the attackers.` }
          : { el: e, n: count(queue, e), trait: 'Coat', text: `Resists ${lo(e)}, and melee attackers ${WARD_COAT[e]}.` });
        return;
      }
      out.title = (rest.includes('life') ? 'Mending ward' : 'Ward') + (ally ? ' (tossed)' : '');
      const res = rest.filter((e) => e !== 'life');
      out.text = rest.length ? `A shimmering skin around ${w}${res.length ? ` that resists ${list(res.map(lo))}` : ''}${rest.includes('life') ? `${res.length ? ', and' : ' that'} heals ${w} slowly while it holds` : ''}. More runes of an element resist more of it: 40 % for one, 57 % for two, 67 % for three. It lasts until the caster\u2019s Shield pool runs dry, and everything it holds off drains the pool.` : `A shimmering skin around ${w} that turns back the next few shots.`;
      out.payload = rest.map((e) => e === 'life' ? { el: e, n: count(queue, e), trait: 'Mend', text: `Heals ${w} slowly while it holds.` } : { el: e, n: count(queue, e), trait: 'Resist', text: `Resists ${lo(e)}.` });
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
        out.text = coats.length ? `Bulldoze on ${w}, with the other elements riding on each shove.` : `Bulldoze on ${w}.`;
      } else {
        out.payload = rest.map((e) => ({ el: e, n: count(queue, e), trait: AURA[e][0], text: `${cap(who(AURA[e][1], ally))}.` }));
        out.mix = mixes.map((m) => ({ els: m.els, trait: m.aura[0], text: `${cap(who(m.aura[1], ally))}.` }));
        out.title = rest.map((e) => AURA[e][0]).join(' + ');
        out.text = rest.length > 1 ? `Each element adds its own aura around ${w}, and each is weaker for the split.` : `${AURA[rest[0]][0]} on ${w}.`;
      }
      if (ally) out.title += ' (on ally)';
      out.text += ' Auras work on whoever is close by; they don\'t strengthen spells.';
      return;
    }
    out.id = 'elements/self'; out.form = null; out.formName = 'On yourself';
    // With Life it's a heal: the other elements lend their resistance (the imbue) instead of hitting
    const healing = uniq.includes('life');
    out.payload = uniq.map((e) => ({ el: e, n: count(queue, e), trait: SELF_HIT[e][0], text: healing && e !== 'life' ? `Lends resistance to ${ELEMENTS[e].name.toLowerCase()} for a while.` : `${cap(who(SELF_HIT[e][1], ally))}.` }));
    out.mix = mixes.map((m) => ({ els: m.els, trait: m.trait, text: who(m.self, ally) }));
    out.title = uniq.map((e) => SELF_HIT[e][0]).join(' + ') + (ally ? ' (on ally)' : '');
    const s = ally ? 'their' : 'your';
    out.text = healing
      ? `Life heals ${w}, and each other element in the heal lends resistance to itself for a while.`
      : `The elements hit ${w} directly. Water puts out flames, Fire dries ${w} off and Arcane makes ${s} runes come back faster; the rest mostly just hurt. Add Life to make it a heal.`;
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
    ['Tidal wave', ['shield', 'water', 'water'], 'force', {}, 'Shield + Force: a wave that sweeps forward and breaks. Water soaks everyone it passes; Earth knocks them down.'],
    ['Ring of stone', ['shield', 'earth'], 'area', {}, 'A closed ring around you, no gaps.'],
    ['Flamethrower turret', ['sigil', 'fire', 'fire'], 'force', {}, 'Sigil + Force plants a turret that casts the Force spell of the other elements. Each shot draws those elements from your pool; it stalls only when you run dry.'],
    ['Lens', ['sigil'], 'force', {}, 'Sigil alone: a floating lens at the cursor. Anything cast through it, by you or an ally, comes out amplified.'],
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

  const api = { ELEMENTS, BASE, ALL, MAX, CANCEL, COMBINE, runesOf, MIX, SHAPE, LIFE_LEND, addElement, resolve, dominant, PAYLOAD, AURA, AURA_COAT, WARD_COAT, HASTE, SELF_HIT, WEAPON, CELLS, FORMS, FORM_NAME, CASTS, COST, LEAVES, DROPPED, STRUCTURES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SpellTreeC = api;
})(typeof window !== 'undefined' ? window : globalThis);
