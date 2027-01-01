import { it } from 'vitest';
import { PACKS, RUNES, auto, begin, look, ready, tick, type Rule } from './front';
/** Every choice on the page, played by its script: fights won of 6, seconds, health left. */
it('front page', async () => {
  await ready; const ways: [Rule, string][] = [['today', 'fire'], ['maul', 'earth'], ...(['same', 'twist'] as const).flatMap((r) => Object.keys(RUNES).map((e): [Rule, string] => [r, e]))];
  const MADE = [['fire'], ['fire', 'fire'], ['fire', 'lightning'], ['lightning', 'cold'], ['fire', 'fire', 'fire', 'fire'], ['fire', 'lightning', 'arcane', 'cold']];
  for (const [rule, rune, made, lv] of [...ways.map((w) => [...w, [], 'early'] as const), ...['early', 'late'].flatMap((l) => MADE.map((m) => ['built' as Rule, 'fire', m, l] as const))]) {
    const cells = Object.keys(PACKS).map((k) => { let won = 0, secs = 0, hp = 0; for (let s = 1; s < 7; s++) { const p = begin(s, k, rule, rune, [...made], lv); while (!p.over && p.tick < 3600) tick(p, auto(p)); won += +(p.over === 'won'); secs += p.tick / 360; hp += look(p.w).me.hp / 6; } return `${k} ${won}/6 ${secs.toFixed(0)}s ${hp.toFixed(2)}`; });
    console.log(rule.padEnd(6), (made.length ? `${made} ${lv}` : rune).padEnd(34), cells.join(' | '));
  }
}, 300000);
