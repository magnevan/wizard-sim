import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { parseKnobValues } from './src/art/fx-knobs-check';
import { gameMaster } from './gm/hub';
import { mapEditor } from './map-editor/plugin';
import { packArt, packedFiles } from './pack-art';
import { builds, changes } from '../../tools/challenges/changes.mjs';
import { kitArtFor, kitArtPaths } from './src/view3d/kit-art-for';
import { placeArtPaths } from './src/view3d/places/art';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * The Sound Lab's two helpers (audio/lab.ts). They exist on the dev server only, so nothing here can reach
 * a build: /__ref/ serves the local, never-published .reference folder, and /__lab/notes keeps the lab's
 * notes in content/audio/lab-notes.json.
 */
function soundLab(): Plugin {
  const ref = join(here, '../../../.reference/audio'), notes = join(here, '../../content/audio/lab-notes.json');
  const read = () => (existsSync(notes) ? JSON.parse(readFileSync(notes, 'utf8')) : {});
  return {
    name: 'sound-lab', apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__ref/', (req, res) => {
        const file = join(ref, normalize(decodeURIComponent((req.url ?? '').split('?')[0])));
        if (!file.startsWith(ref) || !existsSync(file)) { res.statusCode = 404; res.end(); return; }
        res.end(readFileSync(file));
      });
      server.middlewares.use('/__lab/notes', (req, res) => {
        if (req.method !== 'POST') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(read())); return; }
        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', () => {
          const { id, ...note } = JSON.parse(body), all = read();
          all[id] = { ...note, at: new Date().toISOString() };
          writeFileSync(notes, `${JSON.stringify(all, null, 2)}\n`);
          res.end('ok');
        });
      });
    },
  };
}

/**
 * The 3D VFX Studio's "Send to Claude" (lab/cast3d/studio.ts), dev server only: POST /__fx/note with { note, url, t,
 * knobs, fxoff, png } writes game/shots/studio/<stamp>.json and, if a frame came, <stamp>.png (shots/ is gitignored);
 * Claude reads the newest. The png is a data URL of the canvas; anything else is refused whole.
 */
function fxNote(): Plugin {
  const dir = join(here, '../../shots/studio');
  return {
    name: 'fx-note', apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__fx/note', (req, res) => {
        res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.statusCode = 405; res.end('{"ok":false}'); return; }
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 3e7) req.destroy(); });
        req.on('end', () => {
          let raw: { note?: unknown; png?: unknown };
          try { raw = JSON.parse(body); } catch { res.statusCode = 400; res.end('{"ok":false,"errors":["not JSON"]}'); return; }
          if (!raw || typeof raw !== 'object' || typeof raw.note !== 'string') { res.statusCode = 400; res.end('{"ok":false,"errors":["no note"]}'); return; }
          mkdirSync(dir, { recursive: true });
          const stamp = new Date().toISOString().replace(/[:.]/g, '-');
          const { png, ...rest } = raw;
          const m = typeof png === 'string' ? /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(png) : null;
          if (m) writeFileSync(join(dir, `${stamp}.png`), Buffer.from(m[1], 'base64'));
          writeFileSync(join(dir, `${stamp}.json`), `${JSON.stringify({ ...rest, png: m ? `${stamp}.png` : null }, null, 2)}\n`);
          res.end(JSON.stringify({ ok: true, file: `shots/studio/${stamp}.json` }));
        });
      });
    },
  };
}

/**
 * The VFX knob panel's Save (lab/vfx-lab/knob-panel.ts), dev server only: POST /__fx/knobs with `{ id: number }`
 * writes src/art/fx-knobs.json (sorted, pretty); GET returns it. Anything but an object of finite numbers under
 * knob-shaped ids is refused whole, so a bad post can't half-write the file.
 */
