/**
 * How each stop of a road is laid on its ground: the markers the game's trip-stops.ts names, and what lies there, so that a player can
 * see why they are there. A stop on the road or beside it is laid by `beside(s, d, o)`: d u further along the road than its middle (you
 * come from the low side), o u up the screen from the road. One on the track is laid round its middle.
 */
import { SHORE, SQUARE, downAt, layLake } from './lake-ground.mjs';
import { dist } from './route.mjs';
import { cheapest, smooth } from './ways.mjs';
import { MINE } from './mine.mjs';
import { layVillage } from './village.mjs';
import { furrowLay } from './furrow-land.mjs';
import { oathLay } from './oath-land.mjs';
import { bellLay, bellStore } from './bell-land.mjs';

const TURN = 2 * Math.PI;

/** Lays every stop of a road. Returns what to say of it on the console. */
export function lay({ builders, halfOf, glades, sells, dice, spots, spot, hubs, roadOf, dir, roadNear, trackNear = () => Infinity, put, mark, ring, beside, facing, clear, even, at, objects, trodden, floor, wide = null }) {
  let fences = 0, fires = 0;
  const fence = (id, pts, name, h = 1.7, style = 'stakes') => { if (pts.length > 1) objects.push({ id: `${id}-${fences++}`, kind: 'fence', name, style, h, pts: pts.map((p) => at(...p)) }); };
  /** What is left of a farmer's dry stone wall, through points of the road's own measure. */
  const wall = (s, ...pts) => fence('field-wall', pts.map(([d, o]) => beside(s, d, o)), 'a field wall nobody mends', 0.9, 'field');
  /** A fire on the ground (view3d/campfire.ts lays the rest and lights it). */
  const fire = (s, d, o) => { put('dress.mossy-log', ...beside(s, d, o), 1.4, { turn: 'E', scale: 0.42, live: true, keep: -9, name: 'a fire' }); mark(`fire-${fires++}`, ...beside(s, d, o), 0); bare(s, 4.5, [d - 0.6, o], [d + 0.6, o]); };
  /** Markers `<name>-0` and on, d along and o off the road at stop s. */
  const marks = (s, name, list, r = 0.8) => list.forEach(([d, o], n) => mark(`${name}-${n}`, ...beside(s, d, o), r));
  /** The same round the middle of a stop, as [turns, u]. Turn 0 is east, 0.25 down the screen. */
  const round = (s, name, list, r = 0.8) => list.forEach(([a, d], n) => mark(`${name}-${n}`, ...ring(s, a * 2 * Math.PI, d), r));
  /** What lies there that those at work go at: each of them turns to the nearest (trip.ts). Laid as `marks` does. */
  const work = (s, name, list) => marks(s, `${name}-at`, list, 0);
  /** Things beside the road, each [piece, d, o, room, more]. They may stand on it: whoever laid them wants it so. */
  const things = (s, list) => list.forEach(([piece, d, o, r = 1.1, more]) => put(`dress.${piece}`, ...beside(s, d, o), r, { keep: -9, ...(piece === 'leaning-stakes' ? { turn: outward(s, d) } : {}), ...more }));
  /** The turn that points a thing's +x along the road, away from the stop's middle. */
  const outward = (s, d) => { const [ux, uy] = dir(Math.max(0, Math.min(roadOf(s).length - 1, s.i + Math.round(d / 2))), roadOf(s)), k = d < 0 ? -1 : 1; return (Math.atan2(uy * k, ux * k) * 180 / Math.PI + 360) % 360; };
  /** Stands a piece at [x, y], or at the nearest place round it with room, no further than `far` u off. */
  const nearby = (piece, [x, y], r, more, far = 9, kind = 'dress') => { for (let q = 0; q <= far; q += 1.5) for (let a = 0; a < (q ? 10 : 1); a++) if (put(`${kind}.${piece}`, x + Math.cos(a * 0.63) * q, y + Math.sin(a * 0.63) * q, r, { keep: 2.6, turn: 'S', level: r > 3 ? r + 1 : r, ...more })) return true; return false; };
  /** Where a stop's war drum stands: free ground with room to beat it, the first of these places or near one. */
  const drum = (s, ...spots) => { for (let q = 0; q <= 6; q += 1.5) for (const [x, y] of spots) for (let a = 0; a < (q ? 10 : 1); a++) { const p = [x + Math.cos(a * 0.63) * q, y + Math.sin(a * 0.63) * q]; if (clear(...p, 2.2) && even(...p, 2) && roadNear(...p) > 4) return void mark(`${s.id}-drum`, ...p, 2.2); } throw new Error(`no place for a drum at the ${s.id}`); };
  /** The bearing the road runs along at stop s, in degrees: 0 along x. */
  const along = (s) => (Math.atan2(s.uy, s.ux) * 180 / Math.PI + 360) % 360;
  /** Things in a line along the road, going towards its low end: each [piece, the turn from its tail to its front, d, o, room]. */
  const convoy = (s, list) => list.forEach(([piece, q, d, o, r]) => { const [a, b] = [beside(s, d - 4, o), beside(s, d + 4, o)]; put(`dress.${piece}`, ...beside(s, d, o), r, { keep: -9, turn: ((Math.atan2(a[1] - b[1], a[0] - b[0]) * 180) / Math.PI + 270 + q) % 360 }); });
  /** Bare earth between points of the road's own measure. */
  const bare = (s, w, ...pts) => trodden(pts.map(([d, o]) => beside(s, d, o)), w);
  /** The low kerb of an old ring, one slab in each gap between its stones (at the angles `of`, R u from [x, y]), a gap here and there bare and none on a road or a way in. Low enough to walk over. */
  const kerb = (of, R, slabs, lay) => of.forEach((a, n) => {
    const b = of[(n + 1) % of.length], gap = (((b - a) % TURN) + TURN) % TURN, mid = a + gap / 2;
    if (n % 5 !== 3) lay(`dress.kerb-${slabs[n % slabs.length]}`, Math.cos(mid) * R * Math.cos(gap / 2), Math.sin(mid) * R * Math.cos(gap / 2), 0.9, { turn: Math.round((mid * 360) / TURN + 90 + (n % 3 - 1) * 5 + (n % 2) * 180 + 720) % 360 });
  });
  const say = [];
  /** A wooden hut north of the road, its door to it, at the first of these places with room for one. */
  const hut = (s, name, ...spots) => spots.some(([d, o]) => put('house.hut', ...beside(s, d, o), 5.6, { turn: 'S', look: 'old-wood', name }));
  /** Houses along the road through a place, their fronts to it in the look `extra` names: closest together at its middle, with the square left open. Those south of the road
   * stand further off: a roof hides as much ground behind it as it is high. */
  const stood = []; // every house of these: which it is, where, and the way its door looks
  function houses(s, most, kinds, square, extra) {
    const road = roadOf(s);
    let got = 0;
    for (let q = 0; q < 800 && got < most; q++) {
      const side = q % 2 ? 1 : -1, d = (q % 4 < 2 ? 1 : -1) * (square * 0.75 + ((q % 400) >> 2) * 1.5), i = s.i + Math.round(d / 2);
      if (!road[i]) continue;
      const [ux, uy] = dir(i, road), building = kinds[(got + Math.floor((q % 400) / 40)) % kinds.length], r = halfOf(building)[1] + 0.6, o = (Math.hypot(d) < square ? square : 0) + r + 4.4 + (q >= 400 ? 3 : 0) + (ux * side > 0 ? (q < 400 ? 9 : 4) : 0), x = road[i][0] - uy * side * o, y = road[i][1] + ux * side * o;
      if (dist([x, y], [s.x, s.y]) > s.r - r) continue;
      if (wide && building === 'inn' && s === spot.town && ux * side > 0) continue; // (its door to the camera: there is something to see over it)
      // (a bearing: 0 is north, 90 east)
      if (put(`house.${building}`, x, y, r, { turn: (Math.atan2(uy * side, ux * side) * 180 / Math.PI + 360) % 360, ...extra })) { got++; stood.push({ s, building, x, y, out: [uy * side, -ux * side], r: halfOf(building)[1] }); }
    }
    return got;
  }
  const HOUSES = ['farmhouse', 'barn', 'croft', 'inn', 'corner', 'shed', 'farmhouse', 'tower'], TOWN = ['tallhouse', 'townhouse', 'tallhouse', 'inn', 'tallhouse', 'tower', 'corner'];

  const LAY = {
    ...furrowLay({ put, mark, beside, marks, things, fence, bare, trodden, say, dir }),
    ...bellLay({ put, mark, beside, marks, things, fence, fire, bare, trodden, objects, at, wide: { ...wide, cause: wide && spot[wide.from], spot }, clear, even, roadNear, halfOf }),
    ...oathLay({ put, mark, beside, marks, things, fence, fire, bare, trodden, objects, at, say, wide }),
    camp(camp) {
      // (`live`: things that are packed up once a land's story is over, view3d/story-things.ts)
      const { gates } = camp, packed = camp.told ? { live: true } : {}, PACKED = ['weapon-rack', 'barrel', 'loot-cart', 'straw-bales'];
      put('dress.mossy-log', camp.x, camp.y, 1.4, { turn: 'E', scale: 0.42, live: true, name: 'the fire (view3d/campfire.ts lays the rest and lights it)' });
      mark('fire', camp.x, camp.y);
      const inward = Math.atan2(-camp.ny, -camp.nx), away = inward + Math.PI, offGate = (a) => Math.min(...gates.map((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g)))));
      mark('chief', ...ring(camp, away, 7.5), 1); mark('shaman', ...ring(camp, away + 0.8, 7), 1);
      for (let i = 0; i < 7; i++) mark(`camp-${i}`, ...ring(camp, inward + 0.6 + i * 0.8, 4.6), 0.8);
      gates.forEach((g, q) => mark(`guard-${q}`, ...ring(camp, g + 0.15, camp.r - 2.5), 1));
      for (const q of [-1.1, -0.35, 0.4, 1.15]) if (offGate(away + q) > 0.5) put('dress.goblin-tent', ...ring(camp, away + q, camp.r * 0.7), 2.6, { turn: facing(away + q + Math.PI), ...packed });
      for (const [piece, a, d] of [['weapon-rack', away + 1.7, 0.74], ['crates', away - 1.6, 0.74], ['barrel', away - 1.85, 0.62], ['loot-cart', inward, 0.72], ['straw-bales', away + 2.1, 0.78], ['camp-stool', inward + 0.3, 0.34], ['camp-stool', away - 0.2, 0.3]]) if (offGate(a) > 0.35) put(`dress.${piece}`, ...ring(camp, a, camp.r * d), 1.1, { turn: facing(a + Math.PI), ...(PACKED.includes(piece) && packed) });
      // (where their chief is carried about in a chair of his own, nothing stands in its way: sim chair.ts)
      for (const [piece, a, d, r] of [...(camp.gang ? [] : [['chair-throne', away, 0.56, 1.7]]), ['goblin-kitchen', away - 0.75, 0.42, 1.8], ['stump-forge', away + 0.8, 0.86, 2.2]]) if (offGate(a) > 0.35) put(`dress.${piece}`, ...ring(camp, a, camp.r * d), r, { turn: 'S', keep: 0 });
      if (camp.gang) for (let q = 0, laid = false; q < 12 && !laid; q++) { const p = ring(camp, away - 0.5 - q * 0.16, camp.r * (q % 2 ? 0.5 : 0.62)); laid = put('dress.stolen-sacks', ...p, 1.3, { turn: 'S', keep: 0, name: 'the sack nobody touched' }); if (laid) mark('sack', ...p); }
      nearby('cauldron', ring(camp, away - 0.4, camp.r * 0.35), 1.4);
      drum(camp, ring(camp, away + 0.35, 10), ring(camp, inward, 10), ring(camp, away + 1.6, 10));
      for (const g of gates) objects.push({ id: `camp-gate-${gates.indexOf(g)}`, kind: 'loose', piece: 'dress.camp-gate', at: at(...ring(camp, g, camp.r - 1.6)), h: floor(camp.x, camp.y), bearing: Math.round(g * 180 / Math.PI) });
      for (const g of gates) for (const q of [-0.32, 0.32]) put('dress.leaning-stakes', ...ring(camp, g + q, camp.r - 0.8), 0.9, { turn: (g * 180 / Math.PI + 360) % 360, keep: 0 });
      // what they are afraid of lies west, so that is the side they have fenced, with doors they have carried off and whatever else they could drag there
      const fears = spot.town ?? hubs[0], toTown = fears ? Math.atan2(fears.y - camp.y, fears.x - camp.x) : away, turned = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      {
        const r = camp.r - 1.4, wide = 6.7 / r;   // (one length of doors, seen from the fire)
        for (let n = -3; n <= 3; n++) { const q = toTown + n * wide; if (offGate(q) > 0.42) put(Math.abs(n) === 2 ? 'dress.barricade-heap' : 'dress.door-palisade', ...ring(camp, q, r), 1.6, { turn: (q * 180 / Math.PI + 450) % 360, level: 1.4, keep: -1, name: "the camp's wall of stolen doors" }); }
        for (const a of [-0.6, 0.6, 0.9, -0.9]) if (offGate(toTown + a) > 0.35 && put('dress.lookout', ...ring(camp, toTown + a, camp.r - 5), 2.1, { turn: 'S', keep: 0, name: "the goblins' lookout" })) break;
      }
      trodden([ring(camp, 0, 2), ring(camp, Math.PI, 2)], camp.r * 1.3);
    },
    cutters() {
      const cutters = spot.cutters;
      mark('cutters', cutters.x, cutters.y);
      // (nearer the road where the wood's edge would shut one off)
      [[-6, 8], [-1, 12], [4, 8], [7, 13]].forEach(([d, o], i) => mark(`cut-${i}`, ...beside(cutters, d, [o, o - 2, o - 4, o - 6].find((q) => even(...beside(cutters, d, q), 1.5)) ?? o), 0.8));
      mark('watch', ...beside(cutters, -9, 5.5), 0.8); work(cutters, 'cutters', [[1, 7], [-5, 14], [9, 9]]);
      hut(cutters, "the woodcutters' hut", [2, 20], [8, 19], [-8, 20], [14, 18], [0, 23]);
      // (a log is 8 u long: none over a woodcutter's feet)
      for (const [d, o] of [[1, 7], [-5, 14], [9, 9]]) { const [x, y] = beside(cutters, d, o); if ([-3.2, 3.2].every((q) => clear(x + q, y, 1.2))) put('dress.mossy-log', x, y, 1.4, { turn: 'E' }); }
      if (![[16, 12], [-17, 12], [26, 10], [-28, 10]].some(([d, o]) => ['shed', 'woodshed'].some((b) => nearby(b, beside(cutters, d, o), 5, { name: "the woodcutters' shed", turn: 180, look: 'old-wood' }, 9, 'house')))) say.push('no shed at the woodcutters');
      for (const [piece, d, o] of [['planks', -16, 8], ['planks', 13, 5], ['sledge', 0, 18]]) nearby(piece, beside(cutters, d, o), 2.6);
    },
    ambush() {
      const trap = spot.ambush;
      mark('trap', ...trap.on, 0);
      put('dress.cart', ...beside(trap, 3, 0), 1.4, { turn: 'E', keep: -9, name: 'the cart left on the road' });
      for (const [d, o] of [[5, -3], [8, 4]]) put('dress.crates', ...beside(trap, d, o), 1, { keep: -9 });
      [[23, 0.5], [25, 2.5], [24, -2], [-4, 21.5], [1, 22.5], [-1.5, 21]].forEach(([d, o], i) => mark(`trap-${i}`, ...beside(trap, d, o), 0.8));
    },
    toll(s) {
      mark('toll', ...beside(s, 0, 0));
      marks(s, 'toll-gate', [[1.6, 1.5], [1.6, -1.5]]); marks(s, 'toll-post', [[2.5, 4.5], [5.5, 6], [5.5, -4.5], [8, 0.5]]);
      marks(s, 'toll-from', [[36, 0], [46, 0]], 0);
      for (const q of [1, -1]) fence('toll', [10.4, 11.8, 13.4].map((o) => beside(s, (o % 2) * 0.3, o * q)), 'the stockade of the toll gate');
      for (const q of [1, -1]) things(s, [['door-palisade', 0.2, 7.2 * q, 1.4, { turn: (along(s) + 90) % 360, name: 'the toll gate\'s wall of stolen doors' }]]);
      things(s, [['lookout', 4.6, 9.6, 2], ['chair-throne', 11, 10.4, 1.5], ['skull-pole', -2.6, 5.4, 0.6], ['skull-pole', -2.6, -5.4, 0.6]]);
      drum(s, beside(s, 11, 5.4), beside(s, 6, 8.5));
      bare(s, 9, [1, 3], [10, 3]);
      things(s, [['leaning-stakes', -2.4, 3.6, 0.6], ['leaning-stakes', -2.4, -3.6, 0.6], ['loot-cart', 10, 6, 2], ['crates', 13.4, 7.6], ['barrel', 8, 8.4, 0.8], ['crates', 7.6, -7.2], ['camp-stool', 6, 10.6, 0.6], ['goblin-tent', 13, 13, 2.6, { turn: 'S' }], ['weapon-rack', 9.6, -6.4, 1]]);
      // the bar over the gap, from post to post: nobody has to stop for it, and nobody can miss it
      const [bx, by] = beside(s, 0.2, 0.6), [ax, ay] = beside(s, 1.2, 0.6);
      objects.push({ id: 'toll-bar', kind: 'loose', piece: 'dress.toll-bar', at: at(bx, by), h: +(floor(s.x, s.y) + 2.35).toFixed(2), bearing: Math.round(Math.atan2(ay - by, ax - bx) * 180 / Math.PI) });
      things(s, [['gate-post', 0.2, 3.5, 0.9], ['gate-post', 0.2, -3.5, 0.9]]);
      fire(s, 6.4, 13.4);
    },
    callers(s) {
      mark('callers', s.x, s.y);
      marks(s, 'callers', [[0, 14], [-4, 9], [4, 9.5], [-7, 12], [7, 12.5]]); marks(s, 'callers-from', [[34, 2], [-36, 2]], 0);
      // a drum of a log, and what they have hung up round it
      bare(s, 8, [-3, 12], [3, 12]);
      things(s, [['mossy-log', 0, 16.6, 1.4, { turn: 'E', scale: 0.8 }], ['standing-stone', -4.6, 15.6, 0.9], ['standing-stone', 4.8, 15.8, 0.9], ['weapon-rack', -8.6, 15, 1], ['straw-bales', 9, 15.4, 1], ['skull-pole', -2.6, 14.4, 0.6], ['skull-pole', 2.6, 14.4, 0.6]]);
      if (![[0, 20], [15, 12], [-15, 12], [24, 9], [-24, 9]].some(([d, o]) => nearby('barge-hall', beside(s, d, o), 4.4, { name: 'a barge for a roof, far from any water', turn: 180 }))) say.push('no barge at the callers');
      fire(s, 0, 11.4);
    },
    overlook(s) {
      mark('overlook', ...beside(s, -6, 0));
      marks(s, 'overlook', [[-7, 4], [-6, -4.5], [-3.5, 0.5], [-8.4, 1.6], [-8.4, -1.6], [-1, 3]]); marks(s, 'overlook-from', [[-56, 0], [-66, 0]], 0);
      for (const q of [1, -1]) fence('overlook', [5, 7.2, 9.4].map((o) => beside(s, -7.6, (o + 0.4) * q)), 'the archers\' stockade', 1.3);
      things(s, [['lookout', -3.6, -7.4, 2], ['barricade-heap', -7, 13, 1.9], ['crates', -3, 6.2], ['barrel', -2, -6, 0.8], ['goblin-tent', 5.4, 9.4, 2.6, { turn: 'S' }], ['camp-stool', 1, 7, 0.6]]);
      if (wide?.trouble === 'class') {
        // (Vidar's hut, with a barricade before his own door in case the academy comes after all)
        const [d, o] = [[4, 15], [12, 15], [0, 16.5], [18, 15], [24, 15], [-12, 17], [-18, 16], [8, 18], [16, 19]].find(([d, o]) => hut(s, "the wizard's hut", [d, o])) ?? [];
        if (d === undefined) throw new Error("no place for the wizard's hut");
        mark('vidar-home-0', beside(s, d, o)[0] + 2.6, beside(s, d, o)[1] + 5, 0.8);
        return;
      }
      wall(s, [10, 9.6], [14, 9], [19, 9.8]); wall(s, [9, -11], [14, -10.4], [18, -11.4]);
    },
    brawl(s) {
      mark('brawl', s.x, s.y);
      // two of the biggest, taking turns at a stone that won't fall over, and those who have laid bets on it
      marks(s, 'brawl', [[-3, 10.4], [3, 10.4], [-7, 7.6], [0, 5.6], [5, 7], [-6.6, 14], [6.8, 14]]); work(s, 'brawl', [[0, 11.6]]);
      bare(s, 11, [-3, 10.5], [3, 10.5]);
      things(s, [['standing-stone', 0, 11.6, 1, { scale: 1.3, turn: 158, name: 'the stone they are hitting' }], ['barrel', -10, 12.6, 0.8], ['barrel', -8.6, 14.6, 0.8], ['crates', 10.8, 13.6], ['chair-throne', 0, 17, 1.5, { turn: 'S', name: 'the seat of whoever wins' }], ['goblin-tent', 6, 19.6, 2.6, { turn: 'S' }], ['goblin-kitchen', -6, 18.4, 1.8, { turn: 'S' }]]);
      fire(s, -11.6, 15.4);
    },
    // goblins on the road with somebody's bed, and what has fallen off it on the way
    bedbearers(s) {
      mark('bedbearers', ...beside(s, 0, 0)); marks(s, 'bedbearers-walk', [-20, -12, -4, 4, 12, 20].map((d) => [d, 0]), 0);
      things(s, [['toppled-chair', 9, 5, 0.8]]);
    },
    carried(s) {
      mark('carried', ...beside(s, 0, 0));
      // the cart they stopped, off its wheels, and what they threw out of it; the sledge stands in the road beside it
      marks(s, 'carried', [[2.4, 0], [0, -1.8], [-4.2, 1.8], [-4.2, -1.8], [-1.4, -5], [3, 5.4], [5, -3.2]]);
      things(s, [['cart', -1.4, 6.4, 1.6, { name: 'the cart they stopped' }], ['crates', 2.6, 7.8], ['blankets', -4.6, 5.6, 0.8], ['barrel', 5, 7, 0.8]]);
      work(s, 'carried', [[0, 0]]);
      const road = roadOf(s); // the way it is dragged: a marker every 8 u, both ways along the road
      [-1, 1].forEach((way, side) => { for (let n = 0; n < 9 && road[s.i + way * 4 * (n + 1) + way * 3]; n++) mark(`haul-${side}-${n}`, ...road[s.i + way * 4 * (n + 1)], 0); });
    },
    stones(s) {
      mark('stones', ...beside(s, 0, 0));
      // an old ring as wide as the ground there is, the road through two of its gaps; graves all over it, and nothing to hide behind. The thorns grow from stone to stone (sim/thorns.ts)
      const R = 22, N = 14, a0 = Math.atan2(s.uy, s.ux) + Math.PI / N, stood = [];
      for (let n = 0; n < N; n++) {
        // (a stone in the road's way steps aside, no further than half a gap)
        const a1 = a0 + (n / N) * 2 * Math.PI, on = (a) => [s.x + Math.cos(a) * R, s.y + Math.sin(a) * R], a = [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15, 0.2, -0.2].map((q) => a1 + q).find((q) => roadNear(...on(q)) > 5.6) ?? a1, p = on(a);
        if (!put('dress.standing-stone', ...p, 1, { keep: -9, scale: 1.9 + ((n * 5) % 3) * 0.25, turn: facing(a + Math.PI), name: 'a stone of the wide ring' })) throw new Error('no room for the ring of stones');
        mark(`thorn-${n}`, ...p, 0); stood.push(a);
      }
      for (let n = 0; n < 12; n++) { const a = a0 + n * 2.4, d = 8 + (n % 3) * 3.2, p = ring(s, a, d); mark(`stones-grave-${n}`, ...p, 0.8); if (roadNear(...p) > 3.4) put('dress.earth-heap-small', p[0], p[1] - 0.8, 0.6, { keep: -9, scale: 0.6 }); }
      [0.3, 3.4].forEach((a, n) => mark(`stones-knight-${n}`, ...ring(s, a0 + a, 13), 0.9));
      for (const [d, o] of [[5, 6.4], [-6, -6.4]]) put('dress.green-lamp', ...beside(s, d, o), 0.7, { keep: -9, turn: 'S' });
      kerb(stood, R, ['notched', 'spiral', 'split', 'swept', 'chipped', 'circle', 'wedge'], (piece, x, y, r, more) => { if (trackNear(s.x + x, s.y + y) > 4.4) put(piece, s.x + x, s.y + y, r, { keep: 5.2, ...more }); }); // (half a slab clear of the ruts)
    },
    hold(s) {
      if (Math.abs(s.ux) < 0.85) throw new Error('no road across the screen for the gate');
      // an old gate up the screen from the road, a walled yard behind it with a chest in it, and before it the stone that opens it (sim hold.ts). All of it is laid from the stone: [u to the right, u below]
      const p = beside(s, 0, 7.6), yard = (x, y) => [p[0] + x, p[1] + y], doors = -7.2, side = 2.5;
      mark('hold', ...p);
      if (!put('dress.light-stone', ...p, 1, { keep: -9, turn: 'S', name: 'the stone that opens the gate' })) throw new Error('no room for the stone of the gate');
      if ([[-7.6, doors], [7.6, doors], [0, doors - 8]].some((q) => roadNear(...yard(...q)) < 6 || !even(...yard(...q), 1.5))) throw new Error('no room for the gate');
      objects.push({ id: 'old-gate', kind: 'loose', piece: 'dress.old-gate', at: at(...yard(0, doors)), h: floor(s.x, s.y), bearing: 90 });
      [-2, 2].forEach((x, n) => mark(`hold-door-${n}`, ...yard(x, doors), 0)); mark('hold-chest', ...yard(4.5, doors - 3.4));
      // (beside the arch, so that it shows over the wall from the stone; its lid is the view's, which looks for it 1.2 u up from the marker)
      put('dress.stone-coffer', ...yard(4.5, doors - 4.6), 1, { keep: -9, turn: 'S', name: 'what the gate was built to keep' });
      for (const k of [-1, 1]) fence('old-yard', [[side * k, doors], [7.2 * k, doors], [7.6 * k, doors - 4], [6.8 * k, doors - 8], [0, doors - 8.6]].map((q) => yard(...q)), 'the wall of the old yard', 1.1, 'field');
      trodden([yard(-0.9, -0.4), yard(-0.9, doors + 1)], 6); trodden([yard(0, 4), yard(0, 1.4), beside(s, 0, 1)], 4); trodden([yard(0, doors - 2), yard(4.5, doors - 3.4), yard(4.5, doors - 5)], 3.6);
      // (where one of them would come out of a rock or a pond he comes nearer the road)
      marks(s, 'hold-from', [[-28, 2], [28, 2], [-27, -4], [27, -4]].map(([d, o]) => [d, [1, 0.6, 0.3].map((q) => o * q).find((v) => clear(...beside(s, d, v), 0.8) && even(...beside(s, d, v), 0.8)) ?? 0]), 0);
      for (const [d, o] of [[-6.4, 5], [6.4, 5.4]]) put('dress.leaning-stakes', ...beside(s, d, o), 0.6, { keep: -9, turn: outward(s, d) });
      put('dress.crates', ...yard(-10.4, doors + 3.4), 1.1, { keep: -9, name: 'what the goblins tried on the gate' }); put('dress.weapon-rack', ...yard(9.8, doors + 4), 1, { keep: -9 });
    },
    bridge(s) {
      // nobody is on it. They come from off the screen at both ends once somebody is halfway over (trip-stops.ts); the stakes on the banks say whose bridge it is
      const end = s.over.far, seen = Math.abs(s.ux) > 0.5 ? 25 : 20;
      mark('bridge', s.x, s.y, 0);
      // (soldiers held on it from both ends, in the war)
      if (wide?.trouble === 'war') [[-1.2, 1], [1.2, -1], [-3, -1], [3, 1]].forEach(([d, o], n) => mark(`bridge-held-${n}`, s.x + s.ux * d - s.uy * o, s.y + s.uy * d + s.ux * o, 0));
      [-1, 1].forEach((k, n) => { const from = s.e.pts[s.i + k * Math.ceil(Math.max(end + 9, seen) / 2)]; mark(`bridge-from-${n}`, ...from, 0); });
      for (const k of [-1, 1]) for (const o of [-6.2, 6.2]) [3.4, 5.4, 7.4].some((d) => put('dress.leaning-stakes', ...beside(s, k * (end + d), o), 0.6, { keep: -9, turn: Math.abs(s.ux) > 0.5 ? outward(s, k) : 'S' })); // (never end on to the camera)
    },
    runaways(s) {
      mark('runaways', ...beside(s, 0, 0));
      // two carts in the ruts, one behind the other, on their way down the road; and what has come off them
      marks(s, 'runaways', [[-8.6, 2.8], [2.4, 5.8], [2.4, 0.4], [-6, -2.6], [-1, -3.4], [10.6, 3], [9, -2.4]]); marks(s, 'runaways-from', [[38, 0], [48, 0]], 0);
      work(s, 'runaways', [[-4.6, 3], [5.4, 3]]);
      convoy(s, [['loot-cart', 90, -4.6, 3, 1.6], ['loot-cart-small', 90, 5.4, 3, 1.4]]);
      things(s, [['crates', 9, 5.6], ['barrel', 7, 6.6, 0.8], ['blankets', 11, 6.8, 0.8]]);
    },
    laststand(s) {
      mark('laststand', ...beside(s, 0, 0));
      // a ring of their carts and stakes round the road, open where it goes through
      const c = [s.x, s.y], along = Math.atan2(s.uy, s.ux), gap = (a) => Math.min(Math.abs(Math.sin(a - along)), 1) < 0.5;
      let run = [], n = 0;
      const end = () => { if (run.length > 1) objects.push({ id: `laststand-${n++}`, kind: 'fence', name: "the goblins' ring of stakes", style: 'stakes', h: 1.5, pts: run.map((p) => at(...p)) }); run = []; };
      for (let a = 0; a <= 2 * Math.PI + 0.01; a += Math.PI / 14) if (gap(a)) end(); else run.push([c[0] + Math.cos(a) * 9.6, c[1] + Math.sin(a) * 9.6]);
      end();
      marks(s, 'laststand', [[0, 2.6], [5.6, 1.6], [5.6, -1.8], [-5.6, 1.6], [-2.4, -3], [2.4, -3], [0, 0.4]]);
      marks(s, 'laststand-grave', [[14, 3], [15.6, -2.6], [-14, 3], [-15, -2.4], [13, 7], [-13, 7]], 0.6);
      bare(s, 15, [-2, 0], [2, 0]);
      things(s, [['cart', -3.4, 5.6, 1.6, { turn: 'S' }], ['barrel', 3.4, 6.8, 0.8], ['weapon-rack', 0.2, 7, 1], ['barricade-heap', 7.4, 6.4, 1.8], ['barricade-heap', -7.4, -6.2, 1.8], ['leaning-stakes', 9.8, 4, 0.6], ['leaning-stakes', -9.8, 4, 0.6], ['leaning-stakes', 9.8, -4, 0.6], ['leaning-stakes', -9.8, -4, 0.6]]);
      fire(s, 2.6, 4.2);
    },
    hut(s) {
      mark('hut', s.x, s.y);
      // somebody still lives here, and has barred the door. It looks down the screen whichever way the road runs, so all that belongs to its
      // yard is laid from the hut: [u to the right of its middle, u below it]
      const h = beside(s, 0, 16.4), yard = (x, y) => [h[0] + x, h[1] + y], each = (name, list, r) => list.forEach((p, n) => mark(`${name}-${n}`, ...yard(...p), r));
      put('house.hut', ...h, 5.6, { turn: 'S', look: 'old-wood', name: 'the hut by the road' });
      each('hut', [[-1.2, 5.6], [1.4, 5.6], [6, 5.4], [-6, 5.4], [0, 9]], 0.8); each('hut-at', [[0, 3.4]], 0);
      each('hut-grave', [[-9, 7], [9, 7], [-5, 10.4], [5, 10.4], [-11, 3], [11, 3]], 0.6);
      each('hut-folk', [[-1.6, 5.4], [1.6, 5.4]], 0.7);
      trodden([yard(0, 4), yard(0, 7), beside(s, 0, 7.4), beside(s, 0, 3)], 5); // (through the gap in the wall)
      for (const [piece, x, y, r] of [['barrel', -5.4, 3, 0.8], ['straw-bales', 6.8, 2.2, 1.1], ['cart', 7.4, -1.4, 1.4]]) put(`dress.${piece}`, ...yard(x, y), r, { keep: -9 });
      wall(s, [-15, 5], [-10, 4.8], [-4.6, 5]); wall(s, [4.6, 5], [9, 4.8], [15, 5.2]);
    },
    drill(s) {
      mark('drill', s.x, s.y);
      if (wide?.trouble === 'war') {
        // (the war's: on a frozen tarn. A row of shields across it, he who shouts behind them, and archers on the far shore)
        mark('tarn', s.x, s.y, 11);
        marks(s, 'drill', [[-5.6, 9.4], [-1.9, 8.6], [1.9, 8.6], [5.6, 9.4], [0, 5.6], [0, 13.4], [-5, 22.2]]);
        const men = [[-9, 21], [9.4, 20.6]]; work(s, 'drill', [[-5.6, 4], [-1.9, 3.6], [1.9, 3.6], [5.6, 4]]);
        men.forEach(([d, o]) => put('dress.straw-soldier', ...beside(s, d, o), 0.8, { keep: -9, level: 1, turn: 'S', name: 'a straw soldier' }));
        things(s, [['chair-throne', 2.4, 23, 1.5, { turn: 'S', name: 'the seat of the one who shouts' }], ['weapon-rack', -11.6, 16.4, 1], ['goblin-tent', 8, 26, 2.6, { turn: 'S' }], ['skull-pole', -11.2, 6.4, 0.6], ['skull-pole', 11.2, 6.4, 0.6]]);
        fire(s, -1.6, 24.6);
        return;
      }
      // a row of straw men, as many goblins hitting them, and the one who shouts
      const row = [[-7, 12], [-2.4, 12.6], [2.4, 12.6], [7, 12]];
      bare(s, 12, [-6, 10.4], [6, 10.4]);
      row.forEach(([d, o]) => put('dress.training-dummy', ...beside(s, d, o), 0.9, { keep: -9, turn: 'S', name: 'a straw soldier' })); work(s, 'drill', row);
      marks(s, 'drill', [[-7, 9.8], [-2.4, 10.4], [2.4, 10.4], [7, 9.8], [0, 6.6], [0.4, 16.4], [-10.6, 14]]);
      things(s, [['chair-throne', 3.4, 17.6, 1.5, { turn: 'S', name: 'the seat of the one who shouts' }], ['weapon-rack', -6, 16.4, 1], ['weapon-rack', 8, 16, 1], ['goblin-tent', -11.4, 18.6, 2.6, { turn: 'S' }], ['skull-pole', -10.6, 7.4, 0.6], ['skull-pole', 10.6, 7.4, 0.6], ['barrel', 11.4, 13, 0.8]]);
      fire(s, -4, 18.6);
    },
    // goblins of straw in rows, and gaps in the rows where real ones stand (trip-stops.ts). The snow lies on those who never move
    straw(s) {
      mark('straw', ...beside(s, 0, 12));
      const cell = (col, row) => [(col - 4) * 3.5 + (row % 2 ? 0.9 : -0.4), 7 + row * 3.7], real = [[1, 0], [3, 0], [2, 1], [6, 0], [5, 1], [7, 1], [1, 2], [3, 2], [2, 3], [6, 3], [5, 2]];
      marks(s, 'straw', real.map(([c, r]) => cell(c, r)));
      for (let row = 0; row < 5; row++) for (let col = 0; col < 9; col++) if (!real.some(([c, r]) => c === col && r === row)) { const [d, o] = cell(col, row); put('dress.straw-soldier', ...beside(s, d + 0.5 * Math.sin(col * 7 + row * 3), o + 0.4 * Math.sin(col * 3 + row * 5)), 0.7, { keep: -9, level: 1, turn: (360 + ((col * 37 + row * 23) % 31) - 15) % 360, name: 'a straw soldier' }); }
    },
    // the robbers' old den, which the arms kept dry until the Landlord took them: a pool in the reeds, and those who lived there afloat on their beds (sim den.ts). On the bank above lies the crate the first arm came in
    oldden(s) {
      mark('oldden', s.x, s.y, 0);
      marks(s, 'oldden', [[0, 19.4], [-5.6, 15.6], [5.6, 14.4], [-8, 9.6], [8.2, 19.4], [-12.4, 7.4], [12.6, 8], [1.4, 8.6], [10, 5]], 0);
      const roll = wide.dice('oldden');
      let n = 0;
      for (let k = 0; k < 30; k++) { const a = (k / 30) * Math.PI * 2 + roll() * 0.12, r = 8.4 + roll() * 2, d = Math.cos(a) * r, o = 14 - Math.sin(a) * r; if (o < 7 && Math.abs(d) < 4.4) continue; mark(`oldden-reeds-${n++}`, ...beside(s, d, o), 0); }
      things(s, [['skull-pole', -10.6, 4.4, 0.6], ['trunks', -13.6, 14, 1.2, { turn: 'S' }], ['barrel', 13.6, 13, 0.8], ['leaning-stakes', 12, 21.6, 0.6]]);
      // on the bank past the pool, wherever there is room for it: the crate that the first arm came in
      const banks = [15.5, 17, 18.5].flatMap((r) => [0, 0.5, -0.5, 0.95, -0.95].map((a) => [Math.sin(a) * r, 14 + Math.cos(a) * r])), q = banks.find(([d, o]) => even(...beside(s, d, o), 4.4, false, 1.2) && put('dress.arm-crate', ...beside(s, d, o), 1.6, { keep: -9, level: 1.6, turn: 55, name: 'an empty crate, numbered 1' }));
      if (!q) throw new Error('no room for the empty crate');
      bare(s, 8, q, [q[0] + 0.1, q[1]]);
      // (the tracks of whoever fetched what lay in it, away from the road)
      const [cx, cy] = beside(s, ...q), [mx, my] = beside(s, 0, 14), far = Math.hypot(cx - mx, cy - my), ox = (cx - mx) / far, oy = (cy - my) / far;
      for (const side of [-0.95, 0.95]) objects.push({ id: `crate-tracks-${side < 0 ? 0 : 1}`, kind: 'wear', name: 'fresh wheel tracks', w: 0.9, pts: [[2.2, 1.5], [4.6, 2.6], [8, 2.4], [12, 0.6], [15, -2]].map(([d, o]) => at(cx + ox * d - oy * (o + side), cy + oy * d + ox * (o + side))) });
    },
    // two holes in the ice, tubs on a sled for the wagon's water, and whoever fetches it
    waterhole(s) {
      mark('waterhole', ...beside(s, 0, 11));
      marks(s, 'waterhole-dip', [[-4.4, 14], [4.6, 14.6]], 2); marks(s, 'waterhole-tub', [[-9.4, 9.4], [9.6, 9.8]], 1.2);
      marks(s, 'waterhole', [[-6.6, 11.6], [2.2, 12.4], [7, 12.6], [0, 9.4], [-3, 7.4], [3.4, 7], [-11.6, 12.6]]);
      things(s, [['ice-barrel', -9.4, 9.4, 1.1, { name: 'a tub for the wagon' }], ['ice-barrel', 9.6, 9.8, 1.1, { name: 'a tub for the wagon' }], ['small-sled', -11.4, 7.6, 1.2], ['snow-shovel', 7.4, 16.8, 0.6], ['yoke-buckets', 0.4, 16.8, 1.1], ['skull-pole', -8, 16.6, 0.6]]);
      fire(s, 12, 14);
    },
    potmakers(s) {
      mark('potmakers', s.x, s.y);
      // what they fill their pots with is cooked here, and kept well away from the fire by nobody
      const tubs = [[-4, 11.6], [4.4, 11.4]];
      bare(s, 11, [-4, 10.4], [4, 10.4]);
      things(s, [['cauldron', ...tubs[0], 1.4, { name: 'what they fill their pots with' }], ['stump-forge', ...tubs[1], 1.8, { turn: 'S' }], ['barrel', -8, 13.4, 0.8], ['barrel', -9.6, 12.2, 0.8], ['barrel', -8.8, 15.2, 0.8], ['barrel', 9, 13.4, 0.8], ['crates', 9.6, 15.6], ['loot-cart-small', 0.4, 16.8, 1.4, { turn: 'S' }], ['goblin-tent', -4.4, 18.8, 2.6, { turn: 'S' }], ['goblin-tent', 6, 19.6, 2.6, { turn: 'S' }]]);
      work(s, 'potmakers', tubs);
      marks(s, 'potmakers', [[-5.4, 9.2], [-1.6, 10.2], [4.4, 8.6], [0.6, 6], [-1.4, 15], [3.2, 15.2], [8.4, 10]]);
    },
    apiary(s) {
      mark('apiary', s.x, s.y);
      // hives of straw in two rows with flowers between them, and a hut of sorts for whoever minds them
      const hives = [[-8, 13.4], [-4, 14], [0, 14.2], [4, 14], [8, 13.4]];
      hives.forEach(([d, o]) => put('dress.straw-bales', ...beside(s, d, o), 1.1, { keep: -9, turn: 'S', scale: 0.8, name: 'a hive of straw' })); work(s, 'apiary', [hives[0], hives[4]]);
      marks(s, 'apiary', [[0, 10.4], [-7, 11], [7, 11], [0, 6.4], [3.4, 17.4], [-3.4, 17]]);
      bare(s, 8, [-5, 11], [5, 11]);
      things(s, [['cabbage-bed', -11.6, 9, 2, { turn: 'S' }], ['cabbage-bed', 11.6, 9, 2, { turn: 'S' }], ['barrel', 10.6, 15, 0.8], ['lean-to', 0, 19.8, 2.2, { turn: 'S' }], ['goblin-kitchen', -7.6, 18.6, 1.8, { turn: 'S' }]]);
      for (const d of [-9.6, -5.4, 5.4, 9.6]) put('dress.rail-fence', ...beside(s, d, 5), 0.5, { keep: -9, turn: Math.abs(s.ux) > 0.7 ? 'S' : 'E' });
    },
    vigil(s) {
      mark('vigil', s.x, s.y);
      // one grave with a doorway over it, green lamps still lit, and the man who was told to watch it
      bare(s, 10, [-2, 11], [2, 11]);
      things(s, [['stone-doorway', 0, 16.4, 2.2, { turn: 'S', name: 'the doorway of the tomb' }], ['stone-tomb', 0, 12.2, 1.9, { turn: 'S', name: 'whoever he watches over' }], ['green-lamp', -3.6, 13.4, 0.7], ['green-lamp', 3.6, 13.4, 0.7], ['standing-stone', -7, 15.4, 1, { scale: 1.4 }], ['standing-stone', 7, 15.4, 1, { scale: 1.4 }], ['standing-stone', -9.4, 10.4, 0.9], ['standing-stone', 9.4, 10.4, 0.9]]);
      marks(s, 'vigil', [[0, 9.2], [-3, 7.6]]);
      marks(s, 'vigil-grave', [[-6, 12], [6, 12], [-6, 7.4], [6, 7.4], [-10.6, 13.4], [10.6, 13.4]], 0.6);
    },
    circle(s) {
      mark('circle', s.x, s.y);
      // old stones that were here before them, their banners between, and the fire they sing to
      bare(s, 14, [-2, 11], [2, 11]);
      for (const [n, a] of [-2.7, -2.1, -1.57, -1.04, -0.44].entries()) put('dress.standing-stone', ...beside(s, Math.cos(a) * 8.6, 11.6 - Math.sin(a) * 8.6), 1, { keep: -9, turn: 'S', scale: 1.5 + (n % 2) * 0.3, name: 'an old stone' });
      things(s, [['sun-banner', -5.4, 17, 0.6, { turn: 'S' }], ['sun-banner', 5.4, 17, 0.6, { turn: 'S' }], ['standing-torch', -8.6, 8.4, 0.7], ['standing-torch', 8.6, 8.4, 0.7], ['supply-table', 11, 13, 1.1], ['cult-tent', -13.4, 16, 2.6, { turn: 'S' }]]);
      marks(s, 'circle', [[-3.4, 13.4], [3.4, 13.4], [0, 15], [-4.4, 9.8], [4.4, 9.8], [0, 7.4], [8.8, 11.6]]);
      fire(s, 0, 11.4);
    },
    pyre(s) {
      mark('pyre', s.x, s.y);
      // the dead who walked here, stacked up to be burned, and those who are still to be
      const heaps = [[-4.6, 12], [4.6, 12]];
      bare(s, 12, [-4, 11], [4, 11]);
      things(s, [['straw-bales', ...heaps[0], 1.2, { turn: 'S', name: 'a pyre not lit yet' }], ['planks', ...heaps[1], 1.6, { turn: 'S', name: 'wood for the next one' }], ['slab-coffin', 0, 17, 1.8, { turn: 'S' }], ['cart', 9.6, 15, 1.4], ['open-grave', -9.6, 14.4, 1.9, { turn: 'N' }], ['earth-heap-small', -11.8, 12, 1.1], ['sun-banner', 2.8, 15, 0.6, { turn: 'S' }], ['standing-torch', -7.6, 8.4, 0.7], ['standing-torch', 7.6, 8.4, 0.7], ['cult-tent', 12, 19, 2.6, { turn: 'S' }]]);
      work(s, 'pyre', heaps);
      marks(s, 'pyre', [[-4.6, 9.6], [4.6, 9.4], [0, 13.6], [0, 7], [7.6, 11]]);
      marks(s, 'pyre-grave', [[-8, 11], [-2.4, 13.9], [8.6, 9], [-6, 6.8], [3, 6.4]], 0.6);
      fire(s, 0, 10.4);
    },
    crossfire(s) {
      mark('crossfire', ...beside(s, 0, 0));
      // a lookout on either side of the road, and a gap between them that somebody has made as inviting as they can
      things(s, [['lookout', 2, 9.4, 2], ['lookout', 2, -9.6, 2], ['loot-cart', 14, 2.6, 1.6, { turn: 'S', name: 'the cart they left as bait' }], ['crates', 12, -3.4], ['barricade-heap', 6, 13, 1.8], ['barricade-heap', 6, -13.4, 1.8], ['skull-pole', 10, 7, 0.6]]);
      for (const q of [1, -1]) fence('crossfire', [6, 8.2, 10.4].map((d) => beside(s, d - 7.4, 5.6 * q)), 'what the archers stand behind', 1.2);
      marks(s, 'crossfire', [[0.4, 7.4], [5, 8.4], [0.4, -7.4], [5, -8.4], [9, 1.6], [9, -1.6], [12, 0.4]]);
      marks(s, 'crossfire-from', [[-36, 0], [-46, 0]], 0);
      fire(s, 12, 9.4);
    },
    patrol(s) {
      mark('patrol', ...beside(s, 0, 0));
      // two soldiers with their backs to a wagon that has lost its horse
      things(s, [['cover-wagon', 0, 5, 2.2, { turn: Math.abs(s.ux) > 0.7 ? 'S' : 'E', name: 'the wagon the soldiers walked beside' }], ['crates', -4.4, 5.4], ['barrel', 4, 3.6, 0.8], ['barrel', 4.8, 5.2, 0.8], ['tipped-barrow', -4.6, -4.6, 1.1], ['medical-crate', -3.4, 3.2, 0.8]]);
      marks(s, 'patrol-held', [[-1.2, 1], [1.4, -0.8]]); marks(s, 'patrol', [[13, 2.4], [14, -2.4], [17, 0.6], [16, 4]]);
      marks(s, 'patrol-from', [[36, 0], [46, 0]], 0); marks(s, 'patrol-behind', [[-36, 0], [-46, 0]], 0);
    },
    doorkeepers(s) {
      mark('doorkeepers', ...beside(s, 0, 0));
      // a gate of the old road, of which only its two sides stand
      things(s, [['stone-doorway', 0, 6.8, 2, { turn: Math.abs(s.ux) > 0.7 ? 'E' : 'S', name: 'a side of the old gate' }], ['stone-doorway', 0, -6.8, 2, { turn: Math.abs(s.ux) > 0.7 ? 'E' : 'S', name: 'a side of the old gate' }], ['green-lamp', -2.4, 4, 0.7], ['green-lamp', -2.4, -4, 0.7], ['standing-stone', -8, 6.4, 1, { scale: 1.3 }], ['standing-stone', -8, -6.4, 1], ['standing-stone', 8, 6.4, 1, { scale: 1.3 }], ['standing-stone', 8, -6.4, 1]]);
      wall(s, [0, 10], [-0.6, 13], [0.4, 16]); wall(s, [0, -10], [0.6, -13], [-0.2, -16]);
      marks(s, 'doorkeepers', [[1.8, 3], [1.8, -3], [4.6, 1.6], [4.6, -1.6], [6.6, 0]]);
      marks(s, 'doorkeepers-grave', [[-5, 5.4], [-5, -5.4], [5, 9], [5, -9], [11, 5], [11, -5]], 0.6);
    },
    procession(s) {
      mark('procession', ...beside(s, 0, 0)); marks(s, 'procession-walk', [-20, -12, -4, 4, 12, 20].map((d) => [d, 0]), 0);
      marks(s, 'procession-from', [[36, 0], [46, 0]], 0);
      // where they stop to pray: a stone of the old road with their sun beside it
      bare(s, 7, [-2, 7.4], [2, 7.4]);
      things(s, [['standing-stone', 0, 8.6, 1, { scale: 1.3 }], ['sun-banner', 2.6, 10, 0.6, { turn: 'S' }], ['standing-torch', -3.4, 8.4, 0.7], ['standing-torch', 4.6, 8.4, 0.7]]);
      fire(s, 0, 5.6);
    },
    diggers(s) {
      mark('diggers', s.x, s.y);
      // three graves open, their earth beside them, among those still shut
      const pits = [[-6, 10], [0, 10.4], [6, 10]];
      for (const [d, o] of pits) { trodden([beside(s, d, o - 1.6), beside(s, d, o + 1)], 3, 'trodden ground'); put('dress.open-grave', ...beside(s, d, o + 0.8), 1.9, { keep: -9, turn: 'N', name: 'an open grave' }); }
      work(s, 'diggers', pits.map(([d, o]) => [d, o + 0.8]));
      marks(s, 'diggers', [[-6, 7], [0, 7.2], [6, 7], [10.4, 6.4]]);
      marks(s, 'diggers-grave', [[-9.4, 12], [-3, 13], [3, 13], [9.6, 12.4], [-9, 8.4], [3, 6.4]], 0.6);
      const heads = [[-12, 16.4], [-7.6, 17], [-3.4, 16.4], [0.8, 17.2], [5.2, 16.6], [9.6, 17], [-12.6, 11.6], [13, 13], [-10.4, 20.6], [-5.4, 21], [-0.6, 20.4], [4, 21], [8.6, 20.6]];
      heads.forEach(([d, o], n) => put(`dress.headstone-${['round', 'cross', 'broken', 'round'][(n * 7) % 4]}`, ...beside(s, d, o), 0.7, { turn: 166 + ((n * 11) % 29), name: 'a headstone' }));
      things(s, [['cart', 11.6, 3.6, 1.4], ['crates', 13.6, 6.2], ['green-lamp', -3, 5.4, 0.8], ['green-lamp', 9.2, 9.6, 0.7], ['earth-heap-small', -8.6, 14, 1.1], ['earth-heap-small', 2.8, 14.6, 1.1], ['earth-heap-small', 8.8, 14, 1.1]]);
      nearby('stone-tomb', beside(s, 13.4, 9.8), 2);
      // the graveyard's wall along the road, fallen where they came in
      wall(s, [-15, 4.8], [-11, 4.6], [-6, 4.8]); wall(s, [15.4, 4.8], [19, 4.8]);
    },
    march(s) {
      mark('march', ...beside(s, 0, 0)); marks(s, 'march-walk', [-22, -14, -6, 2, 10, 18, 26].map((d) => [d, 0]), 0);
      // what stands by the road they guarded
      things(s, [['standing-stone', -14, 6.4, 1, { scale: 1.2 }], ['standing-stone', 14, 6.4, 1, { scale: 1.2 }], ['stone-doorway', 0, 8, 2, { turn: 'S', name: 'the doorway they guarded' }], ['skull-pole', -4.4, 6.6, 0.6], ['skull-pole', 4.4, 6.6, 0.6]]);
      put('setpiece.meadow-ruin', ...beside(s, 2, 14.5), 3.6);
    },
    barricade(s) {
      mark('barricade', ...beside(s, 0, 0));
      // one line of whatever there was, right across the road, with a way through at its middle
      things(s, [['barrel', -1, 5.4, 0.7], ['crates', -1.2, 7.6], ['barricade-heap', 0, 13, 1.8], ['crates', -1.2, -3], ['cart', -4.6, -6, 1.3, { turn: 'S' }], ['barrel', -1, -7.6, 0.7], ['barricade-heap', 0, -13, 1.8]]);
      for (const q of [1, -1]) fence('barricade', [1.9, 4.2, 6.6, 9, 11].map((o, n) => beside(s, 0.4 + (n % 2) * 0.4, o * q)), 'the barricade right across the road', 1.5);
      things(s, [[2.8, 5], [2.4, 10], [2.8, -5], [2.4, -9.6]].map(([d, o]) => ['leaning-stakes', d, o, 0.6]));
      fire(s, -7, 4.8);
      bare(s, 9, [-9, 2], [-2, 2]);
      things(s, [['lamp-post', -12.6, 4.6, 0.8], ['lean-to', -8, 9.4, 2.2, { turn: 'S' }], ['camp-stool', -9, 3.6, 0.6], ['supply-table', -10.4, 5.4, 1.1]]);
      marks(s, 'barricade-held', [[-1.8, 0.9], [-1.8, -1.2]]); marks(s, 'barricade', [[15, 1.5], [17, -1.5], [19, 3], [20, 0]]); marks(s, 'barricade-from', [[36, 0], [46, 0]], 0);
    },
    pickets(s) {
      mark('pickets', ...beside(s, 0, 0));
      marks(s, 'pickets', [[1, 0.8], [1.4, -2.4], [2, 3.6], [5, 0]]); marks(s, 'pickets-from', [[36, 0], [46, 0]], 0);
      bare(s, 8, [2, 5], [9, 5]);
      things(s, [['quarry-block-long', -1, 4.6, 1.2], ['quarry-block-long', -1, -4.6, 1.2], ['quarry-block-cube', -1.4, 7, 0.9], ['standing-stone', -1, 9, 0.9], ['standing-stone', -1, -8.6, 0.9], ['cult-tent', 9.4, 10.4, 2.6, { turn: 'S' }], ['cult-tent', 16, 9.4, 2.6, { turn: 'S' }], ['sun-banner', 2.6, 7, 0.6, { turn: 'S' }], ['supply-table', 5, 8, 1.1], ['standing-torch', 11.6, 5, 0.7], ['standing-torch', -1.6, 3, 0.6]]);
      wall(s, [-1, 10.4], [-1.6, 14], [-0.8, 18]); wall(s, [-1, -9.8], [-1.6, -13], [-0.8, -17]);
    },
    haulers(s) {
      mark('haulers', ...beside(s, -6, 0));
      // (on the spare sun's land the last mirror stands beside the wagon, on its way up: the game draws it, view3d/sun.ts)
      const mirror = wide?.trouble === 'cult'; if (mirror) mark('wagon-mirror', ...beside(s, 4, 6.4), 1.8);
      marks(s, 'haulers', [[-8, 1.7], [-8, -1.7], [-1, 0], [-5, -4], [1.4, 4], [1.6, -3.6]]);
      things(s, [['quarry-wagon', -4.4, 0.4, 1.7, { turn: Math.abs(s.ux) > 0.7 ? 'S' : 'E', name: 'a wagon of stone, nearly up' }], ['quarry-block-cube', -6, 5.6, 0.9], ['quarry-block-pair', mirror ? 9 : 3, 6.6, 1.2], ['quarry-rubble', -3.6, 7, 1], ['sledge', 4, -5.8, 1.9], ['rope-coil', -1.6, 4, 0.6]]);
    },
    captives(s) {
      mark('captives', s.x, s.y);
      bare(s, 11, [-4, 11], [4, 11]);
      marks(s, 'captives-guard', [[-9, 11], [9, 11]]); marks(s, 'captives', [[0, 6.6], [-5, 8.6], [5, 8.4], [0, 14.6]]); marks(s, 'captives-free', [[-3, 11.4], [0, 10.6], [3, 11.6]], 0.7);
      things(s, [['cage-cart', -6.4, 14.8, 2.4, { turn: 'S', name: 'the cage they came for people with' }], ['cart', 6.6, 15, 1.4], ['blankets', 2.4, 14.4, 0.8], ['cult-tent', 12, 16.4, 2.6, { turn: 'S' }], ['sun-banner', 8.6, 18, 0.6, { turn: 'S' }], ['leaning-stakes', -10.6, 7, 0.6], ['leaning-stakes', 10.6, 7, 0.6]]);
    },
    // the old stones of the lamps' story (sim stag.ts): the game draws the ring itself, for its stones break, and the lamps that go out
    oldstones(s) {
      const { gates } = s, turned = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      mark('stag', s.x, s.y);
      // (the first two never break, and stand where neither hides the other)
      [0, 4, 1, 2, 3, 5, 6, 7, 8, 9].forEach((k, n) => mark(`stone-${n}`, ...ring(s, (0.75 + k / 10) * TURN, 14), 1));
      for (let k = 0; k < 5; k++) mark(`glow-${k}`, ...ring(s, (0.8 + k / 5) * TURN, 12.4), 0.8);
      for (let k = 0; k < 8; k++) mark(`wolf-${k}`, ...ring(s, (k / 8 + 0.03) * TURN, 22.8), 0.8);
      // (the one stone with the stag cut in it stands apart, by the way in that shows it best)
      const by = [...gates].sort((a, b) => Math.sin(a) - Math.sin(b))[0];
      const apart = [0.34, -0.34, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2].flatMap((q) => [19.5, 18.4, 21].map((r) => [by + q, r]));
      if (!apart.some(([a, r]) => put('dress.standing-stone', ...ring(s, a, r), 1, { keep: -1, turn: 'S', swap: false, name: 'the stone that stands apart' }))) throw new Error('no place for the stone that stands apart');
      // (the game needs one of the ring's lamps on the land to have its model: it stands by the way in, far enough out that nobody takes it for one that keeps the wolves off)
      const out = [44, 40, 48, 36].flatMap((r) => [0.1, -0.1, 0.16, -0.16, 0.24, -0.24].map((q) => [by + q, r]));
      if (!out.some(([a, r]) => put('dress.lantern-post', ...ring(s, a, r), 1, { keep: 2.6, turn: 'S', name: 'an old lamp on the way in' }))) throw new Error('no place for the lamp on the way to the stones');
      for (let k = 0; k < 22; k++) { const a = (k / 22) * TURN; if (gates.every((g) => turned(a, g) > 0.3)) put('dress.fern', ...ring(s, a, 20.6 + (k % 3)), 0.5, { keep: -1, turn: (k * 137) % 360 }); }
    },
    // the Water class, at a millpond gone dry since its power source was carried out on to the dam (sim lessons.ts): the class stands along the dam, and what it washes away ends in the bed below
    waterclass(s) {
      mark('waterclass', ...beside(s, 0, 9));
      mark('waterclass-crystal', ...beside(s, 0, 17), 1.4); mark('miller-0', ...beside(s, -8.6, 17), 0.8);
      marks(s, 'waterclass', [[-7, 14.6], [-2.6, 15], [2.6, 15], [7, 14.6], [-3.6, 6], [3.6, 6.4], [9.6, 12]]);
      bare(s, 9, [-6, 8], [6, 8.4]);
      fence('dam', [-13, -6, 0, 6, 13].map((d) => beside(s, d, 19 - Math.abs(d) * 0.12)), 'the dam of the millpond', 1, 'field');
      things(s, [['class-timetable', 11.6, 15.4, 1, { turn: 'S' }], ['class-books', -5, 17, 0.6], ['class-books', 5, 17.2, 0.6], ['class-desk', -11, 12.4, 1, { turn: 'S' }], ['stream-boulders', -9.6, 7.6, 1.5], ['fish-trap', 8, 7.4, 0.9]]);
      if (![[0, 27], [14, 24], [-14, 24], [6, 28]].some(([d, o]) => put('house.barn', ...beside(s, d, o), 6, { turn: 'S', look: builders, name: 'the mill, with nothing to drive it' }))) say.push('no mill at the Water class');
    },
    // the Cold class, in the yard before a farm's cheese cellar
    coldclass(s) {
      mark('coldclass', ...beside(s, 0, 9));
      mark('coldclass-crystal', ...beside(s, 0, 16.4), 1.4); mark('dairy-0', ...beside(s, 7.4, 17.6), 0.8);
      marks(s, 'coldclass', [[-6.6, 12.6], [-2.4, 13.4], [2.4, 13.4], [6.6, 12.6], [-5, 6.6], [0, 5.8], [5, 6.6]]);
      bare(s, 11, [-5, 10], [5, 10]);
      things(s, [['class-timetable', -10, 14.6, 1, { turn: 'S' }], ['class-desk', 10, 11.6, 1, { turn: 'S' }], ['class-books', 4.6, 15.6, 0.6], ['class-books', -4.6, 15.4, 0.6], ['barrel', 11.4, 15.4, 0.8], ['baskets', 9, 16.6, 0.9]]);
      if (![[0, 24], [12, 22], [-12, 22]].some(([d, o]) => put('house.shed', ...beside(s, d, o), 5, { turn: 'S', look: builders, name: 'the cheese cellar' }))) say.push('no cellar at the Cold class');
      wall(s, [-15, 5], [-12, 4.8], [-8.6, 5]); wall(s, [8.6, 5], [12, 4.8], [15, 5.2]);
    },
    // archers who failed the test, up on a chalk cliff (mine.mjs cliffAt), and the brutes who carry pupils along the road below
    cliff(s) {
      const on = (d, o) => [s.x + s.ux * d + s.nx * o, s.y + s.uy * d + s.ny * o];
      mark('cliff', s.x, s.y);
      [[-9, 10], [-3, 9.6], [3, 9.6], [9, 10], [4, 0], [9, 1.4], [14, -0.6]].forEach(([d, o], n) => mark(`cliff-${n}`, ...on(d, o), 0.8));
      for (const [d, o] of [[-6, 5.6], [2, 5], [8.4, 5.8]]) put('dress.chalk-boulder-low', ...on(d, o), 1.4, { keep: -9, level: 1.4 });
      put('dress.weapon-rack', ...on(0, 13), 1, { keep: -9, level: 1.2, turn: 'S' });
    },
    // the open mine (mine.mjs), as the test room has it (class-scene.mjs), a shelf a bench
    mine(s) {
      const [cx, cy] = MINE.crystal, on = (x, y) => [s.x + cx + x, s.y + cy + y], foot = MINE.foot - cy, mid = (k) => foot - (k - 1) * MINE.deep - MINE.deep / 2 + 0.6;
      mark('crystal-0', ...on(0, 0), 2.4); mark('vidar-0', ...on(-2.1, 0)); mark('rim-0', ...on(0, 15)); mark('source-0', ...on(14.5, 8), 1.6); mark('gaute-0', ...on(-19, -1), 1); mark('gaute-1', ...on(-16.6, 1.6), 0.8);
      for (let k = 1; k <= 3; k++) mark(`row-${k}`, ...on(0, mid(k)));
      mark('late-0', ...on(-17.4, mid(3))); mark('late-1', ...on(17.4, mid(3))); mark('bell-0', ...on(0, mid(3) - 1)); mark('timetable-0', ...on(8.5, foot + 1.6), 1);
      mark('village-0', s.x + MINE.hamlet[0], s.y + MINE.hamlet[1]);
      for (let k = 0; k < 9; k++) wide.shut(...on(0, foot - k * 1.6), 14);
      for (const [x, y] of [[-18.6, 1.8], [17.8, 0.6], [-18, 7.5], [16.6, 12]]) put(x + y > 10 ? 'dress.chalk-boulder' : 'dress.chalk-boulder-low', ...on(x, y), 1.6, { keep: -9, level: 1.6 });
      // the village under it: a lane of crofts, every one held up on the side it leans to
      const [hx, hy] = [s.x + MINE.hamlet[0], s.y + MINE.hamlet[1]], homes = [['croft', -12, 1, 'S'], ['hut', 0, -4, 'S'], ['croft', 12, 1, 'S'], ['shed', -5, 11, 'S'], ['hut-porch', 9, 12, 'S']];
      let stood = 0;
      for (const [what, x, y, turn] of homes) if ([[0, 0], [2, 0], [-2, 0], [0, 2], [0, 4], [3, 3], [-3, 3]].some(([a, b]) => put(`house.${what}`, hx + x + a, hy + y + b, 4, { turn, look: builders, name: 'a house of the village under the mine' }))) { mark(`slid-${stood}`, hx + x, hy + y); stood++; }
      if (stood < 3) throw new Error(`only ${stood} houses under the mine`);
      mark('poles', hx, hy + 5); mark('poles-0', hx + 1.4, hy + 5, 0.8);
      trodden([[hx - 14, hy + 7], [hx, hy + 6], [hx + 14, hy + 7]], 3, 'the lane under the mine');
    },
    // the lake that brass arms hold open, with the drowned village on its floor (lake-ground.mjs, as the test room has it)
    lake(s) {
      const on = (x, y) => [s.x + x, s.y + y], roll = wide.dice('lake');
      let n = 0;
      const stand = (piece, x, y, more) => objects.push({ id: `lake-${piece.split('.')[1]}-${n++}`, kind: piece.startsWith('setpiece') ? 'setpiece' : 'vignette', piece, at: at(...on(x, y)), front: 'S', ...more });
      layLake({
        mark: (id, x, y) => mark(id, ...on(x, y)), put: stand, changes: (piece, x, y) => stand(piece, x, y, { live: true }),
        house: (building, x, y, front, name, look = 'lake-village') => objects.push({ id: `lake-house-${n++}`, kind: 'building', building, name, at: at(...on(x, y)), front, look }),
        loose: (piece, x, y) => objects.push({ id: `lake-${piece.split('.')[1]}-${n++}`, kind: 'loose', piece, at: at(...on(x, y)), h: +(floor(...on(-62, 0)) - downAt(x, y)).toFixed(2), bearing: Math.floor(roll() * 360) }),
      }, roll);
      objects.push({ id: 'square-round', kind: 'round', name: 'the square, a true circle', centre: at(...on(SQUARE.x, SQUARE.y)), r: SQUARE.r / 2, terrace: `t-drowned-${`${Math.round(s.level - SHORE / 1.5)}`.replace('-', 'm')}` });
      for (const [a, b] of [[-76, -2], [30, 76]]) trodden([on(a, 0), on((a + b) / 2, 0), on(b, 0)], 5.6, 'the road over the lake floor');
      // (nothing else is laid on it)
      for (let y = -60; y <= 60; y += 8) for (let x = -64; x <= 64; x += 8) if (Math.hypot(x, y) < s.r) wide.shut(...on(x, y), 5);
    },
    // the slope before the small fort, laid as the test room has it (sledge-scene.mjs): the wagon waits at its top, the gate is at its foot, and the party is most likely to come out by it
    fort(s) {
      const on = (x, y) => [s.x + x, s.y + y], TOP = -20, GATE = 16.6, WALL = 22, FRONT = { turn: 'S' };
      mark('sledge-top', ...on(0, TOP)); mark('sledge-gate', ...on(0, GATE));
      [[-17, -23], [17, -23]].forEach((p, k) => mark(`hole-${k}`, ...on(...p), 2));
      [[-12, -33.5], [12, -33.5], [-23, -10], [23, -10]].forEach((p, k) => mark(`way-in-${k}`, ...on(...p), 1.5));
      mark('fort-yard', ...on(0, WALL + 9));
      objects.push({ id: 'fort', kind: 'building', building: 'war-fort', name: 'the wall of the fort', at: at(...on(0, WALL)), front: 'S', look: 'mountain-pass' });
      for (let x = -29; x <= 29; x += 3) wide.shut(...on(x, WALL), 2.4);
      // crags and spruces up both sides, as thick as the ground there has room for, and none down the screen, where they would hide it
      const roll = wide.dice('fort');
      for (let y = TOP - 14; y < WALL - 5; y += 5.6) for (const k of [-1, 1]) {
        const x = 26.5 + 1.6 * Math.sin(y * 0.31 + k) + (y > 6 ? 2 : 0);
        put(roll() < 0.6 ? 'dress.crag' : 'setpiece.tree-snowpine', ...on(k * (x + roll()), y), 2, { keep: 0, level: 2, swap: false, turn: Math.floor(roll() * 360) });
        put('setpiece.tree-snowpine', ...on(k * (x + 5 + roll() * 2), y + 2.8), 1.8, { keep: 0, level: 2, swap: false, turn: Math.floor(roll() * 360) });
      }
      for (const [piece, x, y, room, more] of [['barrel', -11, 5.4, 0.7], ['barrel', -12.8, 6.4, 0.7], ['crates', -15, 5.4, 1.1], ['weapon-rack', 10.4, 5.2, 1], ['straw-bales', 14.6, 6, 1.3], ['cauldron', 9, 11, 0.9], ['bench', 12.4, 11.4, 1], ['planks', -17.4, 9.5, 1.2]]) put(`dress.${piece}`, ...on(x, WALL + y), room, { keep: -9, level: 1.2, ...FRONT, ...more });
      const f = on(6.4, WALL + 12); put('dress.mossy-log', ...f, 1.2, { turn: 'E', scale: 0.42, live: true, keep: -9, name: 'a fire' }); mark(`fire-${fires++}`, ...f);
      // (who is in it: the captain by day and night, and the post carrier once it is over)
      mark('eskil', ...on(-6, WALL + 7)); mark('eskil-0', ...on(-6, WALL + 7), 0.8); mark('tormod-there', ...on(-2.6, WALL + 10)); mark('tormod-there-0', ...on(-3.2, WALL + 11), 0.8);
      trodden([on(0, GATE + 6.5), on(0, WALL + 14)], 5, 'the way through the gate'); trodden([on(-9, WALL + 8), on(9, WALL + 9)], 8, "the fort's yard");
    },
    barrow(s) {
      /** u from the middle to the stones, and how many there are: four wizards and a dozen of the dead have to find room inside. */
      const { gates } = s, R = 15, STONES = 14, stoneAt = (n) => ((n + 0.5) / STONES) * TURN;
      mark('barrow', s.x, s.y);
      gates.forEach((g, q) => mark(`barrow-guard-${q}`, ...ring(s, g + 0.15, s.r - 3), 0.8));
      mark('barrow-0', ...ring(s, -Math.PI / 2, 3.6), 0.8);
      [[0.04, 6], [0.46, 6], [0.25, 6]].forEach(([a, d], n) => mark(`barrow-${n + 1}`, ...ring(s, a * TURN, d), 0.8));
      const graves = [[0.14, 9.6], [0.36, 9.6], [0.6, 10], [0.9, 10], [0, 10.4], [0.5, 10.4]];
      round(s, 'barrow-grave', graves, 0.6);
      // the ring, tallest in the north, with stumps to the south, where whole stones would hide the ground from the camera; and what it stands round
      // (the track comes in between two tall ones on either side, or two low ones where that is down the screen; the doorway is too narrow for a wizard to pass, so it stands up the screen where the track doesn't come in)
      const door = [0, 0.4, -0.4, 0.8, -0.8].map((a) => a - Math.PI / 2).find((a) => gates.every((g) => Math.cos(a - g) < Math.cos(0.65)));
      if (door !== undefined) put('dress.stone-doorway', ...ring(s, door, R), 2.4, { keep: -1, turn: 'S', name: 'the doorway of the old ring' });
      s.door = door ?? -Math.PI / 2;
      const open = (a, by) => gates.every((g) => Math.cos(a - g) < Math.cos(0.3 + by)) && (door === undefined || Math.cos(a - door) < Math.cos(by));
      for (const g of gates) for (const q of [-0.3, 0.3]) put('dress.standing-stone', ...ring(s, g + q, R + 0.4), 0.9, { scale: Math.sin(g + q) > 0.6 ? 0.9 : q < 0 ? 1.85 : 1.5, turn: facing(g + q + Math.PI), keep: -1, name: 'a stone of the ring, by the way in' });
      for (let n = 0; n < STONES; n++) { const a = stoneAt(n), up = -Math.sin(a); if (open(a, 0.28)) put('dress.standing-stone', ...ring(s, a, R), 0.9, { scale: up < -0.72 ? 0.7 : (up > 0.85 ? 1.75 : 1.2) + (n % 3) * 0.15, turn: facing(a + Math.PI), keep: -1, name: 'a stone of the old ring' }); }
      // (low stones in a few of the gaps only: the ring is ground to fight over, and a gap that a knight can't pass holds him there)
      for (const n of [1, 6, 8, 12]) { const a = stoneAt(n + 0.5); if (open(a, 0.4)) put(`dress.kerb-${['stub', 'wedge', 'circle'][n % 3]}`, ...ring(s, a, R + 0.8), 0.7, { keep: -1, turn: facing(a + Math.PI) }); }
      put('dress.stone-tomb', s.x, s.y, 1.7, { keep: -1, turn: 'S', name: 'the tomb in the middle' });
      for (const a of [-2.2, -0.94]) put('dress.green-lamp', ...ring(s, a, 7.4), 0.7, { keep: -1, turn: 'S' });
      for (const a of gates.map((g) => (Math.sin(g + 0.44) < Math.sin(g - 0.44) ? g + 0.44 : g - 0.44))) put('dress.green-lamp', ...ring(s, a, R + 5.4), 0.7, { keep: -1, turn: 'S' }); // (well clear of the stone: a body gets wedged between two things that nearly touch)
      trodden([ring(s, 0, 5), ring(s, Math.PI, 5)], 19);
      for (const [a, d] of graves.slice(0, 4)) put('dress.earth-heap-small', ...ring(s, (a + 0.03) * TURN, d + 0.6), 0.6, { scale: 0.6 });
    },
    dig(s) {
      const { gates, track, campAt } = s;
      mark('dig', s.x, s.y);
      gates.forEach((g, q) => mark(`dig-guard-${q}`, ...ring(s, g + 0.15, s.r - 3), 0.8));
      put('setpiece.earth-stones', s.x, s.y, 2.6, { keep: -1, name: 'the power source they are digging out' });
      mark('dig-at-0', s.x, s.y);
      round(s, 'dig', [[0.7, 8.6], [0.85, 8.4], [0.25, 8.4]]); round(s, 'dig-work', [[0.05, 4.4], [0.45, 4.4], [0.25, 4.4]]);
      // (they come from their tents, up the track from either end)
      const come = (q) => track[Math.max(2, Math.min(track.length - 3, campAt + Math.round((q * 36) / 2)))];
      mark('dig-from-0', ...come(1)); mark('dig-from-1', ...come(-1));
      trodden([ring(s, 0, 2.4), ring(s, Math.PI, 2.4)], 14);
      // (two tripods over the work first: the heaps lie where there is room left)
      for (const a of [-2.55, -0.6]) put('dress.tripod', ...ring(s, a, 6.6), 1.3, { keep: -1, turn: 'S' });
      for (let n = 0; n < 9; n++) { const a = (n / 9) * 2 * Math.PI + 0.35; put(n % 3 ? `dress.earth-heap-${n % 2 ? 'big' : 'small'}` : 'dress.quarry-block-cube', ...ring(s, a, 7), n % 3 ? 1.7 : 1, { scale: n % 3 ? 0.9 : 1, keep: -1, turn: facing(a) }); }
      for (const a of [-2.3, -1.6, -0.9]) put('dress.cult-tent', ...ring(s, a, 14.4), 2.6, { turn: 'S' });
      put('dress.sun-banner', ...ring(s, -0.62, 13), 0.6, { turn: 'S' });
      for (const [piece, a, d, r] of [['quarry-wagon', 2.5, 12, 1.8], ['quarry-stack', 0.7, 12.5, 1.6], ['supply-table', -2.9, 11.6, 1.1], ['lamp-post', -0.4, 11.4, 0.8], ['rope-coil', 0.3, 9, 0.6]]) put(`dress.${piece}`, ...ring(s, a, d), r, { turn: 'S' });
      gates.forEach((g) => { for (const q of [-0.2, 0.2]) put('dress.standing-torch', ...ring(s, g + q, s.r - 5), 0.7, { keep: 0 }); });
    },
    // the pit of the spare sun (sim sun.ts): the hole, the mirrors, the platform and the crane are the game's own, as in the fight's own room (pit-scene.mjs, the same places round its middle)
    pit(s) {
      const on = (x, y) => [s.x + x, s.y + y], dais = [1.5, 11.5], mirrors = [[-14.5, 3], [15, -1.5], [-7.5, -11.5]];
      wide.shut(...on(0, 0), 9.6); mark('pit', ...on(0, 0)); mark('dais', ...on(...dais), 2.4);
      mirrors.forEach(([x, y], k) => { const d = Math.hypot(x - dais[0], y - dais[1]), far = 1 + 2.5 / d; mark(`mirror-${k}`, ...on(x, y), 1.8); mark(`priest-${k}`, ...on(dais[0] + (x - dais[0]) * far, dais[1] + (y - dais[1]) * far), 0.8); });
      mark('crane', ...on(9.6, -7.4), 2.6);
      [[-13, -15.5], [14, -15], [-23, 5], [23, 7]].forEach((p, k) => mark(`pit-way-${k}`, ...on(...p), 1.2));
      // Ragna has gone as far from it as the stones she wants back; and his table, with a letter on it
      mark('ragna', ...on(13, 20.4)); mark('calm-ragna-0', ...on(13, 20.4), 0.8); mark('letter', ...on(-10, 15.4));
      for (const [piece, x, y, room, more] of [['letter-desk', -10, 15.4, 1.8, { turn: 'S', name: "the high priest's table" }], ['quarry-block-pair', 16.6, 19.4, 1.4], ['quarry-block-long', 17, 23, 1.4], ['quarry-block-cube', 13.4, 23.6, 1], ['planks', -10.5, -14.4, 1.8], ['crates', 9.6, -14.4, 1.1], ['barrel', 11.8, -13.4, 0.7], ['cult-tent', -21, -8, 2.6, { turn: 'S' }], ['cult-tent', -19, -14, 2.6, { turn: 'S' }], ['cult-tent', 20.5, -9, 2.6, { turn: 'S' }], ['sun-banner', -17, -5, 0.6, { turn: 'S' }], ['sun-banner', 19, 1.6, 0.6, { turn: 'S' }]]) put(`dress.${piece}`, ...on(x, y), room, { keep: -9, level: 1.2, turn: 'S', ...more });
      // trees and crags up the screen and at the sides, none below, where they would stand before the camera
      const roll = wide.dice('pit');
      for (let k = 0; k < 30; k++) { const a = Math.PI * (0.95 + (1.1 * k) / 29), far = 27.5 + roll() * 2 + (k % 2) * 3; put(k % 5 === 1 ? 'dress.crag' : 'setpiece.tree-tall', ...on(Math.cos(a) * far, Math.sin(a) * far), 1.8, { keep: 0, level: 2, swap: false, turn: Math.floor(roll() * 360) }); }
    },
    town() {
      const town = spot.town;
      mark('town', town.x, town.y);
      [[0, 8.5], [-15, -3.4], [15, 3.4], [-28, 3.4], [29, -3.4]].forEach(([d, o], i) => { const [x, y] = beside(town, d, o); mark(`lamp-${i}`, x, y, 1); if (!i) objects.push({ id: 'town-lamp', kind: 'loose', piece: 'dress.iron-street-lamp', at: at(x, y), h: floor(x, y), live: true }); }); // (before the houses, which keep off them: a lamp nobody can walk up to can't be lit)
      for (const [q, [d, o]] of [[-3.4, 6.6], [3.4, 6.6], [3, 10.2], [-3, 10.2]].entries()) mark(`folk-${q}`, ...beside(town, d, o), 0.6);
      const inTown = houses(town, 12, wide ? ['inn', ...TOWN.filter((k) => k !== 'inn')] : TOWN, 11, { name: 'a house of the shadow town', look: 'dark-town' });
      // (those who are there by day, the mayor first, where the town's own stand at night; and the innkeeper before his door)
      for (const [q, [d, o]] of [[3, 10.2], [-3.4, 6.6], [3.4, 6.6], [-3, 10.2]].entries()) mark(`townsman-${q}`, ...beside(town, d, o));
      const inn = stood.find((h) => h.s === town && h.building === 'inn');
      if (inn) for (const id of ['inn', 'inn-0']) mark(id, inn.x + inn.out[0] * (inn.r + 1.8), inn.y + inn.out[1] * (inn.r + 1.8), 0.8);
      // the shades come out from between the houses, wherever there is room for one
      for (let q = 0, a = 0.3; q < 12 && a < 20; a += 0.37) { const p = ring(town, a, town.r - 3 - (q % 3) * 3); if (clear(...p, 1.2) && even(...p, 1)) mark(`shade-${q++}`, ...p, 0.8); }
      for (const [d, o, piece] of [[-7, -8, 'dress.cart'], [8, -8.5, 'dress.crates'], [-10, 7.5, 'dress.bench']]) put(piece, ...beside(town, d, o), 1.2);
      for (const [piece, d, o] of [['lamplighter-ladder', 2.6, 8.8], ['dead-lanterns', -4, -7], ['lantern-cart', 21, 10], ['dead-lanterns', -20, -7]]) nearby(piece, beside(town, d, o), piece === 'lantern-cart' ? 2.2 : 1.3);
      say.push(`${inTown} houses in the town`);
      trodden([beside(town, -12, 3), beside(town, 12, 3)], 11);
    },
  };
  // the end of the road: the land's own village, whoever has it
  const theEnd = (hub) => {
    // (the first keeps the names the roads have; in a land with more of them each has its own: trip-stops.ts castFor)
    const { own } = hub, calm = hub.id.startsWith('calm'), of = hub === hubs[0] && !calm ? '' : `${hub.id}-`;
    mark(hub.id, hub.x, hub.y);
    if (wide?.trouble === 'bell' && hub.id === 'village') bellStore(hub, { put, mark, clear, even, roadNear, halfOf, wide, trodden, objects, at });
    if (!put('dress.draw-well', ...beside(hub, -8, 8), 2) && wide && !nearby('draw-well', beside(hub, -6, 7), 2, {}, 15)) throw new Error('a village with no room for its well');
    for (const [q, [d, o]] of [[-6, 4.5], [-12, -5], [-20, 4.5], [5, 4], [14, -4.5], [2, -5.5], [21, 4], [-27, -4]].entries()) mark(`${of}villager-${q}`, ...beside(hub, d, o), 0.8);
    // the goblins who have come down on it: three at the first houses, the rest in the square
    if (!calm) for (const [q, [d, o]] of [[-38, 1.5], [-36, -2], [-33, 3], [-11, 1.5], [-9, -3], [-13, -1], [-3, 4], [-4, 0], [-1, -4]].entries()) mark(`${of}raid-${q}`, ...beside(hub, d, o), 0.8);
    if (hub.id === 'village') drum(hub, beside(hub, -12, 6), beside(hub, 2, 8), beside(hub, -14, -7));
    let inVillage = 0;
    if (wide) {
      const { short, ...got } = layVillage({ ...wide, hub, arms: wide.arms(hub), kinds: ['inn', 'farmhouse', 'croft', 'smithy', 'farmhouse', 'corner', 'hut', 'farmhouse', 'croft', 'shed', 'farmhouse', 'hut', 'corner', 'croft'], builders, halfOf, put, fence, objects, at, roadNear, trackNear, trodden, rnd: wide.dice(hub.id), robbed: hub.robbed });
      inVillage = got.plots;
      say.push(`${hub.id}: ${JSON.stringify(got)}${short.length ? ` NO ROOM for ${short.join(', ')}` : ''}`);
    } else {
      for (const l of own.lots) { const b = { inn: 'inn', chapel: 'corner', smithy: 'smithy', barn: 'barn' }[l.kind] ?? ['farmhouse', 'croft', 'farmhouse', 'corner'][inVillage % 4]; if (put(`house.${b}`, l.x, l.y, 5, { look: builders, turn: (180 - l.f * 180 / Math.PI + 360) % 360, name: `the village's ${l.kind}` })) inVillage++; }
      inVillage += houses(hub, 10, HOUSES, 11, { name: 'a village house', look: builders });
      // two huts of wood among them, where there is room
      for (let a = 0.7, got = 0; a < 60 && got < 2; a += 1.1) if (put('house.hut', ...ring(hub, a, 16 + Math.floor(a / 6.3) * 3), 4.6, { turn: 'S', look: builders, name: 'a hut of the village' })) { got++; a += 2.2; }
      for (const f of own.fields) put(['setpiece.field-wheat', 'setpiece.field-greens', 'setpiece.field-beans'][f.crop], f.x, f.y, 9, { level: 8.6, turn: Math.abs(Math.sin(f.f)) > 0.7 ? 'S' : 'E' });
    }
    for (const d of [-26, -14, 0]) put('dress.lamp-post', ...beside(hub, d, 4.2), 0.6, { keep: 1 });
    for (let d = -44, got = 0; d < 0 && got < 3; d += 2) if (put('dress.lamp-post', ...beside(hub, d, -5.4), 0.8, { keep: 1 })) { got++; d += 8; }
    for (const [piece, d, o, r] of [['signpost', -30, 5, 1.3], ['feast-table', 3, 9, 2.6], ['feast-table', -20, 9.6, 2.6]]) nearby(piece, beside(hub, d, o), r);
    // what they grow, fenced towards the road, beside the farmhouses
    if (!wide) for (const [d, o] of [[-18, 13], [-30, -13], [14, 13], [-24, 21], [22, -14]]) if (put('dress.cabbage-bed', ...beside(hub, d, o), 2.4, { keep: 1, turn: 'S' })) for (const [x, y] of [[-2.3, 3.4], [2.3, 3.4]]) { const [px, py] = beside(hub, d, o); put('dress.rail-fence', px + x, py + y * Math.sign(o), 0.5, { keep: 0, turn: 'S' }); }
    // whoever comes later comes from outside, by the ways there are
    let from = 0;
    if (!calm) for (let a = 0.4; a < 40 && from < 3; a += 2.1) { const p = ring(hub, a, hub.r - 8 - (Math.floor(a / 6.3) % 6) * 5); if (clear(...p, 1.4) && even(...p, 1.4)) mark(`${of}raid-from-${from++}`, ...p); }
    trodden([beside(hub, -8, 2), beside(hub, 8, 2)], 15, 'the square');
    say.push(`${inVillage} in the village`);
  };
  // (the track's stop first, and where a runner or a patrol goes before anything can stand in the way)
  for (const s of spots) if (s.track) LAY[s.id](s);
  for (const s of spots) if (!s.track && !hubs.includes(s)) LAY[s.id](s);

  /** What a clearing beside the road can have in it: nobody to fight, and a reason to have left the road. [u to the right of its middle, u below it] */
  const FINDS = {
    stones(put1, g) {
      for (let q = 0; q < 7; q++) if (q !== 2) put1('dress.standing-stone', Math.cos((q / 7) * 2 * Math.PI) * 6.4, Math.sin((q / 7) * 2 * Math.PI) * 6.4, 1, { turn: ((q / 7) * 360 + 270) % 360, scale: [1.25, 1, 1.4, 1.1, 0.8, 1, 1.3][q], name: 'a stone of the old ring' });
      kerb([0, 1, 3, 4, 5, 6].map((q) => (q / 7) * TURN), 6.4, ['circle', 'chipped', 'wedge', 'stub', 'spiral', 'stub'], (piece, x, y, r, more) => { if (Math.hypot(x, y) > 5) put(piece, g.x + x, g.y + y, 0.7, { keep: -99, level: 1.6, ...more }); }); // (the ring's fallen stone leaves its gap open)
    },
    boat(put1) {
      put1('dress.old-boat', 0, -1, 2, { turn: 250, name: 'a boat, far from any water' });
      for (const [x, y] of [[-3.6, 1.6], [3.6, -3.4]]) put1('setpiece.meadow-flowers', x, y, 1);
      put1('setpiece.tree-birch', -6, -6, 1.6);
    },
    orchard(put1) {
      for (const [x, y] of [[-8.4, 0], [-4.2, -1.6], [4.2, -1.6], [8.4, 0], [-4.4, -7.6], [0, -8.4], [4.4, -7.6]]) put1('setpiece.tree-cherry', x, y, 1.6, { scale: 0.8 });
      put1('dress.mossy-log', 0, -3.4, 1.2, { front: 'S', scale: 0.8 });
    },
    farm(put1, g) {
      // a farm nobody lives on: its yard's walls, the grown-in floor of its house, its well, and the barrow where somebody dropped it
      const at1 = (list) => list.map(([x, y]) => [g.x + x, g.y + y]);
      fence('field-wall', at1([[-8, 2.4], [-8, -7], [-2, -8.6]]), "a farmyard's wall", 0.9, 'field'); fence('field-wall', at1([[2.4, -8.6], [8, -6.6], [8, 1]]), "a farmyard's wall", 0.9, 'field');
      put1('dress.draw-well', -3.6, -4, 1.6); put1('dress.tipped-barrow', 3, 0.4, 2, { turn: 200 }); put1('dress.quarry-rubble', 5, -5, 1.4, { scale: 0.8, name: 'what is left of the house' }); put1('setpiece.tree-oak', 0.6, -6, 2, { scale: 0.8 });
    },
    statue(put1) {
      put1('dress.statue-founder', 0, -4, 1.8, { front: 'S', scale: 1.4, name: 'a statue the wood has grown round' });
      for (const [x, y, t] of [[-5.4, -6.6, 'pine'], [5, -7, 'birch'], [-8.4, -2, 'birch'], [8.4, -3.4, 'pine']]) put1(`setpiece.tree-${t}`, x, y, 1.6);
      put1('dress.mossy-log', 5, 0, 1.2, { front: 'S', scale: 0.8 });
    },
    graves(put1) {
      // a family under one tree, and somebody still brings flowers
      put1('setpiece.tree-oak', 0, -7.2, 2);
      [['round', -4, -2.6, 170], ['cross', -1.5, -3, 183], ['broken', 1.3, -2.5, 176], ['round', 4.4, -3.2, 192]].forEach(([h, x, y, turn]) => put1(`dress.headstone-${h}`, x, y, 0.7, { turn, name: 'a headstone' }));
      put1('setpiece.meadow-flowers', -6.6, -1.6, 0.8); put1('dress.mossy-log', 6.6, 0.6, 1.2, { front: 'W', scale: 0.8, name: 'a log to sit on' });
    },
    fireside(put1, g) {
      // somebody sleeps here, and has only just gone
      put1('dress.mossy-log', 0, 0, 1.4, { front: 'E', scale: 0.42, live: true, name: 'a fire' }); mark(`fire-${fires++}`, g.x, g.y); trodden([[g.x - 0.6, g.y], [g.x + 0.6, g.y]], 5);
      put1('dress.mossy-log', -3.6, -1, 1.2, { front: 'E', scale: 0.8 }); put1('dress.mossy-log', 3.4, 1.6, 1.2, { front: 'W', scale: 0.8 }); put1('dress.cart', 3.6, -4.6, 1.4, { front: 'S' }); put1('dress.barrel', -3, -4.6, 0.8);
      put1('setpiece.tree-pine', -7, -6, 1.6); put1('setpiece.tree-pine', 7.6, -5.6, 1.6);
    },
    doorway(put1) {
      // a doorway with nothing on either side of it
      put1('dress.stone-doorway', 0, -3, 1.8, { front: 'S', name: 'a doorway with no house' });
      put1('dress.standing-stone', -5.6, -4.6, 1, { turn: 250, scale: 0.8 }); put1('dress.standing-stone', 5.6, -4.2, 1, { turn: 290, scale: 0.7 }); put1('dress.quarry-rubble', 6.4, 1.6, 1.4, { scale: 0.7, name: 'fallen stones' });
      put1('setpiece.tree-oak', -7.4, -8, 1.8); put1('setpiece.meadow-flowers', -2.6, 0.6, 0.8);
    },
    feast(put1) {
      // tables laid in the wood, and nobody at them
      put1('dress.feast-table', -2.8, -2.4, 1.8, { front: 'S', name: 'a table laid for guests' }); put1('dress.stew-table', 3.4, -2, 1.9, { turn: 160, name: 'a table laid for guests' });
      put1('dress.lantern-post', -6.8, -4, 0.8); put1('dress.lantern-post', 7.2, -4, 0.8); put1('dress.barrel', 0.2, -5.8, 0.8); put1('setpiece.tree-cherry', -10, -6.4, 1.6, { scale: 0.9 }); put1('setpiece.tree-cherry', 10.4, -6.8, 1.6, { scale: 0.9 });
    },
    throne(put1) {
      // somebody was king here for a while
      put1('dress.chair-throne', 0, -4, 1.4, { front: 'S', name: 'a throne of chairs' });
      put1('dress.skull-pole', -3.4, -4.4, 0.7); put1('dress.skull-pole', 3.4, -4.4, 0.7); put1('dress.cauldron', -5.4, 0.4, 1.2); put1('dress.crates', 5.6, -1, 1.2); put1('setpiece.tree-pine', -7.4, -7, 1.6);
    },
    hermit(put1, g) {
      // somebody lives here by themselves, and is out
      put1('house.hut', -1, -5.4, 4, { turn: 'S', look: 'old-wood', name: 'a hut in the wood' }); put1('dress.cabbage-bed', 7.4, -0.8, 1.8, { front: 'S' }); put1('dress.draw-well', -8.6, 0.4, 1.4);
      trodden([[g.x - 2.4, g.y - 1], [g.x + 2.4, g.y - 1]], 7);
    },
    lanterns(put1) {
      // where the lamps of some road were taken when they went out
      put1('dress.lantern-cart', 0, -3.4, 2.2, { turn: 158, name: 'a cart of street lanterns, gone out' }); put1('dress.dead-lanterns', -4.6, -2.2, 1.2, { front: 'S', scale: 0.7 }); put1('dress.dead-lanterns', 4.4, -1.6, 1.2, { front: 'E', scale: 0.6 }); put1('dress.lantern-post', 2.6, -5.4, 0.8);
      put1('setpiece.tree-birch', -7, -7, 1.6); put1('setpiece.tree-birch', 6.4, -7.4, 1.6);
    },
    outpost(put1, g) {
      // a goblin watch that nobody relieved
      put1('dress.lookout', -4, -4.6, 2.2, { front: 'S', name: 'an old lookout' }); put1('dress.goblin-tent', 4, -4.4, 2.2, { front: 'S' }); put1('dress.skull-pole', 7.4, -0.4, 0.7); put1('dress.barrel', 0, -5.6, 0.8);
      trodden([[g.x - 2, g.y - 0.6], [g.x + 2, g.y - 0.6]], 7);
    },
    practice(put1, g) {
      // somebody comes here to hit things
      put1('dress.training-dummy', -3.4, -3, 0.9, { front: 'S' }); put1('dress.training-dummy', 0.6, -4.2, 0.9, { front: 'S' }); put1('dress.weapon-rack', 5.2, -4, 1.4, { front: 'S' }); put1('dress.straw-bales', -7, -1, 1.6, { front: 'E' }); put1('dress.camp-stool', 4.6, 0.4, 0.6);
      trodden([[g.x - 3, g.y - 1.6], [g.x + 1.6, g.y - 1.6]], 6);
    },
    robbed(put1, g) {
      // a grave that was opened, and the coffin they found too heavy
      put1('dress.open-grave', -2.4, -3, 1.8, { front: 'S' }); put1('dress.stone-tomb', 3, -2.6, 2.2, { turn: 200, name: 'a stone coffin' }); put1('dress.headstone-cross', -2.4, -5.8, 0.7, { turn: 176, name: 'a headstone' }); put1('dress.earth-heap-small', -6, -2, 1.2);
      put1('setpiece.tree-oak', 5.6, -8, 1.8);
    },
  };
  /** The merchant's camp, in one clearing of some roads: a wagon. The game draws the merchant, the guard and the horse, which stands 7 u right of it (sim merchant.ts). */
  const merchant = (put1, g) => {
    put1('dress.cover-wagon', 0, -3.6, 3.6, { front: 'S', name: "a merchant's wagon" }); mark('merchant-at', g.x, g.y - 3.6); mark('merchant', g.x - 0.6, g.y + 0.6);
    trodden([[g.x - 4, g.y], [g.x + 4, g.y]], 11);
  };
  const left = Object.keys(FINDS);
  glades.forEach((g, n) => {
    const find = n === sells ? 'merchant' : left.splice(Math.floor(dice() * left.length), 1)[0];
    mark(`glade-${n}`, g.x, g.y + 5);
    // (the path to it, trodden by whoever else has found it)
    const path = (pts) => { if (pts.length > 1) objects.push({ id: `glade-path-${n}`, kind: 'wear', name: 'a path into the wood', w: 1.6, pts: pts.map((p) => at(...p)) }); };
    if (!g.path) path([0, 5, 10, 15, 20].map((d, q) => [g.on[0] + g.nx * d + Math.sin(q * 1.7 + n) * (q ? 0.9 : 0), g.on[1] + g.ny * d]));
    (find === 'merchant' ? merchant : FINDS[find])((piece, x, y, r = 1, { front, ...more } = {}) => { if (!put(piece, g.x + x, g.y + y, r, { keep: -99, level: 1.6, ...(front ? { turn: front } : {}), ...more }) && !piece.startsWith('setpiece.')) throw new Error(`no room for ${piece} at the ${find}`); }, g);
    if (g.path?.length) {
      // (its last stretch goes in among what lies there, as near the middle as there is room to stand)
      const mid = [g.x, g.y], from = g.path.at(-1), cost = (x, y) => (dist([x, y], from) < 3 || (dist([x, y], mid) < g.r + 1 && clear(x, y, 0.4)) ? 1 : Infinity); // (the path's own ground is taken, by itself)
      const far = dist(from, mid), straight = Array.from({ length: Math.max(1, Math.round(far) - 2) }, (_, q) => [from[0] + ((mid[0] - from[0]) * q) / far, from[1] + ((mid[1] - from[1]) * q) / far]);
      let inside = straight.every((p) => cost(...p) === 1) ? straight : null;
      for (const near of [3, 5, 7, 9]) inside ??= cheapest({ from, step: 1, most: 40, done: (x, y) => dist([x, y], mid) < near, cost });
      path([...g.path, ...smooth((inside ?? []).slice(1), 4).filter((_, q, all) => q % 2 || q === all.length - 1)]);
    }
    say.push(find);
  });
  hubs.forEach(theEnd);
  return say.length ? `, ${say.join(', ')}` : '';
}
