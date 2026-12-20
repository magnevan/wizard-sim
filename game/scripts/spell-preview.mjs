// Run npm run sound-gallery first. Example from game/:
// node scripts/spell-preview.mjs sigil,cold/force ../.reference/turret.wav
import { spawnSync } from 'node:child_process';
import { launchChrome } from './serve.mjs';

const [spell, file] = process.argv.slice(2);
const [elements, cast] = (spell ?? '').split('/');
if (!cast || !file?.endsWith('.wav')) throw new Error('Expected elements/cast and output.wav');
const browser = await launchChrome({ headless: true });
try {
  const page = await browser.newPage();
  await page.goto(new URL('../../tools/sound-gallery/index.html', import.meta.url).href);
  const { title, samples, rate } = await page.evaluate(async (queue, cast) => {
    const lab = window.SoundLab;
    if (!queue.every(el => lab.elements.includes(el))) throw new Error('Unknown rune');
    const { out, lead } = await lab.renderMix(queue, cast);
    const left = out.getChannelData(0), right = out.getChannelData(1);
    const samples = [];
    for (let i = Math.round(lead * out.sampleRate); i < out.length; i++) samples.push(left[i], right[i]);
    return { title: lab.mix(queue, cast).title, samples, rate: out.sampleRate };
  }, elements.split(','), cast);
  const result = spawnSync('ffmpeg', ['-v', 'error', '-n', '-f', 'f32le', '-ar', String(rate), '-ac', '2', '-i', 'pipe:0', file],
    { input: Float32Array.from(samples) });
  if (result.error) throw result.error;
  if (result.status) throw new Error(result.stderr.toString());
  console.log(title, file);
} finally {
  await browser.close();
}
