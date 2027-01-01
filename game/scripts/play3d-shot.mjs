// usage: node scripts/play3d-shot.mjs [out-dir] [--only name,name] [--also "<name>=<query>"]... [--sheet sheet.jpg] [--gpu] [--cold]   (npm run shot:3d)
// Pictures of the game's shots (client shots.ts), as <name>.png in out-dir (default shots/port-3d/view): those of the list
// below that --only names, and any other by --also, as a fight on a dealt land. All in one call: shots of one room or land
// are staged after each other in a page that is loaded once, and the page stays loaded for the next call
// (scripts/render-server.mjs; how to keep it quick: docs/renders.md). A query can also say
//   stand=x,y[,deg]   the two wizards stand there (sim u; deg 0 = +x, 90 = +y, default up the screen)
//   frames=N&step=T   a film: N pictures T ticks apart (default 2), as <name>-000.jpg and so on
//   size=1280x720     the picture's size (default 1920x1080)
// e.g. --also "gate=shot=landb166bef1&stand=40,-120" --also "line=shot=landb166bef1:war-line&local=0&frames=30" --sheet /tmp/war.jpg
// --sheet puts them all side by side in one picture. --gpu asks Chrome for the real GPU (D3D11), else software GL (SwiftShader).
// --cold loads a page of its own for every shot, as a player's page loads, and writes a perf note to perf.json: frame and
// render time, draw calls and triangles, load time and MB. It serves the dev server on DEV_PORT (default 5293), or uses DEV_URL
// (which also means --cold).
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChrome } from './serve.mjs';
import { startLab, takeOpt } from './lab-page.mjs';
import { viaServer } from './render-server.mjs';

const args = process.argv.slice(2);
const gpu = args.includes('--gpu');
if (gpu) args.splice(args.indexOf('--gpu'), 1);
const flag = (name) => { const i = args.indexOf(`--${name}`); if (i >= 0) args.splice(i, 1); return i >= 0; };
const cold = flag('cold') || !!process.env.DEV_URL, only = takeOpt(args, 'only', ''), land = takeOpt(args, 'land', ''), near = takeOpt(args, 'near', ''), sheet = takeOpt(args, 'sheet', ''), also = [];
for (let a; (a = takeOpt(args, 'also', '')); ) also.push(a);
const out = resolve(args.shift() ?? 'shots/port-3d/view');
mkdirSync(out, { recursive: true });

