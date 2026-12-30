/**
 * The lobby (?join=CODE, or ?join=new for a fresh room): who is here, where to, and Start. It comes up before any of the
 * game is loaded, so a friend with the link is in within a second or two; the wizards in the picture follow when they have
 * loaded (lobby-scene.ts). On Start every page loads the game in place
 * (the connections stay up) and the match begins once all of them have (NetPlay.enterFrom, wait-panel.ts).
 * why: code/2026-12-22-lobby-before-the-game
 */
import { loadFailed } from './boot-fail';
import { Ahead } from './lobby-ahead';
import { SIM_BUILD } from './build-id';
import { campaignPlace, journeyWords, journeys } from './journeys';
import { sharesLands } from './land-share';
import { askFriends, fetchLand, insteadOf, ownLand, rollLand } from './lands';
import { ANY_LAND, ANY_WIDE, CHECKPOINT_NAMES, OFFERED, SCENARIOS, isLand, isWide, rolls, scenarioNamed } from './scenario-list';
import { broadcastBus } from './net/bus';
import { Room, party } from './net/lobby';
import { MAX_MEMBERS, NAME_MAX, cleanCode, cleanName } from './net/room-msg';
import { newCode, webrtcBus } from './net/webrtc';
import { Nearby } from './net/nearby';
import { inviteLink, loadName, loadNear, saveName, saveNear } from './invite';
import { SPOTS, VIEW, onPicture } from './lobby-view';
import type { LobbyScene } from './lobby-scene';

