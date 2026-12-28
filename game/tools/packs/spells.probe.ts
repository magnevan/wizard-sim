import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { BTN, EL, KIND, NO_INPUT, compile, loadRoom, quantize, step, FOES_MODE, createWorldWith, withEnemyMagic, elementId } from '../../packages/sim/src';
const M = withEnemyMagic({ ...FOES_MODE, setup: () => {}, director: () => {}, regen: () => 0, runeMax: (_w: any, _i: any, id: number) => (id === EL.shield ? 4 : id === EL.sigil ? 3 : 1) } as any);
it('p', async () => {
  await loadRoom('foes'); const E = ['fire', 'cold', 'lightning', 'arcane', 'earth', 'water'] as const, out: string[] = [];
  const qs: string[][] = E.map((e) => [e]); for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) { qs.push([E[a], E[b]]); for (let c = b + 1; c < 6; c++) qs.push([E[a], E[b], E[c]]); }
  for (const q of qs) for (const cast of ['force', 'ring', 'place'] as const) {
    let title = ''; try { title = compile(q as any, cast === 'ring' ? 'area' : cast).title; } catch { continue; }
    const res: string[] = [];
    for (const [d, n] of [[3, 1], [8, 1], [cast === 'force' ? 4 : 1.6, 5]] as const) {
      const w = createWorldWith(M, 1, 1, { room: 'foes', dummies: false }), b = w.bodies; b.x[0] = 0; b.y[0] = 0;
      for (let k = 0; k < n; k++) { const i = 8 + k; b.kind[i] = KIND.enemy; b.arch[i] = 0; b.team[i] = 2; const a = cast === 'force' ? (k - 2) * 0.12 : k * 1.257; b.x[i] = n > 1 ? Math.cos(a) * d : d; b.y[i] = n > 1 ? Math.sin(a) * d : 0; b.r[i] = 0.4; b.hp[i] = b.maxHp[i] = 1e6; }
      let busy = 0; const go = (o: object) => { step(w, [quantize({ ...NO_INPUT, aimX: cast === 'ring' ? 0 : d * 32, aimY: 0, ...o })]); };
      for (const e of q) go({ press0: elementId(e as any) });
      const h = cast === 'force' ? 200 : cast === 'ring' ? 45 : 3; for (let t = 0; t < h; t++) { go({ buttons: cast === 'force' ? BTN.force : cast === 'ring' ? BTN.weapon : BTN.area }); if (w.seats.phase[0]) busy = t; }
      for (let t = 0; t < 300; t++) go({});
      let dmg = 0; for (let k = 0; k < n; k++) dmg += 1e6 - b.hp[8 + k];
      res.push(`${dmg.toFixed(0)}${n === 1 && d === 3 ? ` (${(busy / 60).toFixed(1)}s)` : ''}`);
    }
    out.push(`${title.padEnd(26)} ${cast.padEnd(6)} ${q.join('+').padEnd(24)} @3: ${res[0]}  @8: ${res[1]}  five: ${res[2]}`);
  }
  writeFileSync('shots/tmp/spells.txt', out.join('\n'));
});