// The retired pixel game showed ~270 art px of height at 1080p (its camera's fit: scale 4), at PPU 16 px/u with the ground
// squashed by FY 0.5: 270 / (16 * 0.5) = 33.75 u of ground top to bottom. Its play area, between the 26 px sky strip
// and the 74 px rune HUD, is (270 - 26 - 74) / 8 = 21.25 u.
const SHOTS = [
  { name: 'plaza-20', q: 'shot=plaza&cam=20' },
  { name: 'plaza-26', q: 'shot=plaza&cam=26' },
  { name: 'plaza-34', q: 'shot=plaza&cam=34' },
  { name: 'plaza-pixel-full-33.75', q: 'shot=plaza&cam=33.75' },
  { name: 'plaza-pixel-play-21.25', q: 'shot=plaza&cam=21.25' },
  { name: 'wall-fade', q: 'shot=wall&cam=26&local=0' },
  { name: 'wall-nofade', q: 'shot=wall&cam=26&local=0&fade=0' },
  { name: 'fire-spray', q: 'shot=fire&cam=26&local=0' },
  // the HUD over the 3D view (view3d/hud3d.ts): the rune bar with a queue, a hurt burning wizard, bars, arrows off screen
  { name: 'hud-26', q: 'shot=hud&cam=26&local=0' },
  { name: 'hud-wait', q: 'shot=hud&hudRunes=wait&cam=26&local=0' },
  { name: 'hud-sigil', q: 'shot=hud&hudRunes=sigil&cam=26&local=0' },
  { name: 'hud-rich', q: 'shot=hud&hudRunes=rich&cam=26&local=0' },
  { name: 'hud-buffs', q: 'shot=hud-buffs&cam=26&local=0' },
  // a rock ring raised on yourself (--only selfring-26), for the self-ring radius look check
  { name: 'selfring-26', q: 'shot=selfring&cam=26&local=0' },
  // goblins that have lost a wizard in a steam cloud (--only steam-26,steam-14)
  { name: 'steam-26', q: 'shot=steam&cam=26&local=0' },
  { name: 'steam-14', q: 'shot=steam&cam=14&local=0' },
  // an ally soldier on the plaza, set on by goblins and healed by a Life beam (--only ally-20,ally-12)
  { name: 'ally-20', q: 'shot=ally&cam=20&local=0' },
  { name: 'ally-12', q: 'shot=ally&cam=12&local=0' },
  // whom a queued ward or buff would land on, and soldiers wearing them (--only mark-soldier,mark-friend,ally-worn,ally-haste)
  { name: 'mark-soldier', q: 'shot=mark-soldier&cam=20&local=0' },
  { name: 'mark-friend', q: 'shot=mark-friend&cam=20&local=0' },
  { name: 'ally-worn', q: 'shot=ally-worn&cam=16&local=0' },
  { name: 'ally-haste', q: 'shot=ally-haste&cam=16&local=0' },
  // twelve goblins crowding a wizard (--only pack-20,pack-12)
  { name: 'pack-20', q: 'shot=pack&cam=20&local=0' },
  { name: 'pack-12', q: 'shot=pack&cam=12&local=0' },
  { name: 'pack-come', q: 'shot=pack-come&cam=20&local=0' },
  { name: 'pack-brute', q: 'shot=pack-brute&cam=20&local=0' },
  { name: 'pack-skulk', q: 'shot=pack-skulk&cam=20&local=0' },
  { name: 'pack-wall', q: 'shot=pack-wall&cam=18&local=0' },
  // the director's drill (sim director-drill.ts) with each goblin's group and order over it (--only director-26)
  { name: 'director-26', q: 'shot=director&cam=26&local=0&orders=1' },
  // Survive's river crossing (--only survive-lull,survive-fight,survive-altars,survive-apart,survive-over, or its places: survive-bridge,survive-ford,survive-garden,survive-mill)
  { name: 'survive-lull', q: 'shot=survive-lull&local=0' },
  { name: 'survive-fight', q: 'shot=survive-fight&local=0' },
  { name: 'survive-altars', q: 'shot=survive-altars&local=0' },
  ...['apart', 'over', 'river', 'bridge', 'ford', 'garden', 'mill'].map((s) => ({ name: `survive-${s}`, q: `shot=survive-${s}&local=0` })),
  // glass and thrown rocks on the court's sea stair (--only stairs-glass,stairs-ledge,stairs-shot)
  { name: 'stairs-glass', q: 'shot=stairs-glass&cam=18&local=0' },
  { name: 'stairs-ledge', q: 'shot=stairs-glass&cam=18&local=1' },
  { name: 'stairs-shot', q: 'shot=stairs-shot&cam=26&local=0' },
  // the practice ground (out-dir shots/port-3d/practice, --only practice-26,practice-34,practice-fire)
  { name: 'practice-26', q: 'shot=practice&cam=26' },
  { name: 'practice-34', q: 'shot=practice&cam=34' },
  { name: 'practice-fire', q: 'shot=practice-fire&cam=26&local=0' },
  // two casters' wards on one wizard (--only two-wards)
  { name: 'two-wards', q: 'shot=two-wards&cam=12' },
  // your own ward and stone armour, and a burst held close to your feet (--only ward-and-stone,burst-near)
  { name: 'ward-and-stone', q: 'shot=ward-and-stone&cam=12' },
  { name: 'burst-near', q: 'shot=burst-near&cam=16&local=0' },
  // one wizard with three casters' buffs, one of them Opening (--only friend-opened)
  { name: 'friend-opened', q: 'shot=friend-opened&cam=18' },
  // the infirmary's lawn (--only infirmary-20,infirmary-12,infirmary-feet): the natural ground in the game, not only in kit3d.html
  { name: 'infirmary-20', q: 'shot=infirmary&cam=20' },
  { name: 'infirmary-12', q: 'shot=infirmary&cam=12' },
  { name: 'infirmary-feet', q: 'shot=infirmary&cam=5' },
  // the infirmary at other hours (world/mood.ts; --only infirmary-dusk,infirmary-night,infirmary-night-wide,infirmary-night-fire)
  { name: 'infirmary-dusk', q: 'shot=infirmary&cam=20&mood=dusk' },
  { name: 'infirmary-night', q: 'shot=infirmary&cam=20&mood=night' },
  { name: 'infirmary-night-wide', q: 'shot=infirmary&cam=34&mood=night' },
  { name: 'infirmary-night-fire', q: 'shot=infirmary-fire&cam=26&mood=night&runes=1&local=0' },
  // the infirmary's fix (--only well-choked,well-free,well-lit): the vines and the glyph lines before, with the well freed, all relit
  { name: 'well-choked', q: 'shot=infirmary-well&cam=20' },
  { name: 'well-free', q: 'shot=infirmary-well&cam=20&at=free' },
  { name: 'well-lit', q: 'shot=infirmary-well&cam=20&at=lit' },
  // the buildings yard (--only buildings-26,buildings-34,buildings-8): a building from the map editor in the game, a wizard on its landing
  { name: 'buildings-26', q: 'shot=buildings&cam=26' },
  { name: 'buildings-34', q: 'shot=buildings&cam=34' },
  { name: 'buildings-8', q: 'shot=buildings&cam=8' },
  // the grey ice room (--only ice-quay,ice-store,ice-swim,ice-cross)
  { name: 'ice-quay', q: 'shot=ice-quay&local=0' },
  { name: 'ice-store', q: 'shot=ice-store&local=0' },
  { name: 'ice-swim', q: 'shot=ice-swim&local=0' },
  { name: 'ice-cross', q: 'shot=ice-cross&local=0' },
  // the lake: a lane open, the wave, the church's ground over the flooded square (--only lake-tilt,lake-wave,lake-climbs; sim lake.ts)
  ...[['tilt', 170], ['wave', 40], ['climbs', 20]].map(([at, ticks]) => ({ name: `lake-${at}`, q: `shot=lake-${at}&shotTicks=${ticks}&cam=44&mood=golden&local=0` })),
  // the dead and the sun cult (--only foes-row,foes-row-close,foes-cult,foes-dead; sim foes.ts)
  { name: 'foes-row', q: 'shot=foes&cam=30&mood=golden&local=0' },
  { name: 'foes-row-close', q: 'shot=foes&cam=16&mood=golden&local=0' },
  { name: 'foes-cult', q: 'shot=foes&at=cult&shotTicks=170&cam=20&mood=golden&local=0' },
  // the goblins with a job, each at his work (--only jobs-wardrum,jobs-called,jobs-wheel,jobs-pots,jobs-land,jobs-drum,jobs-bolt,jobs-band,jobs-fist,jobs-rider,jobs-stir,jobs-bees; sim jobs.ts)
  ...[['wardrum', 'horn', 520], ['called', 'horn', 632], ['wheel', 'wheel', 240], ['pots', 'pots', 58], ['land', 'pots', 100], ['drum', 'drum', 110], ['bolt', 'bolt', 72], ['band', 'band', 100], ['fist', 'rider', 112], ['rider', 'rider', 118], ['stir', 'bees', 95], ['bees', 'bees', 240]]
    .map(([name, at, ticks]) => ({ name: `jobs-${name}`, q: `shot=foes&at=${at}&shotTicks=${ticks}&cam=${at === 'horn' ? 32 : 22}&mood=golden&local=0` })),
  // rootwalkers and hedge boars (--only furrow-roots-170 and so on; sim roots.ts, boars.ts)
  ...[['roots', 60], ['roots', 170], ['roots', 260], ['boars', 60], ['boars', 100], ['boars', 170], ['wallow', 110], ['wallow', 200]].map(([at, ticks]) => ({ name: `furrow-${at}-${ticks}`, q: `shot=foes&at=${at}&shotTicks=${ticks}&cam=22&mood=golden&local=0` })),
  // the same, felled: what they leave behind; and somebody casting Life beside the walkers (--only furrow-fall-100,furrow-life-150)
  ...[['roots', 62], ['roots', 100], ['roots', 390], ['roots', 520], ['boars', 60], ['boars', 100]].map(([at, ticks]) => ({ name: `furrow-fall-${at}-${ticks}`, q: `shot=foes-fall&at=${at}&shotTicks=${ticks}&cam=22&mood=golden&local=0` })),
  ...[145, 165, 190].map((ticks) => ({ name: `furrow-wall-${ticks}`, q: `shot=foes-wall&at=boars&shotTicks=${ticks}&cam=22&mood=golden&local=0` })),
  ...[70, 95, 150].map((ticks) => ({ name: `furrow-life-${ticks}`, q: `shot=foes-life&at=roots&shotTicks=${ticks}&cam=22&mood=golden&local=0` })),
  // whole packs a moment after they come (--only packs-line,packs-round and so on; sim foes.ts)
  ...['line', 'camp', 'mender', 'chase', 'pincer', 'ahead', 'round', 'bunch', 'apart', 'swarm'].map((at) => ({ name: `packs-${at}`, q: `shot=foes&at=${at}&shotTicks=45&cam=30&mood=golden&local=0` })),
  { name: 'foes-dead', q: 'shot=foes&at=dead&shotTicks=170&cam=20&mood=golden&local=0' },
  // goblins that hold magic (--only magic-glass,magic-crack,magic-burst,magic-rip,magic-open,magic-held,magic-shut,magic-left; -close zoomed in; sim portals.ts)
  ...['glass', 'crack', 'burst', 'rip', 'open', 'held', 'shut', 'left'].flatMap((m) => [{ name: `magic-${m}`, q: `shot=magic-${m}&cam=30&mood=golden&local=0` }, { name: `magic-${m}-close`, q: `shot=magic-${m}&cam=20&mood=golden&local=0` }]),
  // the opening's grey walk (--only district-start,district-court,district-gorge,district-cliff): the whole district as one grey room
  { name: 'district-start', q: 'shot=district&cam=34' },
  { name: 'district-court', q: 'shot=district-court&cam=34' },
  { name: 'district-gorge', q: 'shot=district-gorge&cam=34' },
  { name: 'district-cliff', q: 'shot=district-cliff&cam=34' },
  // the opening as one world (--only opening-gate,opening-road,opening-infirmary): the courtyard's main gate onto the road,
  // the road down to the infirmary, and its north gate
  { name: 'opening-gate', q: 'shot=opening-gate&cam=34' },
  { name: 'opening-road', q: 'shot=opening-road&cam=34' },
  { name: 'opening-infirmary', q: 'shot=opening-infirmary&cam=34' },
  // the infirmary's vines in the one world (--only opening-well,opening-well-lit)
  { name: 'opening-well', q: 'shot=opening-well&cam=20' },
  { name: 'opening-well-stuck', q: 'shot=opening-well-stuck&cam=30' },   // one knot cut, then nobody cutting: the arrow to the nearest left
  { name: 'opening-well-lit', q: 'shot=opening-well&cam=20&at=infirmary-lit' },
  { name: 'opening-start', q: 'shot=opening-start&cam=34' },   // (--only opening-start,opening-yard)
  { name: 'opening-yard', q: 'shot=opening-yard&cam=34' },
  { name: 'opening-battery', q: 'shot=opening-battery&cam=60' },   // (--only opening-battery,opening-battery-wall)
  { name: 'opening-battery-cue', q: 'shot=opening-battery-cue&cam=60' },
  { name: 'opening-battery-wall', q: 'shot=opening-battery-wall&cam=60' },
  // the Water source by the dry basin: dead, under hands, just steady, and the basin filling (--only water-dead,water-hands,water-steady,water-lit; -close zoomed in)
  ...[['dead', 200], ['hands', 560], ['steady', 700], ['lit', 1300]].flatMap(([n, t]) => [['', 26], ['-close', 11]].map(([c, cam]) => ({ name: `water-${n}${c}`, q: `shot=opening-basin&at=water&shotTicks=${t}&cam=${cam}` }))),
  // the hurt at the freed well (--only hurt-lying,hurt-coming,hurt-sinking,hurt-healing,hurt-low,hurt-nurse,hurt-led,hurt-cot,hurt-mended,opening-hurt,opening-hurt-three, and road-pair,road-bench,road-pair-mended,road-pair-down,road-bench-mended; sim patients.ts), at the game's own distance
  { name: 'hurt-lying', q: 'shot=hurt-lying&at=free&cam=30' },
  { name: 'hurt-coming', q: 'shot=hurt-coming&at=free&cam=30' },
  { name: 'hurt-sinking', q: 'shot=hurt-sinking&at=free&cam=30' },
  { name: 'hurt-healing', q: 'shot=hurt-healing&at=free&cam=30' },
  { name: 'hurt-bunch', q: 'shot=hurt-bunch&at=free&cam=30' },
  { name: 'hurt-shield', q: 'shot=hurt-shield&at=free&cam=13' },
  { name: 'hurt-archer', q: 'shot=hurt-archer&at=free&cam=13' },
  { name: 'hurt-low', q: 'shot=hurt-low&at=free&cam=30' },
  { name: 'hurt-nurse', q: 'shot=hurt-nurse&at=free&cam=30' },
  { name: 'hurt-led', q: 'shot=hurt-led&at=free&cam=30' },
  { name: 'hurt-cot', q: 'shot=hurt-cot&at=free&cam=30' },
  { name: 'hurt-mended', q: 'shot=hurt-mended&at=free&cam=30' },
  { name: 'opening-hurt', q: 'shot=opening-hurt&at=infirmary-free&cam=30' },
  { name: 'road-pair', q: 'shot=road-pair&at=infirmary-free&cam=30' },
  { name: 'road-bench', q: 'shot=road-bench&at=infirmary-free&cam=30' },
  { name: 'road-pair-mended', q: 'shot=road-pair-mended&at=infirmary-free&cam=30' },
  { name: 'road-pair-down', q: 'shot=road-pair-down&at=infirmary-free&cam=30' },
  { name: 'road-bench-mended', q: 'shot=road-bench-mended&at=infirmary-free&cam=30' },
  { name: 'opening-hurt-three', q: 'shot=opening-hurt-three&at=infirmary-free&cam=30' },
  // the camp (--only camp-free,camp-beam,camp-aim,camp-spring,camp-ring,camp-ringed,camp-far,camp-well,camp-west,camp-out; sim camp.ts): each cast's people, and the way out
  { name: 'camp-free', q: 'shot=camp-free&at=free&cam=30' },
  { name: 'camp-beam', q: 'shot=camp-beam&at=free&cam=30' },
  { name: 'camp-aim', q: 'shot=camp-aim&at=free&cam=30' },
  { name: 'camp-spring', q: 'shot=camp-spring&at=free&cam=30' },
  { name: 'camp-ring', q: 'shot=camp-ring&at=free&cam=30' },
  { name: 'camp-ringed', q: 'shot=camp-ringed&at=free&cam=30' },
  { name: 'camp-far', q: 'shot=camp-far&at=free&cam=30' },
  { name: 'camp-well', q: 'shot=camp-well&at=free&cam=30' },
  { name: 'camp-west', q: 'shot=camp-west&at=free&cam=30' },
  { name: 'camp-out', q: 'shot=camp-out&at=free&cam=30' },
  // the pull-out test (--only lookout-plaza-off,lookout-plaza-2,lookout-plaza-3,lookout-infirmary-3,lookout-harbor-3,lookout-ward-3):
  // each lookout at rest and pulled out (view3d/lookout.ts, ?lookout=), led halfway towards what it shows
  { name: 'lookout-plaza-off', q: 'shot=lookout-plaza&cam=30' },
  { name: 'lookout-plaza-2', q: 'shot=lookout-plaza&cam=30&lookout=2' },
  { name: 'lookout-plaza-3', q: 'shot=lookout-plaza&cam=30&lookout=3' },
  { name: 'lookout-infirmary-off', q: 'shot=lookout-infirmary&cam=30' },
  { name: 'lookout-infirmary-3', q: 'shot=lookout-infirmary&cam=30&lookout=3' },
  { name: 'lookout-harbor-off', q: 'shot=lookout-harbor&cam=30' },
  { name: 'lookout-harbor-3', q: 'shot=lookout-harbor&cam=30&lookout=3' },
  { name: 'lookout-ward-off', q: 'shot=lookout-ward&cam=30' },
  { name: 'lookout-ward-3', q: 'shot=lookout-ward&cam=30&lookout=3' },
  // the infirmary's people (--only folk-ward,folk-ward-close,folk-north,folk-field,folk-road): view3d/townsfolk.ts
  { name: 'folk-ward', q: 'shot=folk-ward&cam=20' },
  { name: 'folk-ward-close', q: 'shot=folk-cots&cam=9' },
  { name: 'folk-north', q: 'shot=folk-north&cam=14' },
  { name: 'folk-field', q: 'shot=folk-field&cam=14' },
  { name: 'folk-road', q: 'shot=folk-road&cam=14' },
  // the golden grade's spell check (--only grade-fire-gold,grade-fire-on,grade-fight-gold,grade-fight-on): spells must match between -gold (grade off) and -on; -off is the old morning
  { name: 'grade-fire-off', q: 'shot=infirmary-fire&cam=26&mood=morning&runes=1&local=0' },
  { name: 'grade-fire-on', q: 'shot=infirmary-fire&cam=26&mood=golden&grade=3&runes=1&local=0' },
  { name: 'grade-fire-gold', q: 'shot=infirmary-fire&cam=26&mood=golden&grade=0&runes=1&local=0' },
  { name: 'grade-fight-gold', q: 'shot=fight&cam=26&mood=golden&grade=0&local=0' },
  { name: 'grade-fight-off', q: 'shot=fight&cam=26&mood=morning&local=0' },
  { name: 'grade-fight-on', q: 'shot=fight&cam=26&mood=golden&grade=3&local=0' },
  // the perf note: 240 frames at the default distance (times are the last 120)
  // the charged rock wall's glow at empty, half and full (--only chwall-0-26,...)
  { name: 'slabs-9', q: 'shot=slabs&cam=9&local=0' },
  { name: 'slabs-20', q: 'shot=slabs&cam=20&local=0' },
  { name: 'chwall-0-26', q: 'shot=chwall&cam=26&local=0&chwall=0' },
  { name: 'chwall-50-26', q: 'shot=chwall&cam=26&local=0&chwall=0.5' },
  { name: 'chwall-100-26', q: 'shot=chwall&cam=26&local=0&chwall=1' },
  { name: 'chwall-0-12', q: 'shot=chwall&cam=12&local=0&chwall=0' },
  { name: 'chwall-50-12', q: 'shot=chwall&cam=12&local=0&chwall=0.5' },
  { name: 'chwall-100-12', q: 'shot=chwall&cam=12&local=0&chwall=1' },
  // the sergeant's lesson in the opening's guards' yard, step by step (--only yard-blade,yard-strike,yard-show,yard-sweep,yard-breaks,yard-wild,
  // yard-crack,yard-stopped,yard-raise,yard-fall,yard-kneel,yard-out,yard-over; -close zoomed in), and in the practice room
  ...['blade', 'strike', 'show', 'sweep', 'breaks', 'wild', 'crack', 'stopped', 'raise', 'fall', 'kneel', 'out', 'over'].flatMap((m) => [{ name: `yard-${m}`, q: `shot=yard-${m}&cam=30` }, { name: `yard-${m}-close`, q: `shot=yard-${m}&cam=14` }]),
  ...['blade', 'bound', 'wild', 'raise'].map((m) => ({ name: `drum-${m}`, q: `shot=drum-${m}&cam=30` })),
  // the drum room's orderly: lit beside a wizard, and dark in the break (--only orderly-lit,orderly-dark)
  { name: 'orderly-lit', q: 'shot=orderly-lit&cam=26' },
  { name: 'orderly-dark', q: 'shot=orderly-dark&cam=26' },
  { name: 'orderly-lit-close', q: 'shot=orderly-lit&cam=14' },
  { name: 'orderly-dark-close', q: 'shot=orderly-dark&cam=14' },
  // the start court's teacher and graduates (--only court-people,court-teacher,court-graduates)
  { name: 'court-people', q: 'shot=opening-court' },
  { name: 'court-teacher', q: 'shot=opening-teacher&cam=14' },
  { name: 'court-graduates', q: 'shot=opening-graduates&cam=14' },
  // graduation, moment by moment (--only grad-first,grad-call,grad-lit,grad-surge,grad-burst,grad-birds,grad-run)
  ...['first', 'call', 'lit', 'surge', 'burst', 'birds', 'run'].map((m) => ({ name: `grad-${m}`, q: `shot=graduation-${m}` })),
  // the yard's soldiers and its straw bales (--only yard-soldiers,yard-bales)
  { name: 'yard-soldiers', q: 'shot=opening-soldiers&cam=16' },
  { name: 'yard-bales', q: 'shot=opening-bales&cam=14' },
  // the court with its ring off its track, in s after its moment (--only ring-arrive-2,ring-shove-0,ring-one-1,...; -close zoomed in; sim court-ring.ts)
  ...Object.entries({ arrive: [2, 4], works: [0], ajar: [0], shove: [0], one: [0.2, 1], glance: [0.15, 0.4], three: [0.7, 1.4], arcane: [0.3, 1.2], glass: [0.6], first: [0.1, 0.5], wide: [0.8, 1.6], bites: [0.03, 0.1], pours: [0.5, 2], last: [0.1, 1, 2.5], bram: [0.2, 0.5, 0.7], her: [0, 0.2] }).flatMap(([m, at]) => at.flatMap((s) => [{ name: `ring-${m}-${s}`, q: `shot=ring-${m}&at=court&cam=30&shotTicks=${Math.round(s * 60)}` }, { name: `ring-${m}-${s}-close`, q: `shot=ring-${m}&at=court&cam=14&shotTicks=${Math.round(s * 60)}` }])),
  // the way back to the graduation court, in s after its moment (--only home-road-0,home-court-1, ...; -close zoomed in; sim homecoming.ts)
  ...Object.entries({ road: [0, 1.5], passage: [0], court: [0, 1], lantern: [0, 1.9], letter: [0] }).flatMap(([m, at]) => at.flatMap((s) => [{ name: `home-${m}-${s}`, q: `shot=home-${m}&at=end&cam=30&shotTicks=${Math.round(s * 60)}` }, { name: `home-${m}-${s}-close`, q: `shot=home-${m}&at=end&cam=14&shotTicks=${Math.round(s * 60)}` }])),
  // the opening's harbor (--only harbor-up-4,harbor-calm-1,harbor-crack-9,harbor-over-0, ..., in s; -close zoomed in; sim harbor.ts)
  ...Object.entries({ up: [0, 4, 9, 16], haul: [1, 3], calm: [1, 3, 6, 12], crack: [4, 8, 9, 11, 20], over: [0] }).flatMap(([m, at]) => at.flatMap((s) => [{ name: `harbor-${m}-${s}`, q: `shot=harbor-${m}&at=harbor&cam=30&shotTicks=${s * 60 + 20}` }, { name: `harbor-${m}-${s}-close`, q: `shot=harbor-${m}&at=harbor&cam=14&shotTicks=${s * 60 + 20}` }])),
  // the look round, the broken causeway, the rock and the iced road (--only harbor-look,harbor-gap,harbor-crossing,harbor-saddle,harbor-arch,harbor-road)
  ...['look', 'gap', 'crossing', 'saddle', 'arch', 'road'].map((m) => ({ name: `harbor-${m}`, q: `shot=harbor-${m}&at=harbor&cam=30&shotTicks=130` })),
  // the guards' yard on fire (--only yard-fire-0,yard-fire-10,yard-fire-20,yard-fire-34, in s; -close zoomed in; sim yard-fire.ts)
  ...[0, 10, 20, 34].flatMap((s) => [{ name: `yard-fire-${s}`, q: `shot=yard-fire&at=yard-fire&cam=30&shotTicks=${s * 60 + 20}` }, { name: `yard-fire-${s}-close`, q: `shot=yard-fire&at=yard-fire&cam=14&shotTicks=${s * 60 + 20}` }]),
  // following the young guard and the orderly (--only lead-road,lead-yard,lead-ahead,lead-nurse; -close zoomed in)
  { name: 'lead-court', q: 'shot=lead-court&cam=30' },
  { name: 'lead-road', q: 'shot=lead-road&cam=30' },
  { name: 'lead-say', q: 'shot=lead-say&cam=30' },
  { name: 'lead-say-off', q: 'shot=lead-say-off&cam=30' },
  { name: 'lead-yard', q: 'shot=lead-yard&cam=30' },
  { name: 'lead-ahead', q: 'shot=lead-ahead&cam=30' },
  { name: 'lead-nurse', q: 'shot=lead-nurse&cam=30' },
  { name: 'lead-road-close', q: 'shot=lead-road&cam=13' },
  // below zero in the battery's fight (--only down-sinking,down-healing,down-friend,down-out; -close zoomed in)
  ...['sinking', 'healing', 'friend', 'out'].flatMap((m) => [{ name: `down-${m}`, q: `shot=down-${m}&at=battery-well-failing&local=0` }, { name: `down-${m}-close`, q: `shot=down-${m}&at=battery-well-failing&local=0&cam=12` }]),
  // somebody speaking (--only say-sergeant,say-guard-off,say-nurse,say-nurse-off,say-teacher,say-teacher-off, and
  // say-sergeant-720,say-nurse-off-720 on a small screen): client captions.ts
  ...['say-sergeant', 'say-guard-off', 'say-nurse-off', 'say-teacher-off'].map((name) => ({ name, q: `shot=${name}` })),
  { name: 'say-nurse', q: 'shot=say-nurse&at=infirmary-free' },
  { name: 'say-teacher', q: 'shot=opening-court' },
  { name: 'say-sergeant-720', q: 'shot=say-sergeant', size: [1280, 720] },
  { name: 'say-nurse-off-720', q: 'shot=say-nurse-off', size: [1280, 720] },
  // a travelling merchant's wagon, on a road that has one (--only merchant-22,merchant-12)
  { name: 'merchant-22', q: 'shot=merchant&cam=22&local=0' },
  { name: 'merchant-12', q: 'shot=merchant&cam=12&local=0' },
  // the hall of doors (--only lobby,lobby-door,...; sim lobby.ts)
  ...['lobby', 'lobby-door', 'lobby-great', 'lobby-dummies', 'lobby-table'].map((m) => ({ name: m, q: `shot=${m}` })),
  // the barrow in plain blocks (--only barrow-chamber,barrow-gallery,barrow-tomb,barrow-hall; sim barrow.ts)
  { name: 'barrow-chamber', q: 'shot=barrow' }, { name: 'barrow-gallery', q: 'shot=barrow-gallery&at=gallery&shotTicks=40' }, { name: 'barrow-tomb', q: 'shot=barrow-tomb&at=gallery&shotTicks=30' }, { name: 'barrow-hall', q: 'shot=barrow-hall&at=hall&shotTicks=60' },
  // Vidar and his class in the mine (--only class-place,class-water,...; -close zoomed in; sim class.ts)
  ...['place', 'saws', 'water', 'cold', 'earth', 'himself', 'village', 'slides', 'prepared', 'worn', 'broken', 'runs', 'rocks', 'chalk', 'glow', 'blast', 'spent', 'end'].flatMap((m) => [{ name: `class-${m}`, q: `shot=class-${m}&local=0` }, { name: `class-${m}-close`, q: `shot=class-${m}&local=0&cam=14` }]),
  // the high priest in the light of his mirrors (--only sun-place,sun-lit,...; -close zoomed in; sim sun.ts)
  ...['place', 'lit', 'light', 'mark', 'broken', 'hood', 'down', 'edge', 'warns', 'holds', 'kneels', 'lid', 'shut'].flatMap((m) => { const at = ['down', 'broken'].includes(m) ? '&at=last' : ['edge', 'warns', 'holds', 'kneels', 'lid', 'shut'].includes(m) ? '&at=edge' : ''; return [{ name: `sun-${m}`, q: `shot=sun-${m}${at}&local=0` }, { name: `sun-${m}-close`, q: `shot=sun-${m}${at}&cam=16&local=0` }]; }),
  // the warlord's wagon of ice before the fort (--only war-place,war-letter,...; -close zoomed in; sim sledge.ts)
  ...['place', 'letter', 'line', 'top', 'worn', 'slides', 'rams', 'hauled', 'open', 'wreck', 'foot', 'swing', 'coat', 'pours', 'throws', 'home', 'pot'].flatMap((m) => { const at = ['place', 'letter', 'line'].includes(m) ? '' : `&at=${['foot', 'swing', 'coat', 'home', 'pot'].includes(m) ? 'foot' : 'wagon'}`; return [{ name: `war-${m}`, q: `shot=war-${m}&local=0${at}` }, { name: `war-${m}-close`, q: `shot=war-${m}&local=0${at}&cam=16` }]; }),
  // the white stag at the old stones (--only stag-waits,stag-runs,stag-paws,stag-charges,stag-lies,stag-dark,stag-wolves,stag-broken,stag-kneels,stag-home; -close zoomed in; sim stag.ts)
  ...['waits', 'runs', 'paws', 'charges', 'lies', 'dark', 'wolves', 'broken', 'kneels', 'home'].flatMap((m) => [{ name: `stag-${m}`, q: `shot=stag-${m}&local=${m === 'waits' ? 0 : 1}` }, { name: `stag-${m}-close`, q: `shot=stag-${m}&cam=16&local=0` }]),
  // the ox who follows a bell (--only furrow-start,furrow-bend,furrow-gate,furrow-yard,furrow-behind,furrow-beside; -close zoomed in; sim ox.ts)
  ...['start', 'bend', 'gate', 'yard'].flatMap((m) => [{ name: `furrow-${m}`, q: `shot=furrow-${m}&local=0` }, { name: `furrow-${m}-close`, q: `shot=furrow-${m}&cam=16&local=0` }]), { name: 'furrow-behind', q: 'shot=furrow-yard&local=1' }, { name: 'furrow-beside', q: 'shot=furrow-beside&local=2' },   // as the one who walks behind him sees it, and one he would hide
  // a dealt land of the long furrow (--land <id> --only long-furrow-start,long-furrow-knee,...; sim furrow-land.ts)
  ...(land ? ['start', 'knee', 'tall', 'camp', 'shifts', 'loading', 'fire', 'burnt', 'field', 'well', 'wallow', 'charge', 'runner', 'road', 'farm', 'round-1', 'round-2', 'round-3', 'end', 'stone', 'gift', 'after'].map((m) => ({ name: `long-furrow-${m}`, q: `shot=${land}:long-furrow-${m}&local=0${near ? `&kitnear=${near}` : ''}` })) : []),
  // the supper bell: the troll who comes to a knock, and the Cook (--only bell-knock,bell-batters,...; -close zoomed in; sim bell.ts)
  ...[['knock', 'gate'], ['comes', 'gate'], ['batters', 'gate'], ['ring', 'gate'], ['gate', 'gate'], ['falls', 'gate'], ['tower', 'yard'], ['down', 'yard'], ['empty', 'yard'], ['smell', 'larder'], ['bare', 'larder'], ['sits', 'larder-fed'], ['shake', 'larder-fed'], ['rush', 'larder-fed'], ['swat', 'larder-fed'], ['shut', 'larder']].flatMap(([m, at]) => [{ name: `bell-${m}`, q: `shot=bell-${m}&at=${at}&local=0` }, { name: `bell-${m}-close`, q: `shot=bell-${m}&at=${at}&cam=17&local=0` }]),
  // the oath: the row on the bridge and the king's ring of doors (--only oath-row,oath-walks,oath-sword,oath-inside,oath-hands,oath-burns,oath-open,oath-holds,oath-yrsa,oath-mark,oath-ward,oath-horn,oath-four, and his later rounds oath-army,oath-stone,oath-drum,oath-down,oath-tears,oath-door,oath-turns,oath-goes,oath-home; -close zoomed in; sim oath.ts)
  ...[['row', 'start'], ['walks', 'king'], ['sword', 'king'], ['inside', 'king'], ['hands', 'king'], ['burns', 'king'], ['open', 'king'], ['holds', 'king-5'], ['yrsa', 'king'], ['mark', 'king'], ['ward', 'king'], ['horn', 'king'], ['four', 'king'], ...['army', 'stone', 'drum', 'down', 'tears'].map((m) => [m, 'king-2']), ...['door', 'turns', 'goes', 'home'].map((m) => [m, 'king-3'])].flatMap(([m, at]) => [{ name: `oath-${m}`, q: `shot=oath-${m}&at=${at}&local=0` }, { name: `oath-${m}-close`, q: `shot=oath-${m}&at=${at}&cam=17&local=0` }]),
  // the fight for the yoke in the ox's yard (--only yoke-slack,yoke-taut,yoke-open,yoke-2-taut,yoke-2-open,yoke-3-ferns,yoke-3-hung,yoke-3-end; -close zoomed in; sim furrow-yard.ts)
  ...[['yoke', 'slack'], ['yoke', 'taut'], ['yoke', 'open'], ['yoke-2', 'taut'], ['yoke-2', 'open'], ['yoke-3', 'ferns'], ['yoke-3', 'hung'], ['yoke-3', 'end']].flatMap(([at, part]) => [['', ''], ['-close', '&cam=17']].map(([more, cam]) => ({ name: `${at}-${part}${more}`, q: `shot=yoke-${part}&at=${at}${cam}&mood=golden&local=0` }))),
  // and between its rounds, the roots torn out (--only yoke-tears-45,...; by ticks)
  ...[25, 45, 80, 100].flatMap((t) => ['yoke', 'yoke-2'].map((at) => ({ name: `${at}-tears-${t}`, q: `shot=yoke-tears&at=${at}&mood=golden&local=0&shotTicks=${t}` }))),
  // the toll gate in three lengths (--only lengths-short,lengths-standard,lengths-long; -on begun, by s)
  ...['short', 'standard', 'long'].flatMap((m) => [{ name: `lengths-${m}`, q: `shot=lengths&at=${m}` }, ...[1, 4].map((t) => ({ name: `lengths-${m}-on-${t}`, q: `shot=lengths-on&at=${m}&shotTicks=${t * 60}` }))]),
  { name: 'perf-plaza-26', q: 'shot=plaza&cam=26&perf=1' },
].filter((s) => (only ? only.split(',').includes(s.name) : !also.length)).concat(also.map((a) => ({ name: a.split('=')[0], q: a.slice(a.indexOf('=') + 1) })));