const CSS = `
html, body { overflow: auto; }
.lb { position: relative; min-height: 100%; overflow: hidden; box-sizing: border-box; background: #1a0d18; color: #f3e6cc; font: 16px/1.4 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif; }
.lb *, .lb *::before { box-sizing: border-box; }
.lb-court { position: absolute; left: 0; top: 0; right: 0; overflow: hidden; }
.lb-court img, .lb-court canvas { position: absolute; display: block; max-width: none; }
.lb-court canvas { opacity: 0; transition: opacity .5s; } .lb-court canvas.up { opacity: 1; }
.lb-court::after { content: ''; position: absolute; inset: 0; background: linear-gradient(#120a16c4, #0000 190px); }
.lb-tag { position: absolute; z-index: 1; transform: translate(-50%, 0); max-width: 10.5em; padding: 3px 12px 5px; border-radius: 9px; background: #1a0d18e8; border: 2px solid; text-align: center; font-size: 18px; font-weight: 700; line-height: 1.2; box-shadow: 0 2px 6px #0008; }
.lb-tag b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .lb-tag small { display: block; font-size: 13.5px; font-weight: 400; color: #d9c7a6; white-space: nowrap; }
.lb-tag.free { padding: 0; border: 0; background: none; box-shadow: none; font-size: 16px; text-shadow: 0 1px 3px #000, 0 0 8px #000, 0 0 2px #000; white-space: nowrap; max-width: none; }
.lb-ring { position: absolute; z-index: 1; transform: translate(-50%, -50%); border: 3px dashed #fff3c4cc; border-radius: 50%; box-shadow: inset 0 0 16px #ffd86066, 0 0 6px #0006; }
.lb-head { position: relative; z-index: 2; padding: 22px 0 0 40px; text-shadow: 0 1px 3px #000, 0 0 10px #000; width: max-content; max-width: 100%; }
.lb h1 { margin: 0; font-size: 44px; line-height: 1.15; letter-spacing: 1.5px; color: #ffe2a0; } .lb-head p { margin: 2px 0 12px; font-size: 18px; }
.lb h2 { margin: 0 0 8px; font-size: 14px; letter-spacing: 2px; text-transform: uppercase; color: #d8b071; }
.lb-panel { position: relative; z-index: 2; background: #22112af5; border: 3px solid #b5652f; border-radius: 16px; box-shadow: 0 0 0 4px #7c3b1f, 0 12px 40px #000a, inset 0 0 30px #0008; padding: 20px 24px; }
.lb.wide .lb-panel { position: absolute; right: 28px; top: 28px; max-height: calc(100% - 56px); overflow: auto; } .lb:not(.wide) .lb-panel { margin: 0 12px 16px; padding: 16px; }
.lb button, .lb input { font: inherit; color: #ffe2a0; background: #351a3a; border: 2px solid #a8713a; border-radius: 9px; padding: 6px 14px; }
.lb button { cursor: pointer; font-weight: 700; } .lb button:hover:enabled { border-color: #ffd860; } .lb button:disabled { cursor: default; }
.lb :focus-visible { outline: 3px solid #fff3c4; outline-offset: 2px; }
.lb-name input { width: 9.5em; margin: 0 10px 0 8px; font-weight: 400; background: #1a0d18d8; }
.lb-top { display: flex; flex-wrap: wrap; gap: 6px 20px; justify-content: space-between; align-items: center; padding-bottom: 14px; margin-bottom: 14px; border-bottom: 2px solid #6b3a2c; } .lb-top h2 { margin: 0; }
.lb-code { font-size: 44px; font-weight: 700; letter-spacing: .2em; color: #ffd860; line-height: 1.1; }
.lb-note { color: #cdb9a0; font-size: 14.5px; margin: 6px 0 0; } .lb-top .lb-note { flex-basis: 100%; margin: 0; }
.lb-near { flex-basis: 100%; display: flex; gap: 9px; align-items: center; font-size: 14.5px; cursor: pointer; } .lb-near input { flex: none; width: 18px; height: 18px; margin: 0; accent-color: #ffd860; }
.lb-place { position: relative; margin-bottom: 9px; border-radius: 11px; border: 2px solid #5a3550; background: #190c1d; }
.lb-place.on { border-color: #ffd860; background: #33183a; box-shadow: 0 0 16px #ffd86044; }
.lb .lb-place > button { display: flex; gap: 14px; align-items: center; width: 100%; padding: 8px; text-align: left; font-weight: 400; color: #cdb9a0; background: none; border: 0; }
.lb-place:has(> button:enabled:hover) { border-color: #d8a24a; }
.lb-place img { flex: none; width: 27%; max-width: 150px; aspect-ratio: 2 / 1; object-fit: cover; border-radius: 7px; background: #2b1730; }
.lb-place b { display: block; font-size: 19px; line-height: 1.25; color: #ffe9bd; } .lb-place span { display: block; font-size: 15px; line-height: 1.3; }
.lb-at { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 10px 10px; } .lb .lb-at button { font-size: 14px; font-weight: 400; padding: 2px 11px; border-width: 1px; border-radius: 14px; color: #e6d3b4; }
.lb .lb-at button.on { background: #ffd860; border-color: #ffd860; color: #2a1420; font-weight: 700; }
.lb .lb-more { width: 100%; margin-bottom: 9px; background: none; border-color: #5a3550; font-weight: 400; color: #e6d3b4; }
.lb .lb-start { display: block; width: 100%; margin-top: 14px; padding: 11px; font-size: 24px; color: #30160a; background: linear-gradient(#ffd45c, #d98a1c); border: 2px solid #ffefb0; border-radius: 12px; box-shadow: 0 0 0 3px #6d3317, 0 4px 14px #000a; }
.lb.wide .lb-start { position: sticky; bottom: 6px; z-index: 1; box-shadow: 0 0 0 3px #6d3317, 0 -10px 18px 12px #22112a; }
@media (max-height: 760px) { .lb.wide .lb-panel { top: 14px; max-height: calc(100% - 28px); padding: 12px 20px; } .lb.wide .lb-top { padding-bottom: 8px; margin-bottom: 8px; } .lb.wide .lb-code { font-size: 34px; } .lb.wide .lb-place { margin-bottom: 6px; } .lb .lb-place > button { padding: 5px 8px; } .lb.wide .lb-start { padding: 8px; margin-top: 8px; font-size: 21px; } }
.lb-start + .lb-note { text-align: center; }
.lb:not(.wide) .lb-head { padding: 12px 14px 0; } .lb:not(.wide) h1 { font-size: 30px; } .lb:not(.wide) .lb-head p { font-size: 15px; margin-bottom: 8px; }
.lb:not(.wide) .lb-tag { font-size: 14px; padding: 2px 7px 3px; max-width: 24vw; } .lb:not(.wide) .lb-tag small { font-size: 12px; } .lb:not(.wide) .lb-tag.free { font-size: 13px; line-height: 1.15; padding: 2px 6px 3px; max-width: none; width: 6em; white-space: normal; background: #1a0d18c8; }
@media (prefers-reduced-motion: reduce) { .lb-court canvas { transition: none; } }
`;
/** The robes in seat order (art/px.ts TEAMS, which would pull the drawing code in), a little lighter to be read as a line on dark. */
const ROBES = ['#e2505a', '#4f8df0', '#f0bd3e', '#a06bf0'];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls; e.textContent = text;
  return e;
};
const button = (cls: string, text: string, act: () => void): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', act);
  return b;
};

