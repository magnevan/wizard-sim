/**
 * The page of a recording (recording.html): a fight's inputs played again with the game's own rules, to watch, pause, slow down and
 * move through. It is built apart from the game with only the recordings beside it (scripts/make-recording.mjs), so it goes on
 * showing what happened whatever the rules become. Reads recordings/index.json, what make-recording.mjs noted.
 * why: code/2026-12-30-recordings-are-replays
 */
import { elementName, useLands, type RoomDef } from '@wizard-sim/sim';
import { rules } from '@wizard-sim/rules';
import { BUILD_COMMIT, SIM_BUILD } from '../build-id';
import { fetchLand } from '../lands';
import type { LegFile } from '../match-log';
import { TEAMS } from '../art/px';
import type { LandStage } from './land-stage';
import { unpack } from './pack';
import { linkTo, picked, type Pick } from './picked';
import { Sound, listener } from './sound';
import { Stage, type Watched } from './stage';
import { Tape } from './tape';

/** `used`: the materials the recordings draw with (Stage.usedNow), compiled before one is shown; without it each compiles as it first shows. `sounds`: the clips they play. */
interface Index { list: Listed[]; used?: string[]; sounds?: string[] }
/** `moments`: the ticks where something is first drawn that only makes its shaders then, so they are drawn once before it is shown. */
export interface Listed { file: string; title: string; moments?: number[] }
/** `began`: the tick the fight starts; what comes before is the wizard getting ready. */
interface Recording { v: 1; legs: LegFile[]; began?: number }

/** Ticks shown before the fight begins, and gone back to before a spell that is jumped to. */
const LEAD = 90, BEFORE = 24;
/** Ticks between two poses on the way to a moment. */
const PASS = 6;
const SPEEDS = [1, 0.5, 0.25, 2];
const PLAY = '<svg viewBox="0 0 18 18"><path d="M4 1v16l13-8z"/></svg>', PAUSE = '<svg viewBox="0 0 18 18"><path d="M3 2h4v14H3zM11 2h4v14h-4z"/></svg>';

const HEARD = '<svg viewBox="0 0 18 18"><path d="M1 6h4l5-4v14l-5-4H1z"/><path d="M12 5.5a5 5 0 010 7M14 3a8 8 0 010 12" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>', MUTE = '<svg viewBox="0 0 18 18"><path d="M1 6h4l5-4v14l-5-4H1z"/><path d="M12 6l5 6M17 6l-5 6" stroke="currentColor" stroke-width="1.6"/></svg>';

useLands((id) => fetchLand(id).then((l) => l.room as RoomDef));

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const view = $('view'), wait = $('wait'), told = $('told'), bar = $('bar'), pick = $<HTMLSelectElement>('pick'), play = $('play'), speedKey = $('speed'), landKey = $('land'), time = $('time'), about = $('about'), who = $('who');
const line = bar.querySelector('canvas')!;

/** `plain`: the field, and null once the landscape has taken its place. */
let sound: Sound, stage: Watched, plain: Stage | null = null, land: LandStage | null = null, tape: Tape | null = null, from = 0, playing = false, speed = 1, part = 0, last = 0, dirty = true, turn = 0, firstLoad = 0, used: Set<string> | null = null;
/** What the dropdown offers: this page's fights, or those a link picked, of other clips too (picked.ts). */
let shownFrom: Pick[] = [];
const tapes = new Map<string, Promise<{ tape: Tape; from: number }>>();
/** The last recording asked for. */
let before: Promise<unknown> = Promise.resolve();
/** Where the bar was last dragged to: gone to once a frame. */
let wanted: number | null = null;

/** What is being waited for, and how much of the whole is done (0 to 1). */
const say = (text: string, k: number): void => { told.textContent = text; wait.style.setProperty('--k', String(k)); };
/** Until the browser has shown what was said. */
const shown = (): Promise<void> => new Promise((r) => { setTimeout(r, 200); requestAnimationFrame(() => setTimeout(r)); });
const clock = (ticks: number): string => { const s = Math.max(0, ticks) / 60; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };

async function fetched(file: string): Promise<{ tape: Tape; from: number }> {
  const r = await fetch(`recordings/${encodeURIComponent(file)}`);
  if (!r.ok) throw new Error(`the recording didn't come (${r.status})`);
  const rec = await r.json() as Recording, leg = rec.legs[0];
  const made = await Tape.load(leg, (w) => plain?.models.see(w), (k) => say('Playing the fight through', 0.45 + 0.1 * k));
  return { tape: made, from: Math.max(leg.first, (rec.began ?? leg.first) - LEAD) };
}