function fxKnobs(): Plugin {
  const file = join(here, 'src/art/fx-knobs.json');
  return {
    name: 'fx-knobs', apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__fx/knobs', (req, res) => {
        res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.end(existsSync(file) ? readFileSync(file, 'utf8') : '{}'); return; }
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 1e6) req.destroy(); });
        req.on('end', () => {
          const fail = (errors: string[]): void => { res.statusCode = 400; res.end(JSON.stringify({ ok: false, errors })); };
          let raw: unknown;
          try { raw = JSON.parse(body); } catch { fail(['not JSON']); return; }
          const { values, errors } = parseKnobValues(raw);
          if (errors.length) { fail(errors); return; }
          const sorted = Object.fromEntries(Object.entries(values).sort(([a], [b]) => (a < b ? -1 : 1)));
          writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
          res.end(JSON.stringify({ ok: true, count: Object.keys(sorted).length }));
        });
      });
    },
  };
}

/**
 * GET /__lab/root, dev server only: the client folder this server serves, so a script (fx-sheet) reuses a server on a
 * shared port only when it is this checkout's.
 */
function labRoot(): Plugin {
  return {
    name: 'lab-root', apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__lab/root', (_req, res) => { res.setHeader('content-type', 'text/plain'); res.end(here); });
    },
  };
}

/**
 * The KTX2 transcoder (three's basis_transcoder.js + .wasm) at <base>basis/, where world/tex-ktx2.ts loads it: served in
 * dev, copied into dist on a build. It is three's own copy, so it can't drift from the loader.
 * why: code/2026-12-21-ktx2-textures
 */
function basisTranscoder(): Plugin {
  const dir = join(here, '../../node_modules/three/examples/jsm/libs/basis');
  const files = ['basis_transcoder.js', 'basis_transcoder.wasm'];
  return {
    name: 'basis-transcoder',
    configureServer(server) {
      server.middlewares.use('/basis/', (req, res) => {
        const f = (req.url ?? '').split('?')[0].replace(/^\//, '');
        if (!files.includes(f)) { res.statusCode = 404; res.end(); return; }
        res.setHeader('content-type', f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        res.end(readFileSync(join(dir, f)));
      });
    },
    generateBundle() {
      for (const f of files) this.emitFile({ type: 'asset', fileName: `basis/${f}`, source: readFileSync(join(dir, f)) });
    },
  };
}

/**
 * The game's lockstep fingerprint: a hash over the sim, the rules and the net code, as text with LF line ends (so a
 * Windows checkout and the Linux deploy agree). Two pages may play one match only if theirs match (net/netplay.ts):
 * any change to how the world steps makes builds drift apart at the first input, which looks like a dropped link.
 */
function simBuild(): string {
  const h = createHash('sha1');
  const walk = (dir: string, rel: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name), r = `${rel}/${name}`;
      if (name === 'node_modules' || name === 'test') continue;
      if (!/\.[a-z]+$/.test(name)) { walk(full, r); continue; }
      if (!/\.(ts|js|json)$/.test(name)) continue;
      h.update(r); h.update(readFileSync(full, 'utf8').replace(/\r\n/g, '\n'));
    }
  };
  for (const pkg of ['sim', 'rules', 'net']) walk(join(here, '..', pkg, 'src'), pkg);
  return h.digest('hex').slice(0, 8);
}

/** The commit being built, short, for bug reports (report.ts); "+changes" when the tree has uncommitted edits. */
function gitCommit(): string {
  try {
    const sha = execSync('git rev-parse --short HEAD', { cwd: here, encoding: 'utf8', windowsHide: true }).trim();
    const dirty = execSync('git status --porcelain --untracked-files=no', { cwd: here, encoding: 'utf8', windowsHide: true }).trim() !== '';
    return dirty ? `${sha}+changes` : sha;
  } catch { return 'unknown'; }
}

/**
 * dist/build-info.json: the commit a build was made from, read by the servers tool (tools/servers/) to say how
 * far a preview server's build is behind. Worked out on every build, so a watch rebuild stamps its own commit.
 */
