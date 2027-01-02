/**
 * The game's boot and loop (index.html, the 3D game: docs/explorations/2026-11-25-port-3d-plan.md): the fixed-step
 * loop, input, panels, menu, audio and netplay, with the 3D view (view3d/). The pixel game it was copied from is gone
 * (see git history).
 *
 * The help panel (F1, help-panel.ts) says what the queued runes do, with a live preview. Left out, for now: room music and ambience. The report box's picture is the 3D canvas without
 * the panels. The page offers the rooms with a kit scene (scenarios.ts: the court, the practice ground,
 * #practice or ?room=practice) and starts in the court; the view loads each room's scene as the room changes.
 *
 * ?cam=26 sets the view's distance (u of ground in view), ?fade=0 turns fading off, ?kitart=0 draws the kit as
 * greybox, ?runes=1 gives every wizard the usual rune pools in any room (casting in the court), ?shot=plaza / wall /
 * fire / arcane / fight / practice / practice-fire / cold sets a scene for scripts/play3d-shot.mjs (shots.ts;
 * window.__ready, window.__perf).
 *
 * The shots, the dev panels (lazy-panels.ts) and the bench load on first use, so the entry chunk carries what play needs.
 * why: code/2026-12-10-lazy-dev-panels
 */
import { DOWN_LEAD } from './view3d/walk-look';
import { TEAMS } from './art/px';
import {
  ROOMS, byBook, byRack, checkpointOf, challengeNow, inLightRoom, inLobby, isMade, SAY_SWAP, carriesGear, turnBook, TAP, queueOf, armMatches, trialArm, BIND_CLICK, DT, arriveCheckpoint, hereCheckpoint, overrides, KIND, MAX_SEATS, CAMP_PRESS, CAMP_SAY, CARRY_WORD, ownsWord, MERCHANT_CLICK, NO_INPUT, ReplayRecorder, botInput, partyOf, createWorld, loadRoom, useLands, type RoomDef, roomLoaded, applyCheat, devStartWave, hashWorld, hex, newBotMemory, replaceWorld, runReplay, scriptedReplay, step, tickOf, snapshot, restore, workAdd, workCount, workTake,
  type Challenge, type Cheat, type Mode, type PartyState, type PlayerInput, type Room, type World,
  NIGHT_PHASE, nightPhase, nearOnward, onwardCarry, roadHere, onwardSays, onwardSeats,
} from '@wizard-sim/sim';
import { PadSeats } from './gamepad';
import { SaveWatch } from './saves';
import { RunKeeper, type Went } from './run-keeper';
import type { AfterLand } from './after-land';
import { journeyIn, journeys, type Journey } from './journeys';
import { JourneyKeeper, partyFor } from './journey-keeper';
import { KeyboardMouse } from './input';
import { MapPanel, type MapWizard } from './map-panel';
import { HeatSlot, InspectSlot, ProfileSlot, ReportSlot, StatsSlot, ToolsSlot, TuneSlot } from './lazy-panels';
import { fillRunes, withAllRunes } from './rune-grant';
import { MatchLog, plainInput } from './match-log';
import { loadSaved, replaceTuning } from './tune-io';
import { dropTrial, rulesIn, rulesOn } from './trial-rules';
import { GearPanel } from './gear-panel';
import { gearChoice } from './gear-look';
import { TuningSaid } from './net/tuning-said';
import { broadcastBus, roomBus } from './net/bus';
import { webrtcBus } from './net/webrtc';
import { NetPlay } from './net/netplay';
import { party } from './net/lobby';
import { JudgePanel } from './judge-panel';
import { WaitPanel } from './wait-panel';
import { EscMenu, type Setting } from './menu';
import { missingText, type AudioEngine } from './audio/engine';
import { GameAudio, loadVolumes, volumeSettings } from './audio/game-audio';
import { startAmbienceTrial } from './audio/ambience-trial';
import { setInfusionTakes } from './audio/recipes';
import { MENU_SECTIONS, onOption, opt, optIn, optNum, optOn, seedOpt, setOpt, stageOpts } from './dev-options';
import { fromLocation, hashFor, scenarioById, scenarioForKey, scenarioOfRoom, worldFor, type Scenario } from './scenarios';
import { View3D } from './view3d/view3d';
import { applyDisplay, displaySettings, FpsMeter, loadDisplay } from './view3d/display';
import { VIEW_H } from './view3d/camera3d';
import { prefetchScene, sceneOf } from './view3d/kit-scene';
import { fetchLand, insteadOf, rollLand, rolledNow } from './lands';
import { ANY_WIDE, rolls } from './scenario-list';
import { weatherControls } from './world/weather';
import { texStats } from './world/tex-ktx2';
import { prof } from './profiler';
import { SpikeLog, watchSpikes, cause } from './spike-log';
import { installRayCount } from './view3d/ray-count';
import type { About } from './report-send';
import type { BenchFile, BenchOptions, BenchRecorder } from './bench';
import { BUILD_COMMIT, SIM_BUILD } from './build-id';
import { meanPm, onInRun, RUN_FRAMES, RUNS, SKIP } from './cost-measure';
import { failureUp, loaded, loadFailed } from './boot-fail';
import { loadingScreen } from './loading-screen';
import { loadReport, loadRows, loadTiming } from './load-timing';
import { painted } from './slices';
import { HelpPanel } from './help-panel';
import { ItemsStore } from './items-store';
import { fileSaid, loadFile, saveFile } from './save-file';
import { fxTexReady } from './view3d/fx/tex-ready';

const start = fromLocation(location.search, location.hash);
useLands((id) => fetchLand(id).then((l) => l.room as RoomDef));
if (start.ally) seedOpt('ally', '1');
const hud = document.getElementById('hud')!;

