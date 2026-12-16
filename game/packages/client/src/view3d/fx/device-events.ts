import {
  DEVICE,
  EL,
  EV,
  MAX_DEVICES,
  N_EL,
  compile,
  elementName,
  glyphRadiusOf,
  queueFromCounts,
  type SimEvent,
  type SpellSpec,
  type World,
} from '@wizard-sim/sim';

/** Only the view's event copies carry a payload. Sound and Sigil's own trigger read the original events. */
type Release = SimEvent & { payload?: SpellSpec };
export const devicePayload = (e: Release) => e.payload;
export const steamCore = (w: World, k: number) =>
  !!(w.devices.els[k * N_EL + EL.fire - 1] && w.devices.els[k * N_EL + EL.water - 1] && !w.devices.heal[k]);

interface Slot {
  tick: number;
  born: number;
  kind: number;
  charges: number;
  end: number;
}

/** Remember the type and charge count across the step that clears a slot. Structures leaves
 * its runes and endpoints intact. A line can end at (0,0), just like a point glyph. */
export class DeviceEvents {
  private readonly slots: Slot[][] = Array.from({ length: MAX_DEVICES }, () => []);

  private lastTick = -1;

  rewind(tick: number) {
    this.lastTick = tick;
    for (const row of this.slots) {
      while (row.length && row[row.length - 1].tick > tick) row.pop();
      const last = row.at(-1);
      if (last && last.end > tick) last.end = Infinity;
    }
  }

  afterStep(w: World, standin: { sigil: boolean; orbit: boolean }): World {
    const d = w.devices,
      events = w.events,
      tick = w.clock[0];
    if (tick <= this.lastTick) this.rewind(tick - 1);
    this.lastTick = tick;
    let copy: (Release | null)[] | undefined;
    // Devices fire in slot order, once per slot per tick.
    let cursor = 0;
    for (let k = 0; k < MAX_DEVICES; k++) {
      const row = this.slots[k],
        kind = d.type[k];
      if (tick % 60 === 0) while (row.length && row[0].end < tick - 180) row.shift();
      const prev = row.at(-1);
      if (!kind && !prev && !d.phase[k]) continue;
      if (prev && prev.end === Infinity && prev.born === d.born[k] && prev.kind === kind && prev.charges === d.charges[k]) continue;
      if (prev && prev.end === Infinity) prev.end = tick;
      if (kind === DEVICE.glyph || kind === DEVICE.lineglyph || kind === DEVICE.orbital)
        row.push({ tick, born: d.born[k], kind, charges: d.charges[k], end: Infinity });
      const before = prev?.end === tick && prev.born === d.born[k] ? prev.kind : DEVICE.none;
      const owner = d.owner[k],
        look = d.look[k];
      // A new orbital can spend its last charge on the casting step.
      const newborn = d.born[k] === tick - 1 && d.phase[k] > 0 && (!kind || kind === DEVICE.orbital);
      if (!standin.orbit && look && (before === DEVICE.orbital || newborn)) {
        const i = events.findIndex((e, j) => j >= cursor && e.kind === 'zap' && e.ev === EV.orbital && e.who === owner && e.look === look);
        if (i < 0) continue;
        // Reuse the elemental Area look at a small fixed radius, one hit per charge.
        const payload = compile(steamCore(w, k) ? ['fire', 'water'] : [elementName(look)], 'area');
        (copy ??= events.slice())[i] = { ...events[i], payload };
        cursor = i + 1;
      }
      if (standin.sigil || (kind && kind !== before) || (before !== DEVICE.glyph && before !== DEVICE.lineglyph)) continue;
      const i = events.findIndex(
        (e, j) =>
          j >= cursor &&
          e.kind === 'burst' &&
          !e.ev &&
          e.who === owner &&
          e.x === d.x[k] &&
          e.y === d.y[k] &&
          e.look === look &&
          e.amount === glyphRadiusOf(w, owner) * 1.5,
      );
      if (i < 0) continue;
      const payload = compile(queueFromCounts(d.els, k), 'place');
      (copy ??= events.slice())[i] = null;
      // The trigger cue follows one or three Place spells. Floors and zones already draw
      // patches, fog, rain, caltrops, springs and delayed blasts. Only strikes need a zap.
      for (let f = before === DEVICE.lineglyph ? 2 : 0; f >= 0; f--) {
        const x = d.x[k] + ((d.x2[k] - d.x[k]) * f) / 2,
          y = d.y[k] + ((d.y2[k] - d.y[k]) * f) / 2;
        for (let j = i - 1; j >= cursor; j--) {
          const p = copy[j];
          if (!p || p.payload || p.who !== owner || p.look !== payload.look) continue;
          if (payload.shape === 'patch' && p.kind === 'burst' && p.x === x && p.y === y) {
            copy[j] = null;
            break;
          }
          if (payload.shape === 'strike' && p.kind === 'zap' && p.x === x && p.y === y - 6 && p.x2 === x && p.y2 === y) {
            copy[j] = { ...p, payload };
            break;
          }
        }
      }
      cursor = i + 1;
    }
    return copy ? { ...w, events: copy.filter((e): e is Release => !!e) } : w;
  }
}
