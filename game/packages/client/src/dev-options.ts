/**
 * Every URL option the game reads (?room=practice, ?ally=1, ...), in one list. This list is their
 * documentation: the Tune panel (F2) shows each one as a control under "URL options", and tests,
 * scripts and agents set the same thing in the URL.
 *
 * The URL holds the state. A control in the panel rewrites the URL in place (no reload), so a reload
 * keeps it and the address bar is a link to what you see. Options marked `live` apply at once
 * (whoever owns one subscribes with onOption); the rest are read at boot and the panel offers a reload.
 *
 * To add an option: add it here, read it with opt() / optOn() / optNum(). Never construct
 * URLSearchParams yourself (test/dev-options.test.ts fails if anything in src/ does); that's how
 * options went undocumented before. Separate pages (the labs in lab/) keep their own params.
 */
import { BATTERY_CHECKPOINTS, INFIRMARY_CHECKPOINTS, MODES, YARD_CHECKPOINTS } from '@wizard-sim/sim';
import { SCENARIOS } from './scenarios';
import { SETS } from './audio/ambience';

export type OptionGroup = 'Start' | 'Panels' | 'View' | 'Sound' | 'Network' | 'Test runs';

export interface DevOption {
  key: string;
  group: OptionGroup;
  label: string;
  help: string;
  /**
   * flag: on with =1 (or, with `defaultOn`, on unless =0). choice: one of `choices` (absent = the
   * default). number / text: anything.
   */
  kind: 'flag' | 'choice' | 'number' | 'text';
  defaultOn?: boolean;
  /** A number shown as a slider: least, most, step, and where it stands when the key is absent. */
  slider?: readonly [number, number, number, number];
  /** Lazy, so the tables they come from needn't be loaded when this module is. */
  choices?: () => readonly string[];
  /** Takes effect without a reload (its owner listens with onOption). */
  live?: boolean;
  /** Only does anything on the dev server (npm run dev). */
  devOnly?: boolean;
}

/** The Esc menu's sections, for ?menu=. */
export const MENU_SECTIONS = ['Resume', 'Scenarios', 'Multiplayer', 'Controls', 'Settings'] as const;

/** ?buffmute= when absent. */
export const BUFF_MUTE = 0.85;

