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
  arcane: 'hue-rotate(145deg)', sigil: 'hue-rotate(95deg)', fire: 'hue-rotate(-162deg)', earth: 'hue-rotate(-152deg) brightness(0.85) saturate(0.8)',
  ice: 'none', steam: 'none',
};

/** ms after a click on a chip or a ring in which another there does nothing: its neighbour has moved under the pointer, and a double click would take both. */
export const CLICK_REST = 400;

/** The colour that rises behind a key's icon as its next rune comes back. */
export const FILL_COLOR: Record<string, string> = {
  water: '#3f9bff', life: '#4fd35a', cold: '#8fe9ff', lightning: '#b08cff', arcane: '#ff6f9f', fire: '#ff9a2e', earth: '#c69a55',
};

/** The element name for each rune, for its icon's file. */
export const iconOf = (el: Element): string => el;

const CSS = `
.ph, .ph * { box-sizing: border-box; }
.ph { font-family: 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; color: #f3e6cc; }
.ph img { position: absolute; display: block; pointer-events: none; user-select: none; -webkit-user-drag: none; }
.ph .a { position: absolute; }
.ph .lab { position: absolute; font-size: 15px; font-weight: 700; letter-spacing: 2.4px; color: #f0dcc0; text-shadow: 0 1px 2px #000, 0 0 6px #000; white-space: nowrap; }
.ph .num { position: absolute; font-size: 15px; font-weight: 700; color: #e9d9bd; text-shadow: 0 1px 2px #000; text-align: right; font-variant-numeric: tabular-nums; }
.ph .bar { position: absolute; width: 206px; height: 26px; }
.ph .bar .fill { left: 4px; top: 4px; width: 198px; height: 18px; }
.ph .bar.debt .fill { filter: hue-rotate(-38deg) saturate(.8) brightness(.8); }
.ph .bar.debt.out .fill { filter: grayscale(1) brightness(.85); }
.ph .bar .tick { position: absolute; top: 3px; width: 2px; height: 20px; background: #fff3c4; opacity: .85; box-shadow: 0 0 3px #000; }
.ph .bar.rimmed { transform: translateX(1.6px) scaleX(.94); }
.ph .rim-life { filter: drop-shadow(0 0 4px #ffb52a88); transition: opacity .5s, filter .5s; }
.ph .rim-life.spent { opacity: .4; filter: saturate(.45) brightness(.75); }
.ph .rim-life.new { animation: ph-rim .6s ease-out; }
@keyframes ph-rim { from { filter: drop-shadow(0 0 14px #ffe9a0) brightness(2.2); } }
.ph .bar .want { position: absolute; top: 4px; height: 18px; background: #ff3040; opacity: 0; pointer-events: none; }
.ph .bar .want.on { animation: ph-want .5s ease-out; }
@keyframes ph-want { 0%, 55% { opacity: .85; } }
.ph .bar .chunk { filter: brightness(1.9) saturate(.45); opacity: .9; }
.ph .bar .lead { filter: brightness(1.8) saturate(.8) drop-shadow(0 0 3px #fff); }
.ph .bar .glow { position: absolute; left: 4px; top: 4px; width: 198px; height: 18px; opacity: 0; pointer-events: none; mix-blend-mode: screen; }
.ph .low .fill:not(.chunk):not(.lead) { filter: saturate(.55) brightness(.8); }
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
.cap.none .fill s { opacity: .55; border-top-color: #fff; }
.cap .key { position: absolute; right: 4px; top: 3px; width: 19px; height: 19px; border-radius: 5px; background: linear-gradient(#3a2418, #1c0f12); border: 1px solid #c98b3c; box-shadow: 0 1px 2px #000; text-align: center; font: 700 13px/17px 'Palatino Linotype', Georgia, serif; color: #ffe2a0; }
.cap .pips { position: absolute; left: 0; right: 0; bottom: 7px; height: 12px; display: flex; justify-content: center; gap: 2px; }
.cap .pip { position: relative; width: 8px; height: 12px; }
.cap .pip img { left: 0; top: 0; width: 100%; height: 100%; }
.cap .pip img + img { filter: var(--lit); }
.cap .free { position: absolute; left: 0; right: 0; bottom: 6px; text-align: center; font: 700 13px/14px 'Palatino Linotype', Georgia, serif; color: #e2c4ff; text-shadow: 0 1px 2px #000, 0 0 6px #7a2cff; }
.cap:not(.sigil) .free { color: #fff0d2; text-shadow: 0 1px 2px #000, 0 0 4px #000; }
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
.cap.want .fill { display: block; }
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
.slot .lit { opacity: 0; }
.slot.held .lit { opacity: 1; }
.slot.cool .lit { opacity: .95; -webkit-mask-image: conic-gradient(#000 var(--p, 0%), transparent var(--p, 0%)); mask-image: conic-gradient(#000 var(--p, 0%), transparent var(--p, 0%)); }
.slot .what { left: 17%; top: 17%; width: 66%; height: 66%; opacity: 0; filter: drop-shadow(0 0 4px #b05cff); }
.slot.held .what { opacity: 1; }
.slot .uses { position: absolute; right: 2px; bottom: 0; font: 700 14px/14px Georgia, serif; color: #fff; text-shadow: 0 1px 2px #000, 0 0 5px #7a2cff; }
.slot.cool .base { filter: brightness(.8); }
.slot.timed .lit { -webkit-mask-image: conic-gradient(#000 var(--p, 0%), #0003 var(--p, 0%)); mask-image: conic-gradient(#000 var(--p, 0%), #0003 var(--p, 0%)); }
.slot .x { position: absolute; inset: 12%; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: #7e1a2ad0; color: #fff; font: 700 26px/1 Georgia, serif; opacity: 0; }
.slot.over .x { opacity: 1; }
/* the wards you hold and wear, and the buffs on you (ward-chips.ts) */
.wards { position: absolute; height: 44px; transform-origin: 0 100%; }
.wchip { position: absolute; top: 0; width: 44px; height: 44px; }
.wchip .face { position: absolute; inset: 0; border-radius: 12px 12px 22px 22px; background: linear-gradient(#3a2432, #1a0d18); border: 2px solid var(--team, #c98b3c); box-shadow: 0 2px 5px #000a; }
.wchip img { width: 26px; height: 26px; left: 9px; top: 7px; }
.wchip.two img:nth-of-type(1) { width: 21px; height: 21px; left: 4px; top: 10px; }
.wchip.two img:nth-of-type(2) { width: 21px; height: 21px; left: 19px; top: 10px; }
.wchip .hat { position: absolute; right: -5px; bottom: -4px; width: 20px; height: 20px; filter: drop-shadow(0 1px 1px #000); }
.wchip .x { position: absolute; inset: 2px; border-radius: 10px 10px 20px 20px; background: #7e1a2ad0; color: #fff; font: 700 26px/38px Georgia, serif; text-align: center; opacity: 0; }
.wchip.worn .face { border-radius: 50%; background: var(--fill); }
.wchip.worn .x { border-radius: 50%; }
.wchip .helmet { right: -9px; width: 26px; height: 26px; }
.wchip.worn .hat { right: 12px; bottom: 33px; }
.wchip.buff .face { inset: 0; border-radius: 50%; border: 0; box-shadow: 0 0 0 1.5px #1a0d18, 0 0 7px 1px #a04cffb0, 0 2px 6px #000c; background: radial-gradient(circle at 50% 35%, #4a2c5e, #1d0f28); }
.wchip.buff .time { position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(var(--rim, #d08cff) var(--p, 100%), #5a4070 var(--p, 100%)); -webkit-mask-image: radial-gradient(circle, transparent 17.5px, #000 18.5px); mask-image: radial-gradient(circle, transparent 17.5px, #000 18.5px); }
.wchip.buff img { top: 9px; }
.wchip.buff img[src*='b-haste'] { filter: brightness(1.5); }
.wchip.buff .x { inset: 4px; border-radius: 50%; line-height: 35px; }
/* (at its foot: the last seconds run round the top) */
.wchip.buff .hat { right: 27px; bottom: -5px; transform: scale(1.2); filter: drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000); }
.wchip.buff.last { --rim: #ffd27a; }
.wchip.buff.last .time { animation: ph-last .5s ease-in-out infinite alternate; }
@keyframes ph-last { to { filter: brightness(1.5) drop-shadow(0 0 5px #d9a8ff); } }
.wchip.over .x { opacity: 1; }
.ph .tip { position: absolute; left: 0; bottom: 50px; padding: 4px 12px; border-radius: 8px; background: #1a0d18ee; border: 1px solid #c98b3c; font-size: 14px; letter-spacing: .4px; white-space: nowrap; transform-origin: 0 100%; display: none; }
.slot ~ .tip { left: auto; right: 24px; bottom: 122px; }
.ph .tip.on { display: block; }
/* the banner and the guard chip */
.banner { position: absolute; width: 380px; height: 61px; transition: opacity .15s; }
.banner .ttl { position: absolute; left: 0; right: 0; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 0 56px 0 52px; white-space: nowrap; }
.banner .ttl b { font-size: 20px; letter-spacing: 1.8px; font-weight: 700; text-shadow: 0 1px 2px #000; overflow: hidden; text-overflow: ellipsis; }
.banner .ttl i { position: relative; flex: none; width: 24px; height: 24px; }
.banner .ttl i img { left: 0; top: 0; width: 100%; height: 100%; }
.banner .ttl i.ghost img { filter: grayscale(1) brightness(.6); }
/* a cast that did nothing: the runes shake once, dull */
.banner .ttl.no > i, .banner .ttl.no > b { animation: ph-no .55s ease-out; }
@keyframes ph-no { 0%, 100% { transform: none; filter: none; } 8%, 40%, 72% { transform: translateX(-6px); } 24%, 56% { transform: translateX(6px); } 8%, 75% { filter: grayscale(.9) brightness(.55); } }
/* and Space's cap beside them, where that would have worked */
.banner .ttl em { flex: none; height: 26px; margin: 0 -1px 0 2px; }
.banner .ttl em svg { display: block; height: 26px; width: 14px; }
.banner .ttl .word { position: relative; flex: none; animation: ph-cap .16s ease-out; }
.banner .ttl .word .f { position: relative; height: 38px; min-width: 40px; padding: 0 14px; font-size: 16px; line-height: 36px; font-weight: 700; letter-spacing: .6px; color: #fff3d0; text-shadow: 0 1px 2px #000; }
.banner .ttl .word .up { position: absolute; inset: 0; width: auto; height: auto; border: 12px solid transparent; border-image: url(${hudUrl('cap-lit')}) 34 fill; }
.banner .ttl .word .dn { display: none; }
.banner .ttl .word span { position: relative; }
@keyframes ph-cap { 0% { transform: scale(.7); opacity: 0; } }
.banner .chan { position: absolute; right: 52px; top: 26px; width: 44px; height: 9px; border-radius: 5px; background: #1a0e18; border: 1px solid #5a3a2a; overflow: hidden; }
.banner .chan s { display: block; height: 100%; background: linear-gradient(#e4b5ff, #9a4ce0); }
.chip { position: absolute; width: 130px; height: 24px; border-radius: 9px; background: linear-gradient(#2a1a2a, #1a0d18); border: 2px solid #b87a34; box-shadow: 0 2px 4px #0008; }
.chip img { position: absolute; left: 3px; top: 1px; width: 17px; height: 17px; }
.chip .g { position: absolute; left: 26px; right: 8px; top: 6px; height: 8px; border-radius: 4px; background: #120a12; overflow: hidden; }
.chip .g s { display: block; height: 100%; }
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
