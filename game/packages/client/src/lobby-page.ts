/**
 * The lobby (?join=CODE, or ?join=new for a fresh room): who is here, where to, and Start. It comes up before any of the
 * game is loaded, so a friend with the link is in within a second or two. On Start every page loads the game in place
 * (the connections stay up) and the match begins once all of them have (NetPlay.enterFrom, wait-panel.ts).
 * why: code/2026-12-22-lobby-before-the-game
 */
import { SIM_BUILD } from './build-id';
import { CHECKPOINT_NAMES, OFFERED, SCENARIOS } from './scenario-list';
import { broadcastBus } from './net/bus';
import { Room, party } from './net/lobby';
import { MAX_MEMBERS, NAME_MAX, cleanCode, cleanName } from './net/room-msg';
import { newCode, webrtcBus } from './net/webrtc';
import { inviteLink, loadName, saveName } from './invite';

const CSS = `
html, body { overflow: auto; }
.lb { min-height: 100%; box-sizing: border-box; max-width: 980px; margin: 0 auto; padding: 28px 20px 40px; font: 15px/1.45 system-ui, sans-serif; color: #d6d9e2; }
.lb h1 { font-size: 22px; margin: 0 0 18px; } .lb h2 { font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: #8d93a6; margin: 0 0 8px; }
.lb-cols { display: grid; grid-template-columns: minmax(240px, 1fr) minmax(0, 2fr); gap: 32px; }
@media (max-width: 720px) { .lb-cols { grid-template-columns: 1fr; } }
.lb-code { font-size: 40px; font-weight: 700; letter-spacing: .2em; color: #ffd860; line-height: 1.1; margin-bottom: 8px; }
.lb button, .lb input { font: inherit; color: inherit; background: #262a34; border: 1px solid #454b5c; border-radius: 6px; padding: 6px 12px; }
.lb button { cursor: pointer; } .lb button:hover:enabled { border-color: #8ec5ff; } .lb button:disabled { cursor: default; opacity: .7; }
.lb-seat { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px solid #2a2e39; min-height: 24px; }
.lb-seat i { width: 14px; height: 14px; border-radius: 50%; flex: none; } .lb-seat span { color: #8d93a6; font-size: 13px; margin-left: auto; }
.lb-seat.free { color: #6d7384; }
.lb-place { display: block; width: 100%; text-align: left; margin-bottom: 8px; } .lb-place small { display: block; color: #9aa0b2; }
.lb .on { border-color: #ffd860; background: #353243; }
.lb-at { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 12px 14px; } .lb-at button { font-size: 13px; padding: 3px 9px; }
.lb .lb-start { width: 100%; margin-top: 10px; padding: 12px; font-size: 18px; font-weight: 700; color: #23180a; background: #ffd860; border-color: #ffd860; }
.lb-note { color: #9aa0b2; font-size: 13px; margin: 8px 0; }
.lb-name { margin: 22px 0; } .lb-name input { width: 11em; margin-left: 8px; }
`;
/** The robes, in seat order (art/px.ts TEAMS, which would pull the drawing code in). */
const ROBES = ['#d23440', '#2f6ad6', '#dca22a', '#8048d0'];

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
let launched = false;

/** Load the game under the lobby's connections, in the scenario everyone is going to. */
function launch(scenario: string): void {
  if (launched) return;
  launched = true;
  party.room = room;
  try { history.replaceState(null, '', `${location.pathname}${location.search}#${scenario}`); } catch { /* sandboxed */ }
  page.remove(); css.remove();
  void import('./loading-screen').then((m) => m.openAtBoot());
  void import('./main3d');
}

const css = el('style', '', CSS), page = el('div', 'lb'), body = el('div');
document.getElementById('hud')!.style.display = 'none';
document.title = 'Wizard Sim: lobby';
document.head.append(css);
document.getElementById('app')!.style.overflow = 'auto';
document.getElementById('app')!.append(page);

const nameBox = el('input');
nameBox.maxLength = NAME_MAX; nameBox.value = loadName(); nameBox.placeholder = 'Type a name'; nameBox.id = 'lb-name';
nameBox.addEventListener('input', () => { saveName(nameBox.value); room.rename(cleanName(nameBox.value)); });
const nameRow = el('label', 'lb-name', 'Your name');
nameRow.append(nameBox);
nameRow.style.display = 'block';
page.append(el('h1', '', 'Wizard Sim'), body, nameRow, button('', 'Leave the room', () => location.assign(location.pathname)));

/** The Copy button says so for a moment: a redraw mustn't take that away. */
let copied = 0;
function copyLink(): void {
  void navigator.clipboard?.writeText(inviteLink(room.code)).then(() => { copied = Date.now(); draw(); setTimeout(draw, 1600); }, () => { prompted = true; draw(); });
}
/** The browser wouldn't copy: show the link to copy by hand. */
let prompted = false;

