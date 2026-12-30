/**
 * Everything this browser keeps for its player, in one file, and back: the items, the journeys with copies of their lands, and the opening's
 * save. For another computer, or a browser that clears a page's storage. What comes in never takes anything away: items are put together,
 * journeys go next to those that are here. why: design/2026-12-30-a-save-in-a-file
 */
import { addItems, itemsKept } from './items-store';
import { addJourneys, journeys, journeysOf } from './journeys';
import { copyLand, landCopy } from './land-copies';
import { isLandFile } from './land-share';
import { ownLand } from './lands';
import { addSave, loadSave } from './saves';
import { isLand } from './scenario-list';
import { unzipped, zipped } from './zip';

interface SaveFile { wizardSim: 1; at: string; items: unknown; journeys: unknown; opening?: unknown; lands: Record<string, unknown> }
/** Bytes: a file, and what it may unpack to. */
const FILE_CAP = 40 << 20, CAP = 400 << 20;

let said = '', about: 'save' | 'load' = 'save';
/** What came of the last one, for the menu's row of it. */
export const fileSaid = (of: 'save' | 'load'): string => (about === of ? said : '');

export async function fileOf(): Promise<Uint8Array> {
  const all = journeys(), lands: Record<string, unknown> = {};
  for (const id of new Set(all.map((j) => j.land))) { const l = await landCopy(id) ?? await ownLand(id); if (l) lands[id] = l; }
  return zipped({ wizardSim: 1, at: new Date().toISOString(), items: itemsKept(), journeys: all, opening: loadSave() ?? undefined, lands } satisfies SaveFile);
}
/** Puts in what a file holds, and says in words what that was; null when it isn't one of ours. */
export async function fromFile(bytes: Uint8Array): Promise<string | null> {
  const f = await unzipped(bytes, CAP).catch(() => null) as Partial<SaveFile> | null;
  if (typeof f !== 'object' || f?.wizardSim !== 1) return null;
  // (the lands first: once the journeys are in, whoever plays on one of them has to be told at once)
  const wanted = [...journeys(), ...journeysOf(f.journeys)].map((j) => j.land);
  for (const [id, land] of Object.entries(f.lands ?? {})) if (isLand(id) && wanted.includes(id) && isLandFile(land, id)) await copyLand(id, land, wanted);
  const n = addItems(f.items), m = addJourneys(f.journeys), opening = addSave(f.opening);
  if (n < 0 || m < 0) return 'This browser has no room for it, or keeps nothing for this page.';
  const got = [...(m ? [`${m} journey${m === 1 ? '' : 's'}`] : []), ...(n ? [`${n} item${n === 1 ? '' : 's'}`] : []), ...(opening ? ['your place in the opening'] : [])];
  return got.length ? `Loaded ${got.join(' and ')}.` : 'Nothing in that file is newer than what you have.';
}

export async function saveFile(): Promise<void> {
  about = 'save'; said = 'Saving...';
  try {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([await fileOf()] as BlobPart[], { type: 'application/gzip' }));
    a.href = url; a.download = `wizard-sim-${new Date().toISOString().slice(0, 10)}.save`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    said = `Saved as ${a.download}, with your downloads.`;
  } catch { said = 'That could not be saved.'; }
}
/** Asks for a file. Was it one of ours? */
export async function loadFile(): Promise<boolean> {
  const pick = document.createElement('input');
  pick.type = 'file'; pick.accept = '.save,.gz,application/gzip';
  pick.style.display = 'none'; document.body.append(pick); // (one that is nowhere on the page may be cleared away while they look for the file)
  const file = await new Promise<File | null>((done) => { pick.addEventListener('change', () => done(pick.files?.[0] ?? null)); pick.addEventListener('cancel', () => done(null)); pick.click(); });
  pick.remove();
  if (!file) return false;
  about = 'load'; said = 'Loading...';
  const words = file.size > FILE_CAP ? null : await file.arrayBuffer().then((b) => fromFile(new Uint8Array(b))).catch(() => null);
  said = words ?? 'That is not a Wizard Sim save.';
  return words !== null;
}