function buildInfo(): Plugin {
  let builtAt = 0;   // (when it began: a file saved while it runs may have missed it)
  return {
    name: 'build-info', apply: 'build',
    buildStart() { builtAt = Date.now(); },
    generateBundle() {
      let commit = 'unknown', dirty = false;
      try {
        commit = execSync('git rev-parse HEAD', { cwd: here, encoding: 'utf8', windowsHide: true }).trim();
        dirty = execSync('git status --porcelain --untracked-files=no', { cwd: here, encoding: 'utf8', windowsHide: true }).trim() !== '';
      } catch { /* not a checkout */ }
      this.emitFile({ type: 'asset', fileName: 'build-info.json', source: `${JSON.stringify({ commit, dirty, builtAt })}\n` });
    },
  };
}

/** Whether a scene has a building in a look (tools/kit/looks), so its room draws the looks' own pictures too (surface.ts lookMats). */
const wearsLook = (kit: { instances: { look?: string }[] }): boolean => kit.instances.some((i) => i.look);
const LOOK_ART = /^generated\/textures\/(looks\/|relief\/grain-)/;
/** Every room the game has a scene for: the scene's data file, and the paths under content/generated/ its art comes from. */
function sceneArt(): Map<string, { scene: string; art: string[]; looks: boolean }> {
  const gen = join(here, '../../content/generated'), pieces = JSON.parse(readFileSync(join(here, '../../../tools/kit/kit.json'), 'utf8')).pieces;
  const out = new Map<string, { scene: string; art: string[]; looks: boolean }>();
  // the scenes the game imports (kit-scene.ts SCENES)
  for (const [, room, scene] of readFileSync(join(here, 'src/view3d/kit-scene.ts'), 'utf8').matchAll(/(\w+): \(\) => import\('\.\.\/world\/kit-([\w-]+)\.json'\)/g)) {
    const data = JSON.parse(readFileSync(join(here, `src/world/kit-${scene}.json`), 'utf8'));
    // (and where the fights to rate are, what those with a place of their own stand in it)
    const own = room === 'challenge' ? placeArtPaths((f) => existsSync(join(gen, f))) : [];
    out.set(room, { scene, looks: wearsLook(data), art: [...new Set([...kitArtPaths(kitArtFor(data, pieces, (f) => existsSync(join(gen, f)))), ...own])] });
  }
  if (!out.size) throw new Error('sceneArt: no scene imports found in view3d/kit-scene.ts');
  return out;
}
/** The same for each land beside this build, dealt for it or kept (public/lands, scripts/deal-lands.mjs): its file, and its art. */
function landArt(): { id: string; art: string[]; looks: boolean; ox: boolean }[] {
  const dir = join(here, 'public/lands'), gen = join(here, '../../content/generated');
  if (!existsSync(dir)) return [];
  const pieces = JSON.parse(readFileSync(join(here, '../../../tools/kit/kit.json'), 'utf8')).pieces;
  return readdirSync(dir).filter((f) => /^land[0-9a-f]{8}\.json$/.test(f)).sort().map((f) => {
    const id = f.slice(0, -5);
    const { kit, room } = JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8'));
    return { id, ox: room.markers.some((m: { id: string }) => m.id === 'tale-furrow'), looks: wearsLook(kit), art: [...new Set(kitArtPaths(kitArtFor(kit, pieces, (f) => existsSync(join(gen, f)))))] };
  });
}

/**
 * dist/game-files.json: what the game fetches to start in each room, for the lobby to download while people gather
 * (lobby-ahead.ts). `all`: the game's code and the art every room loads; `rooms`: each room's own.
 * why: code/2026-12-23-lobby-downloads-ahead
 */
