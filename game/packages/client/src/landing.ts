/**
 * The dev landing page: what a bare address shows (entry.ts). Links to the tools and a picker for the scenario to play, so
 * the base URL costs no game load. Temporary, for development; it imports only plain data (scenario-list.ts), never the sim.
 * A scenario link is a #anchor and a reload: the same address the game writes back, so a reload there stays in the game.
 */
import { CHECKPOINT_NAMES, GROUPS } from './scenario-list';
import { campaignPlace, chooseJourney, journeyWords, journeys } from './journeys';
import { SIM_BUILD } from './build-id';
import { MAX_MEMBERS, cleanCode } from './net/room-msg';
import type { Nearby } from './net/nearby';

interface Tool { href: string; name: string; blurb: string }

/** The lab pages beside the game. They exist on the dev server only (the build has one page), so a build shows them greyed. */
const TOOLS: readonly Tool[] = [
  { href: 'editor.html', name: 'Map editor', blurb: 'The 3D scene editor: places, buildings, markers. Save compiles the rooms.' },
  { href: 'kit3d.html', name: 'Kit test greybox', blurb: 'The modular kit\'s pieces and scenes in a greybox.' },
  { href: 'cast3d.html', name: 'Cast 3D lab (VFX studio)', blurb: 'Spell effects frozen, scrubbed and tuned.' },
  { href: 'foliage.html', name: 'Foliage lab', blurb: 'Plants grown in code.' },
  { href: 'plants.html', name: 'Plant bench', blurb: 'Plant clusters and modes, for comparing looks and cost.' },
];

const DEV = import.meta.env.DEV;

const el = (tag: string, attrs: Record<string, string> = {}, text = ''): HTMLElement => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.textContent = text;
  return e;
};

/** A row: a link (or a greyed name) and its one-line blurb. */
function row(name: string, blurb: string, link: HTMLElement | null, extra = ''): HTMLElement {
  const li = el('li');
  const a = link ?? el('span', { class: 'off' });
  a.textContent = name;
  li.append(a, el('span', { class: 'blurb' }, blurb), ...(extra ? [el('span', { class: 'tag' }, extra)] : []));
  return li;
}

/** A link into the game: the scenario's #anchor, with ?at=<checkpoint> to start part-way. */
function go(scenario: string, at?: string, first?: () => void): HTMLElement {
  const a = el('a', { href: `./${at ? `?at=${at}` : ''}#${scenario}` });
  // a hash-only change doesn't reload the page, so the game wouldn't load
  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault(); first?.();
    location.href = a.getAttribute('href')!;
    location.reload();
  });
  return a;
}

/** The places to start `scenario` part-way: folded away in a row of their own in `ul`, and the button that unfolds it. */
function unfold(scenario: string, cps: readonly { id: string; name: string }[], ul: HTMLElement): HTMLElement {
  const li = el('li', { class: 'parts', id: `parts-${scenario}` }), list = el('ul');
  const b = el('button', { type: 'button', class: 'fold', 'data-parts': scenario, 'aria-controls': li.id });
  const show = (open: boolean): void => { li.hidden = !open; b.setAttribute('aria-expanded', String(open)); b.textContent = `${open ? '−' : '+'} ${cps.length} starts`; };
  for (const c of cps) list.append(row(c.name, '', go(scenario, c.id)));
  b.addEventListener('click', () => show(!!li.hidden));
  li.append(list); ul.append(li); show(false);
  return b;
}

/** Play with friends: a new room, or a friend's code (the lobby, lobby-page.ts). */
function together(): HTMLElement {
  const form = el('form', { class: 'together' }) as HTMLFormElement;
  const box = el('input', { id: 'room-code', placeholder: 'CODE', maxlength: '4', autocomplete: 'off', 'aria-label': 'Room code' }) as HTMLInputElement;
  box.addEventListener('input', () => { box.value = cleanCode(box.value); });
  form.append(el('a', { class: 'host', href: './?join=new' }, 'Open a room'), el('span', { class: 'blurb' }, 'or join a friend\'s:'), box, el('button', { type: 'submit' }, 'Join'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (box.value.length === 4) location.assign(`./?join=${box.value}`); else box.focus();
  });
  return form;
}