const asked = /[?&]join=([^&]*)/.exec(location.search)?.[1] ?? '';
const code = asked === 'new' ? '' : cleanCode(asked);
const bus = /[?&]net=bc(&|$)/.test(location.search) ? broadcastBus() : webrtcBus();
const room = new Room(bus, loadName(), SIM_BUILD, { scenario: 'opening' });
room.near = loadNear();
/** Rooms on the same network meet over the signalling server, so not between tabs. It stays up into the match, for a friend who comes late. */
const near = bus.kind === 'webrtc' ? new Nearby(false, () => draw()) : null;
const showNear = (): void => near?.show(room.isHost && room.near ? { code: room.code, name: room.nameOf(room.host), count: room.members.length, playing: room.playingIn !== '', build: SIM_BUILD } : null);
askFriends(sharesLands(room, ownLand));
let launched = false;
/** The game's files, fetched while people gather (lobby-ahead.ts). */
const ahead = new Ahead();

/** Load the game under the lobby's connections, in the scenario everyone is going to. */
function launch(scenario: string): void {
  if (launched) return;
  launched = true;
  ahead.stop();
  party.room = room; party.journey = goingOn && room.isHost && room.pick.journey ? goingOn : '';
  try { history.replaceState(null, '', `${location.pathname}${location.search}#${scenario}`); } catch { /* sandboxed */ }
  party3d?.dispose(); page.remove(); css.remove(); removeEventListener('resize', place);
  void import('./loading-screen').then((m) => m.openAtBoot(), () => undefined);
  void import('./main3d').catch(loadFailed);
}

/** The pictures: the court (scripts/lobby-art.mjs), and each card's place. */
const ART = import.meta.glob<string>('../../../content/assets/lobby/*.webp', { eager: true, query: '?url', import: 'default' });
const art = (name: string): string => ART[`../../../content/assets/lobby/${name}.webp`] ?? '';

const css = el('style', '', CSS), page = el('div', 'lb'), body = el('div', 'lb-panel');
document.getElementById('hud')!.style.display = 'none';
document.title = 'Wizard Sim: lobby';
document.head.append(css);
document.getElementById('app')!.style.overflow = 'auto';
document.getElementById('app')!.append(page);

const nameBox = el('input');
nameBox.maxLength = NAME_MAX; nameBox.value = loadName(); nameBox.placeholder = 'Type a name'; nameBox.id = 'lb-name';
nameBox.addEventListener('input', () => { saveName(nameBox.value); room.rename(cleanName(nameBox.value)); });
const nameRow = el('div', 'lb-name'), nameLabel = el('label', '', 'Your name');
nameLabel.append(nameBox);
nameRow.append(nameLabel, button('', 'Leave', () => location.assign(location.pathname)));
const head = el('div', 'lb-head');
head.append(el('h1', '', 'Wizard Sim'), el('p', '', 'Your party is gathering in the courtyard.'), nameRow);