async function open(one: Listed): Promise<void> {
  const mine = ++turn;
  try { await opened(one, mine); } catch (e) { if (mine === turn) failed(e); }
}
async function opened({ file, moments = [] }: Listed, mine: number): Promise<void> {
  setPlaying(false); tape = null; wait.hidden = false;
  say('Loading the fight', 0.45);
  let coming = tapes.get(file);
  if (!coming) {
    // (one after another: each plays its fight through, and the tuning is everybody's)
    const mineAlone = coming = before.catch(() => {}).then(() => fetched(file));
    before = coming; tapes.set(file, coming);
    coming.catch(() => { if (tapes.get(file) === mineAlone) tapes.delete(file); });
  }
  const got = await coming;
  if (mine !== turn) return;
  say('Loading the characters', 0.55);
  await plain?.models.all();
  if (mine !== turn) return;
  say('Getting the spells ready', 0.6);
  await shown();
  if (mine !== turn) return;
  await land?.load(got.tape.world, shown);   // (another room, if this fight was in one)
  if (mine !== turn) return;
  got.tape.rewindFor(got.from); stage.begin(got.tape.world, got.tape.seat); players(got.tape);
  await plain?.warm(used, (k) => say('Getting the spells ready', 0.6 + 0.3 * k));
  if (mine !== turn) return;
  tape = got.tape; from = got.from;
  if (plain) for (const [i, t] of moments.entries()) {
    say('Getting the spells ready', 0.9 + (0.1 * i) / moments.length);
    await shown();
    if (mine !== turn) return;
    go(t - 12);
    for (const end = Math.min(tape.end, t + 12); tape.tick < end;) { stage.draw(tape.world, 0, 0, tape.next); for (let k = 0; k < 6; k++) advance(); }
  }
  bar.setAttribute('aria-valuemax', String(Math.round((tape.end - from) / 60)));
  go(from); stage.draw(tape.world, 0, 0, tape.next);
  firstLoad ||= performance.now();
  tell(); wait.hidden = true; setPlaying(true);
}

/** The room the fights were in, in place of the field: everything the game loads there. Nothing can be pressed meanwhile (no `tape`). */
async function landscape(): Promise<void> {
  if (!tape || !plain || !wait.hidden) return;
  const t = tape, at = t.tick, sizes = document.documentElement.dataset.land?.split(' ').map(Number).filter(Boolean) ?? [], was = playing;
  const back = (): void => { tape = t; pick.disabled = shownFrom.length < 2; wait.hidden = true; go(at); setPlaying(was); };
  setPlaying(false); tape = null; wait.hidden = false; landKey.hidden = true; pick.disabled = true;
  say('Loading the landscape', 0);
  let Land: typeof import('./land-stage').LandStage;
  try {
    for (const [n, size] of sizes.entries()) await unpack(`land-${n + 1}.json`, size, (mb, k) => say(`Loading the landscape, ${mb}${sizes.length > 1 ? ` (${n + 1} of ${sizes.length})` : ''}`, (0.5 * (n + k)) / sizes.length));
    Land = (await import('./land-stage')).LandStage;
  } catch (e) {
    console.error(e); landKey.textContent = "Didn't load. Try again"; landKey.hidden = false;
    back(); return;
  }
  say('Building the landscape. This can take a minute or two', 0.5);
  await shown();
  plain.dispose(); plain = null;
  try {
    land = new Land(view); stage = land;
    await land.load(t.world, shown);
  } catch (e) { console.error(e); say("The landscape couldn't be built here. Load the page again to watch without it", 0); return; }
  land.begin(t.world, t.seat);
  back();
}

/** A key for each wizard there was, if more than one: it follows them, with their runes and spells. */
function players(t: Tape): void {
  who.hidden = t.players.length < 2;
  who.replaceChildren(...t.players.map((seat) => {
    const b = document.createElement('button');
    b.textContent = `Player ${seat + 1}`; b.style.setProperty('--robe', TEAMS[seat % TEAMS.length].light);
    b.setAttribute('aria-pressed', String(seat === t.seat));
    b.onclick = () => follow(seat);
    return b;
  }));
}
function follow(seat: number): void {
  if (!tape || !wait.hidden || seat === tape.seat) return;
  const at = tape.tick;
  tape.seat = seat; players(tape);
  stage.begin(tape.world, seat); go(at); tell();
}

