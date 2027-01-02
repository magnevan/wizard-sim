/**
 * Choosing what you carry: two weapons and what your other hand holds (sim gear.ts). Three places on top, of which one is picked; what you click on
 * the shelves goes there. What the pointer is on is explained below. Each choice is kept at once; a fight that is on takes it when the next begins.
 * why: design/2027-01-02-weapons-you-carry
 */
import type { Loadout, World } from '@wizard-sim/sim';
import { gearWords } from './gear-chips';
import { ARMS_ALL, ARM_LOOK, MARKS, OFFS, OFF_LOOK, gearChoice, gearImg, gearNow, type GearLook } from './gear-look';
import { ensureHudStyle, hudUrl, el as mk } from './hud-style';

const CSS = `
.gp { position: fixed; right: 0; top: 0; transform-origin: 100% 0; z-index: 40; width: 690px; box-sizing: border-box; border: 34px solid transparent; border-left-width: 56px; border-right-width: 56px; border-image: url(${hudUrl('frame')}) 60 100 fill / 34px 56px; padding: 4px 24px 8px; user-select: none; -webkit-user-select: none; cursor: default; }
.gp[hidden] { display: none; }
.gp h1 { font-size: 26px; letter-spacing: 2px; margin: 0 0 10px; text-shadow: 0 1px 2px #000; } .gp h2 { font-size: 17px; letter-spacing: 1.6px; color: #e2bd84; margin: 12px 0 6px; }
.gp button { all: unset; box-sizing: border-box; cursor: pointer; } .gp button:focus-visible { outline: 2px solid #fff3c4; outline-offset: 2px; border-radius: 12px; }
.gp .pic { position: relative; display: block; background: url(${hudUrl('cap')}) 0 0 / 100% 100%; flex: none; } .gp .lit .pic, .gp .pic.lit { background-image: url(${hudUrl('cap-lit')}); }
.gp .pic > img { left: 14%; top: 9%; width: 72%; height: 74%; object-fit: contain; filter: drop-shadow(0 3px 3px #000a); }
.gp .slots { display: flex; justify-content: space-between; } .gp .slot { position: static; width: 176px; text-align: center; font-size: 15px; color: #d9c7a6; padding: 6px 0 5px; border-radius: 14px; } .gp .slot:hover { background: #ffb85218; } .gp .slot.lit { background: #ffb8522a; box-shadow: inset 0 0 0 2px #ffc865; }
.gp .slot .pic { width: 112px; height: 106px; margin: 0 auto 10px; } .gp .slot b { display: block; font-size: 19px; color: #f3e6cc; }
.gp .key { position: absolute; right: 2px; bottom: -4px; min-width: 24px; padding: 0 6px; height: 22px; border-radius: 6px; background: #2a1420; box-shadow: 0 0 0 2px #c98b3c, 0 2px 3px #000a; color: #ffe2a0; font: 700 14px/22px Georgia, serif; }
.gp .sep { border-top: 1px solid #a8743a88; margin: 12px 0 0; }
.gp .shelf { display: flex; gap: 9px; } .gp .shelf .pic { width: 80px; height: 76px; } .gp .shelf button:hover .pic { filter: brightness(1.2); }
.gp .shelf .told .pic::after { content: ''; position: absolute; inset: -3px; border: 2px solid #fff3c4; border-radius: 14px; }
.gp .tag { position: absolute; right: -2px; top: -5px; width: 22px; height: 22px; border-radius: 50%; background: #ffc865; color: #3a1c10; font: 700 14px/22px Georgia, serif; text-align: center; box-shadow: 0 1px 3px #000; }
.gp .say { display: grid; grid-template-columns: 1fr 176px; gap: 18px; font-size: 17px; line-height: 1.38; margin-top: 10px; min-height: 152px; align-items: start; } .gp .say b.n { font-size: 22px; } .gp .say .but { color: #d9a88a; }
.gp .st { display: grid; grid-template-columns: 62px 1fr; font-size: 15px; color: #d9c7a6; align-items: center; row-gap: 7px; padding-top: 6px; } .gp .st i { display: inline-block; width: 15px; height: 15px; margin-right: 4px; border-radius: 4px; background: #0d0710; box-shadow: inset 0 0 0 1px #7c5a3a; } .gp .st i.o { background: linear-gradient(#ffe2a0, #e99a33); }
.gp .foot { font-size: 15.5px; line-height: 1.35; color: #d9c7a6; margin-top: 8px; padding-top: 9px; border-top: 1px solid #a8743a88; }
.gp .ok { display: block; margin: 12px auto 0; width: 220px; text-align: center; font-size: 21px; font-weight: 700; padding: 7px 0; border-radius: 12px; background: linear-gradient(#5a3420, #2d1814); border: 2px solid #c98b3c; } .gp .ok:hover { filter: brightness(1.25); }
`;
type Place = 'arm' | 'other' | 'off';
let styled = false;

export class GearPanel {
  private readonly root = mk('div', 'ph gp');
  private place: Place = 'arm';
  private told: GearLook = ARM_LOOK[gearChoice.now.arm];
  /** What is carried in the fight that is on, where it isn't what you chose (''), for the note. */
  private late = false;