// The court: a picture, the wizards drawn over it, and their names. Everything in it is placed in the picture's px.
const court = el('div', 'lb-court'), court2d = el('img'), canvas = el('canvas'), tags = el('div');
court2d.src = art('court'); court2d.alt = '';
court.append(court2d, canvas, tags);
page.append(court, head, body);

/** Fit the page to the window: beside each other with room for it, else the court on top of the panel. */
function place(): void {
  const W = page.clientWidth, H = document.getElementById('app')!.clientHeight, p = VIEW.party, d = VIEW.drawn;
  const panel = Math.min(640, Math.max(400, W * 0.4)), cover = Math.max(W / VIEW.w, H / VIEW.h);
  // (beside the panel only where the whole party fits there)
  const wide = W >= 940 && W - panel - 28 >= p.w * cover * 0.9, free = wide ? W - panel - 28 : W;
  page.classList.toggle('wide', wide);
  body.style.width = wide ? `${panel}px` : '';
  // px of the page to one of the picture: the court covers its space, and stacked the party fills the width
  const s = wide ? cover : Math.max(W / VIEW.w, Math.min(W / p.w, 1));
  // (stacked, the panel starts in sight; 490 is the hats' tops, and the title goes above them)
  const tall = wide ? H : Math.max(490 * s + 130, Math.min(780 * s + 40, H * 0.58));
  const left = Math.min(0, Math.max(W - VIEW.w * s, free / 2 - (p.x + p.w / 2) * s)), top = tall - VIEW.h * s;
  court.style.height = `${tall}px`;
  body.style.marginTop = wide ? '' : `${Math.max(12, tall - head.offsetHeight + 8)}px`;
  const box = (e: HTMLElement, x: number, y: number, w: number, h: number): void => { Object.assign(e.style, { left: `${left + x * s}px`, top: `${top + y * s}px`, width: `${w * s}px`, height: `${h * s}px` }); };
  box(court2d, 0, 0, VIEW.w, VIEW.h); box(canvas, d.x, d.y, d.w, d.h);
  for (const t of tags.children as unknown as HTMLElement[]) {
    const at = onPicture(SPOTS[Number(t.dataset.spot)]);
    if (t.className === 'lb-ring') { box(t, at.x, at.y, 150, 52); continue; }
    t.style.left = `${left + at.x * s}px`;
    t.style.top = `${Math.min(top + (at.y + 34) * s, tall - t.offsetHeight - 6)}px`;
  }
}
addEventListener('resize', place);

/** The live wizards, once they have loaded; the page is whole without them. */
let party3d: LobbyScene | null = null;
if (!/[?&]norender=1(&|$)/.test(location.search)) {
  void import('./lobby-scene').then((m) => (launched ? null : m.lobbyScene(canvas, matchMedia('(prefers-reduced-motion: reduce)').matches))).then((s) => {
    if (launched) { s?.dispose(); return; }
    party3d = s;
    s?.show(room.status === 'in' ? room.members.length : 0);
    if (s) canvas.classList.add('up');
  }).catch((e) => console.warn('lobby: no wizards', e)).finally(() => { ahead.begin(); });   // (the lobby's own files first)
}

/** The Copy button says so for a moment: a redraw mustn't take that away. */
let copied = 0;
function copyLink(): void {
  void navigator.clipboard?.writeText(inviteLink(room.code)).then(() => { copied = Date.now(); draw(); setTimeout(draw, 1600); }, () => { prompted = true; draw(); });
}
/** The browser wouldn't copy: show the link to copy by hand. */
let prompted = false;

