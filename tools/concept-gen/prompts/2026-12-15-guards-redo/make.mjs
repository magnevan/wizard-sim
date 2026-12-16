// usage: node tools/concept-gen/prompts/2026-12-15-guards-redo/make.mjs
// Writes guards-<name>.txt beside it for each guard in specifics.json: the save line, common.txt, then the guard's text.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const common = readFileSync(join(here, 'common.txt'), 'utf8').trim();
const specifics = JSON.parse(readFileSync(join(here, 'specifics.json'), 'utf8'));
for (const [name, text] of Object.entries(specifics)) {
  const save = `Generate one image with your image generation tool, then save it as guards-${name}.png in the current directory. Reply with just the file name.`;
  const end = 'Pictures only in each panel, the six panels in reading order from top left.';
  writeFileSync(join(here, `guards-${name}.txt`), `${save}\n\n${common}\n\n${text}\n\n${end}\n`);
  console.log('wrote', `guards-${name}.txt`);
}
