/** The drawings of the page after a land (after-land.ts): a badge for each kind of finding, a line drawing for each shape of spell, and a wizard's head in their robe's colours. */
import type { TeamPal } from './art/px';

const INK = 'stroke="#1a0b14" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"', SHIELD = 'M32 6c8 5 15 6 21 6 1 22-5 37-21 46C16 49 10 34 11 12c6 0 13-1 21-6z';
/** The badges' colours: once in the page. */
export const PAINTS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="al-gold" x2="0" y2="1"><stop stop-color="#ffe98f"/><stop offset=".55" stop-color="#eda82c"/><stop offset="1" stop-color="#9a5416"/></linearGradient>
<linearGradient id="al-fire" x2="0" y2="1"><stop stop-color="#ffd44d"/><stop offset=".55" stop-color="#fb7a1e"/><stop offset="1" stop-color="#b72b12"/></linearGradient>
<linearGradient id="al-red" x2="0" y2="1"><stop stop-color="#ff8a7e"/><stop offset=".5" stop-color="#e2333f"/><stop offset="1" stop-color="#8c1230"/></linearGradient>
<linearGradient id="al-ice" x2="0" y2="1"><stop stop-color="#e9ffff"/><stop offset=".5" stop-color="#6fd3f5"/><stop offset="1" stop-color="#2877c4"/></linearGradient>
<linearGradient id="al-bone" x2="0" y2="1"><stop stop-color="#fff6dc"/><stop offset=".6" stop-color="#dcc39a"/><stop offset="1" stop-color="#94734f"/></linearGradient>
<linearGradient id="al-stone" x2="0" y2="1"><stop stop-color="#cfc7d6"/><stop offset=".6" stop-color="#9389a0"/><stop offset="1" stop-color="#5a5068"/></linearGradient></defs></svg>`;
const BADGE = {
  graves:`<path ${INK} fill="url(#al-stone)" d="M8 54V28a11 11 0 0 1 22 0v26z"/><path ${INK} fill="url(#al-stone)" d="M31 56V22a12.5 12.5 0 0 1 25 0v34z"/><path stroke="#4c4358" stroke-width="3.4" stroke-linecap="round" d="M43.500 19v17m-6-11h12M19 26v11m-4-7h8"/><path ${INK} fill="#5f7d3a" d="M4 58c6-7 11-3 15-5 6-3 10 2 15-1 6-3 9 2 14 0 6-2 9 2 12 6z"/>`,
  bare:`<path ${INK} fill="url(#al-gold)" d="${SHIELD}"/><path ${INK} fill="#170b1e" d="M36 5l-7 15 8 6-10 13 7 4-6 16 3 1 11-19-7-5 9-13-8-7 7-9z"/>`,
  saved:`<path ${INK} fill="url(#al-gold)" d="${SHIELD}"/><path ${INK} fill="url(#al-red)" d="M32 47C18 38 17 29 20 25c4-5 10-3 12 2 2-5 8-7 12-2 3 4 2 13-12 22z"/>`,
  foe:`<path ${INK} fill="url(#al-bone)" d="M32 8c14 0 22 9 22 21 0 7-3 11-7 14v8c0 3-2 5-5 5H22c-3 0-5-2-5-5v-8c-4-3-7-7-7-14C10 17 18 8 32 8z"/><path fill="#2a1020" d="M17 28c5-3 10-1 12 3-1 6-9 8-12 4zM47 28c-5-3-10-1-12 3 1 6 9 8 12 4zM32 37l-3.500 6h7z"/><path stroke="#2a1020" stroke-width="2.400" d="M26 48v7m6-7v7m6-7v7"/><circle cx="23" cy="31" r="1.800" fill="#ff5b3d"/><circle cx="41" cy="31" r="1.800" fill="#ff5b3d"/>`,
  share:`<circle ${INK} cx="32" cy="32" r="25" fill="#5a3240"/><path ${INK} fill="url(#al-fire)" d="M32 32V7a25 25 0 0 1 15 45z"/><circle ${INK} cx="32" cy="32" r="8" fill="#24111f"/>`,
  burst:`<path ${INK} fill="url(#al-fire)" d="M32 3l6 13 12-8-3 14 15 1-12 9 12 9-15 2 4 14-13-7-6 13-6-13-13 7 4-14-15-2 12-9L2 23l15-1-3-14 12 8z"/><path fill="#fff3c0" d="M32 19l4 8 9-1-5 7 5 7-9-1-4 8-4-8-9 1 5-7-5-7 9 1z"/>`,
  ice:`<path ${INK} fill="url(#al-ice)" d="M32 4l11 14-3 26-8 14-8-14-3-26z"/><path ${INK} fill="url(#al-ice)" d="M12 24l8 9 2 14-4 9-9-11-2-12zM52 24l-8 9-2 14 4 9 9-11 2-12z"/><path stroke="#fff" stroke-opacity=".8" stroke-width="2" d="M32 11v36M32 24l7-4"/>`,
  fresh:`<path ${INK} fill="#8a5a34" d="M8 54l28-28 5 5-28 28z"/><path ${INK} fill="url(#al-gold)" d="M42 4l4 12 13 1-10 8 4 13-11-8-11 8 4-13-10-8 13-1z"/><path stroke="#ffe08a" stroke-width="3" stroke-linecap="round" d="M14 12v8m-4-4h8M54 46v8m-4-4h8"/>`,
  rocks:`<ellipse cx="32" cy="34" rx="26" ry="11" fill="none" stroke="#e9b96a" stroke-width="3" stroke-dasharray="5 4"/><path ${INK} fill="url(#al-stone)" d="M6 27l10-7 9 6-2 11-11 3-8-6zM40 24l9-9 10 6-1 11-9 5-9-5zM26 45l8-6 10 5-1 10-10 4-8-5z"/>`,
  close:`<path ${INK} fill="url(#al-red)" d="M32 57C9 42 5 28 9 18c5-11 18-10 23 1 5-11 18-12 23-1 4 10 0 24-23 39z"/><path fill="none" stroke="#1a0b14" stroke-width="4" stroke-linejoin="round" d="M33 18l-7 10 10 6-9 9 6 13"/>`,
};
export type Badge = keyof typeof BADGE;
export const badge = (k: Badge): string => `<svg class="bdg" viewBox="0 0 64 64" aria-hidden="true">${BADGE[k]}</svg>`;

const SHAPES: Record<string, [string, string]> = {beam:['Beam','M3 21L21 3M8 21l13-13'],spray:['Spray','M3 12L21 4M3 12h18M3 12l18 8'],imbue:['Burst','M4 20l5-15M4 20l16-5M4 20L17 7'],nova:['Ring','M12 3a9 9 0 1 0 .01 0M12 10a2 2 0 1 0 .01 0'],quake:['Quake','M2 14l5-6 3 8 4-11 3 9 5-4'],missile:['Missile','M15 5a5 5 0 1 0 .01 0M9 13l-6 6M12 16l-4 5'],arc:['Arc','M13 2L6 13h6l-2 9 8-12h-6z'],stream:['Stream','M3 18l7-7M9 20l7-7M12 9l7-6'],blast:['Blast','M12 2v5M12 17v5M2 12h5M17 12h5M12 9a3 3 0 1 0 .01 0'],blink:['Blink','M3 12h5M11 12h3M17 5l5 7-5 7'],weapon:['Weapon','M4 20l3-3M5 15l4 4M8 16L20 4'],turret:['Turret','M7 21h10M12 21v-8M8 5l8 4-8 4z'],aura:['Aura','M12 7a5 5 0 1 0 .01 0M12 2v2M12 20v2M2 12h2M20 12h2'],strike:['Strike','M12 2v13M7 10l5 6 5-6M5 21h14'],geyser:['Geyser','M12 21V6M7 12l5-7 5 7M4 21h16'],patch:['Patch','M3 15c3-5 15-5 18 0s-15 5-18 0'],discharge:['Discharge','M12 12L4 4M12 12l9-5M12 12l4 9M12 12l-9 5'],orbitals:['Orbitals','M12 10a2 2 0 1 0 .01 0M5 5h.01M20 9h.01M8 20h.01'],glyph:['Glyph','M12 3l9 9-9 9-9-9z']};
export const shapeName = (k: string): string => SHAPES[k]?.[0] ?? k.charAt(0).toUpperCase() + k.slice(1);
export const shapeIcon = (k: string): string => `<svg class="shp" viewBox="0 0 24 24" aria-hidden="true"><path d="${(SHAPES[k] ?? SHAPES.blast)[1]}"/></svg>`;

/** `name` goes in as it is: escape it first. */
export const face = (t: TeamPal, name: string, small = false): string => `<svg class="face${small ? ' s' : ''}" style="--c:${t.light}" viewBox="0 0 64 64" role="img" aria-label="${name}"><rect width="64" height="64" fill="${t.deep}"/><path fill="#f0c9a0" d="M20 32h24v12H20z"/><path fill="#efe9df" d="M17 42c5-4 10-5 15-5s10 1 15 5c0 10-7 18-15 21-8-3-15-11-15-21z"/><circle cx="32" cy="40" r="4" fill="#e0a37c"/><circle cx="25.500" cy="36" r="2" fill="#2a1020"/><circle cx="38.500" cy="36" r="2" fill="#2a1020"/><path fill="${t.main}" d="M15 28C22 21 24 6 37 3c-3 6 5 13 12 25z"/><path fill="${t.dark}" d="M37 3c-3 6 5 13 12 25h-9C36 18 33 10 37 3z"/><path fill="${t.trim}" d="M16 25c10 3 22 3 32 0l2 5c-11 4-25 4-36 0z"/><path fill="${t.main}" d="M6 33c8-6 44-6 52 0-8 3-44 3-52 0z"/></svg>`;
