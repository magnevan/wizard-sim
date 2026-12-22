/**
 * The ambience is on trial: silent unless the link says ?ambience=plain (or magic), and then a chip says what's playing.
 * B goes to the next set (or none) and V plays each place's calm or uneasy mix whatever is happening there, to compare
 * them where they'll be heard. Offline keys only touch what this player hears.
 * hack: the trial, its keys and `off` go once a set is picked (#38).
 */
import { onOption, opt, setOpt } from '../dev-options';
import { SETS, type Mood, type SetName } from './ambience';

const NEXT_MOOD: Record<Mood, Mood> = { live: 'calm', calm: 'uneasy', uneasy: 'live' };
const MOOD_TEXT: Record<Mood, string> = { live: 'as the place is', calm: 'calm', uneasy: 'uneasy' };
let mood: Mood = 'live';

/** The set this page plays, or null for silence. */
export function ambienceSet(): SetName | null {
  const v = opt('ambience');
  return (SETS as readonly (string | null)[]).includes(v) ? (v as SetName) : null;
}
export const ambienceMood = (): Mood => mood;

let started = false;
/** The keys and the chip, from the moment the page has ?ambience= (at boot, or picked in the Tune panel). */
export function startAmbienceTrial(): void {
  if (opt('ambience') !== null) start();
  else onOption('ambience', start);
}

function start(): void {
  if (started || opt('ambience') === null) return;
  started = true;
  const chip = document.createElement('div');
  chip.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:39;pointer-events:none;padding:6px 12px;border-radius:6px;background:rgba(20,18,26,.78);color:#f3ead6;font:14px/1.4 system-ui,sans-serif;text-align:center;';
  document.body.appendChild(chip);
  const show = () => {
    const set = ambienceSet();
    chip.textContent = `Background: ${set ?? 'off'} (B: next)${set ? ` · Mood: ${MOOD_TEXT[mood]} (V: next)` : ''}`;
  };
  onOption('ambience', show);
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    if (e.code === 'KeyB') setOpt('ambience', SETS[SETS.indexOf(ambienceSet() as SetName) + 1] ?? 'off');
    else if (e.code === 'KeyV') { mood = NEXT_MOOD[mood]; show(); }
  });
  show();
}
