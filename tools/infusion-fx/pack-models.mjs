// Wraps the game's wizard and the infirmary's well as base64 in JSON (models/*.json), because artifacts don't serve .glb.
// The page decodes them and hands the bytes to GLTFLoader. Run from the repo root: node tools/infusion-fx/pack-models.mjs
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const root = path.resolve(here, '../..');
const MODELS = {
  'wizard.json': 'game/content/assets/models/wizard.glb',
  'well.json': 'game/content/generated/meshy/kit/infirmary-well.glb',
};
fs.mkdirSync(path.join(here, 'models'), { recursive: true });
for (const [out, src] of Object.entries(MODELS)) {
  const bytes = fs.readFileSync(path.join(root, src));
  fs.writeFileSync(path.join(here, 'models', out), JSON.stringify({ source: src, glb: bytes.toString('base64') }));
  console.log(out, (bytes.length / 1e6).toFixed(2), 'MB from', src);
}