/** To a moment, the view told of what happened just before it. */
function go(to: number): void {
  if (!tape) return;
  const tick = Math.round(Math.max(from, Math.min(tape.end, to)));
  tape.rewindFor(tick); stage.jumped(tape.world);
  while (tape.tick < tick) { advance(); if (tape.tick % PASS === 0) stage.pass(tape.world); }
  part = 0; dirty = true;
}
function advance(): void { stage.beforeStep(tape!.world); tape!.step(); stage.afterStep(tape!.world); }

function setPlaying(on: boolean): void {
  if (on && tape?.over) go(from);
  playing = on; sound.hush(!on); play.innerHTML = on ? PAUSE : PLAY; play.setAttribute('aria-label', on ? 'Pause' : 'Play'); dirty = true;
}

/** To the wizard's next spell, or (-1) the one before. */
function hop(way: 1 | -1): void {
  if (!tape) return;
  const now = tape.tick, casts = tape.marks.filter((m) => m.kind === 'cast' && m.tick >= from).map((m) => m.tick);
  const to = way > 0 ? casts.find((t) => t - BEFORE > now + 1) : casts.filter((t) => t < now - BEFORE).at(-1);
  if (to !== undefined) go(to - BEFORE); else if (way < 0) go(from);
}

function drawLine(): void {
  const c = line.getContext('2d')!, k = Math.min(devicePixelRatio, 2), w = bar.clientWidth, h = bar.clientHeight;
  if (line.width !== Math.round(w * k) || line.height !== Math.round(h * k)) { line.width = Math.round(w * k); line.height = Math.round(h * k); }
  c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h);
  c.fillStyle = '#3a3946'; c.fillRect(0, 21, w, 4);
  if (!tape) return;
  const x = (t: number): number => ((t - from) / Math.max(1, tape!.end - from)) * w, at = x(tape.tick + part);
  c.fillStyle = '#e8b95a'; c.fillRect(0, 21, at, 4);
  for (const m of tape.marks) {
    if (m.tick < from) continue;
    const mx = x(m.tick);
    // (spells above the line in their element's colour, what the wizard took below it)
    if (m.kind === 'cast') { c.fillStyle = m.el ? rules.ELEMENTS[elementName(m.el)].color : '#ece6d8'; c.beginPath(); c.arc(mx, 12, 3.2, 0, 7); c.fill(); }
    else if (m.kind === 'hurt') { c.fillStyle = '#e8564f'; c.fillRect(mx - 0.75, 28, 1.5, 3 + Math.min(1, m.share * 4) * 9); }
    else if (m.kind === 'down') { c.fillStyle = '#e8564f'; c.fillRect(mx - 2, 26, 4, 16); }
  }
  c.fillStyle = '#fff'; c.beginPath(); c.arc(Math.max(6, Math.min(w - 6, at)), 23, 6, 0, 7); c.fill();
}

function tell(): void {
  if (!tape) return;
  const spells = tape.marks.filter((m) => m.kind === 'cast' && m.tick >= from).length, kills = tape.marks.filter((m) => m.kind === 'kill').length;
  const same = tape.wrong.length ? `differs from the original from ${clock(tape.wrong[0] - from)}` : tape.compared ? 'same as the original fight' : '';
  about.textContent = [`${spells} spells`, `${kills} enemies down`, same, `ready in ${(firstLoad / 1000).toFixed(1)} s`].filter(Boolean).join(' · ');
}

function frame(ms: number): void {
  requestAnimationFrame(frame);
  // (a page that was away, or a slow frame, goes on from where it was)
  const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000)); last = ms;
  if (!tape || !wait.hidden || !(playing || dirty)) return;
  if (wanted !== null) { go(wanted); wanted = null; }
  dirty = false;
  if (playing) {
    part += dt * 60 * speed;
    while (part >= 1 && !tape.over) { advance(); sound.step(tape.world, tape.seat); part--; }
    sound.frame(tape.world, tape.seat, ms / 1000);
    if (tape.over) { part = 0; setPlaying(false); }
  }
  stage.draw(tape.world, part, dt, tape.next);
  drawLine();
  time.textContent = `${clock(tape.tick - from)} / ${clock(tape.end - from)}`;
  bar.setAttribute('aria-valuenow', String(Math.round((tape.tick - from) / 60))); bar.setAttribute('aria-valuetext', time.textContent);
}

