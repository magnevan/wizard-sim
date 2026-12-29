/**
 * The evening at a camp (sim night-camp.ts), on the right of the view. While you walk about: the bells and snares you can still put
 * down. Once you sit by the fire: what you can do with the evening, who does what, and sleep. DOM like the pack (pack-panel.ts),
 * whose frame and caps it wears. Once the party owns something to wear (sim worn.ts), what you wear is chosen here too.
 * why: design/2026-12-26-camp-by-hand
 */
import { ATTUNES, CAMPING, OWNS, WEARS, WEAR_SLOTS, ladled, partyHas, rodAt, rodFor, wearNo, wears, wornIn, CAMP_ACT, CAMP_SAY, HOLD, MAX_SEATS, NIGHT, NIGHT_PHASE, TIRED_STATE, cook, elementName, nightFire, nightPhase, nightRunes, nightTrouble, packHas, partySize, runeMax, settled, tiredState, type World } from '@wizard-sim/sim';
import { TEAMS } from './art/px';
import { el as mk, ensureHudStyle, hudUrl } from './hud-style';
import { DOES, ensureItemStyle, itemImg, saysOf, shortName } from './items-look';
import { ICONS } from './pack-panel';

const POT = '<path d="M10 28h44c0 20-6 30-22 30S10 48 10 28z" fill="#3b3a46" stroke="#17151d" stroke-width="2.5"/><ellipse cx="32" cy="28" rx="24" ry="7" fill="#17151d"/><ellipse cx="32" cy="28.5" rx="19" ry="4.6" fill="#c8762c"/><circle cx="25" cy="28" r="3" fill="#f0b050"/><circle cx="37" cy="29.5" r="2.4" fill="#7fae4a"/><path d="M15 38c2 9 6 13 10 15" stroke="#8d8ca0" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M24 18c-4-5 4-7 0-13M34 17c-4-5 4-7 0-13M44 18c-4-5 4-7 0-13" stroke="#f3e6cc" stroke-width="3" fill="none" stroke-linecap="round" opacity=".85"/>';
const EYE = '<path d="M4 33C14 17 23 13 32 13s18 4 28 20C50 47 41 51 32 51S14 47 4 33z" fill="#f3e6cc" stroke="#442410" stroke-width="3"/><circle cx="32" cy="32" r="13" fill="#e08a24" stroke="#442410" stroke-width="2.5"/><circle cx="32" cy="32" r="6" fill="#17100f"/><circle cx="37" cy="27" r="3.4" fill="#fff"/>';
const STAR = '<path d="M32 4l6 19 20 9-20 9-6 19-6-19-20-9 20-9z" fill="url(#pk-gold)" stroke="#6d3b0e" stroke-width="2.5"/><circle cx="32" cy="32" r="7" fill="#fff3c4"/>';
const hat = (color: string, edge: string): string => `<svg viewBox="0 0 64 64"><path d="M4 50c8-5 13-6 16-8L34 8c3-5 12-4 16 1-6 0-8 3-7 8l5 24c4 3 8 4 12 8-8 8-48 9-56 1z" fill="${color}" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/><path d="M19 43c9 5 21 4 29-1" stroke="#f4c44a" stroke-width="5" fill="none"/></svg>`;

