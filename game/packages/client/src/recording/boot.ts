/**
 * A recording's way in: what it draws with (pack.ts), then the page itself (main.ts), whose effects ask for their pictures as they are
 * imported. Without `data-pack` (its size) on the page, each file is asked for by itself.
 */
import { unpack } from './pack';

const size = Number(document.documentElement.dataset.pack), wait = document.getElementById('wait')!, told = document.getElementById('told')!;

(size ? unpack('pack.json', size, (mb, k) => { told.textContent = `Loading ${mb}`; wait.style.setProperty('--k', String(k * 0.4)); }) : Promise.resolve())
  .then(() => import('./main')).catch((e: unknown) => { console.error(e); told.textContent = `This recording couldn't be shown: ${e instanceof Error ? e.message : String(e)}`; });
