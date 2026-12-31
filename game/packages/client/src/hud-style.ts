/**
 * What the painted HUD (painted-hud.ts) and the rebind screen (rebind-screen.ts) share: where Astra's pieces are
 * (public/hud, cut by tools/hud-kit/cut.py), the one stylesheet, and the colours the pips take.
 * Sizes in the CSS are base px: the HUD lays out at that size and is scaled as a whole (a transform), so every number
 * here reads at the size of a 1080p screen.
 * why: code/2026-12-21-painted-hud-dom
 */
import type { Element } from '@wizard-sim/rules';

/** The URL of a cut piece (`frame`, `cap`, `water`, `b-weapon`...). */
export const hudUrl = (name: string): string => `${import.meta.env.BASE_URL}hud/${name}.webp`;

/** Degrees to turn the kit's cyan pip into each element's colour (hue-rotate), and a brightness for the dull ones. */
export const PIP_FILTER: Record<string, string> = {
  water: 'hue-rotate(15deg)', life: 'hue-rotate(-70deg)', shield: 'hue-rotate(-145deg)', cold: 'none', lightning: 'hue-rotate(80deg)',
  arcane: 'hue-rotate(145deg)', sigil: 'hue-rotate(58deg) saturate(1.3)', fire: 'hue-rotate(-162deg)', earth: 'hue-rotate(-152deg) brightness(0.85) saturate(0.8)',
  ice: 'none', steam: 'none',
};

/** ms after a click on a chip or a ring in which another there does nothing: its neighbour has moved under the pointer, and a double click would take both. */
export const CLICK_REST = 400;

/** The colour that rises behind a key's icon as its next rune comes back. */
export const FILL_COLOR: Record<string, string> = {
  water: '#3f9bff', life: '#4fd35a', cold: '#8fe9ff', lightning: '#b08cff', arcane: '#ff6f9f', fire: '#ff9a2e', earth: '#c69a55', sigil: '#dc5cff',
};

/** The element name for each rune, for its icon's file. */
export const iconOf = (el: Element): string => el;