const CSS = `
.cp-dusk { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 1.3s; background: radial-gradient(ellipse 62% 78% at 36% 46%, transparent 34%, #0d081ae0 100%); } .cp-dusk.on { opacity: 1; }
.cp { width: 560px; }
.cp .row { display: grid; grid-template-columns: 84px 1fr auto; gap: 14px; align-items: center; padding: 6px 12px 6px 4px; border-radius: 12px; cursor: pointer; }
.cp .row:hover { background: #ffb85222; box-shadow: inset 0 0 0 1px #e09a4a88; }
.cp .row.mine { background: #ffb8522e; box-shadow: inset 0 0 0 2px #ffc865; }
.cp .row.no { cursor: default; background: none; box-shadow: none; } .cp .row.no > :not(.hats) { opacity: .5; }
.cp .row.plain { cursor: default; background: none; box-shadow: none; padding-bottom: 0; }
.cp .row.mine .pic, .cp .row:hover:not(.no):not(.plain) .pic { background-image: url(${hudUrl('cap-lit')}); }
.cp .pic { width: 80px; height: 76px; }
.cp .pic svg { left: 15px; top: 9px; width: 50px; height: 50px; }
.cp .row b { font-size: 21px; } .cp .row p { margin: 1px 0 0; font-size: 16.5px; color: #d9c7a6; line-height: 1.25; }
.cp .hats { display: flex; } .cp .hats svg, .cp .who svg { width: 34px; height: 34px; filter: drop-shadow(0 2px 2px #000a); }
.cp .els { display: flex; gap: 3px; margin: 2px 0 6px 0; }
.cp .el { position: relative; width: 52px; height: 50px; cursor: pointer; background: url(${hudUrl('cap')}) 0 0 / 100% 100%; }
.cp .el:hover { filter: brightness(1.2); } .cp .el.mine { background-image: url(${hudUrl('cap-lit')}); }
.cp .el.no { cursor: default; opacity: .5; }
.cp .el img { left: 13px; top: 5px; width: 26px; height: 26px; }
.cp .el i { position: absolute; left: 0; right: 0; bottom: 4px; text-align: center; font: 700 13px/14px 'Palatino Linotype', Georgia, serif; color: #f3e6cc; text-shadow: 0 1px 2px #000; }
.cp .el .hats { position: absolute; right: -4px; top: -8px; } .cp .el .hats svg { width: 24px; height: 24px; }
.cp .party { margin-top: 10px; padding-top: 10px; border-top: 1px solid #a8743a88; display: grid; gap: 4px; }
.cp .who { display: grid; grid-template-columns: 40px 84px 1fr auto; align-items: center; font-size: 19px; }
.cp .who span { color: #d9c7a6; } .cp .who .z { color: #ffe2a0; font-weight: 700; }
.cp .sleep { margin: 12px auto 0; width: 260px; text-align: center; font-size: 23px; font-weight: 700; letter-spacing: 1px; padding: 10px 0; border-radius: 12px; cursor: pointer; background: linear-gradient(#5a3420, #2d1814); border: 2px solid #c98b3c; text-shadow: 0 1px 2px #000; }
.cp .sleep:hover { filter: brightness(1.25); } .cp .sleep.mine { background: linear-gradient(#c5812c, #7c4312); border-color: #ffe2a0; }
.cp.gear { width: 650px; padding: 0 24px 4px; } .cp.gear .row { grid-template-columns: 70px 1fr auto; gap: 12px; padding: 2px 8px 2px 2px; } .cp.gear .row .pic { width: 66px; height: 62px; } .cp.gear .row .pic svg { left: 13px; top: 8px; width: 40px; height: 40px; }
.cp.gear .row b { font-size: 20px; } .cp.gear .row p { font-size: 16px; margin: 0; } .cp.gear h2 { margin: 8px 0 4px; } .cp.gear .els { margin-bottom: 0; }
.cp.gear .party { margin-top: 8px; padding-top: 8px; } .cp.gear .who { font-size: 18px; grid-template-columns: 38px 74px 1fr auto; } .cp.gear .who svg { width: 30px; height: 30px; } .cp.gear .sleep { margin-top: 10px; padding: 7px 0; font-size: 22px; }
.cp .worn { border-top: 1px solid #a8743a88; margin-top: 10px; } .cp .worn.no { opacity: .55; }
.cp .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; } .cp .one { display: flex; gap: 10px; align-items: center; min-width: 0; border-radius: 12px; cursor: pointer; } .cp .one.none { cursor: default; color: #a8987f; } .cp .one:hover:not(.none) { background: #ffb85222; }
.cp .one .wi { width: 86px; height: 81px; } .cp .one b { font-size: 18px; line-height: 1.15; } .cp .one p { font-size: 15px; line-height: 1.2; margin: 2px 0 0; color: #d9c7a6; }
.cp .rods { display: flex; gap: 3px; margin-top: 3px; } .cp .rods .el { width: 34px; height: 33px; } .cp .rods .el img { left: 9px; top: 5px; width: 16px; height: 16px; }
.cp .shelf { display: flex; gap: 2px; margin-top: 8px; } .cp .shelf .wi { flex: 0 1 58px; min-width: 0; aspect-ratio: 58 / 55; cursor: pointer; --star: 15px; } .cp .shelf .pf::after { left: 6%; right: auto; } .cp .shelf .wi:hover { filter: brightness(1.2); } .cp .shelf .wi.all { cursor: default; }
.cp .shelf .hats { position: absolute; right: -3px; top: -7px; } .cp .shelf .hats svg { width: 22px; height: 22px; } .cp .shelf .hats svg + svg { margin-left: -10px; }
.cp .tell { font-size: 17px; line-height: 1.3; margin-top: 5px; min-height: 44px; color: #e9d9bd; } .cp .tell i { font-style: normal; color: #ffe2a0; }
.cp .who img { position: static; display: inline-block; height: 26px; width: 26px; object-fit: contain; vertical-align: -7px; margin-left: 5px; } .cp .who img:first-of-type { margin-left: 14px; }
.cp-set { padding: 0 14px 2px; border-width: 24px 40px; border-image-width: 24px 40px; }
.cp-set .it { cursor: pointer; } .cp-set .it.out { cursor: default; } .cp-set .it:hover:not(.out) .pic { background-image: url(${hudUrl('cap-lit')}); }
`;
const picture = (svg: string): HTMLElement => { const e = mk('div', 'pic'); e.innerHTML = `<svg viewBox="0 0 64 64">${svg}</svg>`; return e; };
const name = (id: number): string => { const s = elementName(id) as string; return s[0].toUpperCase() + s.slice(1); };
let styled = false;