/** Everyone's name under their wizard, and the next free spot. */
function people(): void {
  tags.replaceChildren();
  const here = room.status === 'in' ? room.members : [];
  here.slice(0, MAX_MEMBERS).forEach((m, i) => {
    const tag = el('div', 'lb-tag lb-seat');
    tag.style.borderColor = ROBES[i]; tag.dataset.spot = String(i);
    tag.append(el('b', '', m.name || `Player ${i + 1}`), el('small', '', [m.id === room.host ? 'Host' : 'Ready', m.id === bus.self ? 'you' : ''].filter(Boolean).join(', ')));
    tags.append(tag);
  });
  if (room.status === 'in' && here.length < MAX_MEMBERS) {
    const ring = el('div', 'lb-ring'), free = el('div', 'lb-tag lb-seat free', 'Room for one more');
    ring.dataset.spot = free.dataset.spot = String(here.length);
    tags.append(ring, free);
  }
  party3d?.show(here.length);
}

/** What the host has unfolded: the scenarios without a card, and the checkpoints inside a place. */
let more = false, moreAt = false;
/** The host picked the card of a land nobody has walked: rolls which one. It counts unless they have picked something else meanwhile. */
let rolling = false;
/** Counts such picks: only the last one counts. */
let picks = 0;
/** What the host picked to come to the land they have, so that a story's own row is lit and not the wide land's. A friend sees a wide land. */
let rolled: { of: string; land: string } | undefined;
const roll = (of: string): void => {
  const before = room.pick, n = ++picks;
  rolling = true; draw();
  void rollLand(of).then((s) => { if (n !== picks) return; rolling = false; if (room.isHost && !room.go && room.pick === before) { rolled = { of, land: s.id }; room.setPick({ scenario: s.id }); } draw(); });
};
/** The journey that the host goes on with (Journey.id), while that is what is picked. */
let goingOn = '';
/** The host picks a journey: in another land, if its own can't be had any more. */
function goesOn(id: string, land: string, name: string): void {
  const before = room.pick, n = ++picks;
  rolling = true; draw();
  void fetchLand(land).then(() => land, () => insteadOf(land)).then((l) => { if (n !== picks) return; rolling = false; if (room.isHost && !room.go && room.pick === before) { goingOn = id; room.setPick(isLand(l) ? { scenario: l, journey: name } : { scenario: l }); } draw(); });
}
/** The cards that come first, last first: a wide land and a road nobody has walked, then the game's opening. */
const FIRST = ['opening', ANY_LAND, ANY_WIDE];