if (!SHOTS.length) throw new Error(`no such shot: ${only}`);

if (!cold) {
  const opts = (q) => Object.fromEntries(['stand', 'frames', 'step', 'size'].map((k) => [k, new RegExp(`(?:^|&)${k}=([^&]*)`).exec(q)?.[1]]));
  const stills = SHOTS.map((s) => {
    const o = opts(s.q);
    return { file: `${out}/${s.name}.${o.frames > 1 ? 'jpg' : 'png'}`, q: s.q.split('&').filter((kv) => !/^(stand|frames|step|size)=/.test(kv)).join('&'), size: o.size?.split('x').map(Number) ?? s.size ?? [1920, 1080],
      ...(o.stand ? { at: o.stand.split(',').map(Number) } : {}), frames: Number(o.frames ?? 1), step: Number(o.step ?? 2) };
  });
  await viaServer({ stills, sheet: sheet && resolve(sheet) }, (o) => {
    if (o.error) throw new Error(o.error);
    if (o.loaded) console.log(`loaded in ${o.loadS} s`);
    else if (o.frame) console.log(o.sheet ? 'sheet' : o.frames > 1 ? `${o.frames} frames` : 'shot', o.frame, o.sheet ? '' : `(${(o.ms / 1000).toFixed(1)} s)`);
    else if (o.done) console.log(`${o.frames} pictures in ${o.s} s`);
  }, gpu);
  process.exit(0);
}