export class CampPanel {
  /** One of the choices was clicked (sim CAMP_SAY). */
  onPick: ((say: number, word?: number) => void) | null = null;
  /** The item whose line is shown: the last one pointed at or picked. */
  private tells = -1;
  private readonly root = mk('div', 'ph pk cp');
  /** The dark round the fire's light while you sit there: it leaves the scene and takes the bare edges of a close view. */
  private readonly dusk = mk('div', 'cp-dusk');
  private drawn = '';

  constructor(host: HTMLElement) {
    ensureHudStyle();
    if (!styled) { styled = true; document.head.append(mk('style', '', CSS)); }
    ensureItemStyle();
    this.root.hidden = true;
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    host.append(this.dusk, this.root);
  }

  resize(sw: number, sh: number): void {
    const k = Math.min(sw / 1920, sh / 1080);
    this.root.style.transform = `translate(${-40 * k}px, ${110 * k}px) scale(${k})`;
  }

  /** One frame; `covered` while another panel has its place. */
  update(w: World, seat: number, covered: boolean): void {
    const n = w.night, f = nightFire(w), b = w.bodies;
    let show = '';
    if (n && f && !covered && nightPhase(w) === NIGHT_PHASE.lit && w.seats.active[seat] && !b.downed[seat] && !nightTrouble(w) && n.dark[0] < 0.6) {
      if (n.sit[seat]) show = 'sit';
      else if (Math.hypot(b.x[seat] - f.x, b.y[seat] - f.y) < NIGHT.setTo + 4 && (packHas(w, 'bell') || packHas(w, 'snare') || n.trap.some((v) => v))) show = 'set';
    }
    const party = Array.from({ length: MAX_SEATS }, (_, s) => (w.seats.active[s] ? `${n?.act[s]}.${n?.el[s]}.${n?.ready[s]}.${n?.sit[s]}.${wornIn(w, s, 0)}.${wornIn(w, s, 1)}.${rodAt(w, s)}` : '')).join();
    const key = show && `${show}|${seat}|${party}|${n!.hold[seat]}|${packHas(w, 'bell')}|${packHas(w, 'snare')}|${packHas(w, 'provisions')}|${tiredState(w, seat)}|${w.items?.pot[0] ?? 0}|${WEARS.map((_, k) => partyHas(w, k)).join('')}`;
    if (key === this.drawn) return;
    this.drawn = key;
    this.root.hidden = !show;
    this.root.classList.toggle('cp-set', show === 'set');
    this.root.classList.toggle('gear', show === 'sit' && WEARS.some((_, k) => partyHas(w, k)));
    this.root.style.width = show === 'set' ? 'auto' : '';
    this.dusk.classList.toggle('on', show === 'sit');
    if (show === 'sit') this.fillEvening(w, seat); else if (show === 'set') this.fillSet(w, seat);
  }