function places(): HTMLElement {
  const box = el('div'), mine = room.isHost;
  const boss = room.nameOf(room.host) || 'The host';
  const kept = mine ? journeys() : [], place = mine ? campaignPlace() : undefined, atPlace = !!place && room.pick.scenario === place.scenario && room.pick.at === place.at;
  box.append(el('h2', '', kept.length || place ? 'Continue' : 'Where to?'));
  // a journey of the host's: everybody goes on in it, and keeps a copy
  const goOn = (id: string, land: string, name: string, blurb: string): void => {
    const on = mine ? room.pick.journey !== undefined && goingOn === id : true, c = el('div', `lb-place${on ? ' on' : ''}`), b = button('', '', () => goesOn(id, land, name)), words = el('span');
    b.dataset.scenario = `journey-${id}`; b.disabled = !mine;
    words.append(el('b', '', name), blurb); b.append(words); c.append(b); box.append(c);
  };
  if (!mine && room.pick.journey !== undefined) goOn('', '', room.pick.journey, `${boss} goes on from where they left it, and you come along.`);
  if (kept.length || place) {
    for (const j of kept) { const { name, blurb } = journeyWords(j); goOn(j.id, j.land, name, blurb); }
    if (place) {
      const c = el('div', `lb-place${atPlace ? ' on' : ''}`), b = button('', '', () => room.setPick({ scenario: place.scenario, at: place.at })), words = el('span');
      b.dataset.scenario = 'continue'; words.append(el('b', '', place.name), place.blurb); b.append(words); c.append(b); box.append(c);
    }
    box.append(el('h2', '', 'Or set out anew'));
  }
  const card = (s: (typeof OFFERED)[number]): void => {
    const on = !room.pick.journey && room.pick.scenario === s.id && !atPlace || (!room.pick.journey && isLand(room.pick.scenario) && s.id === (mine && rolled?.land === room.pick.scenario ? rolled.of : isWide(room.pick.scenario) ? ANY_WIDE : ANY_LAND));
    if (!mine && !on) return;
    const c = el('div', `lb-place${on ? ' on' : ''}`), b = button('', '', () => (rolls(s.id) ? roll(s.id) : room.setPick({ scenario: s.id }))), words = el('span');
    b.dataset.scenario = s.id; b.disabled = !mine;
    words.append(el('b', '', s.name), s.card ?? s.blurb);
    if (s.card) { const pic = el('img'); pic.src = art(s.id); pic.alt = ''; b.append(pic); }
    b.append(words); c.append(b);
    const cps = on ? CHECKPOINT_NAMES[s.id] ?? [] : [];
    if (cps.length) {
      const row = el('div', 'lb-at');
      for (const cp of [{ id: undefined, name: 'From the start' }, ...cps]) {
        // a stop's own name first ("The infirmary"); the moments inside it ("The infirmary: every line relit") under More
        if (room.pick.at !== cp.id && (!mine || (!moreAt && cp.name.includes(':')))) continue;
        const cb = button(room.pick.at === cp.id ? 'on' : '', cp.name, () => room.setPick(cp.id ? { scenario: s.id, at: cp.id } : { scenario: s.id }));
        cb.dataset.at = cp.id ?? 'start';
        cb.disabled = !mine;
        row.append(cb);
      }
      if (mine && cps.some((c2) => c2.name.includes(':'))) {
        const all = button('lb-at-more', moreAt ? 'Fewer' : 'More…', () => { moreAt = !moreAt; draw(); });
        all.setAttribute('aria-expanded', String(moreAt));
        row.append(all);
      }
      c.append(row);
    }
    box.append(c);
  };
  const cards = OFFERED.filter((s) => s.card), stories = OFFERED.filter((s) => s.kind === 'story'), rest = OFFERED.filter((s) => !s.card && s.kind !== 'story');
  // a prepared road, picked when no dealt land could be had (lands.ts), isn't offered, but whoever is here must see where they're going
  const picked = scenarioNamed(room.pick.scenario);
  if (picked?.hidden) cards.push(picked);
  cards.sort((a, b) => FIRST.indexOf(b.id) - FIRST.indexOf(a.id)).forEach(card);
  if (mine && stories.length) { box.append(el('h2', '', 'Stories')); stories.forEach(card); }
  if (mine) {
    const open = button('lb-more', more ? 'Fewer places' : 'More places', () => { more = !more; draw(); });
    open.setAttribute('aria-expanded', String(more));
    box.append(open);
  }
  const shown = rest.filter((s) => more || s.id === room.pick.scenario), test = (s: (typeof OFFERED)[number]): boolean => s.kind === 'test';
  shown.filter((s) => !test(s)).forEach(card);
  if (more) box.append(el('h2', '', 'Tests'));
  shown.filter(test).forEach(card);
  if (mine) {
    const n = room.members.length, go = button('lb-start', rolling ? 'Finding a road…' : n > 1 ? `Start with ${n} wizards` : 'Start alone', () => room.start());
    go.disabled = rolling;
    box.append(go);
    box.append(el('p', 'lb-note', 'Everyone loads first, then you all begin together.'));
  } else box.append(el('p', 'lb-note', `${boss} picks where you go, and starts when everyone is here.`));
  return box;
}

const TROUBLE = {
  offline: "Couldn't reach the room. The service that connects players may be down, or your network blocks it.",
  build: 'You and the host have different versions of the game. Reload both pages to get the newest one.',
  full: 'This room already has four wizards.',
} as const;