/** The rooms open on this network (net/nearby.ts), under `together`. The code that finds them comes once the page is up. */
function nearRooms(): HTMLElement {
  const box = el('div', { class: 'near', 'aria-live': 'polite' });
  const show = (near: Nearby): void => {
    const ul = el('ul');
    for (const r of near.rooms) {
      const other = r.build !== SIM_BUILD, full = r.count >= MAX_MEMBERS;
      const what = other ? 'Has another version of the game: reload both pages to get the newest.' : `${r.count} of ${MAX_MEMBERS} wizards${full ? ', full' : r.playing ? ', playing now' : ', gathering in the lobby'}`;
      ul.append(row(r.name ? `${r.name}'s room` : 'A room with no name', what, other || full ? null : el('a', { href: `./?join=${r.code}`, 'data-room': r.code }), r.code));
    }
    box.replaceChildren(...(near.rooms.length ? [el('p', { class: 'note' }, 'On your network'), ul] : []));
  };
  void import('./net/nearby').then(({ Nearby: Near }) => {
    const near: Nearby = new Near(true, () => show(near));
    addEventListener('pagehide', () => near.stop());
    addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // back to a kept page: its connections are gone
  }, () => { /* the code and the link still work */ });
  return box;
}

function render(): void {
  document.title = 'Wizard Sim: dev';
  document.getElementById('hud')?.remove();
  const style = el('style');
  style.textContent = `
    html, body { overflow: auto; }
    #app { position: static; max-width: 760px; margin: 0 auto; padding: 28px 20px 60px; font: 15px/1.45 system-ui, sans-serif; color: #d6d9e2; }
    h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: #8d93a6; margin: 26px 0 8px; }
    p.note { margin: 0; color: #8d93a6; font-size: 13px; }
    ul { list-style: none; margin: 0; padding: 0; } li { display: flex; gap: 12px; align-items: baseline; padding: 5px 0; border-bottom: 1px solid #2a2e39; }
    a { color: #8ec5ff; text-decoration: none; min-width: 230px; } a:hover { text-decoration: underline; }
    li.parts { display: block; padding: 0 0 0 18px; } li.parts[hidden] { display: none; } li.parts a { font-size: 14px; } li.parts li:last-child { border: 0; }
    button.fold { font: inherit; font-size: 12px; white-space: nowrap; cursor: pointer; color: #d6d9e2; background: #262a34; border: 1px solid #454b5c; border-radius: 12px; padding: 2px 10px; }
    @media (max-width: 560px) { li { flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; } li > a, li > .off { min-width: 0; } li > .blurb { order: 1; flex-basis: 100%; } }
    .together { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; } .together .blurb { flex: none; }
    .together a, .together input, .together button { font: inherit; min-width: 0; padding: 7px 14px; border-radius: 6px; border: 1px solid #454b5c; background: #262a34; color: #d6d9e2; }
    .together .host { background: #ffd860; border-color: #ffd860; color: #23180a; font-weight: 700; } .together input { width: 5em; letter-spacing: .15em; } .together button { cursor: pointer; }
    .near ul { margin-top: 2px; } .near p { margin-top: 14px; } .near a { font-weight: 700; color: #ffd860; }
    .off { color: #6d7384; min-width: 230px; } .blurb { color: #9aa0b2; font-size: 13px; flex: 1; } .tag { font-size: 11px; color: #6d7384; }
  `;
  document.head.append(style);
  const app = document.getElementById('app')!;
  app.append(el('h1', {}, 'Wizard Sim'), el('p', { class: 'note' }, 'Development start page. Play with friends, pick a scenario to play alone, or open a tool. This page loads none of the game.'));

  app.append(el('h2', {}, 'Play together'), together(), nearRooms());

  const kept = journeys(), place = campaignPlace();
  if (kept.length || place) {
    const ul = el('ul', { id: 'continue' });
    for (const j of kept) { const { name, blurb } = journeyWords(j); ul.append(row(name, blurb, go(j.land, undefined, () => chooseJourney(j.id)))); }
    if (place) ul.append(row(place.name, place.blurb, go(place.scenario, place.at)));
    app.append(el('h2', {}, 'Continue'), ul);
  }

  for (const { title, scenarios } of GROUPS) {
    app.append(el('h2', {}, title));
    const ul = el('ul');
    for (const s of scenarios) {
      const li = row(s.name, s.blurb, go(s.id), s.key ? `key ${s.key}` : '');
      ul.append(li);
      const cps = CHECKPOINT_NAMES[s.id] ?? [];
      if (cps.length) li.append(unfold(s.id, cps, ul));
    }
    app.append(ul);
  }

  app.append(el('h2', {}, DEV ? 'Tools' : 'Tools (dev server only)'));
  const tools = el('ul');
  for (const t of TOOLS) tools.append(row(t.name, t.blurb, DEV ? el('a', { href: `./${t.href}` }) : null));
  app.append(tools);
}

render();