  private pick(e: HTMLElement, say: number, word?: number): HTMLElement { e.onclick = () => this.onPick?.(say, word); return e; }

  /** What can still be put down round the camp. */
  private fillSet(w: World, seat: number): void {
    const hold = w.night!.hold[seat];
    this.root.replaceChildren(mk('div', 'line', ...([['bell', CAMP_SAY.bell, HOLD.bell, 'Bells'], ['snare', CAMP_SAY.snare, HOLD.snare, 'Snares']] as const).map(([id, say, held, title]) => {
      const n = packHas(w, id), p = picture(ICONS[id]), e = mk('div', `it${hold === held ? ' on' : ''}${n ? '' : ' out'}`, p, mk('div', 'nm', title));
      p.append(mk('div', 'cnt', String(n)));
      return n ? this.pick(e, say) : e;
    })));
  }

  /** What you wear: your two places, all that the party owns, and a line about one of them. Null while nobody owns anything. */
  private wear(w: World, seat: number, hats: (does: (s: number) => boolean) => HTMLElement): HTMLElement | null {
    const all = WEARS.map((_, k) => k).filter((k) => partyHas(w, k));
    if (!all.length) return null;
    const ladle = wearNo('ladle'), tell = mk('div', 'tell'), on = Array.from({ length: WEAR_SLOTS }, (_, n) => wornIn(w, seat, n));
    const say = (k: number): void => {
      this.tells = k;
      if (k < 0) { tell.textContent = 'Pick two. You keep them on until you change them at a camp.'; return; }
      const good = partyHas(w, k), what = mk('i', '', `${good === OWNS.perfect ? 'Perfect. ' : ''}`);
      tell.replaceChildren(mk('b', '', `${WEARS[k].name}. `), what, `${saysOf(k, good)}.${k === ladle ? ' Nobody has to wear it.' : ''}`);
    };
    const picture = (k: number, cls = ''): HTMLElement => { const good = partyHas(w, k); return mk('div', `wi${good === OWNS.perfect ? ' pf' : ''}${cls}`, itemImg(k, good)); };
    const picks = (e: HTMLElement, k: number): HTMLElement => { e.onpointerenter = () => say(k); return k === ladle ? e : this.pick(e, CAMP_SAY.wear, k); };
    const two = mk('div', 'two', ...on.map((k) => {
      if (k < 0) return mk('div', 'one none', mk('div', 'wi dn'), mk('div', '', 'Nothing yet'));
      const does = DOES[WEARS[k].id], text = mk('div', '', mk('b', '', shortName(k)), ...(does ? [mk('p', '', does)] : []));
      if (WEARS[k].id === 'rod') text.append(mk('div', 'rods', ...rodFor(w, seat).map((el) => { const i = mk('img'), e = mk('div', `el${rodAt(w, seat) === el ? ' mine' : ''}`, i); i.src = hudUrl(elementName(el) as string); e.title = `One more ${name(el)} rune`; e.onclick = (v) => { v.stopPropagation(); this.onPick?.(CAMP_SAY.wear, el << 16); }; return e; })));
      return picks(mk('div', 'one', picture(k, ' lit'), text), k);
    }));
    const shelf = mk('div', 'shelf', ...all.map((k) => { const e = picture(k, on.includes(k) ? ' lit' : k === ladle ? ' all' : ''); e.append(hats((s) => k !== ladle && wears(w, s, WEARS[k].id) > 0)); return picks(e, k); }));
    say(all.includes(this.tells) ? this.tells : -1);
    return mk('div', 'worn', mk('h2', '', 'What you wear'), two, shelf, tell);
  }

