/**
 * The Sound Lab's Infusion tab (dev server only: /index.html?lab=infusion&at=free#infirmary, its tab in the Lab's row). The
 * infusion is 3D only, so this lab runs on the 3D page, at the freed well, where you see the effect as you hear it.
 *
 * Each beat (rise, spiral, core, land, rune) lists its generated takes (tools/sfx/infusion-1.json, infusion-2.json): play any
 * take on its own, as often as you like, and choose one per beat. Play the whole infusion once or on a loop, the picture
 * and its sound together, at the chosen takes. Each take has its own mark and note, saved like the Lab's in
 * content/audio/lab-notes.json (`infusion/<beat>/take<n>`, and `infusion/overall`), where Claude reads them.
 */
import type { GameAudio } from './game-audio';
import { CSS, TABS_CSS, labTabs, type Notes } from './lab';
import { INFUSION_CLIPS, setInfusionTakes, type Plan } from './recipes';
import { CENTRE } from './variation';

/** What each beat is, in the words its takes were asked for (tools/sfx/infusion-1.json, shortened). */
const ABOUT: Readonly<Record<string, string>> = {
  rise: 'The ball lifting out of the crystal: a soft rising shimmer of chimes and airy glass.',
  spiral: 'Its flight in, circling the wizard twice: an airy whoosh sweeping round, rising in pitch.',
  core: 'One sound from the catch to the level-up (tools/sfx/infusion-2.json): rising tension while the wizard lifts, then the burst, its climax placed on the release. Takes 1 and 2 an orchestral swell and riser, 3 and 4 a hum rising into a chord, 5 and 6 a charging orb.',
  land: 'Landing after the hover: a soft low thud with a puff of dust.',
  rune: 'The rune reaching its socket in the HUD: one clean glassy ping.',
};
const NAMES: Readonly<Record<string, string>> = { rise: 'Rise', spiral: 'Spiral', core: 'Core: lift and level-up', land: 'Landing', rune: 'Rune in the HUD' };
const MARKS = ['Right', 'Close', 'Wrong'];

/** What the lab needs from the 3D view: play the infusion now at the well, and whether to keep replaying it. */
export interface InfusionStage {
  playNow(): void;
  loop(on: boolean): void;
}

export class InfusionLab {
  private notes: Notes = {};
  private chosen = new Map<string, number>();
  private badges: (() => void)[] = [];
  private tabs: HTMLElement | null = null;

  constructor(private audio: GameAudio, private stage: InfusionStage) {
    for (const [b] of INFUSION_CLIPS) this.chosen.set(b, 1);
    this.pin();
    void this.boot();
  }

  private async boot(): Promise<void> {
    try { this.notes = await (await fetch('/__lab/notes')).json(); } catch { /* none yet */ }
    // a take marked Right is chosen to start with
    for (const [b, n] of INFUSION_CLIPS) for (let k = 1; k <= n; k++) if (this.notes[`infusion/${b}/take${k}`]?.mark === 'Right') this.chosen.set(b, k);
    this.pin();
    this.build();
  }

  /** The whole infusion plays the chosen takes (recipes.ts composeInfusion). */
  private pin(): void { setInfusionTakes([...this.chosen].map(([b, k]) => `${b}=${k}`).join(',')); }

  /** One take on its own, as if beside you. */
  private hear(beat: string, k: number): void {
    const plan: Plan = { name: `lab:infusion:${beat}`, wet: 0.3, layers: [{ clip: `gen-inf-${beat}-${k}`, gain: 1, rate: 1, at: 0, attack: 0.005, hold: 0, release: 0.08 }] };
    this.audio.unlock();
    this.audio.play(plan, CENTRE, 1);
  }

  private save(key: string, saved: HTMLElement): void {
    void fetch('/__lab/notes', { method: 'POST', body: JSON.stringify({ id: key, ...this.notes[key] }) })
      .then((r) => { saved.textContent = r.ok ? 'Saved' : 'Not saved: is the dev server running?'; })
      .catch(() => { saved.textContent = 'Not saved: is the dev server running?'; });
  }

  private refresh(): void {
    for (const b of this.badges) b();
    const root = this.tabs?.parentElement;
    this.tabs?.remove();
    if (root) this.tabs = labTabs(root, 'infusion', this.notes);
  }

  /** A mark and a note, kept under `key`. Saves as you type. */
  private rating(parent: HTMLElement, key: string, label: string, hint: string): HTMLElement {
    const n = (this.notes[key] ??= {});
    const box = document.createElement('div'); box.className = 'r';
    const name = document.createElement('b'); name.textContent = label;
    const marks = document.createElement('div'); marks.className = 'marks';
    const t = document.createElement('textarea'); t.placeholder = hint; t.value = n.note ?? '';
    const saved = document.createElement('div'); saved.className = 'saved';
    const mb = MARKS.map((m) => {
      const b = document.createElement('button'); b.textContent = m;
      b.classList.toggle('on', n.mark === m);
      b.onclick = () => { n.mark = n.mark === m ? undefined : m; for (const x of mb) x.classList.toggle('on', x.textContent === n.mark); this.save(key, saved); this.refresh(); };
      marks.appendChild(b);
      return b;
    });
    let wait = 0;
    const write = () => { window.clearTimeout(wait); if ((n.note ?? '') !== t.value) { n.note = t.value; this.save(key, saved); this.refresh(); } };
    t.oninput = () => { saved.textContent = ''; window.clearTimeout(wait); wait = window.setTimeout(write, 700); };
    t.onblur = write;
    box.append(name, marks, t, saved);
    parent.appendChild(box);
    return box;
  }

