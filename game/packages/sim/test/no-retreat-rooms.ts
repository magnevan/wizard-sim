/** The first prepared road with each of the fights you can't walk away from laid on it. (Only dealt wide lands have them.) */
import { markerOf, registerRoom } from '../src';
import { room } from './trip-walk';

/** The first prepared road with the stop laid on it: at `way-4`, dragged along to `way-5` and `way-6`, or back to `way-3` and `way-2`. (Only dealt wide lands have it.) */
export const SLEDGE = 'trip-carried';
{
  const def = room(1).def, way = (n: number) => markerOf(def, `way-${n}`)!, mid = way(4), marks = [{ ...mid, id: 'carried' }, { ...way(3), id: 'before-carried' }, { ...way(5), id: 'behind-carried' }];
  for (let n = 0; n < 7; n++) marks.push({ ...mid, id: `carried-${n}`, x: mid.x + 2 + (n >> 1), y: mid.y + (n % 2 ? 1.5 : -1.5) });
  [-1, 1].forEach((q, side) => { for (let n = 0; n < 8; n++) { const u = (n + 1) / 4, a = way(4 + q * Math.floor(u)), b = way(4 + q * Math.min(2, Math.floor(u) + 1)), k = u % 1; marks.push({ ...mid, id: `haul-${side}-${n}`, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); } });
  registerRoom(SLEDGE, { ...def, id: SLEDGE, markers: [...def.markers.filter((m) => !/^(cutters|camp|trap|fire|town|village)$/.test(m.id)), ...marks] });
}

/** The same road with a ring of stones at `way-4`, 22 u from its middle. */
export const RING = 'trip-stones';
{
  const def = room(1).def, way = (n: number) => markerOf(def, `way-${n}`)!, mid = way(4), at = (id: string, a: number, d: number) => ({ ...mid, id, x: mid.x + Math.cos(a) * d, y: mid.y + Math.sin(a) * d }), marks = [{ ...mid, id: 'stones' }, at('before-stones', Math.PI, 32), at('behind-stones', 0, 32)];
  for (let n = 0; n < 14; n++) marks.push(at(`thorn-${n}`, (n / 14) * 2 * Math.PI, 22));
  for (let n = 0; n < 12; n++) marks.push(at(`stones-grave-${n}`, n * 2.4, 8 + (n % 3) * 3));
  marks.push(at('stones-knight-0', 0.3, 12), at('stones-knight-1', 3.4, 12));
  registerRoom(RING, { ...def, id: RING, terrain: def.terrain.map((row) => '.'.repeat(row.length)), rock: [], propRock: [], markers: [...def.markers.filter((m) => !/^(cutters|camp|trap|fire|town|village)$/.test(m.id)), ...marks] });
}

/** The same road with the gate north of `way-4`: the stone 6 u from the road, the doors 13 u, the chest 17. */
export const GATED = 'trip-hold';
{
  const def = room(1).def, way = markerOf(def, 'way-4')!, y = way.y - 6, at = (id: string, dx: number, dy: number) => ({ ...way, id, x: way.x + dx, y: y + dy });
  registerRoom(GATED, { ...def, id: GATED, markers: [...def.markers.filter((m) => !/^(cutters|camp|trap|fire|town|village)$/.test(m.id)), at('hold', 0, 0), at('before-hold', -24, 6), at('behind-hold', 24, 6), at('hold-door-0', -2, -7), at('hold-door-1', 2, -7), at('hold-chest', 0, -11), ...[0, 1, 2, 3].map((n) => at(`hold-from-${n}`, n % 2 ? 27 : -27, n < 2 ? 6 : 2))] });
}

/** The same road with the bridge's stop on it. The walls beside it are the generator's; what is tested here is who comes, when and from where. */
export const BRIDGED = 'trip-bridge';
{
  const def = room(1).def, way = (n: number) => markerOf(def, `way-${n}`)!, mid = way(4), marks = [{ ...mid, id: 'bridge' }, { ...way(3), id: 'before-bridge' }, { ...way(5), id: 'behind-bridge' }, { ...way(3), id: 'bridge-from-0' }, { ...way(5), id: 'bridge-from-1' }];
  registerRoom(BRIDGED, { ...def, id: BRIDGED, markers: [...def.markers.filter((m) => !/^(cutters|camp|trap|fire|town|village)$/.test(m.id)), ...marks] });
}
