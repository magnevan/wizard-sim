// node bench.mjs [frames] [--soft]: what a frame costs on this machine's graphics card, today's flame against the fluid one.
// Needs serve.mjs running. Every case is run twice, in turn, so a machine that warms up or gets busy shows.
import { launchChrome } from '../../game/scripts/serve.mjs';
const n = Number(process.argv[2]) || 300, soft = process.argv.includes('--soft'), url = 'http://localhost:5205';
const CASES = [['today, 3 runes', 'look=today'], ['fluid, 3 runes', 'look=fluid&fluidfine=3'], ['fluid, 3 runes, coarse heat', 'look=fluid&fluidfine=2'], ['fluid, 3 runes, drawn full size', 'look=fluid&fluidfine=3&res=1'], ['fluid, 3 runes, as on a phone', 'look=fluid&fluidfine=2&rounds=8&res=0.42&step=0.12'], ['today, 5 runes', 'look=today&runes=5'], ['fluid, 5 runes', 'look=fluid&fluidfine=3&runes=5']];
const b = await launchChrome({ headless: true, protocolTimeout: 600000, args: ['--hide-scrollbars', ...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist'])] });
try {
  for (const round of [1, 2]) for (const [name, q] of CASES) {
    const p = await b.newPage();
    await p.setViewport(soft ? { width: 480, height: 270 } : { width: 1920, height: 1080 });
    await p.goto(`${url}/?film&view=17&${q}`); await p.waitForFunction('window.ready', { timeout: 90000 });
    if (round === 1 && name === CASES[0][0]) console.log(await p.evaluate(() => window.gpu()));
    await p.evaluate((k) => window.bench(k), soft ? 3 : 90);   // (casting, and every shader made)
    const [mid, slow] = await p.evaluate((k) => window.bench(k), n);
    console.log(`${name.padEnd(34)} ${mid.toFixed(1)} ms, slowest in 20: ${slow.toFixed(1)}`);
    await p.close();
  }
} finally { await b.close(); }
