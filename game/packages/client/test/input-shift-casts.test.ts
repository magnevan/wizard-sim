import { describe, expect, it, vi } from 'vitest';
import { BTN } from '@wizard-sim/sim';
import { KeyboardMouse } from '../src/input';

/** Shift+LMB is Place and Shift+RMB the burst (the Shift casts swap); a Place drag stays a Place until its button is released. */
function rig() {
  const win: Record<string, (e: unknown) => void> = {}, tgt: Record<string, (e: unknown) => void> = {};
  vi.stubGlobal('addEventListener', (t: string, f: (e: unknown) => void) => { win[t] = f; });
  const km = new KeyboardMouse({ addEventListener: (t: string, f: (e: unknown) => void) => { tgt[t] = f; } } as unknown as HTMLElement, { screenToWorld: () => ({ x: 0, y: 0 }) } as never);
  const st = () => km as unknown as { held: number; walking: boolean; queued: boolean };
  const down = (buttons: number, shiftKey: boolean) => tgt.pointerdown({ buttons, shiftKey, clientX: 0, clientY: 0 });
  const move = (buttons: number, shiftKey: boolean) => win.pointermove({ buttons, shiftKey, clientX: 0, clientY: 0 });
  const up = (buttons: number) => win.pointerup({ buttons, shiftKey: false });
  return { km, st, down, move, up };
}

describe('mouse casts', () => {
  it('Shift+LMB is Place, Shift+RMB the burst, plain RMB Force, plain LMB a walk', () => {
    const a = rig(); a.down(1, true);
    expect(a.st().held & BTN.area).toBeTruthy(); expect(a.st().held & BTN.weapon).toBeFalsy(); expect(a.st().walking).toBe(false);
    const b = rig(); b.down(2, true);
    expect(b.st().held & BTN.weapon).toBeTruthy(); expect(b.st().held & BTN.area).toBeFalsy();
    const c = rig(); c.down(2, false);
    expect(c.st().held & BTN.force).toBeTruthy();
    const d = rig(); d.down(1, false);
    expect(d.st().walking).toBe(true); expect(d.st().held & BTN.area).toBeFalsy();
  });

  it('a left press the HUD takes for itself neither walks nor places, and the other button still casts, whichever went down first', () => {
    const seen: string[] = [], hud = { press: () => { seen.push('press'); return true; }, release: () => { seen.push('release'); } };
    const a = rig(); a.km.hud = hud;
    a.down(1, false); a.move(3, false);
    expect(a.st().walking).toBe(false); expect(a.st().held).toBe(BTN.force);
    a.move(2, false); a.up(0);
    const b = rig(); b.km.hud = hud;
    b.down(2, false); b.move(3, false);
    expect(b.st().walking).toBe(false); expect(b.st().held).toBe(BTN.force);
    b.move(2, false);
    expect(b.st().held).toBe(BTN.force);
    expect(seen).toEqual(['press', 'release', 'press', 'release']);
  });

  it('a Place drag stays a Place when Shift is let go, until the button is', () => {
    const r = rig(); r.down(1, true);
    r.move(1, false); // Shift released mid-drag
    expect(r.st().held & BTN.area).toBeTruthy(); expect(r.st().walking).toBe(false);
    r.up(0);
    expect(r.st().held & BTN.area).toBeFalsy();
  });

  it('with runes queued, pressing the other button before letting go swaps the two Shift casts', () => {
    const r = rig(); r.st().queued = true;
    r.down(1, true); r.move(3, true); // the right button goes down too
    expect(r.st().held & (BTN.area | BTN.weapon | BTN.force)).toBe(BTN.weapon);
    r.move(2, true); // letting go of the left does nothing
    expect(r.st().held).toBe(BTN.weapon);
    r.move(3, true); // and back
    expect(r.st().held).toBe(BTN.area);
    r.move(1, true); r.up(0);
    expect(r.st().held).toBe(0);
  });

  it('with nothing queued the two buttons keep their own moves', () => {
    const r = rig(); r.down(1, true); r.move(3, true);
    expect(r.st().held).toBe(BTN.area | BTN.weapon);
  });
});