const ext = process.env.DEV_URL;
const lab = ext ? { url: (qs) => `${ext}/index.html?${qs}`, stop: () => {} } : await startLab('index', 5293, 'DEV_URL');
const perf = {};
try {
  const gl = gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await launchChrome({ headless: true, protocolTimeout: 900000, args: gl });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  for (const s of SHOTS) {
    const t0 = Date.now(), [width, height] = s.size ?? [1920, 1080];
    await page.setViewport({ width, height });
    await page.goto(lab.url(s.q), { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 2000 });
    const err = await page.evaluate(() => window.__error);
    if (err) throw new Error(`${s.name}: ${err}`);
    await new Promise((r) => setTimeout(r, 500));
    const file = `${out}/${s.name}.png`;
    await page.screenshot({ path: file });
    const p = await page.evaluate(() => {
      const f = window.__perf, avg = (a) => +(a.slice(-120).reduce((x, y) => x + y, 0) / Math.min(120, a.length)).toFixed(1);
      return { frameMs: avg(f.frame), renderMs: avg(f.render), ...f.info(), loadMs: Math.round(f.loadMs), loadMB: +(f.loadBytes / 1e6).toFixed(1), occluders: f.occluders, faded: f.faded() };
    });
    perf[s.name] = { ...p, pageMs: Date.now() - t0 };
    console.log('shot', s.name, '->', file, JSON.stringify(perf[s.name]));
  }
  perf.gl = gpu ? 'gpu (d3d11)' : 'swiftshader';
  writeFileSync(`${out}/perf${gpu ? '-gpu' : ''}.json`, `${JSON.stringify(perf, null, 2)}\n`);
  await browser.close();
} finally { lab.stop(); }