async function boot(): Promise<void> {
  installRayCount();
  const jsAt = performance.now();
  const scripts = performance.getEntriesByType('resource').filter((e) => (e as PerformanceResourceTiming).initiatorType === 'script' || /\.(js|ts)(\?|$)/.test(e.name));
  loadTiming.boot(jsAt - Math.min(jsAt, scripts.reduce((a, e) => Math.max(a, (e as PerformanceResourceTiming).responseEnd), 0)));
  const shotName = opt('shot');
  const shots = shotName ? await import('./shots') : null;
  const shot = shots?.shotNamed(shotName!);
  if (shotName && !shot) throw new Error(`no shot called "${shotName}" (shots.ts)`);   // (else a script waits for ever on the court)
  // ?bench=1: a page for scripts/profile.mjs, drawn like a shot (no sound, no network, no keys) until window.__bench.run
  const benchMode = !shot && optOn('bench');
  const headless = !!shot || benchMode;
  // the court unless a room was asked for (?room=, #anchor; scenarios.ts's default on this page), or the shot's room
  let scenario: Scenario = shot ? scenarioById(opt('land') ?? shot.room ?? 'court')! : start.scenario;
  const room = scenario.room as Room;
  const ally = optOn('ally');
  const players = shot ? Math.max(2, shot.wiz.length) : benchMode || ally ? 2 : 1;
  const host = document.getElementById('app')!;

  // ?robe=: swap that colour into seat 0 before anything reads TEAMS
  const robe = TEAMS.findIndex((t) => t.name.toLowerCase() === opt('robe'));
  if (robe > 0) [TEAMS[0], TEAMS[robe]] = [TEAMS[robe], TEAMS[0]];
  // shots and the bench draw a fixed number of frames, so they keep the old warm-up and no screen
  const loading = headless ? null : loadingScreen();
  if (loading) { hud.style.display = 'none'; loading.show(scenario.name); }
  // the room's data comes down beside them
  const roomReady = loadRoom(room);
  roomReady.catch(() => undefined);   // (awaited below, where a failure is thrown)
  prefetchScene(sceneOf(room) ?? 'court');
  // the effects read their painted textures as they're made: up first, behind the screen (view3d/fx/tex-ready.ts)
  await fxTexReady();
  loadTiming.detail('starting the renderer and the spells\' effects');
  if (loading) await painted();
  const view = new View3D(host, { art: optOn('kitart'), preserve: !!shot, hold: !headless && !optOn('norender'), noRender: optOn('norender') });
  // the one view lives as long as the page (a room switch or leaving a match resets it): freed when the page goes for good
  addEventListener('pagehide', (e) => { if (!e.persisted) view.dispose(); });
  prof.attachGl(view.renderer.getContext());
  // a room switch whose files didn't come: the scene before stays up under the new room, so say so
  if (!headless) view.onSceneFailed = (err) => loadFailed(err, true);
  const display = loadDisplay();
  applyDisplay(view, display);
  const fps = new FpsMeter(host);
  fps.shown = display.fps && !headless;
  const aboutLoad = () => {
    const g = view.renderer.getContext(), ext = g.getExtension('WEBGL_debug_renderer_info');
    return [`Wizard Sim ${BUILD_COMMIT}, ${new Date().toISOString()}`, navigator.userAgent, `Graphics: ${ext ? String(g.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown'}`];
  };
  if (loading) loading.about = aboutLoad;
  else { hud.style.display = ''; hud.textContent = `loading ${scenario.name}...`; }
  const camOpt = () => { view.camera.viewH = optNum('cam', VIEW_H); };
  camOpt(); onOption('cam', camOpt);
  const leadOpt = () => { view.walkLook.lead = optNum('downlead', DOWN_LEAD); };
  leadOpt(); onOption('downlead', leadOpt);
  const fadeOpt = () => { view.fader.enabled = optOn('fade'); };
  const impactOpt = () => { view.spells.arcane.impact = opt('impact') === 'b' ? 'b' : 'a'; };
  impactOpt(); onOption('impact', impactOpt);
  // (where a start of another kind puts them isn't known yet)
  const likely = () => { const def = opt('at') || journeyIn(room) || !roomLoaded(room) ? undefined : ROOMS[room]; return (def?.starts ?? []).map(([x, y]) => ({ x: x + def!.w / 2, y: y + def!.h / 2 })); };
  await view.load(sceneOf(room) ?? 'court', likely);
  await roomReady;
  loadTiming.enter('start');
  if (loading) await painted();
  // the first frame starts the shaders compiling; the loop hides the screen once view.busy clears
  fadeOpt(); onOption('fade', fadeOpt);
  hud.style.display = 'none';
  if (ally && !headless) view.isLocal = (s) => s !== 1;
  const anySeat = view.isLocal, onlySeat = opt('local');
  if (onlySeat !== null && onlySeat !== '') { const k = Number(onlySeat); view.isLocal = (s) => s === k; }
  const audio = !optOn('sound') || headless ? null : new GameAudio(loadVolumes(), true);
  view.sound = audio?.director ?? null;
  if (audio) startAmbienceTrial();
  // the infusion's generated takes, on the dev server only (audio/infusion-clips.ts)
  if (import.meta.env.DEV && audio) void import('./audio/infusion-clips').then((m) => m.loadInfusionClips(audio));
  setInfusionTakes(opt('infusionTakes'));
  // ?lab on the dev server: the Sound Lab, a tab per element (audio/lab.ts, best by the practice dummies: #practice) and the
  // infusion's (audio/infusion-lab.ts). The check goes first so a build drops the whole file.
  let lab: { input(w: World): PlayerInput | null } | null = null;
  if (import.meta.env.DEV && audio && opt('lab') === 'infusion') {
    void import('./audio/infusion-lab').then((m) => new m.InfusionLab(audio, { playNow: () => view.spells.infusion.playNow(), loop: (on) => { view.spells.infusion.demo = on ? 1 : 0; } }));
  } else if (import.meta.env.DEV && audio && opt('lab') !== null) void import('./audio/lab').then((m) => { lab = new m.SoundLab(audio, opt('lab') ?? ''); });
  const fit = () => view.resize(host.clientWidth, host.clientHeight);
  fit();
  addEventListener('resize', fit);

  loadSaved();
  // the address of a land that a journey of theirs is in goes on with it (not in a lobby's match, nor from a named start)
  const resumed = headless || party.room || opt('at') || ally || rolledNow === room ? undefined : journeyIn(room), resumedWith = resumed && partyFor(resumed);
  let world: World;
  try { world = createWorld(7, players, { room, checkpoint: opt('at') ?? undefined, party: resumedWith }); } catch (e) {
    if (!resumed) throw e;
    // (a land from an older game that today's rules can't play: they go on in another)
    console.warn('the journey\'s land can\'t be played any more', e);
    const to = await insteadOf(room);
    location.hash = `#${to}`; location.reload();
    return;
  }
  // (a match hosted from here begins with what they have now, and not with what they came into the land with)
  const journey = new JourneyKeeper((had) => { if (net && net.state !== 'joining') net.setRoom(world.def.id, undefined, { ...had, road: onwardSeats(had.road!, [0, -1, -1, -1]) }); });
  journey.begin(!!resumed, resumed?.id);
  /**
   * ?runes=1 (rune-grant.ts), put back each time the world's mode is replaced (a room switch).
   */
  let runesMode: Mode | null = null;
  let benchRunes = false;
  const grantRunes = () => {
    if (!(optOn('runes') || benchRunes) || world.mode === runesMode) return;
    world.mode = runesMode = withAllRunes(world.mode);
    fillRunes(world);
  };
  grantRunes();
  /** ?sword=1, the Flame sword trial: put back like the runes, and never in an online match, whose other players don't have it. */
  let benchSword = false;
  const swordOn = () => (optOn('sword') || benchSword) && net?.state !== 'playing';
  const trySword = () => {
    if (!swordOn() || world.mode.swordTrial) return;
    const mode = world.mode;
    world.mode = { ...mode, swordTrial: true };
    if (mode === runesMode) runesMode = world.mode;
  };
  /** A cast shot's next tick (its casts' inputs), for window.__advance. */
  let shotStep = shot ? shots!.stageShot(world, view, shot) : null;
  /** What the party did on this land, for the page after it. */
  const run = headless ? null : new RunKeeper((s) => (net?.state === 'playing' ? net.who(s) : `${TEAMS[s].name} wizard`), (s) => (net?.state === 'playing' ? s === net.seat : view.isLocal(s)));
  run?.begin(world, false);
  if (run) addEventListener('pagehide', () => run.close());
  const saves = new SaveWatch(() => scenario);
  const bots = [newBotMemory(), newBotMemory()];
  const pads = new PadSeats();
  /** The page after a land, while it is up (after-land.ts): since when, the land it is of, and the frames drawn of the next one with nothing loading. The next land waits for it. */
  let after: { page: AfterLand; since: number; land: string; stood: number; picture?: string } | null = null, afterAsked = false, leftPicture: string | undefined;
  // (its keys are its own: Tab, Enter and the arrows reach it, and the game and its panels hear nothing)
  if (!headless) addEventListener('keydown', (e) => { if (after) e.stopImmediatePropagation(); }, true);
  const keyboard = new KeyboardMouse(view.canvas, view.camera);
  view.hud.cursor = (w, s) => keyboard.pointAt(w, s);
  let recorder = new ReplayRecorder(7, MAX_SEATS);
  /** What a report sends of the match (match-log.ts). */
  const log = headless ? null : new MatchLog(world, () => ({
    room: world.def.id, checkpoint: world.mode.id === 'challenge' ? world.mode.reached?.(world) : undefined, party: partyOf(world), players, runes: optOn('runes') || benchRunes, sword: swordOn(),
  }));
  if (log) {
    addEventListener('error', (e) => log.error(e.error ?? e.message));
    addEventListener('unhandledrejection', (e) => log.error(e.reason));
    document.addEventListener('visibilitychange', () => log.visible(document.visibilityState !== 'hidden'));
  }
  /** A spike this long (ms) goes in the match log too, for reports. */
  const SPIKE_NOTE_MS = 100;
  /** So many a visit, or a machine that stutters would push the log's other notes out. */
  const SPIKE_NOTES = 80;
  /** Every lag spike since boot, and why (spike-log.ts). */
  const spikes = headless ? null : new SpikeLog({
    held: () => ({ program: (view.renderer.info.programs ?? []).reduce((n, p) => Math.max(n, (p as unknown as { id: number }).id), -1), textures: view.renderer.info.memory.textures, geometries: view.renderer.info.memory.geometries, ...view.waiting() }),
    shaders: (after) => (view.renderer.info.programs ?? []).filter((p) => (p as unknown as { id: number }).id > after).map((p) => p.name || 'unnamed'),
    spot: () => { const [x, y] = partyMid(); return { room: world.def.id, x, y }; },
  });
  if (spikes) {
    // (the loop's own callback is the frame, not something else that ran)
    watchSpikes(spikes, optOn('timerloop') ? /TimerHandler/ : /requestAnimationFrame/);
    prof.light = true;
    let noted = 0;
    // (a moment later, when the browser has said what ran)
    spikes.onSpike = (s) => { if (s.ms >= SPIKE_NOTE_MS && noted++ < SPIKE_NOTES) setTimeout(() => log?.note('lag spike', { ms: Math.round(s.ms), tick: s.tick, why: cause(s) }), 1500); };
  }
  const tune = new TuneSlot(world, () => (net?.state === 'playing' ? net.seat : 0), () => { if (tune.covering && menu?.open) menu.hide(); keyboard.release(); pads.resync(); }, optOn('tune'));
  const tools = new ToolsSlot(world, view.camera, view.canvas, optOn('tools'));
  tools.addSection('Weather', weatherControls);   // wind and cloud knobs (world/weather.ts), to see they're there
  const stats = new StatsSlot(world, optOn('stats'));
  const inspect = new InspectSlot(world, view.camera, swordOn);
  const help = !headless || optOn('help') ? new HelpPanel(world, view, headless ? null : pads, {
    headless, open: optOn('help'), force: opt('helpq'), row: optNum('helprow', -1), hint: optOn('helphint'), stats: optOn('helpstats'),
  }) : null;
  /** The F7 panel's recording (bench.ts), while one runs. */
  let benchRec: BenchRecorder | null = null;
  const stopRecording = (): BenchFile | null => {
    const r = benchRec;
    benchRec = null;
    return r && r.ticks ? r.finish() : null;
  };
  const profile = headless ? null : new ProfileSlot({
    startRecording: () => {
      if (net?.state === 'playing') { flashNote('Recording works offline only'); return; }
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
      // loaded already: the F7 panel that asks imports bench.ts
      void import('./bench').then(({ BenchRecorder }) => {
        benchRec = new BenchRecorder(world, {
          name: `${scenario.id}-${stamp}`, room: scenario.room, checkpoint: world.mode.reached?.(world) ?? undefined,
          players, runes: optOn('runes'), sword: swordOn(), build: `${BUILD_COMMIT} ${SIM_BUILD}`, cam: optNum('cam', VIEW_H),
        });
        flashNote('Recording: play, then Stop and save (F7)');
      });
    },
    stopRecording,
    recording: () => benchRec?.ticks ?? null,
    census: () => view.census(),
    draws: () => view.drawCount,
    work: () => lastWork,
    switches: () => view.switches,
    spot: () => ({ room: world.def.id, at: partyMid() }),
    build: `${BUILD_COMMIT} ${SIM_BUILD}`,
  }, optOn('prof'));

  /** The book of the lobby is turned to this fight; one in no list goes to the others' pages first. */
  const turnDoor = (f: Challenge): void => { if (isMade(f)) { world.made = f; net?.sayMade(checkpointOf(f)); } keyboard.clickHud(...turnBook(f)); };
  /** The live game master's link, on a trip from the dev server (gm/link.ts). */
  let gm: import('./gm/link').GmLink | null = null;
  if (import.meta.env.DEV && !headless) void import('./gm/link').then((m) => {
    gm = m.startGm({ world, fights: { watching: () => !!fights?.watching, turn: turnDoor }, playing: () => !net?.waiting, seat: () => (net?.state === 'playing' ? net.seat : 0), cheat: (c) => tools.cheat(c), note: (kind, data) => log?.note(kind, data), tell: (text) => flashNote(text, 6000),
      tuning: {
        now: () => (net?.state === 'playing' ? net.tuning : overrides()), mine: () => net?.state !== 'playing' || net.canTune,
        set: (map) => { if (net?.state === 'playing') net.proposeTuning(map); else { replaceTuning(map); tune.refresh(); } },
      } });
  });

  const inputsFor = (): PlayerInput[] => {
    const out: PlayerInput[] = [];
    // (each its own profiler scope, under sim/input: the cursor's ground, the gamepads, the ally's bot)
    prof.begin('pads'); pads.poll((seat) => world.seats.active[seat] === 1 || (ally && seat === 1)); prof.end();
    for (let p = 0; p < MAX_SEATS; p++) {
      if (p === 0) { prof.begin('aim'); out.push(fights?.input() ?? lab?.input(world) ?? keyboard.sample(world, 0)); prof.end(); }
      else if (ally && p === 1) { prof.begin('ally'); out.push(botInput(world, 1, bots[1])); prof.end(); }
      else { prof.begin('pads'); out.push(pads.sample(p) ?? NO_INPUT); prof.end(); }
    }
    return out;
  };

  let net: NetPlay | null = null;
  let waitPanel: WaitPanel | null = null;
  /** Frames drawn with nothing loading since the match was made: the view starts on a new room a frame after the world has it. */
  let settled = 0;
  let menu: EscMenu | null = null;
  if (!headless) {
    const bus = party.room ? party.room.bus : opt('net') === 'bc' ? broadcastBus() : (await roomBus()) ?? webrtcBus();
    if (bus) net = new NetPlay(bus, world, room, () => {
      acc = 0; settled = 0;
      tools.dropWaiting();
      menu?.hide();
      scenario = scenarioOfRoom(net!.roomName);
      saves.reset(); journey.match(net!.journey, !!net!.began.party?.road, net!.isHost, going?.id); going = undefined;
      const s = net!.session!;
      view.setLocalSeat(net!.seat);
      grantRunes(); // before the log's first snapshot (and rollback's)
      if (swordHint) swordHint.style.display = 'none';
      const was = run?.close();
      run?.begin(world, true);
      // (the host's word of the next land can be here before our own world had left this one)
      if (was && walkedFrom !== was.land && net!.began.party?.road && was.land !== world.def.id) { walkedFrom = was.land; afterLand(was); }
      const { match, seat, tunes, ...at } = net!.began;
      log?.beginOnline({ ...at, runes: optOn('runes') }, { match, seat, tunes });
      s.onConfirm = (t, inputs, after) => { log?.confirmed(t, inputs, after); run?.confirmed(t); };
      s.hooks = {
        before: (w) => { grantRunes(); net!.beforeTick(tickOf(w)); run?.before(w); view.beforeStep(w); }, after: (w) => { run?.after(w, true); if (!s.replaying) { log?.shown(); gm?.step(); fights?.step(NO_INPUT); shownStep(w); help?.afterStep(w); stats.afterStep(); tune.afterStep(); tools.afterStep(); saves.update(w.mode.reached?.(w), partyOf(w)); checkLeave(); } else { gm?.stepAgain(); shownStep(w, true); } },
        preRewind: (w) => view.notePreRewind(w), postRewind: (w) => view.notePostRewind(w),
      };
    });
    if (net) {
      net.onMade = (f) => flashNote(`Behind the great door now: ${f.name}`, 6000);
      net.onRated = (r, seat) => gm?.friendRated(r, seat);
    }
    if (net) net.callsIt = (brought) => journey.callsIt(brought, going?.id);
    if (net && party.room) {
      // (the lobby's host goes on with a journey)
      const on = party.room.isHost ? journeys().find((j) => j.id === party.journey && j.land === room) : undefined;
      if (on) journey.begin(true, on.id);
      net.setRoom(room, party.room.pick.at, on && partyFor(on, false));
      net.onLeft = () => location.assign(location.pathname);
      waitPanel = new WaitPanel(net);
    }
    if (net) {
      tools.addSection('Network test', (body) => net!.attachDebug(body, view));
      const n = net;
      tune.gate = { online: () => n.state === 'playing', canTune: () => n.canTune, propose: (map) => n.proposeTuning(map), now: () => n.tuning };
      tools.online = () => n.state === 'playing';
      tools.nameOf = (seat) => (party.room && n.state === 'playing' ? n.who(seat) : `Player ${seat + 1}`);
      const said = new TuningSaid(() => (n.state === 'playing' && n.seat > 0 ? n.began.tunes[0]?.map ?? {} : null), overrides, (from, to) => {
        const was = rulesIn(from), rules = rulesIn(to);
        // (at the fights a sign says so all the time)
        if (rules && rules !== was) { if (world.mode.id !== 'challenge' && !inLobby(world)) flashNote(`Rules for everybody: ${rules.name}`, 6000); return; }
        void import('./gm/knobs').then(({ changesText }) => { const text = changesText(from, to); if (text) flashNote(`Changed for everybody: ${text}`, 6000); });
      });
      n.onTuning = () => { tune.refresh(); said.changed(); };
    }
  }

  /** A campaign area the party walks out of (Mode.leaveTo: the court's gates) hands over to the next, once. */
  let leaving = false;
  /** The latest scenario switch waiting for its room's layout: an earlier one that finishes loading later is dropped. */
  let switchSeq = 0;
  /** The land the party goes to next, fetched as they come near a road that leaves this one (sim onward.ts). */
  let nextLand: Promise<Scenario> | undefined;
  /** The way out it was fetched for: another one leads another way. */
  let nextWay = -1;
  /** The land they are walking out of, till the next one stands: only then is the wait the plain dark of `travel` (loading-screen.ts), and not when a journey or a spot on the map is loaded. */
  let walkedFrom: string | undefined;
  /** No new land before this time (ms), after one that could not be loaded. */
  let notBefore = 0;
  let saidOnward: string | undefined;
  const ONWARD_SAYS = { friend: 'This road leads to another land. You go on once everybody is here.', foe: 'You can go on once nobody is after you.', night: 'You can go on in the morning.', going: undefined };
  const tickOnward = () => {
    if (!world.trip || headless) return;
    const says = onwardSays(world);
    if (says !== saidOnward) { saidOnward = says; const text = says && ONWARD_SAYS[says]; if (text) flashNote(text); if (says === 'going') pictureOfLeaving(); }
    if (leaving || !follows() || world.clock[0] % 30 !== 0) return;
    const way = nearOnward(world, 90);
    if (way && !(nextLand && nextWay === way.n)) { nextWay = way.n; nextLand = rollLand(ANY_WIDE, world.def.id, way.heading); }
  };
  /** The page after a land takes this long at most in a match with others (ms): a page that isn't ready within a minute and a half loses its seat (net/netplay.ts HELD_MS). */
  const AFTER_MOST = 75_000;
  /** With no next land after this long (ms) they may leave the page: the load may have failed. */
  const AFTER_LATE = 20_000;
  /** The land as they walk out of it, before the screen goes dark: the page's picture. */
  const pictureOfLeaving = (): void => {
    void import('./after-land').catch(() => undefined);
    try { shotCanvas().toBlob((b) => { if (!b) return; if (leftPicture && leftPicture !== after?.picture) URL.revokeObjectURL(leftPicture); leftPicture = URL.createObjectURL(b); }, 'image/jpeg', 0.8); } catch { /* (the page goes without) */ }
  };
  /** They have left this land: how it went, over the dark and the loading. */
  const afterLand = (got: Went | null | undefined): void => {
    if (!got || after || afterAsked) return;
    afterAsked = true;
    const since = performance.now(), { land, title } = got;
    void import('./after-land').then((m) => {
      afterAsked = false;
      if (walkedFrom !== land) return; // (the code came too late: they walk on already)
      keyboard.release(); pads.resync();
      after = { page: new m.AfterLand({ title, run: got.run, past: run!.past(), picture: leftPicture, onGo: afterDone }), since, land, stood: 0, picture: leftPicture };
    }, () => { afterAsked = false; });
  };
  const afterDone = (): void => { if (!after) return; if (afterHolds()) walkedFrom = undefined; after.page.close(); after = null; keyboard.release(); pads.resync(); acc = 0; };
  /** They look at the page, and the next land stands: it waits. */
  const afterHolds = (): boolean => !!after && world.def.id !== after.land;
  const afterFrame = (now: number, busy: boolean): void => {
    if (!after) return;
    if (!afterHolds()) { if (walkedFrom !== after.land) afterDone(); else after.page.frame(0, false, undefined, now - after.since > AFTER_LATE); return; } // (no next land came: they are let go again)
    after.stood = busy ? 0 : after.stood + 1;
    const ready = after.stood > 3, left = net?.state === 'playing' ? Math.ceil((AFTER_MOST - (now - after.since)) / 1000) : undefined;
    // (a match that waits for nobody runs on already: one from the menu, or one they came back to)
    if (ready && left !== undefined && (left <= 0 || !net!.waiting)) { afterDone(); return; }
    after.page.frame(loading?.done ?? 0, ready, left);
  };
  /** Online the host takes everybody along. */
  const follows = (): boolean => net?.state !== 'playing' || net.isHost;
  const checkLeave = () => {
    tickOnward();
    const to = world.mode.leaveTo?.(world);
    if (to?.room === ANY_WIDE) { if (walkedFrom !== world.def.id) { walkedFrom = world.def.id; afterLand(run?.look()); } } else if (walkedFrom === world.def.id) walkedFrom = undefined;
    if (!to || leaving || headless) return;
    if (to.room === ANY_WIDE) {
      if (!follows() || performance.now() < notBefore) return;
      leaving = true;
      const seq = ++switchSeq, party: PartyState = { v: 1, pools: {}, road: onwardCarry(world) };
      void (nextLand ?? rollLand(ANY_WIDE, world.def.id, nearOnward(world, 200)?.heading)).then((l) => { nextLand = undefined; if (seq === switchSeq) switchScenario(l, undefined, party); });
      return;
    }
    leaving = true;
    const next = scenarioOfRoom(to.room), at = to.checkpoint ?? (to.arrive === undefined ? undefined : arriveCheckpoint(to.arrive));
    fights?.goIn(); // (the rules a fight behind a door is fought by)
    queueMicrotask(() => switchScenario(next, at, to.checkpoint !== undefined || next.kind === 'campaign' ? undefined : partyOf(world))); // a chapter entered from a test room starts fresh
  };
  /** Go to another scenario (the Esc menu). The view loads the new room's scene; a room without one plays on the last. */
  /** Did the party come here with what it had, from the land before or another spot on this one? */
  let broughtOn = !!resumed;
  /** The journey they go on with, once the switch under way is made. */
  let going: Journey | undefined;
  const switchScenario = (s: Scenario, checkpoint?: string, party?: PartyState) => {
    if (rolls(s.id)) { const seq = ++switchSeq; void rollLand(s.id).then((l) => { if (seq === switchSeq) switchScenario(l, checkpoint, party); }); return; }
    // a room's layout is its own chunk: fetched on first visit, then the switch goes ahead at once
    if (!roomLoaded(s.room as Room)) {
      const seq = ++switchSeq;
      void loadRoom(s.room as Room).then(
        () => { if (seq === switchSeq) switchScenario(s, checkpoint, party); },
        () => { if (seq === switchSeq) { leaving = false; going = undefined; notBefore = performance.now() + 5000; flashNote('That room could not be loaded.'); } },
      );
      return;
    }
    switchSeq++;
    leaving = false; broughtOn = !!party;
    mapView?.hide();
    // a recording is of one room: leaving it saves what there is
    const rec = stopRecording();
    if (rec) void import('./bench').then((m) => m.downloadBench(rec));
    if (net?.state === 'playing') { net.switchRoom(s.room, checkpoint, party); going = undefined; return; }
    if (s.room !== 'challenge' && s.room !== 'lobby' && dropTrial()) tune.refresh(); // (before the room is made: what stands in it is made with the knobs)
    const make = (): World => worldFor(world, players, s.room as Room, checkpoint, party), next = make();
    // (off the trip the game master's values go back before the room is made: what stands in it is made with them)
    run?.close();
    replaceWorld(world, !next.trip && gm?.giveBack() ? make() : next);
    run?.begin(world, false);
    scenario = s;
    saves.reset(); journey.begin(broughtOn, going?.id); going = undefined;
    net?.setRoom(s.room, checkpoint, party);
    recorder = new ReplayRecorder(7, MAX_SEATS);
    view.camera.reset(); view.walkLook.reset();
    acc = 0;
    try { history.replaceState(null, '', location.pathname + location.search + hashFor(s, ally)); } catch { /* sandboxed */ }
  };

  /** Go on with a journey that was kept: its land comes from the page, or is the copy. If neither can be had, another land. */
  const resume = (j: Journey): void => {
    const seq = ++switchSeq;
    const party = net?.state === 'playing' ? partyFor(j, false, net.seat) : partyFor(j);
    // (made once to see that today's rules can still play it)
    const plays = async (): Promise<string> => { await fetchLand(j.land); await loadRoom(j.land as Room); createWorld(7, 1, { room: j.land as Room, party }); return j.land; };
    void plays().catch(() => insteadOf(j.land)).then((land) => {
      if (seq !== switchSeq) return;
      if (land !== j.land) flashNote('That land is gone. You go on in another, with all you had.', 6000);
      // (what they had done in the land that is gone is done nowhere now)
      going = j; switchScenario(scenarioById(land)!, undefined, land === j.land ? party : { ...party, road: party.road!.slice(0, 5) });
    });
  };

  /** On a road or a land, half a minute in: leaving it takes more than a stray key, and, unless it was kept just now, a second press in the menu. */
  const onJourney = (): boolean => !!world.trip && (broughtOn || world.clock[0] > 30 * 60);
  // The number keys switch scenarios (scenarios.ts, this page's: 1 the practice ground); not online,
  // where one stray key would move everyone and the host uses the menu, nor on the roads, where they use what you carry (belt.ts).
  if (!headless) addEventListener('keydown', (e) => {
    const s = scenarioForKey(e.code);
    if (s && !e.repeat && net?.state !== 'playing' && !net?.waiting && !world.items && !onJourney()) switchScenario(s);
  });

  /** Something lies over the game: its keys are that thing's. */
  const overGame = (): boolean => !!menu?.open || !!report?.open || !!mapView?.open || tune.covering || !!view.hud.pack.open;
  /** Asks how hard a pack looks and how hard it was, in the foes room played alone on this page. */
  const judge = headless ? null : new JudgePanel({
    world, off: () => onlinePlay() || [...world.seats.active].filter(Boolean).length > 1, covered: overGame,
    release: () => { keyboard.release(); pads.resync(); },
    note: (told) => log?.note('judged', { ...told }),
  });

  /** The cards of the fights to rate (challenge-panel.ts), loaded in their room. Until they are there the world waits for them, unless they can't be had. */
  let fights: import('./challenge-panel').ChallengePanel | null = null, fightsAsked = false, fightsLost = false;
  const fightsHold = (): boolean => (world.mode.id === 'challenge' && !fightsLost && (!fights || fights.holds)) || (world.mode.id === 'lobby' && !!fights?.holds);
  const fightsFrame = (): void => {
    if (net?.waiting) return;
    if (fights) { fights.frame(); return; }
    if (headless || fightsAsked || (world.mode.id !== 'challenge' && world.mode.id !== 'lobby')) return;
    fightsAsked = true;
    void import('./challenge-panel').then((m) => {
      fights = new m.ChallengePanel({
        world, covered: overGame,
        who: () => { const on = net?.state === 'playing'; return { seat: on ? net!.seat : 0, players: Math.max(on ? 2 : 1, [...world.seats.active].filter(Boolean).length), leads: !on || net!.isHost }; },
        release: () => { keyboard.release(); pads.resync(); },
        play: (id) => switchScenario(scenario, id), turn: turnDoor, master: () => gm, rated: (r, f) => { gm?.rated(r, f); if (net && isMade(f)) { const { made: _made, setup: _setup, report: _report, seat: _seat, players: _players, ...said } = r; net.sayRated(said); } }, weapons: () => arms.show(), toLobby: () => switchScenario(scenarioById('lobby')!), rules: (t) => { if (net?.state !== 'playing') return false; net.pickRules(t); return true; }, tuned: () => tune.refresh(), about: aboutNow, log: () => log!.file(true), picture: () => shotCanvas().toDataURL('image/jpeg', 0.75),
      });
    }).catch((err: unknown) => { fightsLost = true; log?.error(err); });
  };

  /** The buttons of the room to try the light in (light-panel.ts), loaded there. */
  let lightPanel: import('./light-panel').LightPanel | null = null, lightAsked = false;
  const lightFrame = (): void => {
    if (lightPanel) { lightPanel.frame(); return; }
    if (headless || lightAsked || !(inLightRoom(world) || (optOn('lightpanel') && challengeNow(world)?.fight.look))) return;
    lightAsked = true;
    void import('./light-panel').then((m) => { lightPanel = new m.LightPanel({ world, off: () => onlinePlay() || overGame(), edited: () => tools.touched() }); }).catch((err: unknown) => log?.error(err));
  };

  /** A replay runs ahead for this long in each frame (ms), drawn as it goes and without its sounds. */
  const AHEAD_MS = 14;
  const unheard = (): boolean => false;
  let heardBefore: typeof unheard | null | undefined;
  const hush = (on: boolean): void => {
    const s = view.sound;
    if (!s || on === (heardBefore !== undefined)) return;
    if (on) { heardBefore = s.hear as typeof unheard | null; s.hear = unheard; } else { s.hear = heardBefore!; heardBefore = undefined; }
  };
  const runAhead = (now: number): void => { do runStep(); while (fights!.ahead && performance.now() - now < AHEAD_MS); acc = 0; };

  const settings: Setting[] = [...volumeSettings(audio, setOpt), ...displaySettings(view, display, (on) => { fps.shown = on; })];
  /** What a report says of where and on what it was played. */
  const aboutNow = (): About => ({
    where: { name: scenario.name, id: scenario.id }, at: standingAt(), checkpoint: (inLobby(world) ? undefined : world.made?.id) ?? world.mode.reached?.(world), rows: [...stats.info().rows, ...(heat?.open ? heat.map!.rows() : [])],
    machine: [...aboutLoad().slice(1), `Window: ${innerWidth} x ${innerHeight} at ${devicePixelRatio}, drawn at ${view.canvas.width} x ${view.canvas.height}`],
    load: stats.info().load?.(),
  });
  const report: ReportSlot | null = headless ? null : new ReportSlot({
    about: aboutNow,
    log: () => log!.file(world.mode.id === 'challenge'), // a report from the fights to rate holds the one fight
    shot: () => (heat?.open ? heat.map!.picture() : shotCanvas()),
    onToggle: () => { keyboard.release(); pads.resync(); },
  });
  // F8: what on the screen is slow to draw (heat-map.ts); after the report box, whose keys come first
  let heatIn: World['def'] | null = null;
  const heat: HeatSlot | null = headless ? null : new HeatSlot({
    view: () => { if (view.drawCount.counting) view.drawCount.stop(); heatIn = world.def; return view; }, goesOn: () => onlinePlay(),   // (F7's count hooks the renderer before the map's own does)
    refuses: () => (view.busy || after ? 'The heat map needs the land on the screen first' : report?.open || menu?.open ? 'Close this first, then press F8' : profile?.measuring ? 'F7 is measuring: press F8 when it is done' : null),
    onToggle: () => { keyboard.release(); pads.resync(); }, note: (text) => flashNote(text),
  });
  /** The 3D view, no panels, at most 1280 px wide: rendered and read in one task, so the drawing buffer is still there. */
  const shotCanvas = (): HTMLCanvasElement => {
    view.render();
    const src = view.canvas, k = Math.min(1, 1280 / src.width), c = document.createElement('canvas');
    c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    c.getContext('2d')?.drawImage(src, 0, 0, c.width, c.height);
    return c;
  };
  /** The middle of the local party's wizards (sim u). */
  const partyMid = (): [number, number] => {
    let x = 0, y = 0, n = 0;
    for (let s = 0; s < MAX_SEATS; s++) if (world.seats.active[s] && world.bodies.kind[s] === KIND.wizard) { x += world.bodies.x[s]; y += world.bodies.y[s]; n++; }
    return n ? [x / n, y / n] : [0, 0];
  };
  /** Where a report's sender stands: online their own wizard, or else the middle of the party on this machine. */
  const standingAt = (): [number, number] | undefined => {
    const wizard = (s: number) => world.seats.active[s] && world.bodies.kind[s] === KIND.wizard;
    if (net?.state === 'playing') return wizard(net.seat) ? [world.bodies.x[net.seat], world.bodies.y[net.seat]] : undefined;
    for (let s = 0; s < MAX_SEATS; s++) if (wizard(s)) return partyMid();
    return undefined;
  };
  const onlinePlay = (): boolean => net?.state === 'playing' || !!net?.waiting;
  // M: the map (map-panel.ts); caught before the game and the menu, so Esc closes it first
  const mapView = headless ? null : new MapPanel({
    world: () => world,
    scene: () => (view.kit.name === world.def.id && view.kit.data) || null,
    wizards: () => {
      const b = world.bodies, me = net?.state === 'playing' ? net.seat : 0, out: MapWizard[] = [];
      for (let s = 0; s < MAX_SEATS; s++) if (world.seats.active[s] && b.kind[s] === KIND.wizard) out.push({ seat: s, x: b.x[s], y: b.y[s], face: b.face[s], down: !!b.downed[s] || b.hp[s] <= 0, you: s === me, here: view.isLocal(s) });
      return out;
    },
    canGo: () => !onlinePlay(),
    go: (x, y) => {
      switchScenario(scenario, hereCheckpoint(x, y), world.trip ? { v: 1, pools: {}, road: roadHere(world) } : partyOf(world));
      // the sim stands the party on the nearest open floor within a few u, else at the start
      if (!onlinePlay() && Math.hypot(world.bodies.x[0] - x, world.bodies.y[0] - y) > 8) flashNote('No open floor there: back at the start');
    },
  }, (el) => keyboard.walkOver(el));
  if (mapView) addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM' || (e.code === 'Escape' && mapView.open)) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (mapView.open) mapView.hide(); else if (!menu?.open) mapView.show(); // (what you hold stays held: you walk on)
    }
  }, true);
  // I: the party's pack; X beside a merchant: his wares (pack-panel.ts). Before the menu, so Esc shuts them first
  const packs = view.hud.pack;
  packs.onBuy = (k) => keyboard.clickHud(MERCHANT_CLICK, k);
  // the camp's choices (camp-panel.ts); Esc puts away what you were about to put down there, and gets you up from its fire
  view.hud.camp.onPick = (say, word) => keyboard.clickHud(CAMP_PRESS, say - 1, word);
  // the weapons you chose: said to every world that carries them, and changed on a panel of their own (I, the HUD's block, the fights' card)
  const arms = new GearPanel();
  const armsFrame = (): void => {
    if (net?.waiting || ally || fights?.watching) return;
    const seat = net?.state === 'playing' ? net.seat : 0;
    gearChoice.sync(world, seat, (kind, n, word) => keyboard.clickHud(kind, n, word)); arms.update(world, seat);
  };
  view.hud.paint.onGear = () => arms.show();
  const items = new ItemsStore((kept) => { keyboard.clickHud(CAMP_PRESS, CAMP_SAY.wear - 1, CARRY_WORD | ((kept.once ?? 0) << 16)); keyboard.clickHud(CAMP_PRESS, CAMP_SAY.owns - 1, ownsWord(kept)); });
  const campBusy = (): boolean => { const n = world.night, s = net?.state === 'playing' ? net.seat : 0; return !!n && (n.hold[s] > 0 || (n.sit[s] > 0 && nightPhase(world) === NIGHT_PHASE.lit)); };
  if (!headless) addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
    if (typing || e.repeat || e.ctrlKey || e.metaKey || e.altKey || menu?.open || report?.open || mapView?.open) return;
    if (e.code === 'KeyI' && (arms.open || carriesGear(world) || (rulesOn()?.set['front.gear'] ?? 0) >= 3)) { if (!arms.shut()) arms.show(); }
    else if (e.code === 'KeyI') packs.toggle();
    else if (e.code === 'Tab' && carriesGear(world) && !fights?.holds) { e.preventDefault(); keyboard.clickHud(...SAY_SWAP); }
    else if (e.code === 'KeyX' && inLobby(world)) { if (carriesGear(world) && (arms.shut() || (byRack(world, net?.state === 'playing' ? net.seat : 0) && (arms.show(), true)))) return; if (!fights?.shutBook() && byBook(world, net?.state === 'playing' ? net.seat : 0)) fights?.openBook(); }
    else if (e.code === 'KeyX') packs.talk();
    else if (e.code === 'Escape' && (arms.shut() || packs.shut() || fights?.shutBook())) { e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.code === 'Escape' && campBusy()) { e.preventDefault(); e.stopImmediatePropagation(); keyboard.clickHud(CAMP_PRESS, CAMP_SAY.key - 1); }
  }, true);
  // the grey walk's route on the ground, in the room `district` only (walk-guide.ts; F10 next walk, Shift+F10 hide)
  let guide: import('./walk-guide').WalkGuide | null = null, guideLoading = false;
  const guideFrame = () => {
    if (guide) { guide.frame(); return; }
    if (headless || guideLoading || world.def.id !== 'district') return;
    guideLoading = true;
    void import('./walk-guide').then((m) => {
      guide = new m.WalkGuide({ room: () => world.def.id, party: partyMid, toScreen: (x, y) => view.camera.worldToScreen(x, y) });
    });
  };
  menu = new EscMenu({
    queued: () => world.seats.queueLen[net?.state === 'playing' ? net.seat : 0],
    hasRune: (el) => view.hud.paint.has(el),
    net,
    scenario: () => scenario,
    losing: () => onJourney() && !journey.safe(world),
    switchScenario: (s, checkpoint, party) => { going = undefined; switchScenario(s, checkpoint, party); },
    resume,
    saveFile: { save: () => void saveFile(), load: () => void loadFile().then((got) => { if (!got) return; items.again(); if (journey.cameIn()) flashNote('The file is further on in this journey. Continue goes on with that one.', 8000); }), said: fileSaid },
    settings,
    onToggle: (open) => { keyboard.release(); pads.resync(); audio?.director.ui(open ? 'open' : 'close'); },
    uiSound: (k) => audio?.director.ui(k),
    report: report ? () => { menu!.hide(); report.show(); } : undefined,
  });
  view.hud.paint.field = view.hud.rest.field = view.hud.wait.field = view.canvas;
  keyboard.hud = view.hud.paint.chipPress;
  keyboard.number = (n) => view.hud.paint.number(n);
  view.hud.paint.wards.onDrop = (kind, n) => keyboard.clickHud(kind, n);
  view.hud.paint.bindings.onDrop = (p) => keyboard.clickHud(BIND_CLICK, p);
  view.hud.paint.onRebind = () => menu!.rebindRunes();
  view.hud.paint.blocked = view.hud.rest.blocked = view.hud.wait.blocked = () => !!menu?.open || !!report?.open || tune.covering;
  tune.above = () => !!menu?.open || !!report?.open || !!mapView?.open;
  const menuAsk = opt('menu');
  const menuSection = MENU_SECTIONS.find((x) => x.toLowerCase() === (menuAsk ?? '').toLowerCase());
  if (menuAsk) menu.show(menuSection ?? 'Resume');
  if (help) help.padsBlocked = () => !!menu?.open;

  /** The effects take note of a step. A mistake in one must not end the frame loop, nor leave a match between two steps. */
  function shownStep(w: World, again = false): void { try { if (again) view.replayStep(w); else view.afterStep(w); } catch (err) { failed('effects', err); } }
  const swordHint = optOn('sword') ? document.body.appendChild(document.createElement('div')) : null;
  if (swordHint) swordHint.style.cssText = 'position:fixed;top:8%;left:50%;transform:translateX(-50%);color:#ffe0a6;background:#20150de0;border-radius:6px;padding:6px 12px;font:14px system-ui;pointer-events:none;display:none';
  const runStep = () => {
    prof.begin('input');
    const inputs = inputsFor().map(plainInput); // what a replay of the log will run
    recorder.record(inputs);
    grantRunes();
    trySword();
    prof.end();
    if (benchRec) { prof.begin('recording'); benchRec.beforeStep(world, inputs); prof.end(); }
    view.beforeStep(world);
    log?.beforeStep(inputs, tools.edited);
    prof.begin('step'); step(world, inputs); prof.end();
    if (swordHint) {
      const q = queueOf(world, 0), hold = world.seats.handT[0];
      const hint = !trialArm(world, 0) ? 'Flame sword trial · D + F then Shift + RMB'
        : hold && world.seats.castLen[0] ? (hold > TAP ? 'Release · Crescent' : 'Release · Empowered Strike')
        : !q.length ? 'RMB · Strike / Heavy    ·    F to empower    ·    Alt or Z to backpedal'
        : armMatches(world.seats.weapon[0], q) ? 'RMB · Empowered Strike / Crescent' : 'RMB · Force';
      if (swordHint.textContent !== hint) swordHint.textContent = hint;
      if (swordHint.style.display) swordHint.style.display = '';
    }
    log?.afterStep(tools.edited);
    run?.after(world, false);
    log?.shown();
    judge?.step();
    fights?.step(inputs[0]);
    gm?.step();
    if (benchRec) { prof.begin('recording'); benchRec.afterStep(world); prof.end(); }
    prof.begin('view'); shownStep(world); prof.end();
    prof.begin('panels');
    help?.afterStep(world);
    stats.afterStep();
    tune.afterStep();
    tools.afterStep();
    if (!headless) saves.update(world.mode.reached?.(world), partyOf(world));
    prof.end();
    checkLeave();
    prof.count('sim steps', 1, true);
    spikes?.step();
    workAdd('sim steps', 1);
  };

  /** The work counters of the frame just drawn (the F7 Census tab's work section). */
  let lastWork: Record<string, number> = {};
  /** frame-cost.mjs holds counting on (wizardSim.measureWork) whatever F7 says. */
  let workHeld = false;
  let acc = 0;
  let last = performance.now();
  /** How long a page that fell behind takes to catch up with the others (s). */
  const CATCH_UP_S = 0.15;
  const netSteps = (now: number) => {
    net!.pump(now, false);
    const s = net!.session;
    if (!s || net!.waiting) { acc = 0; net!.flush(now); return; }
    const tick = () => {
      while (s.nextScheduled <= tickOf(world) + s.delay) s.pushLocal(net!.withPlace(tools.withCheat(keyboard.sample(world, net!.seat), net!.seat)));
      return s.advance(1) > 0;
    };
    const dt = (now - last) / 1000;
    acc = Math.min(acc + dt, 8 * DT);
    while (acc >= DT) {
      if (!tick()) { acc = DT; break; } // waiting for someone: the world stands still, so nothing is drawn past its last step
      acc -= DT;
    }
    // Behind the others (we froze, or just rejoined): the rest is caught up over about CATCH_UP_S, not in one frame, which would throw our own wizard forward.
    for (let k = Math.min(6, Math.ceil((s.lag - 2) * Math.min(1, dt / CATCH_UP_S))); k > 0; k--) if (!tick()) break;
    net!.flush(now); // what this frame just sampled goes out now, not a frame later
  };
  // frame times, ms, for the shot script's perf note (window.__perf)
  const perf = { frame: [] as number[], render: [] as number[] };
  let frames = 0;
  // ?perf=1: 240 frames, so the perf note's times are past the first frames' shader compiles
  const SHOT_FRAMES = optOn('perf') ? 240 : 10;
  let lastFrame = performance.now();
  /** A bench steps and draws the world itself (__bench.run): the game's own loop stands by. */
  let benching = false;
  /** Which asked-for frame is the live one: the pump below can draw one in a hidden tab, and the frame asked for before it must not run too. */
  let asked = 0;
  const nextFrame = () => { const n = ++asked; schedule(() => { if (n === asked) frame(); }); };
  /** Something in a frame went wrong: it is said on screen and in the match log, and the game goes on. */
  const failed = (what: string, err: unknown): void => {
    log?.error(err);
    hud.style.display = '';
    hud.textContent = `${what} error at tick ${world.clock[0]}: ${(err as Error).stack ?? err}`;
  };
  /** The page's loop. Nothing that goes wrong in a frame may end it: that is a picture frozen for good, with no word of why. */
  const frame = () => { try { oneFrame(); } catch (err) { failed('frame', err); nextFrame(); } };
  let wasBusy = false;
  const oneFrame = () => {
    const now = performance.now();
    lastFrame = now;
    if (benching) { spikes?.skip(); last = now; nextFrame(); return; }
    prof.frameStart(now, world.clock[0]);
    if (view.busy || heat?.open) spikes?.skip(); else spikes?.start(now, world.clock[0]);
    prof.begin('menu'); if (!after) menu!.frame(now); prof.end();
    const busy = view.busy;
    const travel = !!walkedFrom && walkedFrom !== world.def.id;
    loading?.frame(now, busy, () => (travel ? 'The road goes on' : scenario.name), travel);
    afterFrame(now, busy);
    if (travel && wasBusy && !busy && !after) walkedFrom = undefined;
    wasBusy = busy;
    prof.begin('sim');
    try {
    hush(!!fights?.ahead);
    if (headless) { /* a shot: everyone stands still */ }
    else if (net?.state === 'playing') netSteps(now);
    else if (net?.waiting) { /* in from the lobby: the match hasn't begun */ }
    else if (busy) { /* the room is still loading: offline, the world waits for it (online it can't) */ }
    else if (afterHolds()) { /* they look back at the last land */ }
    else if (report?.open || (heat?.open && !onlinePlay()) || failureUp() && !onlinePlay() || menu!.pausing || (tune.covering && !onlinePlay()) || judge?.holds || fightsHold()) { /* the world stands still */ }
    else if (tools.paused) for (let n = tools.takeSteps(); n > 0; n--) runStep();
    else if (fights?.ahead) runAhead(performance.now());
    else {
      acc = Math.min(acc + ((now - last) / 1000) * tools.timeScale, 8 * DT);
      while (acc >= DT) { acc -= DT; runStep(); if (judge?.holds || fightsHold()) acc = 0; }
    }
    } catch (err) { failed('game', err); }
    prof.end();
    last = now;
    if (net) { settled = busy ? 0 : settled + 1; if (settled > 3 && !afterHolds()) net.ready(); }
    log?.frame(now, net?.state === 'playing' ? net.sample() : null);
    prof.begin('panels');
    waitPanel?.frame();
    judge?.frame();
    fightsFrame();
    lightFrame();
    if (!headless) armsFrame();
    if (!headless && !ally) journey.frame(world, net?.state === 'playing' ? net.seat : net?.waiting ? -1 : 0, net?.state === 'playing' && net.company, now);
    if (!headless) items.frame(world, net?.state === 'playing' ? net.seat : net?.waiting ? -1 : 0, net?.state === 'playing', now);
    stats.frame(now);
    tune.frame(now);
    inspect.frame();
    prof.end();
    try {
      if (heat?.open && (heatIn !== world.def || view.busy || menu!.open)) heat.map!.hide();   // (the match went on to another land, which only a draw loads; a gamepad opened the menu)
      prof.begin('draw'); view.waitAt = net?.returnsTo ?? null; if (heat?.open) heat.map!.frame(); else view.draw(world, acc / DT, now); prof.end();
      mapView?.frame(now);
      guideFrame();
      prof.begin('help'); if (!after) help?.frame(now); prof.end();
      if (prof.on) {
        const k = world.bodies.kind;
        let bodies = 0, enemies = 0;
        for (let i = 0; i < k.length; i++) if (k[i]) { bodies++; if (k[i] === KIND.enemy) enemies++; }
        prof.count('bodies', bodies); prof.count('enemies', enemies); prof.count('events', world.events.length);
        const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        if (mem) prof.count('heap MB', mem.usedJSHeapSize / 1048576);
      }
      prof.frameEnd();
      if (spikes && prof.lastFrame) spikes.end(prof.lastFrame, prof.scopes);
      lastWork = workTake();
      if (!workHeld) workCount(prof.on);
      if (!heat?.open) profile?.frame(now);
      perf.frame.push(performance.now() - now); perf.render.push(view.renderMs);
      fps.frame(now, performance.now() - now);
      if (perf.frame.length > 600) { perf.frame.shift(); perf.render.shift(); }
      // a shot draws a few frames (the fading settles), then stops, so a slow software renderer leaves the page free to be read
      if (headless && ++frames >= SHOT_FRAMES) { (window as unknown as { __ready: boolean }).__ready = true; return; }
    } catch (err) {
      failed('draw', err);
    }
    nextFrame();
  };
  const chunks = (str: string): [string, string][] => str.split(/\s{2,}/).filter(Boolean).map((x) => {
    const k = x.indexOf(' ');
    return k < 0 ? [x, ''] : [x.slice(0, k), x.slice(k + 1)];
  });
  stats.info = () => ({
    rows: [
      ['tick', String(world.clock[0])], ['hash', hex(hashWorld(world))], ['renderer', 'three.js (3D)'],
      ['room', scenario.name], ...chunks(view.debug()), ...chunks(net?.flags() ?? ''),
      ...missingClipRows(audio?.engine ?? null), ...lastLoadRows(),
    ],
    flags: tune.flags() + tools.flags(),
    load: () => loadReport(aboutLoad()),
    spikes: spikes ?? undefined, spikeText: () => spikes?.text(aboutLoad()) ?? '',
  });
  // headless shots run on timers (no animation frames in a hidden headless page)
  const schedule = headless || optOn('timerloop') ? (f: () => void) => setTimeout(f, 1000 / 60) : (f: () => void) => requestAnimationFrame(f);
  if (loading) { loadTiming.enter('shaders', 'handing them to the graphics driver'); await painted(); }
  if (net && party.room) net.enterFrom(party.room); // may start the match at once: everything it touches is up by now
  nextFrame();
  const pump = () => {
    const now = performance.now();
    // a friend who looks at another tab meanwhile still gets loaded: a hidden tab has no frames, and everyone waits for this one
    if (document.hidden && net?.waiting && now - lastFrame > 200) { asked++; frame(); return; }
    if (now - lastFrame < 120 || net?.state !== 'playing') return;
    netSteps(now);
    last = now;
  };
  try {
    const src = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16);'], { type: 'text/javascript' }));
    new Worker(src).onmessage = pump;
  } catch { window.setInterval(pump, 16); }

  const canAdvance = () => {
    const next = shotStep, w = window as unknown as { __advance?: (n: number, still?: boolean) => void };
    if (next) w.__advance = (n, still = false) => { for (let i = 0; i < n; i++) next(); if (!still) view.draw(world, 0, performance.now()); }; else delete w.__advance;
  };
  canAdvance();
  if (shot) {
    /**
     * Stages another shot of the same room in the loaded page, for scripts/render-server.mjs: `query` is a shot page's own
     * (shot=, at=, shotTicks= and so on). False when it needs a load: another room, or another option read at boot.
     * why: code/2026-12-29-stills-from-one-page
     */
    (window as unknown as { __stage: (query: string) => boolean }).__stage = (query) => {
      const name = optIn(query, 'shot') ?? '', next = shots!.shotNamed(name);
      if (!next) throw new Error(`no shot called "${name}" (shots.ts)`);
      if (scenarioById(next.room ?? 'court')!.room !== room || Math.max(2, next.wiz.length) !== players || !stageOpts(query)) return false;
      const seat = opt('local');
      view.isLocal = seat ? (s) => s === Number(seat) : anySeat;
      replaceWorld(world, createWorld(7, players, { room, checkpoint: opt('at') ?? undefined }));
      runesMode = null; grantRunes(); trySword();
      view.startOver(world);
      shotStep = shots!.stageShot(world, view, next);
      canAdvance();
      return true;
    };
  }
  (window as unknown as { __perf: unknown }).__perf = {
    get frame() { return perf.frame; }, get render() { return perf.render; },
    info: () => ({ ...view.info, programs: view.renderer.info.programs?.length ?? 0, geometries: view.renderer.info.memory.geometries, textures: view.renderer.info.memory.textures }),
    loadMs: view.kit.loadMs, loadBytes: view.kit.loadBytes, occluders: view.kit.occluders.length, faded: () => view.fader.count,
  };
  // benches play on the game's own page too, after its real loading screen (scripts/new-programs.mjs --bench)
  const benchHost = {
    world, view,
    load: async (f: BenchFile) => {
      benchRunes = !!f.runes; benchSword = !!f.sword; runesMode = null;
      await loadRoom(f.room as Room);
      replaceWorld(world, createWorld(7, f.players, { room: f.room as Room, checkpoint: f.checkpoint }));
      grantRunes(); trySword();
      const scene = sceneOf(f.room) ?? 'court';
      if (view.kit.name !== scene) await view.load(scene);
      view.spells.reset();
      view.camera.viewH = f.cam ?? optNum('cam', VIEW_H);
      view.camera.reset(); view.walkLook.reset();
    },
  };
  (window as unknown as { __bench: unknown }).__bench = {
    run: async (f: BenchFile, o?: BenchOptions) => {
      if (net?.state === 'playing') throw new Error('a bench replaces the world: not in a match');
      const m = await import('./bench');
      benching = true;
      try { return await m.runBench(benchHost, f, o); } finally { benching = false; }
    },
    gpu: () => {
      const gl = view.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
      return { renderer: ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown', timerQueries: prof.gpuTimer, size: [view.canvas.width, view.canvas.height] };
    },
  };
  (window as unknown as { wizardSim: unknown }).wizardSim = {
    world, loads: loadTiming.loads, log, spikes, get heat() { return heat?.map ?? null; }, get recorder() { return recorder; }, tune, tools, stats, view, menu, audio, get net() { return net; }, perf, switchScenario, startWave: (n: number) => devStartWave(world, n, 1),
    cheat: (c: Cheat) => applyCheat(world, c), // offline only: online a cheat goes through the Tools panel
    // scripts/frame-cost.mjs --cost measures as the F7 panel's Measure cost does
    costMeasure: { meanPm, onInRun, RUNS, RUN_FRAMES, SKIP },
    // scripts/frame-cost.mjs reports each painted texture's download and video memory (world/tex-ktx2.ts)
    textures: texStats,
    // scripts/frame-cost.mjs counts the work of n sim steps with nobody pressing anything (the world is put back after)
    workTake,
    measureWork: (yes: boolean) => { workHeld = yes; workCount(yes); },
    // measurement only (scripts/frame-cost.mjs, in a shot page): n steps, then the world put back. What else a step
    // touches (the recording, saves, panels, the view's own state) is not put back, so it refuses outside a shot page and in a match.
    step: (n: number) => {
      if (!headless || net?.state === 'playing') throw new Error('wizardSim.step is for frame-cost in a shot page only');
      const s = snapshot(world); for (let i = 0; i < n; i++) runStep(); restore(world, s);
    },
  };
}

