/**
 * Keeps the sim's room in step with a saved scene: a scene that is a room (it has game/content/generated/rooms/
 * <scene>.room.json) gets its room exported again on every save (tools/kit/room.py, in the compile worker), and the
 * build's room module (packages/sim/src/rooms.gen.ts, what `npm run content:build` writes) is made again from it. Each
 * file is written only when its text changes, so saving an unchanged scene leaves git clean.
 * why: code/2026-12-10-editor-save-exports-room
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { CompileWorker } from './compile-worker';

/** What a save did to the scene's room: null for a scene that isn't a room. */
/** changed: the room the sim walks on changed (rooms.gen.ts was rewritten), so the golden and bot-run hashes may need re-recording. */
export type RoomSync = { files: string[]; changed: boolean; ms: number; summary?: Record<string, unknown> } | { error: string } | null;

type ContentBuild = { loadProject: () => unknown; compileProject: (p: unknown) => { rooms: unknown[]; errors: string[] }; emitModule: (rooms: unknown[]) => string; GEN_OUT: string };

export function roomSync(repoRoot: string, worker: CompileWorker) {
  const game = join(repoRoot, 'game'), rooms = join(game, 'content/generated/rooms');
  const mod = (f: string) => import(/* @vite-ignore */ pathToFileURL(join(game, 'packages/content/src', f)).href);
  return async (name: string): Promise<RoomSync> => {
    if (!existsSync(join(rooms, `${name}.room.json`))) return null;
    const t = performance.now();
    try {
      const r = await worker.room(name);
      const files = r.written ? [r.file] : [];
      const { loadProject, GEN_OUT } = (await mod('ldtk.mjs')) as ContentBuild, { compileProject, emitModule } = (await mod('compile.mjs')) as ContentBuild;
      const built = compileProject(loadProject());
      if (built.errors.length) return { error: `${r.file} is exported, but content:build fails:\n${built.errors.join('\n')}` };
      const text = emitModule(built.rooms);
      if (!existsSync(GEN_OUT) || readFileSync(GEN_OUT, 'utf8').replace(/\r\n/g, '\n') !== text.replace(/\r\n/g, '\n')) {
        writeFileSync(GEN_OUT, text);
        files.push('game/packages/sim/src/rooms.gen.ts');
      }
      return { files, changed: files.includes('game/packages/sim/src/rooms.gen.ts'), ms: Math.round(performance.now() - t), summary: r.summary };
    } catch (e) {
      return { error: `the room was not exported: ${(e as Error).message}` };
    }
  };
}
