/**
 * How a worn item (sim worn.ts) is drawn on the HUD: its painted picture (public/hud/i-*.webp), a perfect one with a warm glow and a star.
 * The parts the camp's panel, the sockets by day and the card for a new one share.
 * why: design/2026-12-29-items-from-stories
 */
import { OWNS, POCKETS, WEARS, type WearId } from '@wizard-sim/sim';
import { el as mk, hudUrl, img } from './hud-style';

/** The picture of item `k`: a perfect crown has a jewel more. */
export const itemUrl = (k: number, level: number): string => hudUrl(`i-${WEARS[k].id}${WEARS[k].id === 'crown' && level === OWNS.perfect ? '2' : ''}`);
/** Item `k`'s picture as an element. */
export function itemImg(k: number, level: number): HTMLImageElement { const i = img('cap'); i.src = itemUrl(k, level); return i; }
/** What is carried to use once (sim pocket.ts); `full`: a bottle with something in it. */
export function pocketImg(k: number, full = false): HTMLImageElement { const i = img('cap'); i.src = hudUrl(`i-${POCKETS[k]!.id}${full ? '-full' : ''}`); return i; }
/** Its name with no "The" before it, for a narrow place. */
export const shortName = (k: number): string => { const n = WEARS[k].name.replace(/^The /, ''); return n[0].toUpperCase() + n.slice(1); };
/** What it does in a few words, under its name in a narrow place. */
export const DOES: Partial<Record<WearId, string>> = {
  stone: 'One more Life rune', boots: 'Cheaper Blinks', crown: 'A rune in each jewel', finger: 'One more Water rune', page: 'Friends get up stronger',
  cushion: 'Rest by standing still', oil: 'Spells on the ground last longer', mirror: 'Wards cost nothing to keep up',
};
export const saysOf = (k: number, level: number): string => WEARS[k].says[level === OWNS.perfect ? 1 : 0];

const CSS = `
.wi { position: relative; background: url(${hudUrl('cap')}) 0 0 / 100% 100%; flex: none; }
.wi.lit { background-image: url(${hudUrl('cap-lit')}); } .wi.dn { background-image: url(${hudUrl('cap-down')}); opacity: .6; }
.wi > img { position: absolute; left: 16%; top: 11%; width: 68%; height: 70%; object-fit: contain; filter: drop-shadow(0 3px 3px #000a); }
.wi.pf::before { content: ''; position: absolute; inset: 7% 8% 9%; border-radius: 18%; background: radial-gradient(circle at 50% 45%, #ffd97aaa, #ffb8401a 60%, transparent 75%); }
.pf::after { content: '✦'; position: absolute; right: 6%; top: 0; color: #ffe9a0; font-size: var(--star, 18px); line-height: 1.2; text-shadow: 0 0 6px #ffb52a, 0 1px 2px #000; }
`;
let styled = false;
export function ensureItemStyle(): void { if (!styled) { styled = true; document.head.append(mk('style', '', CSS)); } }