  private build(): void {
    const style = document.createElement('style');
    style.textContent = CSS + TABS_CSS + '#lab .take{display:flex;gap:4px;align-items:center;margin-bottom:4px}#lab .take button.hear{flex:0 0 34px}';
    const root = document.createElement('div'); root.id = 'lab';
    // typing a note mustn't cast runes, and a click here mustn't cast a spell; a button keeps no focus, so the keys go back to the game
    for (const ev of ['keydown', 'keyup']) root.addEventListener(ev, (e) => { if ((e.target as HTMLElement).tagName === 'TEXTAREA') e.stopPropagation(); });
    for (const ev of ['pointerdown', 'pointerup']) root.addEventListener(ev, (e) => e.stopPropagation());
    root.addEventListener('click', (e) => { if ((e.target as HTMLElement).tagName === 'BUTTON') (e.target as HTMLElement).blur(); });
    const el = (tag: string, text = '', parent: HTMLElement = root, cls = '') => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; parent.appendChild(n); return n; };
    const button = (text: string, parent: HTMLElement, cls = '') => el('button', text, parent, cls) as HTMLButtonElement;
    el('h2', 'Sound Lab: Infusion');
    this.tabs = labTabs(root, 'infusion', this.notes);
    el('p', 'The ball of Life from the well into your wizard (3D only). ▶ plays a take on its own, as often as you like; Use picks it for its beat. Play the whole infusion, picture and sound, at the takes you picked. Amber: takes not yet marked or noted.');
    // the whole thing, once or over and over
    const whole = el('div', '', root, 'row');
    el('span', 'Whole infusion', whole, 'lbl');
    const once = button('Play once', whole), loop = button('Loop', whole), stop = button('Stop', whole);
    once.onclick = () => { this.audio.unlock(); loop.classList.remove('on'); this.stage.loop(false); this.stage.playNow(); };
    loop.onclick = () => { this.audio.unlock(); loop.classList.add('on'); this.stage.loop(true); this.stage.playNow(); };
    stop.onclick = () => { loop.classList.remove('on'); this.stage.loop(false); };
    for (const [beat, n] of INFUSION_CLIPS) {
      const sec = el('div', '', root, 'sec');
      const h = el('h3', NAMES[beat] ?? beat, sec);
      const keys = Array.from({ length: n }, (_, i) => `infusion/${beat}/take${i + 1}`);
      this.badge(h, () => keys.filter((k) => !this.reviewed(k)).length, (k) => (k ? ` · ${k} of ${n} to review` : ' · reviewed ✓'));
      el('small', ABOUT[beat] ?? '', sec).style.cssText = 'display:block;color:#a9a1b5;margin-bottom:6px';
      const uses: [number, HTMLButtonElement][] = [];
      const boxes: [number, HTMLElement][] = [];
      const draw = () => {
        const c = this.chosen.get(beat) ?? 1;
        for (const [k, b] of uses) b.classList.toggle('on', k === c);
        for (const [k, b] of boxes) b.style.display = k === c ? '' : 'none';
      };
      for (let k = 1; k <= n; k++) {
        const line = el('div', '', sec, 'take');
        button('▶', line, 'hear').onclick = () => this.hear(beat, k);
        const use = button(`Use take ${k}`, line);
        this.badge(use, () => (this.reviewed(`infusion/${beat}/take${k}`) ? 0 : 1), (left) => (left ? ' · new' : ` · ${this.notes[`infusion/${beat}/take${k}`]?.mark ?? 'noted'}`));
        use.onclick = () => { this.chosen.set(beat, k); this.pin(); draw(); this.hear(beat, k); };
        uses.push([k, use]);
      }
      // one note per take, the chosen one shown, so a note is plainly about what you're hearing
      for (let k = 1; k <= n; k++) boxes.push([k, this.rating(sec, `infusion/${beat}/take${k}`, `${NAMES[beat] ?? beat}, take ${k}`, `Take ${k}: what is off, in your own words`)]);
      draw();
    }
    this.rating(root, 'infusion/overall', 'Overall', 'The infusion as a whole, picture and sound');
    document.body.append(style, root);
  }

  private reviewed(key: string): boolean { const n = this.notes[key]; return !!(n?.mark || n?.note?.trim()); }

  /** A small status beside a label: amber while something's waiting for review, green once it's done. */
  private badge(parent: HTMLElement, left: () => number, words: (left: number) => string): void {
    const st = document.createElement('span'); st.className = 'st';
    parent.appendChild(st);
    const draw = () => { const k = left(); st.textContent = words(k); st.classList.toggle('todo', k > 0); st.classList.toggle('done', k === 0); };
    draw();
    this.badges.push(draw);
  }
}
