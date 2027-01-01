import { HANDS, SCENES, begin, pilot, play, ready } from './field';
await ready;
const only = process.argv[2]?.split(',');
for (const scene of Object.keys(SCENES).filter((k) => !only || only.includes(k))) for (const idea of [false, true]) for (const first of [false, true]) {
  const r = Array.from({ length: 12 }, (_, k) => { const f = begin(k + 1, scene, idea); let go: [number, number] = [0, 0]; for (let t = 0; t < 60 * 60 && !f.over; t++) { if (t % 9 === 0) go = pilot(f, first); play(f, ...go); } return f; }), m = (g: (f: typeof r[0]) => number) => (r.reduce((a, f) => a + g(f), 0) / r.length).toFixed(0).padStart(3);
  console.log(scene.padEnd(7), idea ? 'idea ' : 'today', first ? 'caster first' : 'nearest     ', `won ${r.filter((f) => f.over === 'won').length} down ${r.filter((f) => f.over === 'down').length}  lost ${m((f) => HANDS.health - f.hp)}  by casters ${m((f) => f.took.casters ?? 0)}  ${m((f) => f.secs)} s  raised ${m((f) => f.raised)} mended ${m((f) => f.mended)}`);
}
