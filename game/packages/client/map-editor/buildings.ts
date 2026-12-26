/**
 * The building files' side of the map editor's server (plugin.ts): /__map/building* over HTTP. A building is one file,
 * tools/kit/buildings/<name>.building.json, with its concept picture beside it (<name>.concept.jpg or .png); the
 * mouldings all buildings share are in mouldings.json there. The page
 * saves the whole document as it changes; a change to the file from outside (an Edit) is pushed to the open pages as
 * building:update.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ServerResponse } from 'node:http';
import { blank, dumpBuilding, type Building } from '../src/world/building/model';
import { HttpError } from './store';

const NAME = /^[a-z0-9][a-z0-9-]*$/;
const IMG: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export function buildingFiles(repoRoot: string, broadcast: (event: string, data: unknown) => void) {
  const dir = join(repoRoot, 'tools/kit/buildings');
  const file = (n: string) => join(dir, `${n}.building.json`);
  const names = () => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.building.json')).map((f) => f.replace('.building.json', '')).sort() : []);
  const checked = (n: string) => { if (!NAME.test(n)) throw new HttpError(400, 'name: lower-case letters, digits and dashes'); return n; };
  const read = (n: string): Building => {
    if (!existsSync(file(checked(n)))) throw new HttpError(404, `no building ${JSON.stringify(n)} in tools/kit/buildings (have: ${names().join(', ')})`);
    return JSON.parse(readFileSync(file(n), 'utf8')) as Building;
  };
  /** the mouldings every building shares */
  const shared = join(dir, 'mouldings.json');
  const mouldings = (): Record<string, unknown> => (existsSync(shared) ? (JSON.parse(readFileSync(shared, 'utf8')).profiles ?? {}) : {});
  const image = (n: string) => Object.keys(IMG).map((x) => join(dir, `${n}.concept.${x}`)).find((f) => existsSync(f));
  /** what each file held when the server last wrote it, so the watcher tells an outside edit from the page's own save */
  const written = new Map<string, string>();
  const json = (res: ServerResponse, v: unknown) => { res.statusCode = 200; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(v)); };

  /** Answer a /__map/building* request; false when the route is not one of these. */
  function route(key: string, q: Record<string, string>, b: Record<string, unknown>, res: ServerResponse): boolean {
    const name = String(b.name ?? q.name ?? '');
    switch (key) {
      case 'GET buildings': json(res, names().map((n) => ({ name: n, concept: !!image(n) }))); return true;
      case 'GET building': json(res, { name, doc: read(name), concept: !!image(name) }); return true;
      case 'POST building': {
        const doc = b.doc as Building;
        if (!doc || !Array.isArray(doc.volumes)) throw new HttpError(400, 'doc: a building document');
        if (!existsSync(file(checked(name)))) throw new HttpError(404, `no building ${name}`);
        const text = dumpBuilding({ ...doc, name });
        written.set(name, text); writeFileSync(file(name), text);
        json(res, { saved: true }); return true;
      }
      case 'POST building-new': {
        if (names().includes(checked(name))) throw new HttpError(409, `${name} exists`);
        mkdirSync(dir, { recursive: true });
        const text = dumpBuilding(b.from ? { ...read(String(b.from)), name } : blank(name));
        written.set(name, text); writeFileSync(file(name), text);
        json(res, { name }); return true;
      }
      case 'GET building-image': {
        const f = image(checked(name));
        if (!f) throw new HttpError(404, `${name} has no concept picture`);
        res.setHeader('content-type', IMG[f.split('.').pop()!]); res.setHeader('cache-control', 'no-cache'); res.end(readFileSync(f)); return true;
      }
      case 'POST building-image': {
        const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(String(b.data ?? ''));
        if (!m) throw new HttpError(400, 'data: a jpeg, png or webp data URL');
        read(name);
        writeFileSync(join(dir, `${name}.concept.${m[1] === 'jpeg' ? 'jpg' : m[1]}`), Buffer.from(m[2], 'base64'));
        json(res, { saved: true }); return true;
      }
      case 'GET building-mouldings': json(res, { profiles: mouldings() }); return true;
      case 'POST building-mouldings': {
        // one shared moulding saved (profile) or taken out (no profile)
        const all = mouldings(), key = String(b.profile_name ?? '').trim();
        if (!key) throw new HttpError(400, 'profile_name');
        if (b.profile) all[key] = b.profile; else delete all[key];
        mkdirSync(dir, { recursive: true });
        writeFileSync(shared, `${JSON.stringify({ profiles: all }, null, 1)}\n`);
        broadcast('building:mouldings', { profiles: all });
        json(res, { profiles: all }); return true;
      }
      default: return false;
    }
  }

  /** Tell the open pages of outside edits; returns what ends the watch. */
  function watchFiles(): () => void {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const timers = new Map<string, NodeJS.Timeout>();
    const w = watch(dir, (_ev, f) => {
      if (!f || !String(f).endsWith('.building.json')) return;
      const n = String(f).replace('.building.json', '');
      clearTimeout(timers.get(n));
      timers.set(n, setTimeout(() => {
        if (!existsSync(file(n))) return;
        const text = readFileSync(file(n), 'utf8');
        if (written.get(n) === text) return;
        written.set(n, text);
        try { broadcast('building:update', { name: n, doc: JSON.parse(text) }); } catch { /* half-written: the next event has it whole */ }
      }, 150));
    });
    return () => { w.close(); for (const t of timers.values()) clearTimeout(t); };
  }
  return { route, watchFiles };
}