  constructor() {
    ensureHudStyle();
    if (!styled) { styled = true; document.head.append(mk('style', '', CSS)); }
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Your weapons');
    for (const kind of ['pointerdown', 'mousedown', 'contextmenu'] as const) this.root.addEventListener(kind, (e) => { e.stopPropagation(); if (kind === 'contextmenu') e.preventDefault(); });
    document.body.append(this.root);
    addEventListener('resize', () => this.fit());
  }

  get open(): boolean { return !this.root.hidden; }
  show(): void { this.root.hidden = false; this.place = 'arm'; this.told = ARM_LOOK[gearChoice.now.arm]; this.fit(); this.fill(); }
  /** True when it was open. */
  shut(): boolean { const was = this.open; this.root.hidden = true; return was; }
  private fit(): void { const k = Math.min(innerWidth / 1920, innerHeight / 1080), s = Math.max(k, Math.min(0.62, innerWidth / 700, innerHeight / 860)); this.root.style.transform = `translate(${-36 * k}px, ${28 * k}px) scale(${s})`; }

  /** One frame: whether the fight that is on still goes by another choice. */
  update(w: World, seat: number): void {
    if (!this.open) return;
    const has = gearNow(w, seat), l = gearChoice.now, late = !!has && !([has.arm, has.other].sort().join() === [l.arm, l.other].sort().join() && has.off === l.off);
    if (late !== this.late) { this.late = late; this.fill(); }
  }

  private put(change: Partial<Loadout>): void { gearChoice.set({ ...gearChoice.now, ...change }); this.fill(); }
  /** Weapon `el` goes to the place that is picked; the two change places if it lies in the other. */
  private arm(el: number): void {
    const l = gearChoice.now, to = this.place === 'other' ? 'other' : 'arm', from = to === 'arm' ? 'other' : 'arm';
    this.place = to;
    if (l[to] !== el) this.put(l[from] === el ? { [to]: el, [from]: l[to] } : { [to]: el }); else this.fill();
  }

  private fill(): void {
    const l = gearChoice.now, button = (cls: string, label: string, go: () => void, ...kids: HTMLElement[]): HTMLElement => { const b = mk('button', cls, ...kids); b.setAttribute('aria-label', label); b.onclick = go; return b; };
    const pic = (look: GearLook, ...more: HTMLElement[]): HTMLElement => mk('div', 'pic', gearImg(look), ...more);
    const slot = (p: Place, look: GearLook, where: string, key = ''): HTMLElement => button(`slot${this.place === p ? ' lit' : ''}`, `${look.name}: ${where}`, () => { this.place = p; this.tell(look); this.fill(); }, pic(look, ...(key ? [mk('div', 'key', key)] : [])), mk('b', '', look.name), mk('span', '', where));
    const shelf = (looks: readonly (readonly [GearLook, string, () => void])[]): HTMLElement => mk('div', 'shelf', ...looks.map(([look, tag, go]) => {
      const b = button(`${tag ? 'lit' : ''}${look === this.told ? ' told' : ''}`, look.name, () => { this.told = look; go(); }, pic(look, ...(tag ? [mk('div', 'tag', tag)] : [])));
      b.onpointerenter = () => { for (const o of this.root.querySelectorAll('.told')) o.classList.remove('told'); b.classList.add('told'); this.tell(look); };
      return b;
    }));
    this.say = mk('div', 'say');
    this.root.replaceChildren(mk('h1', '', 'Your weapons'),
      mk('div', 'slots', slot('arm', ARM_LOOK[l.arm], 'In your hand'), slot('other', ARM_LOOK[l.other], 'Swap to it', 'Tab'), slot('off', OFF_LOOK[l.off], 'In your other hand', 'Space')),
      mk('div', 'sep'), mk('h2', '', this.place === 'other' ? 'Weapons, to swap to' : 'Weapons'), shelf(ARMS_ALL.map((el) => [ARM_LOOK[el], el === l.arm ? '1' : el === l.other ? '2' : '', () => this.arm(el)] as const)),
      mk('h2', '', 'Off hand'), shelf(OFFS.map((o) => [OFF_LOOK[o], o === l.off ? '✓' : '', () => { this.place = 'off'; this.put({ off: o }); }] as const)),
      mk('div', 'sep'), this.say,
      mk('div', 'foot', this.late ? 'This fight goes on with what you began it with. The next one begins with these.' : 'They begin as plain steel. In the fight, queue Sigil and any runes but Life, then Shift + right click, to infuse the one in your hand.'),
      button('ok', 'Done', () => this.shut(), mk('span', '', 'Done')));
    this.tell(this.told);
  }

  private say = mk('div', 'say');
  private tell(look: GearLook): void {
    this.told = look;
    const marks = look.marks && mk('div', 'st', ...MARKS.flatMap((name, k) => [mk('span', '', name), mk('span', '', ...[1, 2, 3, 4, 5].map((n) => mk('i', n <= look.marks![k] ? 'o' : '')))]));
    this.say.replaceChildren(mk('div', '', ...gearWords(look)), ...(marks ? [marks] : []));
  }
}