function people(): HTMLElement {
  const box = el('div');
  box.append(el('h2', '', 'Wizards'));
  for (let i = 0; i < MAX_MEMBERS; i++) {
    const m = room.members[i];
    const row = el('div', m ? 'lb-seat' : 'lb-seat free');
    const dot = el('i');
    dot.style.background = m ? ROBES[i] : 'transparent';
    dot.style.border = `2px solid ${m ? ROBES[i] : '#454b5c'}`;
    row.append(dot, document.createTextNode(m ? m.name || `Player ${i + 1}` : 'Free'));
    if (m) row.append(el('span', '', [m.id === room.host ? 'host' : '', m.id === bus.self ? 'you' : ''].filter(Boolean).join(', ')));
    box.append(row);
  }
  return box;
}

function places(): HTMLElement {
  const box = el('div'), mine = room.isHost;
  const boss = room.nameOf(room.host) || 'The host';
  box.append(el('h2', '', 'Where to?'));
  if (!mine) box.append(el('p', 'lb-note', `${boss} picks where you go.`));
  for (const s of OFFERED) {
    const on = room.pick.scenario === s.id;
    if (!mine && !on) continue;
    const b = button(`lb-place${on ? ' on' : ''}`, s.name, () => room.setPick({ scenario: s.id }));
    b.dataset.scenario = s.id;
    b.append(el('small', '', s.blurb));
    b.disabled = !mine;
    box.append(b);
    const cps = on ? CHECKPOINT_NAMES[s.id] ?? [] : [];
    if (!cps.length) continue;
    const row = el('div', 'lb-at');
    for (const c of [{ id: undefined, name: 'From the start' }, ...cps]) {
      if (!mine && room.pick.at !== c.id) continue;
      const cb = button(room.pick.at === c.id ? 'on' : '', c.name, () => room.setPick(c.id ? { scenario: s.id, at: c.id } : { scenario: s.id }));
      if (c.id) cb.dataset.at = c.id;
      cb.disabled = !mine;
      row.append(cb);
    }
    box.append(row);
  }
  if (mine) {
    const n = room.members.length;
    box.append(button('lb-start', n > 1 ? `Start with ${n} wizards` : 'Start alone', () => room.start()));
    box.append(el('p', 'lb-note', 'Everyone loads first, then you all begin together.'));
  }
  return box;
}

const TROUBLE = {
  offline: "Couldn't reach the room. The service that connects players may be down, or your network blocks it.",
  build: 'You and the host have different versions of the game. Reload both pages to get the newest one.',
  full: 'This room already has four wizards.',
} as const;

function draw(): void {
  if (launched) return;
  body.replaceChildren();
  const st = room.status;
  if (st === 'connecting') { body.append(el('p', '', code ? `Looking for room ${code}…` : 'Opening a room…')); return; }
  if (st !== 'in') { body.append(el('p', '', TROUBLE[st]), button('', 'Try again', () => location.reload())); return; }
  const head = el('div');
  head.append(el('h2', '', 'Room code'), el('div', 'lb-code', room.code), button('', Date.now() - copied < 1500 ? 'Copied' : 'Copy invite link', copyLink));
  if (prompted) { const i = el('input'); i.readOnly = true; i.value = inviteLink(room.code); i.addEventListener('focus', () => i.select()); head.append(' ', i); }
  const alone = room.members.length === 1;
  head.append(el('p', 'lb-note', alone && code ? 'Nobody else is here yet. If a friend gave you this code, check it with them.' : 'Friends open the link and they\'re in.'));
  const cols = el('div', 'lb-cols'), left = el('div'), right = el('div');
  left.append(head, people());
  if (room.playingIn && !room.go) right.append(el('p', '', 'They\'re playing now. You\'ll come in when the host next picks a scenario, or when a seat is free.'));
  else right.append(places());
  cols.append(left, right);
  body.append(cols);
}

room.onChange(() => {
  if (room.status === 'in' && room.code !== asked) {
    // the address is the invite: a reload, or a copy of it, comes back to this room
    try { history.replaceState(null, '', location.pathname + location.search.replace(/([?&]join=)[^&]*/, `$1${room.code}`)); } catch { /* sandboxed */ }
  }
  if (room.go) launch(room.pick.scenario); else draw();
});
// A match already under way: come in when it names us (the host moved everyone), or when it has an empty seat.
const offMatch = bus.on('lobby', (raw, from) => {
  const m = raw as { t?: unknown; room?: unknown; players?: unknown; rejoin?: unknown };
  if (launched) { offMatch(); return; }
  if (room.status !== 'in' || !room.members.some((x) => x.id === from) || !((m?.t === 'start' && Array.isArray(m.players) && m.players.includes(bus.self)) || (m?.t === 'host' && m.rejoin === true))) return;
  const s = SCENARIOS.find((x) => x.room === m.room);
  if (s) launch(s.id);
});
addEventListener('pagehide', () => room.leave());

draw();
void room.enter(code, newCode);