/** Two fingers or the wheel bring the view nearer; a tap on it plays and pauses. */
function touches(): void {
  who.addEventListener('pointerdown', (e) => e.stopPropagation());   // (else the view takes the press for its own)
  const down = new Map<number, { x: number; y: number }>(); let moved = false, apart = 0;
  const gap = (): number => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  view.addEventListener('pointerdown', (e) => { if (!down.size) moved = false; down.set(e.pointerId, { x: e.clientX, y: e.clientY }); view.setPointerCapture(e.pointerId); if (down.size === 2) { apart = gap(); moved = true; } });
  view.addEventListener('pointermove', (e) => {
    const p = down.get(e.pointerId); if (!p) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) moved = true;
    if (down.size !== 2) return;
    p.x = e.clientX; p.y = e.clientY;
    const now = gap(); if (apart > 0) stage.zoomBy(now / apart); apart = now; dirty = true;
  });
  const up = (e: PointerEvent): void => { if (down.delete(e.pointerId) && !down.size && !moved && e.type === 'pointerup' && tape) setPlaying(!playing); };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  view.addEventListener('wheel', (e) => { e.preventDefault(); stage.zoomBy(Math.exp(-e.deltaY * 0.0015)); dirty = true; }, { passive: false });

  let was = false, held = false;
  const to = (e: PointerEvent): void => { if (!tape) return; const r = bar.getBoundingClientRect(); wanted = from + ((e.clientX - r.left) / r.width) * (tape.end - from); dirty = true; };
  bar.addEventListener('pointerdown', (e) => { held = true; was = playing; setPlaying(false); bar.setPointerCapture(e.pointerId); to(e); });
  bar.addEventListener('pointermove', (e) => { if (held) to(e); });
  const let_ = (): void => { if (held) { if (wanted !== null) { go(wanted); wanted = null; } held = false; if (was && !tape?.over) setPlaying(true); } };
  bar.addEventListener('pointerup', let_); bar.addEventListener('pointercancel', let_);
}

function keys(): void {
  play.onclick = () => setPlaying(!playing);
  const { land: has, home } = document.documentElement.dataset;
  landKey.hidden = !has;
  if (home) { const back = $<HTMLAnchorElement>('home'); back.href = home; back.hidden = false; }
  landKey.onclick = () => { landscape().catch(failed); };
  $('prev').onclick = () => hop(-1); $('next').onclick = () => hop(1);
  const loud = $('loud');
  loud.onclick = () => { sound.on = !sound.on; sound.hush(!playing); loud.innerHTML = sound.on ? HEARD : MUTE; loud.setAttribute('aria-pressed', String(sound.on)); };
  loud.innerHTML = HEARD;
  speedKey.onclick = () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; speedKey.textContent = `${speed}×`; };
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLSelectElement || !tape) return;
    if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); setPlaying(!playing); }
    else if (e.key === 'ArrowRight') go(tape.tick + 60);
    else if (e.key === 'ArrowLeft') go(tape.tick - 60);
  });
}

const failed = (e: unknown): void => { console.error(e); wait.hidden = false; say(`This recording couldn't be shown: ${e instanceof Error ? e.message : String(e)}`, 0); };

async function boot(): Promise<void> {
  say('Loading the spell pictures', 0.4);
  const [{ list: listed, used: named, sounds }] = await Promise.all([fetch('recordings/index.json').then((r) => r.json() as Promise<Index>), Stage.ready()]);
  shownFrom = await picked(listed);
  used = named ? new Set(named) : null; sound = new Sound(sounds ?? null);
  stage = plain = new Stage(view);
  await plain.load();
  stage.resize(); new ResizeObserver(() => { stage.resize(); dirty = true; }).observe(view);
  const first = Math.max(0, shownFrom.findIndex((p) => p.on));
  for (const p of shownFrom) pick.add(new Option(p.title, p.here?.file ?? p.clip));
  pick.selectedIndex = first; pick.disabled = shownFrom.length < 2;
  pick.onchange = () => { const p = shownFrom[pick.selectedIndex]; if (p.here) void open(p.here); else location.replace(linkTo(p)); };
  touches(); keys();
  Object.assign(window, { recording: { build: { commit: BUILD_COMMIT, sim: SIM_BUILD }, go, setPlaying, landscape, follow, listener: () => listener(tape!.seat), get sound() { return sound; }, get stage() { return stage; }, get tape() { return tape; }, get from() { return from; } } });
  requestAnimationFrame(frame);
  await open(shownFrom[first].here!);
}
boot().catch(failed);
