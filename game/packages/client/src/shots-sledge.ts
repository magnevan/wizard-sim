/**
 * The warlord's wagon before the fort, played for a still (shots.ts `war`, sim sledge.ts) until it has come to `to`, then `ticks` on. The
 * party stands beside it, or out of its way as it slides; nobody of them is hurt. The later parts begin at their own checkpoints (&at=).
 */
import { BUCKET_DOES, EL, MAX_BODIES, MAX_SEATS, bucketNow, floorDisc, isBucketer, NO_INPUT, SIDE, SLEDGE_DOES, SLEDGE_PHASE, markerOf, moment, setIce, setSledge, step, warNow, warSite, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

/** The places on the way to it that have a still of their own, by their marker. */
const ROAD = ['straw', 'waterhole', 'overlook', 'bridge', 'drill', 'tarn'];
export type WarMoment = 'tormod' | 'straw' | 'tarn' | 'waterhole' | 'overlook' | 'bridge' | 'drill' | 'place' | 'eskil' | 'letter' | 'line' | 'top' | 'worn' | 'slides' | 'rams' | 'hauled' | 'open' | 'wreck' | 'foot' | 'winds' | 'swing' | 'coat' | 'pours' | 'throws' | 'home' | 'pot';

export function stageWar(w: World, view: View3D, to: WarMoment, ticks: number): () => void {
  const b = w.bodies, now = () => warNow(w)!, top = markerOf(w.def, 'sledge-top')!, gate = markerOf(w.def, 'sledge-gate')!;
  const put = (s: number, x: number, y: number, look: number): void => { if (!w.seats.active[s]) return; b.x[s] = x; b.y[s] = y; b.face[s] = look; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; };
  const eskil = markerOf(w.def, to === 'tormod' ? 'tormod-0' : 'eskil'), there = ROAD.includes(to) ? markerOf(w.def, to) : undefined; let waited = 0;
  const next = (): void => {
    const q = now();
    if ((to === 'eskil' || to === 'tormod') && eskil) { const far = waited++ < 150 ? 45 : 0; put(0, eskil.x + 3, eskil.y + 1 + far, 0.5); put(1, eskil.x + 1, eskil.y + 3.4 + far, 0.75); }
    // (its people come while nobody is near)
    else if (there) { const far = waited++ < 150 ? 45 : 0; put(0, there.x, there.y + 9 + far, 0.75); put(1, there.x + 2.4, there.y + 9.6 + far, 0.75); if (to === 'tarn' && waited === 168) floorDisc(w, there.x + 1, there.y - 1, 3.4, EL.fire); }
    else if (to !== 'place') {
      if (q.phase === SLEDGE_PHASE.waits) put(0, top.x, gate.y - 12, 0.75);
      else if (q.phase === SLEDGE_PHASE.lines) { put(0, top.x - 3, gate.y - 1, 0.75); put(1, top.x + 3, gate.y - 1, 0.75); }
      else if (q.phase === SLEDGE_PHASE.wagon) { put(0, q.x - 6.2, Math.max(q.y, top.y + 6), 0); put(1, q.x + 6.2, Math.max(q.y, top.y + 6) + 1, 0.5); }
      else if (q.phase === SLEDGE_PHASE.foot) { put(0, b.x[q.lord] - 1.6, b.y[q.lord] + 5, 0.7); put(1, b.x[q.lord] + 6, b.y[q.lord] + 1, 0.5); }
    }
    if (to === 'throws') for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isBucketer(w, i) && bucketNow(w, i).full) put(0, b.x[i] + 1.6, b.y[i] + 0.8, 0.5);
    if (to === 'worn' || to === 'pours') { setIce(w, SIDE.west, 0.3); setIce(w, SIDE.east, 0.9); setIce(w, SIDE.front, 0.6); }
    if (to === 'open') { setIce(w, SIDE.west, 0.3); setIce(w, SIDE.east, 0, { open: true, broken: true }); setIce(w, SIDE.front, 1); }
    if (to === 'wreck' && q.phase === SLEDGE_PHASE.wagon && q.t > 60) for (const k of [SIDE.west, SIDE.east, SIDE.front]) setIce(w, k, 0, { open: true });
    if (to === 'coat' && q.phase === SLEDGE_PHASE.foot) setIce(w, SIDE.coat, 0.3);
    if ((to === 'home' || to === 'pot') && q.phase === SLEDGE_PHASE.foot && !moment(w) && q.t > 5) { setIce(w, SIDE.coat, 0, { open: true }); b.hp[q.lord] = 1; }
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(w);
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
  };
  const come = (): boolean => {
    const q = now();
    if (there) return waited > 170;
    switch (to) {
      case 'place': return true;
      case 'eskil': case 'tormod': return !eskil || waited > 260;
      case 'letter': return !!moment(w);
      case 'line': return q.phase === SLEDGE_PHASE.lines && q.marching > 0 && !moment(w);
      case 'top': case 'worn': return q.phase === SLEDGE_PHASE.wagon && q.t > 5 && !moment(w);
      case 'pours': case 'throws': return q.phase === SLEDGE_PHASE.wagon && !moment(w) && Array.from(b.kind, (_, i) => i).some((i) => isBucketer(w, i) && bucketNow(w, i).does === (to === 'pours' ? BUCKET_DOES.pours : BUCKET_DOES.throws));
      case 'slides': return q.does === SLEDGE_DOES.slides;
      case 'rams': return q.gate < 3;
      case 'hauled': case 'open': return q.does === SLEDGE_DOES.hauled;
      case 'wreck': case 'foot': case 'coat': return q.phase === SLEDGE_PHASE.foot && q.t > 5 && !moment(w);
      case 'winds': return q.phase === SLEDGE_PHASE.foot && q.swing > 0;
      case 'swing': return q.phase === SLEDGE_PHASE.foot && q.swing >= 1;
      case 'home': return q.phase === SLEDGE_PHASE.won;
      default: return q.phase === SLEDGE_PHASE.won && !moment(w) && q.t > 200;
    }
  };
  // (a land has no checkpoints of its own for this fight: the round it is about begins as soon as somebody stands there)
  const round = !w.trip ? 0 : ['top', 'worn', 'slides', 'rams', 'hauled', 'open'].includes(to) ? SLEDGE_PHASE.wagon : ['wreck', 'foot', 'winds', 'swing', 'coat', 'home', 'pot'].includes(to) ? SLEDGE_PHASE.foot : 0;
  if (round) { for (let k = 0; k < 600 && now().phase !== SLEDGE_PHASE.lines; k++) next(); setSledge(w, warSite(w), round); }
  for (let k = 0; k < 6000 && !come(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return () => next();
}