function gameFiles(): Plugin {
  return {
    name: 'game-files', apply: 'build', enforce: 'post',
    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).flatMap((f) => (f.type === 'chunk' ? [f] : [])), assets = Object.values(bundle).flatMap((f) => (f.type === 'asset' ? [f] : []));
      /** A module's chunk and all it imports on the way in. */
      const code = (end: string): string[] => {
        const seen = new Set<string>(), add = (name: string): void => { const c = bundle[name]; if (seen.has(name) || c?.type !== 'chunk') return; seen.add(name); c.imports.forEach(add); };
        const from = chunks.find((c) => c.moduleIds.some((m) => m.replace(/\\/g, '/').endsWith(end)));
        if (!from) this.error(`game-files: no code found for ${end} (vite.config.ts gameFiles)`);
        add(from.fileName);
        return [...seen];
      };
      /** What a file under content/ was built into: a packed one (pack-art.ts), else vite's own. */
      const built = new Map<string, string[]>(packedFiles);
      for (const a of assets) for (const o of a.originalFileNames) { const p = o.replace(/\\/g, '/').split('/content/').pop()!; if (!built.has(p)) built.set(p, [a.fileName]); }
      const art = (keep: (path: string) => boolean): string[] => [...built].filter(([p]) => keep(p)).flatMap(([, f]) => f);
      const all = new Set([
        ...['src/main3d.ts', 'src/loading-screen.ts', 'src/world/building/trim.ts', 'src/world/building/range.ts', 'mouldings.json', 'meshopt_simplifier.js'].flatMap(code),
        'basis/basis_transcoder.js', 'basis/basis_transcoder.wasm',
        // effects, buildings' surfaces (world/building/surface.ts), laid stones and foliage, everybody's models
        ...art((p) => /^generated\/(fx\/|textures\/(relief\/(?!grain-)|decor\/))/.test(p) || /^generated\/textures\/((ashlar|limestone|sandstone|sandstone-plain|slate|deck|foliage-\w+)|src\/stones-\w+)\.png$/.test(p) || /^assets\/(models\/[^~]*|wizard-arms\.glb|garden\/lantern\.glb|yard\/drill\.glb|torchbearer\/gear\.glb|shaman\/(staff\.glb|camp\.jpg))$/.test(p)),
      ]);
      /** (A texture with a .ktx2 twin is only its fallback: world/tex-ktx2.ts.) */
      const owned = (paths: string[]): Set<string> => new Set(paths.filter((p) => !(p.endsWith('.png') && paths.includes(p.replace(/png$/, 'ktx2')))).map((p) => `generated/${p}`));
      /** A land's settled file (world/settled.ts), when it has one. */
      const weather = (file: string): string[] => (existsSync(join(here, 'public', file)) ? [file] : []);
      const rooms: Record<string, string[]> = Object.fromEntries([...sceneArt()].map(([room, { scene, art: paths, looks }]) => {
        const own = owned(paths);
        return [room, [...new Set([...code(`src/world/kit-${scene}.json`), ...code(`rooms/${room}.gen.ts`), ...art((p) => own.has(p) || (looks && LOOK_ART.test(p)) || p === `generated/layouts/${room}-stones.json` || (room === 'furrow' && /^assets\/ox\/(ox|bell)\.glb$/.test(p))), ...weather(`settled/${scene}.bin`)])].filter((f) => !all.has(f))];
      }));
      for (const { id, art: paths, looks, ox } of landArt()) { const own = owned(paths); rooms[id] = [`lands/${id}.json`, ...weather(`lands/${id}.bin`), ...art((p) => own.has(p) || (looks && LOOK_ART.test(p)) || (ox && /^assets\/(ox\/(ox|bell|yoke)|furrow\/rootwalker)\.glb$/.test(p))).filter((f) => !all.has(f))]; }
      this.emitFile({ type: 'asset', fileName: 'game-files.json', source: JSON.stringify({ all: [...all], rooms }) });
    },
  };
}

/**
 * The 3D game's kit art in the build: world/kit-render.ts globs every original model and texture (the map editor wants
 * them all), and a glob's files land in dist/ whether or not they're ever loaded (over 170 MB, with the textures'
 * source pictures). The game hands kit-render its own URLs instead (view3d/kit-assets.ts, useKitArt), so here the
 * build drops kit-render's URL globs and narrows kit-assets' two globs to the files the shipped scenes use
 * (view3d/kit-art-for.ts: the same choice the page makes when it loads). It fails loudly if a glob it expects isn't
 * there, so a changed glob can't quietly bring the weight back.
 */
