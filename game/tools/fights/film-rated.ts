/** What film-rated.mjs runs: a film for each report, with `began`: when the enemies noticed the player, s. */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { challengeNow } from '../../packages/sim/src';
import { legInputs, type LegFile } from '../../packages/client/src/match-log';
import { replayLeg } from '../../packages/client/src/match-replay';
import { Camera, rockOf } from './film';

const [out, ...files] = process.argv.slice(2);
for (const file of files) {
  const report = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')) as { log: { legs: LegFile[] }; rated?: { id: string } }, leg = report.log.legs.at(-1)!, inputs = legInputs(leg);
  leg.checkpoint ??= report.rated?.id; // (not every report's leg says which fight it is, and one with a rule of its own needs that)
  let cam: Camera | undefined, began = 0, t = 0, over: string | undefined;
  const { world: w, compared, wrong } = await replayLeg(leg, (q) => {
    const now = challengeNow(q); if (over || !now) return;
    if (!cam) { cam = new Camera(q); return; }
    const i = inputs(q.clock[0] - 1)[0]; t++; cam.tick(q, [i.aimX, i.aimY]); if (!now.secs) began = t / 60; over = now.over;
  });
  const fight = challengeNow(w)!.fight;
  if (wrong.length) console.log(`${fight.id}: ${wrong.length} of ${compared} checks differ, so this is not the build it was played on`);
  writeFileSync(`${out}/${fight.id}-played.json`, JSON.stringify({ ...cam!.ground(w, rockOf(w)), began, id: fight.id, who: 'played', name: fight.name, over: over ?? 'unfinished' }));
  console.log(fight.id, over, `${(t / 60 - began).toFixed(0)} s after ${began.toFixed(0)} s of getting ready,`, `${compared} checks, ${wrong.length} wrong`);
}