const CSS = `
.ph, .ph * { box-sizing: border-box; }
.ph { font-family: 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; color: #f3e6cc; }
.ph img { position: absolute; display: block; pointer-events: none; user-select: none; -webkit-user-drag: none; }
.ph .a { position: absolute; }
/* a cap: three stacked faces (raised, pressed, lit), its icon, key plate and pips */
.cap { position: absolute; width: 76px; height: 72px; }
.cap img { position: absolute; }
.cap .c-n, .cap .c-d, .cap .c-l { left: 0; top: 0; width: 76px; height: 72px; transition: opacity .08s; }
.cap .c-d, .cap .c-l { opacity: 0; }
.cap .face { position: absolute; inset: 0; }
.cap .icon { left: 19px; top: 8px; width: 38px; height: 38px; transition: transform .1s ease-out; filter: drop-shadow(0 2px 2px rgba(0,0,0,.55)); }
/* the next rune coming back, as a colour rising behind the icon: strong on a key you have no rune of, faint on one that isn't full */
.cap .fill { position: absolute; left: 6px; right: 6px; top: 5px; bottom: 6px; border-radius: 9px; overflow: hidden; display: none; }
.cap .fill s { position: absolute; inset: 0; background: var(--fill); border-top: 2px solid transparent; opacity: .24; transform: translateY(100%); }
.cap.none .fill, .cap.part .fill { display: block; }
.cap.lit.sigil .fill s { opacity: .5; }
.cap.none .fill s { opacity: .55; border-top-color: #fff; }
.cap .key { position: absolute; right: 4px; top: 3px; width: 19px; height: 19px; border-radius: 5px; background: linear-gradient(#3a2418, #1c0f12); border: 1px solid #c98b3c; box-shadow: 0 1px 2px #000; text-align: center; font: 700 13px/17px 'Palatino Linotype', Georgia, serif; color: #ffe2a0; }
.cap .pips { position: absolute; left: 0; right: 0; bottom: 7px; height: 12px; display: flex; justify-content: center; gap: 2px; }
.cap .pip { position: relative; width: 8px; height: 12px; }
.cap .pip img { left: 0; top: 0; width: 100%; height: 100%; }
.cap .pip img + img { filter: var(--lit); }
.cap .free { position: absolute; left: 0; right: 0; bottom: 6px; text-align: center; font: 700 13px/14px 'Palatino Linotype', Georgia, serif; color: #fff0d2; text-shadow: 0 1px 2px #000, 0 0 4px #000; }
/* (a jewel of the crown on the cap's top left; the key's letter has the right) */
.cap .gem { position: absolute; left: 5px; top: -4px; width: 14px; height: 14px; display: none; transform: rotate(45deg); border: 2px solid #e6b45c; border-radius: 2px; box-shadow: 0 1px 2px #000; }
.cap .gem.lit { display: block; background: linear-gradient(135deg, #fff 8%, var(--fill) 45%); box-shadow: 0 0 6px var(--fill), 0 1px 2px #000; }
/* (one use gone: filled halfway up) */
.cap .gem.dim { display: block; background: linear-gradient(135deg, #0d0a10 48%, var(--fill) 52%); }
.cap .gem.dark { display: block; background: #0d0a10; border-color: #a08c74; }
.cap.down .face { transform: translateY(2px); }
.cap.down .c-n { opacity: 0; } .cap.down .c-d { opacity: 1; }
.cap.lit .c-n { opacity: 0; } .cap.lit .c-l { opacity: 1; }
.cap.lit.sigil .c-l { filter: hue-rotate(240deg) saturate(1.25); }
.cap.locked .face { filter: brightness(.5) saturate(.35); }
.cap.locked .icon, .cap.locked .pips, .cap.locked .free, .cap.solo .pips { display: none; }
.cap.none .c-n, .cap.none .c-d { filter: brightness(.55) saturate(.3); }
.ph.open .cap.feed:not(.dry) .face { filter: drop-shadow(0 0 6px #b45cff); }
.ph.open .cap.feed .fill s { border-top-color: #e9b8ff; }
.ph.open .cap.part.feed .fill s { opacity: .5; }
/* the place feeds this element: its colour glows slowly behind the icon, and stronger edges while it fills */
.cap .halo { position: absolute; left: 2px; top: -9px; width: 72px; height: 72px; border-radius: 50%; background: radial-gradient(closest-side, var(--fill) 25%, transparent); display: none; animation: ph-halo 2.6s ease-in-out infinite; }
.cap.rich:not(.locked) .halo { display: block; }
.cap.none .halo { filter: opacity(.75); }
@keyframes ph-halo { 0%, 100% { opacity: .55; } 50% { opacity: .9; } }
.cap.rich.feed:not(.dry) .face { filter: drop-shadow(0 0 7px var(--fill)); }
.ph.open .cap.rich.feed:not(.dry) .face { filter: drop-shadow(0 0 5px var(--fill)) drop-shadow(0 0 7px #b45cff); }
.cap.part.rich.feed .fill s { opacity: .5; border-top-color: var(--fill); }
/* a queued rune is waited for: its key takes all the regen, the others stand still */
.cap.held .fill s { filter: grayscale(1); opacity: .16; border-top-color: transparent; }
.cap.want:not(.dry) .face, .cap.want.feed:not(.dry) .face, .ph.open .cap.want.feed:not(.dry) .face { filter: drop-shadow(0 0 3px var(--fill)) drop-shadow(0 0 9px var(--fill)); }
.cap.want .fill, .cap.barred .fill { display: block; }
.cap.barred .fill s { background: #d8402c; opacity: .6; border-top-color: #ffb08a; }
.cap.barred .icon { filter: grayscale(.7) brightness(.8); }
.cap.barred .free { color: #ffe4d6; font-size: 11px; white-space: nowrap; }
.cap.want.none .fill s { opacity: .8; }
.cap.want.none .icon { filter: grayscale(1) brightness(.8); }
.cap.dry .face { filter: drop-shadow(0 0 5px #ff3040) brightness(1.1); }
.cap.spent .icon { transform: translateY(-4px) scale(1.12); }
.cap.drain .icon { filter: drop-shadow(0 0 5px #ff5a50) brightness(1.2); }
/* no rune to spend: grey until there is one */
.cap.none .icon { filter: grayscale(1) brightness(.55); }
.cap.none.drain .icon { filter: grayscale(1) brightness(.7) drop-shadow(0 0 5px #ff5a50); }
.cap.fresh .face { animation: ph-fresh .5s steps(2, jump-none) 2; }
@keyframes ph-fresh { 50% { filter: brightness(1.8) drop-shadow(0 0 8px #fff); } }
.ph .hint, .ph .toast { position: absolute; padding: 4px 12px; border-radius: 8px; background: #1a0d18ee; border: 1px solid #c98b3c; font-size: 14px; letter-spacing: .6px; color: #f3e6cc; white-space: nowrap; opacity: 0; transition: opacity .15s; pointer-events: none; }
.ph .toast { padding: 7px 16px; font-size: 16px; transition: opacity .6s; }
.ph .hint.on, .ph .toast.on { opacity: 1; }
/* bindings */
.slot { position: absolute; }
.slot img { left: 0; top: 0; width: 100%; height: 100%; }
.slot .what { left: 17%; top: 17%; width: 66%; height: 66%; filter: drop-shadow(0 0 4px #b05cff); }
.slot .uses { position: absolute; right: 2px; bottom: 0; font: 700 14px/14px Georgia, serif; color: #fff; text-shadow: 0 1px 2px #000, 0 0 5px #7a2cff; }
.slot.timed .lit { -webkit-mask-image: conic-gradient(#000 var(--p, 0%), #0003 var(--p, 0%)); mask-image: conic-gradient(#000 var(--p, 0%), #0003 var(--p, 0%)); }
.slot.friend::after { content: ''; position: absolute; inset: -2px; border-radius: 50%; border: 2.5px solid var(--team); }
.slot .x { position: absolute; inset: 12%; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: #7e1a2ad0; color: #fff; font: 700 26px/1 Georgia, serif; opacity: 0; }
.slot.over .x { opacity: 1; }
/* the wards you hold and wear, and the buffs on you (ward-chips.ts): a ward is a shield, a buff a disc whose rim runs out */
.wards { position: absolute; height: 44px; transform-origin: 0 100%; }
.wchip { position: absolute; top: 0; width: 44px; height: 44px; }
.wchip .face { position: absolute; left: 1px; top: -3px; width: 42px; height: 49px; filter: drop-shadow(0 2px 3px #000a); }
.wchip .face svg { display: block; width: 100%; height: 100%; }
.wchip img { width: 25px; height: 25px; left: 9.5px; top: 6px; }
.wchip.two img:nth-of-type(1) { width: 20px; height: 20px; left: 4px; top: 9px; }
.wchip.two img:nth-of-type(2) { width: 20px; height: 20px; left: 20px; top: 9px; }
.wchip .x { position: absolute; inset: 2px 4px; border-radius: 8px 8px 20px 20px; background: #7e1a2ad0; color: #fff; font: 700 26px/38px Georgia, serif; text-align: center; opacity: 0; }
.wchip.buff .face { inset: 0; width: auto; height: auto; border-radius: 50%; background: #1d0f28; box-shadow: 0 0 0 1.5px #1a0d18, 0 2px 5px #000a; filter: none; }
.wchip.buff .time { position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(var(--rim, var(--team, #d08cff)) var(--p, 100%), #3a2a44 var(--p, 100%)); -webkit-mask-image: radial-gradient(circle, transparent 17px, #000 18px); mask-image: radial-gradient(circle, transparent 17px, #000 18px); }
.wchip .helmet { position: absolute; right: -6px; bottom: -7px; width: 26px; height: 26px; filter: drop-shadow(0 1px 1px #000); }
.wchip.buff img { top: 9px; }
.wchip.buff.two img { top: 12px; }
.wchip.buff img[src*='b-haste'] { filter: brightness(1.5); }
.wchip.buff .x { inset: 4px; border-radius: 50%; line-height: 35px; }
.wchip.tide.on { --rim: #6fd8ff; } .wchip.tide.on .face { background: #0f3b56; } .wchip.tide.off { --rim: #7d8a96; } .wchip.tide.off img { filter: grayscale(1) brightness(.8); } .wchip.tide.turning.off { --rim: #6fd8ff; } .wchip.tide.turning.on { --rim: #7d8a96; } .wchip.tide .x { background: #14425cd8; font-size: 20px; } .wchip.tide:not(.turning) .x { display: none; } .wchip.tide.turning .x { opacity: 1; } .wchip.tide.over .face { box-shadow: 0 0 0 2px #fff0c0; } .wchip.tide.over.off img { filter: grayscale(.3); }
.wchip.buff.last { --rim: #fff0c0; }
.wchip.buff.last .time { animation: ph-last .5s ease-in-out infinite alternate; }
@keyframes ph-last { to { filter: brightness(1.5) drop-shadow(0 0 5px #d9a8ff); } }
.wline { position: absolute; top: -4px; width: 2.5px; height: 52px; border-radius: 2px; background: #f0cf96; box-shadow: 0 0 0 1px #1a0d18, 0 1px 4px #000; }
.wchip.over .x { opacity: 1; }
.ph .tip { position: absolute; left: 0; bottom: 54px; z-index: 2; padding: 4px 12px; border-radius: 8px; background: #1a0d18ee; border: 1px solid #c98b3c; font-size: 14px; letter-spacing: .4px; white-space: nowrap; transform-origin: 0 100%; display: none; }
.slot ~ .tip { bottom: auto; top: -52px; }
.ph .tip.on { display: block; }
/* the rebind screen */
.rb { position: fixed; inset: 0; z-index: 40; background: rgba(12, 6, 16, .72); backdrop-filter: blur(5px); display: none; touch-action: none; user-select: none; }
.rb .stage { position: absolute; left: 50%; top: 50%; width: 900px; height: 520px; transform-origin: 50% 50%; }
.rb .ph-frame { position: absolute; left: 0; top: 96px; width: 900px; height: 298px; }
.rb .pause { position: absolute; left: 0; right: 0; top: 0; text-align: center; font-size: 15px; letter-spacing: 6px; color: #d9b472; }
.rb h1 { position: absolute; left: 0; right: 0; top: 14px; margin: 0; text-align: center; font: 700 42px/1.1 'Palatino Linotype', Georgia, serif; color: #f6e8cc; text-shadow: 0 2px 6px #000; }
.rb .cap { cursor: grab; pointer-events: auto; transform-origin: 0 0; transform: scale(var(--z)); transition: transform .12s ease-out; }
.rb .cap.target { transform: translate(var(--dx, 0px), var(--dy, 0px)) scale(var(--z)); z-index: 2; transition: transform .18s ease-out; }
.rb .cap.from .face { opacity: .3; }
.cap.empty { display: none; }
.rb .cap.empty { display: block; cursor: default; }
.rb .cap.empty::before { content: ''; position: absolute; inset: 2px; border: 2px dashed #a9834e; border-radius: 12px; background: rgba(20, 10, 18, .45); }
.rb .cap.empty .face, .rb .cap.empty .pips, .rb .cap.empty .free { display: none; }
.rb .cap.empty.onto::before { border-style: solid; border-color: #ffd98a; box-shadow: 0 0 14px #ffb04a; }
.cap.fly { position: fixed; z-index: 60; pointer-events: none; transform-origin: 50% 50%; filter: drop-shadow(0 14px 12px rgba(0,0,0,.6)) drop-shadow(0 0 14px #ffb04a); transition: none; }
.rb .msg { position: absolute; left: 0; right: 0; top: 410px; text-align: center; font-size: 24px; color: #f2dfbd; text-shadow: 0 1px 3px #000; }
.rb .msg b { font-weight: 700; }
.rb .btns { position: absolute; left: 0; right: 0; top: 462px; display: flex; justify-content: center; gap: 18px; }
.rb button { pointer-events: auto; cursor: pointer; font: 700 17px/1 'Palatino Linotype', Georgia, serif; letter-spacing: 1.5px; color: #f3e6cc; padding: 11px 24px; border-radius: 10px; background: linear-gradient(#4a2c2a, #2a1520); border: 2px solid #c98b3c; box-shadow: 0 2px 6px #000a; }
.rb button:hover { filter: brightness(1.25); }
.rb button:disabled { opacity: .4; cursor: default; filter: none; }
`;

let injected = false;
/** Puts the stylesheet in the page, once. */
export function ensureHudStyle(): void {
  if (injected) return;
  injected = true;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.appendChild(s);
}

/** A new element with a class and its children. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
}

/** An image of a cut piece. */
export function img(name: string, cls = ''): HTMLImageElement {
  const i = new Image();
  i.src = hudUrl(name); i.draggable = false; i.alt = '';
  if (cls) i.className = cls;
  return i;
}