  /** What the evening can be spent on, and what everybody spends theirs on. */
  private fillEvening(w: World, seat: number): void {
    const n = w.night!, seats = Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s]), food = packHas(w, 'provisions'), cooks = cook(w), worn = tiredState(w, seat) === TIRED_STATE.exhausted;
    const hats = (does: (s: number) => boolean): HTMLElement => { const e = mk('div', 'hats'); e.innerHTML = seats.filter(does).map((s) => hat(TEAMS[s].main, TEAMS[s].deep)).join(''); return e; };
    // (with the party's ladle, whoever cooks does something else as well)
    const spare = ladled(w), does = (s: number, act: number): boolean => n.act[s] === act || (act === CAMP_ACT.cook && cooks === s);
    const row = (icon: string, title: string, line: string, act: number, say: number, able = true): HTMLElement => {
      const can = able && !worn;
      const e = mk('div', `row${does(seat, act) ? ' mine' : ''}${can ? '' : ' no'}`, picture(icon), mk('div', '', mk('b', '', title), mk('p', '', line)), hats((s) => does(s, act)));
      return can ? this.pick(e, say) : e;
    };
    const attune = mk('div', `row plain${worn ? ' no' : ''}`, picture(STAR), mk('div', '', mk('b', '', 'Attune'), mk('p', '', 'One more rune, until you next sleep')), mk('div'));
    const els = mk('div', 'els', ...ATTUNES.map((id) => {
      const mine = n.act[seat] === CAMP_ACT.attune && n.el[seat] === id, img = mk('img'), e = mk('div', `el${mine ? ' mine' : ''}${worn ? ' no' : ''}`, img, mk('i', '', String(runeMax(w, seat, id) - nightRunes(w, seat, id) + (mine ? NIGHT.attunes : 0))), hats((s) => n.act[s] === CAMP_ACT.attune && n.el[s] === id));
      img.src = hudUrl(elementName(id) as string); e.title = name(id);
      return worn ? e : this.pick(e, CAMP_SAY.attune + id);
    }));
    const tasks = (s: number): string => {
      if (!n.sit[s]) return 'Still up';
      const all = [...(cooks === s ? ['Cooks'] : []), ...(n.act[s] === CAMP_ACT.watch ? ['Keeps watch'] : n.act[s] === CAMP_ACT.attune ? [`Attunes to ${name(n.el[s])}`] : [])];
      return all.map((x, q) => (q ? x[0].toLowerCase() + x.slice(1) : x)).join(', ') || 'Resting';
    };
    const wearing = (s: number): HTMLElement[] => Array.from({ length: WEAR_SLOTS }, (_, q) => wornIn(w, s, q)).filter((k) => k >= 0).map((k) => itemImg(k, partyHas(w, k)));
    const party = mk('div', 'party', ...seats.map((s) => { const h = mk('div'); h.innerHTML = hat(TEAMS[s].main, TEAMS[s].deep); return mk('div', 'who', h, mk('b', '', s === seat ? 'You' : TEAMS[s].name), mk('span', '', tasks(s), ...wearing(s)), mk('div', 'z', settled(w, s) ? 'Ready' : '')); }));
    const clothes = this.wear(w, seat, hats);
    this.root.replaceChildren(
      mk('h1', '', 'By the fire'), mk('h2', '', worn ? 'Too exhausted for more than sleep' : 'Main action'),
      row(POT, 'Cook', cooks >= 0 && cooks !== seat ? 'Supper is on the fire' : `More health for all${spare ? ', and still time for one more' : ''}. Provisions: ${food}`, CAMP_ACT.cook, CAMP_SAY.cook, cooks === seat || (cooks < 0 && food > 0)),
      row(EYE, 'Keep watch', partySize(w) > CAMPING.keeps ? 'See them coming, and keep your magic up' : 'See them coming, a few at a time', CAMP_ACT.watch, CAMP_SAY.watch),
      attune, els, ...(clothes ? [clothes] : []), party, this.pick(mk('div', `sleep${settled(w, seat) ? ' mine' : ''}`, settled(w, seat) ? 'Ready to sleep' : 'Sleep'), CAMP_SAY.sleep));
  }
}