export const OPTIONS = [
  // ---- Start: where and how a session begins ----
  { key: 'room', group: 'Start', label: 'Room', kind: 'choice', choices: () => SCENARIOS.map((s) => s.id), help: 'The scenario to start in (scenarios.ts). The #anchor form works too and wins: #practice, #court-ally.' },
  { key: 'ally', group: 'Start', label: 'Bot ally', kind: 'flag', help: 'A bot wizard on seat 1, for trying co-op alone. #…-ally sets it too.' },
  { key: 'at', group: 'Start', label: 'Checkpoint', kind: 'choice', choices: () => [...new Set([...BATTERY_CHECKPOINTS, ...YARD_CHECKPOINTS, ...INFIRMARY_CHECKPOINTS, ...(MODES.opening.checkpoints ?? [])].map((c) => c.id))], help: 'Start a chapter at a checkpoint (the battery: well-failing, burst, repair; the infirmary: free, lit; in the opening infirmary-free, infirmary-lit, ambush), or stand anywhere with here:x,y (sim u; an F9 report gives the point).' },
  { key: 'sword', group: 'Test runs', label: 'Flame sword trial', kind: 'flag', help: 'Offline. D + F then Shift + RMB. Fire on RMB empowers Strike or Heavy. Hold left Alt or Z to backpedal (Alt shows no Inspect card meanwhile).' },
  { key: 'runes', group: 'Start', label: 'Runes in any room', kind: 'flag', help: 'The 3D page: every wizard gets the usual rune pools in any room, the court\'s no-runes rule lifted (casting in the court). Client-side only: every peer must set it alike.' },
  { key: 'robe', group: 'Start', label: 'Your robe colour', kind: 'choice', choices: () => ['red', 'blue', 'gold', 'violet'], help: 'Seat 0\'s robe colour (red is the default). The chosen colour swaps places with seat 0\'s everywhere (wizard, HUD, edge arrows), so no two seats share a colour.' },
  { key: 'local', group: 'Start', label: 'Only seat N on screen', kind: 'number', help: 'The camera follows seat N only, as a networked player\'s screen would (the others get edge arrows).' },

  // ---- Panels: what is open at boot ----
  { key: 'tune', group: 'Panels', label: 'Open Tune', kind: 'flag', help: 'Open this panel at boot (F2).' },
  { key: 'help', group: 'Panels', label: 'Open Help', kind: 'flag', help: 'Open the help panel at boot (F1: what your queued runes do, with a live preview).' },
  { key: 'helpq', group: 'Panels', label: 'Help shows queue', kind: 'text', help: 'The help panel shows this queue instead of yours (water,cold; hands:water for a Tide trident; hands:water:tide with a Tide shield too). For screenshots.' },
  { key: 'helprow', group: 'Panels', label: 'Help previews row', kind: 'number', help: 'The help panel previews this row (0 to 4) to start with.' },
  { key: 'helphint', group: 'Panels', label: 'Help hint', kind: 'flag', help: 'Show the first-session "F1: what will my runes do?" hint, even in a scripted run or after it was seen.' },
  { key: 'helpstats', group: 'Panels', label: 'Help numbers', kind: 'flag', help: 'Turn the help panel\'s numbers on (as Shift+F1 does), without changing the stored switch.' },
  { key: 'tools', group: 'Panels', label: 'Open Tools', kind: 'flag', help: 'Open the tools panel at boot (F3: cheats, time, spawning).' },
  { key: 'stats', group: 'Panels', label: 'Open Stats', kind: 'flag', help: 'Open the stats panel at boot (F4: tick, hash, fps, meters).' },
  { key: 'prof', group: 'Panels', label: 'Open Profile', kind: 'flag', help: 'Open the profile panel at boot (F7: where each frame\'s milliseconds go, live) and keep the profiler on while it is shut.' },
  { key: 'menu', group: 'Panels', label: 'Open Esc menu on', kind: 'choice', choices: () => MENU_SECTIONS, help: 'Open the Esc menu at boot on that section.' },

  // ---- View ----
  { key: 'rivers', group: 'View', label: 'Rivers that run', kind: 'flag', defaultOn: true, help: 'The 3D page, in open country: lakes and rivers with sloping banks, a current that follows their bends and colour by depth (world/kit-river.ts). =0 draws them as the sea is drawn.' },
  { key: 'settled', group: 'View', label: 'Settled land', kind: 'flag', defaultOn: true, help: 'The 3D page, on a generated land that has the file for it (tools/wilds/settle.mjs): the ground as years of rain, feet, fallen leaves and moss left it, and what stands there taking the ground\'s colour at its foot. =0 draws the land as it was laid.' },
  { key: 'wildplants', group: 'View', label: 'Wild plants', kind: 'flag', defaultOn: true, help: 'The 3D page, on a settled land: drifts of thistles, cow parsley, docks and flowers in the meadows, bracken and brambles at a wood\'s edge. =0 leaves them out.' },
  { key: 'bentground', group: 'View', label: 'Ground that isn\'t level', kind: 'flag', defaultOn: true, help: 'The 3D page, on a settled land: its roads worn in between low banks and its meadows rising and falling, to look at only (world/relief.ts). =0 draws every floor level.' },
  { key: 'sunfrom', group: 'View', label: 'Sun from (degrees)', kind: 'number', slider: [-90, 180, 5, -18], help: 'The 3D page: where the sun (or moon) stands, round the screen from the left: 0 left, 90 behind the scene (the top of the screen), 180 right, -90 behind the camera. Absent: each mood\'s own.' },
  { key: 'sunup', group: 'View', label: 'Sun height (degrees)', kind: 'number', slider: [15, 85, 5, 33], help: 'The 3D page: how high the sun (or moon) stands. Absent: each mood\'s own.' },
  { key: 'ruler', group: 'View', label: 'Ruler', kind: 'flag', live: true, help: 'Also in Tools (F3). Distances in u over the fight: rings on the ground round your wizard every 4 u, and a line to the cursor with its length (ruler.ts). Only on your screen.' },
  { key: 'orders', group: 'View', label: 'Enemy orders', kind: 'flag', live: true, help: 'The director\'s view: each enemy or ally in a group shows its group and order over its head (G0 BODY 5: group 0, fighting body 5; PARTY, BUSY, FLEE; sim director.ts). The Tools panel\'s Director drill stages one to watch.' },
  { key: 'impact', group: 'View', label: 'Arcane beam impact', kind: 'choice', choices: () => ['a', 'b'], live: true, help: 'The 3D page: the Arcane beam\'s impact, a (restrained: a small splash, a few sparks; the default) or b (fuller: the concept\'s burst), for the user to pick from motion (view3d/fx/arcane.ts).' },
  { key: 'infusion', group: 'View', label: 'Infusion demo', kind: 'number', help: 'The 3D page, in the infirmary: play the element infusion (the ball of light from the well into each wizard, view3d/fx/infusion.ts) every N seconds, for judging it without freeing the well again. Absent or 0: only when the well is freed.' },
  { key: 'arcnova', group: 'View', label: 'Arcane shockwave', kind: 'choice', choices: () => ['circle', 'wave'], live: true, help: 'The 3D Arcane nova, burst, blast and self cast: circle, a magic circle on the floor and a shell wall over it (the default; view3d/fx/arcane-nova.ts; the self cast drawn as rule set D’s dispel), or wave, Fire’s rolling wave in Arcane’s colours (the first pass, 2026-11-28).' },
  { key: 'archold', group: 'View', label: 'Arcane charge preview (s)', kind: 'number', live: true, help: 'A lab preview of the charged Arcane nova and burst, drawn only: the 3D effect holds a charge this many seconds after the cast, then releases. 0 or absent: no extra hold (a real hold of the Weapon button charges in the sim regardless).' },
  { key: 'archarge', group: 'View', label: 'Arcane charge fullness', kind: 'number', live: true, help: 'With the charge preview: how full the charge gets, 0 to 1 (default 1). A part-charged release is smaller and flashes less (a real hold uses the sim’s own).' },
  { key: 'chwall', group: 'View', label: 'Charged wall fill', kind: 'number', live: false, help: 'With ?shot=chwall: how full the rock walls\u2019 stored charge is, 0 to 1, for the look check.' },
  { key: 'fluidfine', group: 'View', label: 'Fluid spells detail', kind: 'number', help: 'The sprays and novas drawn as moving air: cells of heat along one of wind, 1 to 4 (default 3; 2 on a phone). Coarser is cheaper and softer.' },
  { key: 'buffmute', group: 'View', label: 'Several buffs: how much each fades', kind: 'number', slider: [0, 1.5, 0.05, BUFF_MUTE], live: true, help: 'Several Sigil buffs on one wizard: how much fainter each is drawn. 0 not at all, 1 they share the strength of one (view3d/fx/sigil-body.ts auraStrength).' },
  { key: 'fxoff', group: 'View', label: 'Effect parts off', kind: 'text', live: true, help: 'The 3D effects: comma list of named parts not to draw, e.g. floor.gas,wave.sparks; a name covers its parts (floor: the whole fire floor); lights drops the spell lights (view3d/fx-off.ts lists the names).' },
  { key: 'knobs', group: 'View', label: 'Effect knobs', kind: 'text', live: true, help: 'The 3D effects: knob values over the saved ones, a comma list of id:value, e.g. 3d.spray.water.sheet.foam:1.4 (view3d/fx/knobs3d.ts; window.__knobs.list() in cast3d.html names them).' },
  { key: 'cam', group: 'View', label: '3D view distance', kind: 'number', live: true, help: 'The 3D page (index.html): u of ground the view shows top to bottom (default 30).' },
  { key: 'downlead', group: 'View', label: 'View ahead, walking down', kind: 'number', slider: [0, 9, 0.5, 6], live: true, help: 'The 3D page: u the view slides ahead as you walk down the screen, or as an enemy comes at you from under the rune panel, so the panel doesn\u2019t cover them (default 6; 0 is off).' },
  { key: 'storm', group: 'View', label: 'Harbor storm', kind: 'number', live: true, help: 'How hard it storms on the harbor\'s open sea, 0 (calm) to 1; without it, as the game has it.' },
  { key: 'lookout', group: 'View', label: 'Lookout pull-out', kind: 'number', live: true, help: 'On trial: near a marker tagged lookout (the courtyard\'s upper terrace; the grey walk\'s three lookouts), the 3D view eases back to this many times its distance, e.g. 3; 0 or absent: off (view3d/lookout.ts).' },
  { key: 'lookoutLead', group: 'View', label: 'Lookout lead', kind: 'number', live: true, help: 'With the lookout pull-out: how far the view leads from the party towards what the lookout shows, 0 (stays on the party) to 1 (centred on it); default 0.5.' },
  { key: 'fade', group: 'View', label: '3D fading walls', kind: 'flag', defaultOn: true, live: true, help: 'The 3D page: whatever stands between the camera and your wizard gets out of the way: a tree goes down to its stump, a building to low walls, the rest gets a dithered hole. Off to compare.' },
  { key: 'fadeKnobs', group: 'View', label: 'Fade knobs', kind: 'text', live: true, help: 'The 3D page: how a building or a tree goes out of the way of a wizard behind it, as name=value pairs (view3d/fade.ts FADE): ghost (share of a faded volume\'s pixels kept, 0), low (how high in u the short wall it leaves round its floor stands, 1; 0: no wall and no floor), in and out (seconds, 0.25 and 0.6), stump (how high in u a tree out of the way is cut off, 0.6), stay (seconds it stays gone after the last body behind it has left, 0.5), hole (the circle round a wizard, in wizard heights, 1.1), rate (the circle\'s speed, 6). E.g. ghost=0.1,low=1.5.' },
  { key: 'kitart', group: 'View', label: '3D kit art', kind: 'flag', defaultOn: true, help: 'The 3D page: the kit\'s made models and textures. Off: its greybox placeholders (quick to load).' },
  { key: 'groundbake', group: 'View', label: 'Ground cache', kind: 'flag', defaultOn: true, live: true, help: 'The 3D page: the floors\' painted colour (lawn, earth, sand, laid stones) baked into a texture round the camera and read from it, instead of the ground\'s shader running on every pixel (world/ground-cache.ts). Off to compare: the stamped tufts then lean in the wind again.' },
  { key: 'scale', group: 'View', label: 'Resolution', kind: 'choice', choices: () => ['1', '0.85', '0.7', '0.5'], help: 'The 3D page: the picture drawn at this share of the screen\'s resolution, stretched to fit (the Esc menu\'s Settings write these display options; view3d/display.ts).' },
  { key: 'msaa', group: 'View', label: 'Edge smoothing', kind: 'choice', choices: () => ['4', '2', '0'], help: 'The 3D page: MSAA samples on the world\'s picture (default 4).' },
  { key: 'smallfloats', group: 'View', label: 'Small picture format', kind: 'flag', defaultOn: true, help: 'The 3D page: the picture is worked out in 4 bytes a pixel in place of 8, which is quicker on the graphics card. Off to compare fine gradients and faint glows.' },
  { key: 'shadows', group: 'View', label: 'Shadows', kind: 'choice', choices: () => ['high', 'medium', 'low'], help: 'The 3D page: the sun\'s shadow map, 4096, 2048 or 1024 texels square over the same box (default high).' },
  { key: 'foliage', group: 'View', label: 'Foliage', kind: 'choice', choices: () => ['1', '0.75', '0.5'], help: 'The 3D page: the share of the bushes\' and vines\' leaf cards drawn (world/foliage.ts FOLIAGE_DENSITY).' },
  { key: 'drift', group: 'View', label: 'Leaf shade of trees out of view', kind: 'number', help: 'Morning: drifting leaf shade from trees out of view, on lawns and at a third on paths, never in walled courts, on top of the pools each tree throws along the sun (world/mood.ts dapple.drift: 1 by default; 0 turns it off to see the trees alone).' },
  { key: 'woodmist', group: 'View', label: 'Mist in the old wood', kind: 'flag', live: true, help: 'The 3D page: the mist between an old wood\'s trunks, by the hour (view3d/wood-mist.ts). Off until it is cheaper: on a laptop it took half the frame.' },
  { key: 'woodlight', group: 'View', label: 'Sunbeams in the old wood', kind: 'flag', defaultOn: true, live: true, help: 'The 3D page: the sun coming down through the crowns of an old wood, in beams and bright pools (view3d/wood-light.ts). Off: a darker wood, a few milliseconds a frame cheaper on a laptop.' },
  { key: 'wildlife', group: 'View', label: 'Wild animals', kind: 'flag', defaultOn: true, live: true, help: 'The 3D page: rabbits, songbirds and other small wild animals on the generated lands, by the hour, and fireflies at night (view3d/wildlife.ts). Only the look: nothing in the game knows of them.' },
  { key: 'mood', group: 'View', label: 'Time of day', kind: 'choice', choices: () => ['day', 'morning', 'golden', 'dusk', 'night'], live: true, help: 'The 3D page: the scene\'s hour (world/mood.ts): day (the default, except the opening, which goes through a day of its own unless one is set here), golden (a low amber sun from the west-south-west at about 30°, violet shade, fine dappled leaf shade, haze in the depths, the sun glittering on the water, and colour grade 3 unless Colour grade says otherwise), morning (the sun at about 37°, cool shade, no grade), dusk, or night (dark; the lamps lit from a baked light map, a small light round each wizard). Set per visit, so it holds until changed here.' },
  { key: 'indoorlight', group: 'View', label: 'Indoor light (trial)', kind: 'choice', choices: () => ['lamps', 'cascades'], live: true, help: 'The 3D page, in the barrow and in fights with a place of their own: a trial of two ways to light a place indoors (view3d/indoor-light.ts), in those fights with buttons for its lights. lamps: the light of its lamps is worked out once, and walls stop it; cascades: the same with every spell and whoever carries a light, worked out each frame. Absent: as it is, and lamps in the room to try the light in (?at=light).' },
  { key: 'hour', group: 'View', label: 'Hour of the opening\'s day', kind: 'number', live: true, help: 'The 3D page: holds the opening\'s light at this hour (sim day.ts HOUR: 0 before sunrise, 1 sunrise, 2 gold, 3 storm, 4 clear, 5 sunset, 6 dusk, and between). Absent: it goes by as the party comes on. ?mood= stops the hours altogether.' },
  { key: 'grade', group: 'View', label: 'Colour grade', kind: 'choice', choices: () => ['0', '1', '2', '3', '4'], live: true, help: 'A grade after the tone map that leaves spell colours exact (view3d/fx/stage.ts GRADE). Absent: the mood\'s own (golden, the opening\'s: 3; others off); 0 off; 1 round 1 (saturation, warm light, cool shade); 2 round 2 (greener lawns, cooler shade); 3 golden (gold light, violet shade, lifted darks, greener lawn; made for mood=golden); 4 the same, stronger.' },
  { key: 'nightlevel',group: 'View', label: 'Night: moon and sky', kind: 'number', live: true, help: 'A multiple of the mood\'s own moonlight and sky fill, for judging how dark night should be (1 as tuned, 0 pitch black away from lamps, 3 a bright moonlit night). Day ignores it.' },
  { key: 'lamps', group: 'View', label: 'Night: lamp strength', kind: 'number', live: true, help: 'A multiple of the baked lamps\' light (1 as tuned, 0 lamps dark).' },
  { key: 'carry', group: 'View', label: 'Night: carried light', kind: 'number', live: true, help: 'A multiple of the light each wizard carries at night (1 as tuned, 0 none, 3 a strong torch).' },
  { key: 'moonshadow', group: 'View', label: 'Night: moon shadows', kind: 'flag', defaultOn: true, live: true, help: 'The moon casts shadows (a small shadow map). Off saves the shadow pass at night.' },
  { key: 'fps', group: 'View', label: 'Frame rate counter', kind: 'flag', help: 'The 3D page: frames a second and ms a frame, top right.' },
  { key: 'ktx2', group: 'View', label: 'Compressed textures (KTX2)', kind: 'flag', defaultOn: true, help: 'The painted textures that have a .ktx2 (content/generated/textures/ktx2.json) load it and keep it compressed on the GPU. Off loads their PNGs, to compare download size and video memory (F4 Stats, frame-cost).' },
  { key: 'kitbatch', group: 'View', label: '3D kit batching', kind: 'flag', defaultOn: true, help: 'The 3D page: the kit\'s static pieces drawn in batches, a few hundred draws instead of thousands (view3d/kit-batch.ts). Off to compare.' },
  { key: 'earlyshaders', group: 'Test runs', label: 'Compile shaders while loading', kind: 'flag', defaultOn: true, help: 'The spells\' and the ground\'s shaders start compiling while the map is still downloaded and built. Off, every shader waits until the map is up, to compare load times (F4 Stats, npm run check:loading). Applies at the next room load.' },
  { key: 'farshaders', group: 'Test runs', label: 'Far shaders in play', kind: 'flag', defaultOn: true, help: 'The loading screen waits for the shaders of what stands near the start, and those of the rest of the map are made while you play (view3d/far-shaders.ts). Off, a load waits for them all, to compare or to count them.' },
  { key: 'newcomers', group: 'Test runs', label: 'Hold newcomers until ready', kind: 'flag', defaultOn: true, help: 'People and props that join the scene in play are drawn once their shaders have compiled in the background (view3d/newcomers.ts). Off, each compiles as it is first drawn, to compare lag spikes (npm run walk:spikes). Applies at the next page load.' },
  { key: 'folk', group: 'View', label: 'Townsfolk', kind: 'flag', defaultOn: true, help: 'The 3D page: the scenery people (the infirmary\'s wounded, nurses, guard and groundskeeper; view3d/townsfolk.ts). Off to leave them out. Applies at the next room load.' },
  { key: 'land', group: 'View', label: 'Land', kind: 'text', help: 'The 3D page: draws the ground of a generated road as this kind of land (chalk, pass, or pass-high for deep snow), whatever land it was made for (world/land-look.ts). Its plants and houses stay the same.' },
  { key: 'kitnear', group: 'View', label: '3D kit: only near', kind: 'text', help: 'The 3D page: build only the kit pieces inside this box, sim u x0,y0,x1,y1 (the floors and the sim stay whole), so a big room loads and draws faster for stills of one part of it (scripts/walk-film.mjs --near). What stands outside the box is missing from the picture, its shadows too.' },
  { key: 'still', group: 'Test runs', label: 'Hold the clouds and wind', kind: 'flag', help: 'The clouds and the wind stand at one moment, so two stills can be compared (their drift alone changes a spot by up to a third).' },
  { key: 'kitall', group: 'View', label: '3D kit: all art', kind: 'flag', help: 'The 3D page: load every kit model and texture at the first load (dev server only), not just what the room uses, to compare.', devOnly: true },

  // ---- Sound ----
  { key: 'sound', group: 'Sound', label: 'Sound', kind: 'flag', defaultOn: true, help: 'Off: no sound at all.' },
  { key: 'infusionTakes', group: 'Sound', label: 'Infusion takes', kind: 'text', help: 'Dev server: which generated take of each infusion beat plays (audio/recipes.ts composeInfusion): one number for every beat (2), or beat by beat (rise=1,spiral=3,charge=2,release=1,land=2,rune=3). Beats left out cycle 1, 2, 3 play by play. The Infusion demo shows what played.' },
  { key: 'vol-master', group: 'Sound', label: 'Master volume', kind: 'number', help: '0 to 1 (the Esc menu\'s volumes write these).' },
  { key: 'vol-effects', group: 'Sound', label: 'Effects volume', kind: 'number', help: '0 to 1.' },
  { key: 'vol-music', group: 'Sound', label: 'Music volume', kind: 'number', help: '0 to 1.' },
  { key: 'ambience', group: 'Sound', label: 'Ambience', kind: 'choice', choices: () => [...SETS, 'off'], live: true, help: 'On trial (#38): the background under the opening\'s places. Absent: silent. With it, B switches set and V the mood while you play (audio/ambience-trial.ts).' },
  { key: 'vol-ambience', group: 'Sound', label: 'Ambience volume', kind: 'number', help: '0 to 1.' },
  { key: 'lab', group: 'Sound', label: 'Sound Lab', kind: 'text', devOnly: true, help: 'The Sound Lab: a tab name (fire, ...) opens that tab (best by the practice dummies, #practice), infusion the infusion\'s takes with its effect; ?lab alone (type it in the address) the first lab with takes still to review (audio/lab.ts).' },

  // ---- Network ----
  { key: 'join', group: 'Network', label: 'Room code', kind: 'text', help: 'Opens the lobby (lobby-page.ts) in this room: a friend\'s code, or new for a fresh room. The invite link is this.' },
  { key: 'net', group: 'Network', label: 'Co-op bus', kind: 'choice', choices: () => ['bc'], help: 'bc: online co-op between tabs on one machine (BroadcastChannel), for testing alone.' },

  // ---- Test runs: headless screenshots and checks (scripts/*.mjs) ----
  { key: 'shot', group: 'Test runs', label: '3D shot setup', kind: 'choice', choices: () => ['plaza', 'wall', 'fire', 'arcane', 'earth', 'earth1', 'fight', 'cold', 'ally', 'director'], help: 'The 3D page, headless: plaza (two wizards and six goblins on the court\'s plaza) or wall (a wizard behind the great hall), standing still; fire (a wizard spraying Fire at goblins, 70 ticks in); fight (four wizards casting at a warband: the stand-ins); cold (a three-rune Frost ring among goblins); ally (a soldier on your side set on by goblins, healed by a Life beam); director (the director’s drill 3.5 s in: a goblin peeled off the soldier, the skulkers turned; add orders=1 for each one’s group and order) (scripts/play3d-shot.mjs, scripts/cast3d-shots.mjs, scripts/cold3d-clips.mjs).' },
  { key: 'clip', group: 'Test runs', label: 'Shot as a film', kind: 'flag', help: 'With ?shot= and a spell: window.__seek(t) steps the shot on to t s after the spell went off and draws it (scripts/cold3d-clips.mjs).' },
  { key: 'shotFollow', group: 'Test runs', label: 'Shot walk ticks', kind: 'number', help: 'With a ?shot= that walks after the young guard (garden-railing, garden-goblin): how many ticks on the way, instead of its own count.' },
  { key: 'hudRunes', group: 'Test runs', label: 'Rune keys in the HUD shot', kind: 'text', live: false, help: 'With ?shot=hud: wait (a queued rune is waited for), sigil (a queued Sigil waits for its Binding), one (your only Sigil is in use), more (your maximum health goes up as it is stepped on) or rich (the place feeds Cold and Life).' },
  { key: 'shotTicks', group: 'Test runs', label: '3D shot ticks', kind: 'number', help: 'With ?shot= and a spell: run the sim this many ticks before the shot instead of its own count (frames of a clip, scripts/earth3d-shots.mjs).' },
  { key: 'tired', group: 'Test runs', label: 'Tiredness', kind: 'number', help: 'How worn out the wizards are in a shot on the roads, 0 to 1.' },
  { key: 'selftest', group: 'Test runs', label: 'Selftest', kind: 'flag', help: 'No 3D view, no assets: run the golden replay (Sanctum, sim test/golden.json) and publish its hash on <html data-hash>, for npm run check:browser.' },
  { key: 'ticks', group: 'Test runs', label: 'Selftest ticks', kind: 'number', help: 'How long the selftest replay runs (default 1800). With ?shot on the 3D page: how many ticks the shot\'s casts run before it (its own by default), for a clip made of shots.' },
  { key: 'perf', group: 'Test runs', label: 'Record frame times', kind: 'flag', help: 'With ?shot=: 240 frames before the shot instead of 10, so window.__perf\'s frame times are past the first shader compiles (scripts/play3d-shot.mjs).' },
  { key: 'bench', group: 'Test runs', label: 'Benchmark page', kind: 'flag', help: 'The 3D page waits for window.__bench.run(file) and plays a benchmark (bench.ts: a recording or a scripted scene), profiled, one tick a frame (scripts/profile.mjs, npm run profile).' },
  { key: 'norender', group: 'Test runs', label: 'No drawing', kind: 'flag', help: 'The 3D page builds its scene but never draws a frame: sim, net and panels run as usual, so a netcode check needs no GPU (scripts/net-e2e.mjs --norender, npm run check:net:headless).' },
  { key: 'norehearse', group: 'Test runs', label: 'No effects rehearsal', kind: 'flag', help: 'The loading screen skips the spell effects\' rehearsal (view3d/fx/rehearsal.ts: every spell cast once on a throwaway world before play), to measure what it saves on the first casts and what it costs at boot.' },
  { key: 'timerloop', group: 'Test runs', label: 'Timer loop', kind: 'flag', help: 'Timers instead of animation frames, so a background tab keeps running.' },
] as const satisfies readonly DevOption[];