/** Which button this is, whatever it says now and wherever it has moved. */
const nameOf = (b: HTMLElement): string => b.dataset.scenario ?? b.dataset.at ?? b.className;

function draw(): void {
  if (launched) return;
  // (a redraw must not throw away the keyboard's place, nor how far down the panel is)
  const at = document.activeElement as HTMLElement | null, down = body.scrollTop;
  const key = at && body.contains(at) ? nameOf(at) : null;
  body.replaceChildren(...panel());
  if (key) [...body.querySelectorAll<HTMLElement>('button, .lb-near-tick')].find((b) => nameOf(b) === key)?.focus({ preventScroll: true });
  body.scrollTop = down;
  people();
  place();
}

function panel(): (HTMLElement | string)[] {
  const st = room.status;
  if (st === 'connecting') return [el('p', '', code ? `Looking for room ${code}…` : 'Opening a room…')];
  if (st !== 'in') return [el('p', '', TROUBLE[st]), button('', 'Try again', () => location.reload())];
  const top = el('div', 'lb-top'), left = el('div');
  left.append(el('h2', '', 'Room code'), el('div', 'lb-code', room.code));
  top.append(left, button('lb-copy', Date.now() - copied < 1500 ? 'Copied' : 'Copy invite link', copyLink));
  if (prompted) { const i = el('input'); i.readOnly = true; i.value = inviteLink(room.code); i.addEventListener('focus', () => i.select()); top.append(i); }
  const alone = room.members.length === 1;
  top.append(el('p', 'lb-note', alone && code ? 'Nobody else is here yet. If a friend gave you this code, check it with them.' : 'Friends open the link and they\'re in.'));
  if (near && room.isHost && (near.up || !room.near)) { // (a hidden room keeps no connection up)
    const label = el('label', 'lb-near'), tick = el('input');
    tick.type = 'checkbox'; tick.checked = room.near; tick.className = 'lb-near-tick';
    tick.addEventListener('change', () => { saveNear(tick.checked); room.setNear(tick.checked); });
    label.append(tick, 'Friends on this network can join without the code');
    top.append(label);
  }
  if (room.playingIn && !room.go) return [top, el('p', '', 'They\'re playing now. You\'ll come in when the host next picks a scenario, or when a seat is free.')];
  return [top, places()];
}

room.onChange(() => {
  showNear();
  if (room.status === 'in' && room.code !== asked) {
    // the address is the invite: a reload, or a copy of it, comes back to this room
    try { history.replaceState(null, '', location.pathname + location.search.replace(/([?&]join=)[^&]*/, `$1${room.code}`)); } catch { /* sandboxed */ }
  }
  if (!room.isHost) goingOn = '';
  // (the host who picked a journey has left, and it is theirs)
  else if (room.pick.journey !== undefined && !goingOn && !room.go) { room.setPick({ scenario: 'opening' }); return; }
  if (room.go) launch(room.pick.scenario); else draw();
  if (room.status === 'in') ahead.want(scenarioNamed(room.pick.scenario)?.room);
});
// A match already under way: come in when it names us (the host moved everyone), or when it has an empty seat.
const offMatch = bus.on('lobby', (raw, from) => {
  const m = raw as { t?: unknown; room?: unknown; players?: unknown; rejoin?: unknown };
  if (launched) { offMatch(); return; }
  if (room.status !== 'in' || !room.members.some((x) => x.id === from) || !((m?.t === 'start' && Array.isArray(m.players) && m.players.includes(bus.self)) || (m?.t === 'host' && m.rejoin === true))) return;
  const s = typeof m.room === 'string' && isLand(m.room) ? scenarioNamed(m.room) : SCENARIOS.find((x) => x.room === m.room);
  if (s) launch(s.id);
});
addEventListener('pagehide', () => { near?.stop(); room.leave(); });

draw();
void room.enter(code, newCode);
