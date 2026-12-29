import { describe, expect, it, vi } from 'vitest';
import { BTN, createWorld } from '@wizard-sim/sim';
import { KeyboardMouse } from '../src/input';

/** Shift+LMB is Place and Shift+RMB the burst (the Shift casts swap); a Place drag stays a Place until its button is released. */
function rig() {
  const win: Record<string, (e: unknown) => void> = {}, tgt: Record<string, (e: unknown) => void> = {};
  vi.stubGlobal('addEventListener', (t: string, f: (e: unknown) => void) => { win[t] = f; });
  const km = new KeyboardMouse({ addEventListener: (t: string, f: (e: unknown) => void) => { tgt[t] = f; } } as unknown as HTMLElement, { screenToWorld: () => ({ x: 0, y: 0 }), bodyUnder: () => -1, offBody: () => 9 } as never);
  const st = () => km as unknown as { held: number; walking: boolean; queued: boolean };
  const down = (buttons: number, shiftKey: boolean, timeStamp = 0) => tgt.pointerdown({ buttons, shiftKey, clientX: 0, clientY: 0, timeStamp });
  const move = (buttons: number, shiftKey: boolean, target?: unknown) => win.pointermove({ buttons, shiftKey, clientX: 0, clientY: 0, timeStamp: 0, target });
  const up = (buttons: number, timeStamp = 0) => win.pointerup({ buttons, shiftKey: false, timeStamp });
  return { km, st, down, move, up, blur: () => win.blur({}) };
}

describe('walking with the map over the game', () => {
  const withMap = () => {
    const r = rig(), on: Record<string, (e: unknown) => void> = {}, map = { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; }, contains: (n: unknown) => n === map };
    r.km.walkOver(map as unknown as HTMLElement);
    const at = (t: 'pointerdown' | 'pointermove', buttons: number, shiftKey = false) => { const e = { buttons, shiftKey, clientX: 5, clientY: 6, timeStamp: 0, target: map }; on[t]?.(e); if (t === 'pointermove') r.move(buttons, shiftKey, map); };
    return { ...r, at };
  };

  it('a held left button walks until it is let go, and follows the cursor over the map', () => {
    const r = withMap(); r.at('pointerdown', 1);
    expect(r.st().walking).toBe(true);
    r.at('pointermove', 1);
    expect([r.st().walking, (r.km as unknown as { sx: number }).sx]).toEqual([true, 5]);
    r.up(0);
    expect(r.st().walking).toBe(false);
  });

  it('a walk begun on the game goes on over the map', () => {
    const r = withMap(); r.down(1, false); r.at('pointermove', 1);
    expect(r.st().walking).toBe(true);
  });

  it('nothing is cast from the map: not Shift + left, not the right button, alone or during a walk', () => {
    const a = withMap(); a.at('pointerdown', 1, true); a.at('pointermove', 1, true);
    expect([a.st().walking, a.st().held]).toEqual([false, 0]);
    const b = withMap(); b.at('pointerdown', 2); b.at('pointermove', 2);
    expect([b.st().walking, b.st().held]).toEqual([false, 0]);
    const c = withMap(); c.at('pointerdown', 1); c.at('pointermove', 3);
    expect([c.st().walking, c.st().held]).toEqual([true, 0]);
    c.move(3, false); // the map was shut with both still down
    expect([c.st().walking, c.st().held]).toEqual([true, 0]);
    c.move(1, false); c.move(3, false); // and a new press on the game casts again
    expect([c.st().walking, c.st().held]).toEqual([true, BTN.force]);
  });

  it('walks with the right button already down, from the map or from the game', () => {
    const a = withMap(); a.at('pointerdown', 2); a.at('pointermove', 3);
    expect([a.st().walking, a.st().held]).toEqual([true, 0]);
    const b = withMap(); b.down(2, false); b.at('pointermove', 3);
    expect([b.st().walking, b.st().held]).toEqual([true, BTN.force]);
  });
});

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

  it('a press on the HUD held too long for a click is not handed back to it, and walks', () => {
    const seen: string[] = [], hud = { press: () => true, release: () => { seen.push('release'); } };
    const a = rig(); a.km.hud = hud;
    a.down(1, false, 1000); a.up(0, 1200);
    expect(seen).toEqual(['release']);
    a.down(1, false, 2000); a.up(0, 5000);
    expect(seen).toEqual(['release']);
    const w = createWorld(1, 1, {}), now = vi.spyOn(performance, 'now').mockReturnValue(10100);
    a.down(1, false, 10000); a.km.sample(w, 0);
    expect(a.st().walking).toBe(false);
    now.mockReturnValue(10400); a.km.sample(w, 0);
    expect(a.st().walking).toBe(true);
    a.up(0, 10500);
    expect([a.st().walking, seen.length]).toEqual([false, 1]);
    now.mockRestore();
  });

  it('a press on the HUD that is let go of for you (the menu opens, the window loses focus) does not walk later', () => {
    const w = createWorld(1, 1, {}), now = vi.spyOn(performance, 'now').mockReturnValue(5000);
    for (const drop of ['menu', 'blur'] as const) {
      const a = rig(); a.km.hud = { press: () => true, release: () => {} };
      a.down(1, false, 1000);
      if (drop === 'menu') a.km.release(); else a.blur();
      a.km.sample(w, 0);
      expect(a.st().walking).toBe(false);
    }
    now.mockRestore();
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