export type OptionKey = (typeof OPTIONS)[number]['key'];

export const optionOf = (key: string): DevOption | undefined => (OPTIONS as readonly DevOption[]).find((o) => o.key === key);

/** The options in force: the URL at boot, plus what the panel (or the #anchor) has set since. */
const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const listeners = new Map<string, (() => void)[]>();

/** The raw value, or null when absent. */
export const opt = (key: OptionKey): string | null => params.get(key);

/** A flag: =1 (or, for a `defaultOn` flag, anything but =0). */
export function optOn(key: OptionKey): boolean {
  const v = params.get(key);
  return optionOf(key)?.defaultOn ? v !== '0' : v === '1';
}

/** A number, or `fallback` when absent or not a number. */
export function optNum(key: OptionKey, fallback = 0): number {
  const v = params.get(key);
  const n = v === null || v.trim() === '' ? NaN : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Set an option (null removes it): in the URL too unless `url` is false, then tells its listeners.
 * The URL is rewritten in place, so a reload keeps it; a sandboxed page may refuse, and then it
 * still applies until a reload.
 */
export function setOpt(key: OptionKey, value: string | null, url = true): void {
  if (value === null || value === '') params.delete(key); else params.set(key, value);
  if (url && typeof location !== 'undefined') {
    try {
      const q = new URLSearchParams(location.search);
      if (value === null || value === '') q.delete(key); else q.set(key, value);
      const qs = q.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    } catch { /* sandboxed */ }
  }
  for (const f of listeners.get(key) ?? []) f();
}

/** Call `f` whenever `key` is set (for `live` options). */
export function onOption(key: OptionKey, f: () => void): void {
  listeners.set(key, [...(listeners.get(key) ?? []), f]);
}

const atBoot = new URLSearchParams(params);
/** At boot only: an option that came some other way (the #anchor), counted as what the page booted with. */
export function seedOpt(key: OptionKey, value: string): void { params.set(key, value); atBoot.set(key, value); }
/** What a shot page reads each time a shot is staged, so another shot of the room needs no load (main3d.ts __stage). */
const STAGE_KEYS: readonly OptionKey[] = ['shot', 'at', 'shotTicks', 'shotFollow', 'ticks', 'tired', 'hudRunes', 'chwall', 'cam', 'local', 'groundbake'];
/** An option's value in another query, as one a script hands the page. */
export const optIn = (query: string, key: OptionKey): string | null => new URLSearchParams(query).get(key);
/** Takes a shot page's query as the options in force. False, with nothing changed, when it differs from the page's own in an option read at boot. */
export function stageOpts(query: string): boolean {
  const to = new URLSearchParams(query), stage = STAGE_KEYS as readonly string[];
  for (const key of new Set([...to.keys(), ...atBoot.keys()])) if (!stage.includes(key) && to.get(key) !== atBoot.get(key)) return false;
  for (const key of STAGE_KEYS) setOpt(key, to.get(key), false);
  return true;
}
/** Whether `key` differs from what the page booted with (a boot-time option then needs a reload). */
export const changedSinceBoot = (key: OptionKey): boolean => (params.get(key) ?? '') !== (atBoot.get(key) ?? '');
