/** What the game master can ask for beyond the news and the look (watch.ts): who waits at a stop, and what each player has now. Only looks. */
import {
  ARCHETYPES, GUARD_NAME, HELP, KEYED_EL, MAX_SEATS, N_EL, WARD, aurasOn, concMax, elementName, freeBindings, isHaste, queuedOf, runeMax, wardsOn, STOP_PHASE, foesAt, stopsNow, type Errand, type World,
  guardDown,
} from '@wizard-sim/sim';
import { stopName } from './moves';

const PHASES: Record<number, string> = { [STOP_PHASE.ahead]: 'nobody has come near', [STOP_PHASE.laid]: 'there, and noticed nobody', [STOP_PHASE.fight]: 'FIGHT', [STOP_PHASE.won]: 'beaten' };
const ERRANDS: Record<Errand, string> = { none: '. Nobody runs for help', here: '. One of them will run for the others', off: '. One of them is running for the others', there: '. The others were fetched', stopped: '. The one who runs for help was stopped' };
const one = (v: number): string => `${Math.round(v * 10) / 10}`;

/** Who is at stop `id`, or at every stop not beaten: kinds, how many, and what one of them has with its tuning in. */
export function foesText(w: World, id?: string): string {
  const all = stopsNow(w).filter((s) => (id ? s.id === id : s.phase !== STOP_PHASE.won));
  if (!all.length) return id ? `No stop or crew called ${id}. There are: ${stopsNow(w).map((s) => s.id).join(', ')}` : 'Nobody is left on the road.';
  return all.map((s) => {
    const rows = foesAt(w, s.k).map((f) => `  ${f.n} ${ARCHETYPES[f.arch].name} (${ARCHETYPES[f.arch].id}): ${Math.round(f.health)} health, ${one(f.damage)} a blow, ${one(f.speed)} u/s${f.coming ? `. ${f.coming === f.n ? 'Only if fetched' : `${f.coming} of them only if fetched`}` : ''}${f.later ? `. ${f.later === f.n ? 'They may come' : `up to ${f.later} of them come`} once it has begun` : ''}`);
    return [`${s.spot < 0 ? s.id : `${s.id} at spot ${s.spot}`} (${stopName(s.id)}), ${PHASES[s.phase]}${s.phase !== STOP_PHASE.won ? ERRANDS[s.runner] : ''}${s.help && s.help !== HELP.none ? '. You sent more to fetch' : ''}:`, ...(rows.length ? rows : ['  nobody'])].join('\n');
  }).join('\n');
}

/** The elements in a counts array (9 a slot), Shield and Sigil left out: they say what kind of thing it is, not what it carries. */
function carries(els: Uint8Array, at: number): string {
  const out: string[] = [];
  for (let id = 1; id <= N_EL; id++) { const n = els[at * N_EL + id - 1], el = elementName(id); if (n && el !== 'shield' && el !== 'sigil') out.push(n > 1 ? `${el} x${n}` : el); }
  return out.join(', ');
}

/** What every player has in hand: health, Concentration, runes, and what they wear and wield. */
export function playersText(w: World): string {
  const b = w.bodies, s = w.seats, out: string[] = [];
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i]) continue;
    const runes: string[] = [], has: string[] = [];
    for (let id = 1; id <= KEYED_EL; id++) if (runeMax(w, i, id) > 0) runes.push(`${elementName(id)} ${Math.floor(s.runes[i * N_EL + id - 1] + queuedOf(w, i, id))}/${Math.round(runeMax(w, i, id))}${queuedOf(w, i, id) ? ` (${queuedOf(w, i, id)} queued)` : ''}`);
    for (const k of wardsOn(w, i)) has.push(`a ${s.ward[k] === WARD.stone ? 'stone ward' : 'ward'}${carries(s.wardEls, k) ? ` (${carries(s.wardEls, k)})` : ''}`);
    for (const k of aurasOn(w, i)) has.push(isHaste(w, k) ? 'Haste' : `an aura (${carries(s.auraEls, k)})`);
    if (s.weapon[i]) has.push(`a ${elementName(s.weapon[i])} weapon, ${s.weaponUses[i]} uses left`);
    if (s.guard[i]) has.push(`a ${GUARD_NAME[s.guard[i]]} guard${guardDown(w, i) ? ' (beaten down, on its way back)' : ''}`);
    const conc = concMax(w, i);
    out.push(`Player ${i + 1}: ${b.downed[i] ? 'down' : `${Math.round(Math.max(0, b.hp[i]))}/${Math.round(b.maxHp[i])} health`}${conc > 0 ? `, ${Math.round((s.conc[i] / conc) * 100)}% Concentration` : ''}, ${freeBindings(w, i)} free Bindings\n  runes: ${runes.join(', ') || 'none'}\n  has: ${has.join('; ') || 'no ward, aura, weapon or guard'}`);
  }
  return out.join('\n');
}