function kitGameArt(): Plugin {
  const RENDER_GLOB = /import\.meta\.glob<string>\('\.\.\/\.\.\/\.\.\/\.\.\/content\/generated\/(?:textures|meshy\/kit)\/[^']*',\s*\{[^}]*query: '\?url'[^}]*\}\)/g;
  const ASSET_GLOB = /'\.\.\/\.\.\/\.\.\/\.\.\/content\/generated\/(meshy\/kit|textures)\/[^']*'/g;
  const used = (): string[] => [...new Set([...sceneArt().values(), ...landArt()].flatMap((r) => r.art))].sort();
  return {
    name: 'kit-game-art', apply: 'build', enforce: 'pre',
    transform(code, id) {
      if (/[\\/]world[\\/]kit-render\.ts$/.test(id)) {
        let n = 0;
        const out = code.replace(RENDER_GLOB, () => { n++; return '({} as Record<string, string>)'; });
        if (!n) this.error('kit-render.ts: found no art globs to leave out of the build; has their form changed? (vite.config.ts kitGameArt)');
        return { code: out, map: null };
      }
      if (/[\\/]view3d[\\/]kit-assets\.ts$/.test(id)) {
        const files = used();
        const list = (dir: string) => `[${files.filter((f) => f.startsWith(`${dir}/`)).map((f) => `'../../../../content/generated/${f}'`).join(', ')}]`;
        let n = 0;
        const out = code.replace(ASSET_GLOB, (_m, dir: string) => { n++; return list(dir); });
        if (n !== 2) this.error('view3d/kit-assets.ts: expected its two art globs (vite.config.ts kitGameArt)');
        return { code: out, map: null };
      }
      return undefined;
    },
  };
}

/** The page of recordings (recording.html) in place of the game, for scripts/make-recording.mjs: built apart, so that one is the size of what it shows. */
const RECORDING = process.env.WIZARD_PAGE === 'recording';

// base './' so the built dist/ works from any path (the artifact, itch.io, a file server).
export default defineConfig({
  base: './',
  plugins: [soundLab(), fxKnobs(), fxNote(), labRoot(), mapEditor(join(here, '../../..')), gameMaster(join(here, '../..')), buildInfo(), kitGameArt(), packArt(), basisTranscoder(), ...(RECORDING ? [] : [gameFiles()])],
  define: { __SIM_BUILD__: JSON.stringify(simBuild()), __BUILD_COMMIT__: JSON.stringify(gitCommit()), __FIGHT_CHANGES__: JSON.stringify(changes(join(here, '../../..'))), __BUILT__: JSON.stringify(builds(join(here, '../../..'), ['ratings', 'notes'].flatMap((f) => JSON.parse(readFileSync(join(here, `../../tools/challenges/${f}.json`), 'utf8')).map((x: { commit?: string; build?: string }) => x.commit ?? x.build)))), __INVITE_AT__: JSON.stringify(process.env.WIZARD_INVITE_AT ?? '') },
  // (the compressed textures, world/tex-ktx2.ts, are files like the PNGs)
  assetsInclude: ['**/*.ktx2'],
  server: { port: 5187 },
  preview: { port: 4187 },
  build: {
    ...(RECORDING ? { outDir: 'dist-recording' } : {}),
    // PeerJS loads only when a room is made or joined (net/webrtc.ts).
    chunkSizeWarningLimit: 600,
    // The registry's images stay files, fetched when a room needs them, however small.
    assetsInlineLimit: (file) => (file.replace(/\\/g, '/').includes('/content/assets/') ? false : undefined),
    // One page: the game in 3D (index.html, entry.ts -> main3d.ts, or the landing page for a bare address). The lab pages stay dev-only. Vite's preload helper gets a chunk
    // of its own.
    rolldownOptions: {
      input: RECORDING ? { recording: join(here, 'recording.html') } : { index: join(here, 'index.html') },
      output: { codeSplitting: { groups: [{ name: 'preload', test: /preload-helper/, priority: 2 }] } },
    },
  },
});