/** The Stats panel's rows for the last load's stages (load-timing.ts). */
function lastLoadRows(): [string, string][] {
  const load = loadTiming.loads.at(-1);
  return load ? loadRows(load).map(([k, v]) => [`load ${k}`, v]) : [];
}

/** The Stats panel's row naming the sound clips that were asked for and missing; no row while there are none. */
function missingClipRows(engine: AudioEngine | null): [string, string][] {
  return engine?.stats.missing ? [['sound', missingText(engine.stats.missing, engine.missingIds)]] : [];
}

/** A short note at the top of the screen for a moment (a dev hotkey's new state). */
let noteEl: HTMLDivElement | null = null, noteTimer = 0;
function flashNote(text: string, ms = 1500): void {
  if (!noteEl) {
    noteEl = document.createElement('div');
    Object.assign(noteEl.style, { position: 'fixed', top: '12px', left: '50%', transform: 'translateX(-50%)', padding: '6px 12px', background: 'rgba(20,16,12,0.8)', color: '#f4e6cc', font: '14px system-ui, sans-serif', borderRadius: '6px', pointerEvents: 'none', zIndex: '50' });
    document.body.append(noteEl);
  }
  noteEl.textContent = text; noteEl.style.display = '';
  clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => { if (noteEl) noteEl.style.display = 'none'; }, ms);
}

/**
 * ?selftest=1, for scripts/browser-check.mjs: runs the golden replay (sim test/golden.json) in this build with no 3D
 * view, no assets and no loop, and publishes its hash on <html data-hash> (and the trail on data-trail).
 * why: code/2026-11-30-golden-selftest-on-3d-page
 */
function selftest(): void {
  const ticks = optNum('ticks', 1800);
  const r = runReplay(scriptedReplay(ticks));
  document.documentElement.dataset.hash = hex(r.hash);
  document.documentElement.dataset.trail = r.trail.map(hex).join(',');
  hud.style.display = '';
  hud.textContent = `selftest ${ticks} ticks: ${hex(r.hash)}`;
}

if (optOn('selftest')) selftest();
else boot().then(loaded, (err: Error) => {
  // a script's page (a shot, the bench) keeps the plain line
  if (opt('shot') || optOn('bench')) {
    hud.style.display = '';
    hud.textContent = `boot error: ${err.stack ?? err}`;
    (window as unknown as { __error: string }).__error = String(err);
  } else loadFailed(err);
});
