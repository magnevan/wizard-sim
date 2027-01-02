import { describe, expect, it } from 'vitest';
import { KIND, ROOM_DIMS, createWorld, joinSeat } from '@wizard-sim/sim';
import { CHECKPOINT_NAMES, LAND_STORIES, rolls } from '../src/scenario-list';
import { GROUPS, OFFERED, SCENARIOS, checkpointsOf, fromLocation, hashFor, isPlayable, roomOf, scenarioById, scenarioForKey, scenarioOfRoom, worldFor } from '../src/scenarios';
import { escAction, goesAhead, keyToNav, menuScenarioKey, navigate, padMenuKeys, type NavItem, type NavState } from '../src/menu-nav';
import { PAD, type PadState } from '../src/gamepad';


describe('the scenario registry', () => {
  it('has one entry per id and key, and every one names a sim room', () => {
    const ids = SCENARIOS.map((s) => s.id), keys = SCENARIOS.flatMap((s) => (s.key ? [s.key] : []));
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of SCENARIOS) if (!rolls(s.id)) expect(s.room in ROOM_DIMS).toBe(true);
    expect(SCENARIOS.every(isPlayable)).toBe(true);
  });

  it('has only rooms with a kit scene, and the finished stories', () => {
    expect(SCENARIOS.filter((s) => s.kind !== 'story').map((s) => s.id).sort()).toEqual(['barrow', 'bell', 'buildings', 'challenge', 'class', 'court', 'district', 'drum', 'flame', 'foes', 'furrow', 'ice', 'infirmary', 'lake', 'land', 'lengths', 'lobby', 'oath', 'opening', 'pit', 'portals', 'practice', 'sledge', 'stag', 'survive', 'trip', 'trip2', 'trip3', 'trip4', 'trip5', 'trip6', 'wide', 'wilds']);
    expect(scenarioById('sanctum')).toBeUndefined();
  });

  it('offers the game first and then the tests, and keeps outdated rooms reachable by URL only', () => {
    expect(SCENARIOS.filter((s) => s.hidden).map((s) => s.id).sort()).toEqual(['buildings', 'challenge', 'court', 'district', 'drum', 'flame', 'ice', 'infirmary', 'trip2', 'trip3', 'trip4', 'trip5', 'trip6', 'wilds']);
    const stories = LAND_STORIES.map((s) => `story.${s.id}`);
    expect(OFFERED.map((s) => s.id)).toEqual(['opening', 'wide', 'land', 'survive', 'practice', ...stories, 'lobby', 'foes', 'barrow', 'lengths', 'furrow', 'stag', 'lake', 'sledge', 'class', 'pit', 'oath', 'bell', 'portals', 'trip']);
    expect(GROUPS.map((g) => [g.title, g.scenarios.map((s) => s.id)])).toEqual([['The game', ['opening', 'wide', 'land', 'survive', 'practice']], ['Stories', stories], ['Tests', ['lobby', 'foes', 'barrow', 'lengths', 'furrow', 'stag', 'lake', 'sledge', 'class', 'pit', 'oath', 'bell', 'portals', 'trip']]]);
    expect(OFFERED.filter((s) => s.blurb.length > 80).map((s) => s.id)).toEqual([]); // one line each
    expect(OFFERED.filter((s) => s.kind === 'campaign').map((s) => s.id)).toEqual(['opening']);
  });

  it('lists on the landing page the checkpoints the sim has, in order', () => {
    for (const s of OFFERED) {
      const sim = checkpointsOf(s).slice(1).map((c) => ({ id: c.id, name: c.name }));
      expect(CHECKPOINT_NAMES[s.id] ?? []).toEqual(sim);
    }
  });

  it('maps 1 to the practice ground', () => {
    expect(scenarioForKey('Digit1')?.id).toBe('practice');
    expect(scenarioForKey('Digit8')).toBeUndefined();
    expect(scenarioForKey('Digit2')).toBeUndefined();
    expect(scenarioForKey('Digit0')).toBeUndefined();
    expect(scenarioForKey('KeyQ')).toBeUndefined();
  });

  it('reads the URL: ?room=, the #anchor (which wins), and the ally', () => {
    expect(fromLocation('', '')).toMatchObject({ scenario: { id: 'opening' }, ally: false });
    expect(fromLocation('?room=practice', '').scenario.id).toBe('practice');
    expect(fromLocation('?room=practice', '#infirmary').scenario.id).toBe('infirmary');
    expect(fromLocation('', '#practice-ally')).toMatchObject({ scenario: { id: 'practice' }, ally: true });
    expect(fromLocation('?ally=1', '#court').ally).toBe(true);
    expect(fromLocation('?room=nowhere', '').scenario.id).toBe('opening');
    expect(fromLocation('?room=sanctum', '').scenario.id).toBe('opening');
    // the fights to rate begin in the hall, except by a link to one of them
    expect(fromLocation('', '#challenge').scenario.id).toBe('lobby');
    expect(fromLocation('?at=two-stones', '#challenge').scenario.id).toBe('challenge');
    // and back: the anchor a switch writes reads as the same place
    for (const s of SCENARIOS.filter((q) => q.id !== 'challenge')) for (const ally of [false, true]) expect(fromLocation('', hashFor(s, ally))).toMatchObject({ scenario: { id: s.id }, ally });
  });

  it('turns a room name from the network into a safe room', () => {
    expect(roomOf('practice')).toBe('practice');
    expect(roomOf('infirmary')).toBe('infirmary');
    expect(roomOf('survive')).toBe('opening');
    expect(roomOf('garbage')).toBe('opening');
    expect(roomOf(undefined)).toBe('opening');
    expect(scenarioOfRoom('practice').name).toBe('The practice ground');
  });

  it('a switch keeps exactly the seats that were taken: a pad on seat 2 does not conjure a wizard on seat 1', () => {
    const old = createWorld(7, 1);
    joinSeat(old, 2);
    const w = worldFor(old, 1, 'practice');
    expect([...w.seats.active]).toEqual([1, 0, 1, 0]);
    expect(w.bodies.kind[1]).toBe(KIND.none);
    expect(w.bodies.kind[2]).toBe(KIND.wizard);
    // the dev ally's seat stays, even before its bot has stepped
    expect([...worldFor(createWorld(7, 1), 2, 'practice').seats.active]).toEqual([1, 1, 0, 0]);
  });
});

describe('Esc', () => {
  it('clears a queue that holds runes, opens the menu on an empty one, and closes an open menu', () => {
    expect(escAction(false, 2)).toBe('clear');
    expect(escAction(false, 0)).toBe('open');
    expect(escAction(true, 0)).toBe('close');
    expect(escAction(true, 3)).toBe('close');
  });
  it('opens nothing when the queue went just before the press: that Esc was for the runes', () => {
    expect(escAction(false, 0, 100)).toBe('clear'); expect(escAction(false, 0, 900)).toBe('open'); expect(escAction(true, 0, 100)).toBe('close');
  });
  it('asks once more, on the same row, before a journey is thrown away', () => {
    expect(goesAhead(false, 'survive', undefined)).toBe(true);
    expect(goesAhead(true, 'survive', undefined)).toBe(false); expect(goesAhead(true, 'survive', 'practice')).toBe(false); expect(goesAhead(true, 'survive', 'survive')).toBe(true);
  });

  it('maps arrows, WASD, Enter, Space and Backspace', () => {
    expect(['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'ArrowLeft', 'ArrowRight', 'Enter', 'Space', 'Backspace', 'KeyQ'].map(keyToNav))
      .toEqual(['up', 'up', 'down', 'down', 'left', 'right', 'select', 'select', 'back', null]);
  });
});

describe('menu navigation', () => {
  const items = (...en: boolean[]): NavItem[] => en.map((enabled) => ({ enabled }));
  const at = (): NavState => ({ section: 0, focus: 'tabs', item: 0 });

  it('moves between tabs with wrap-around; select on an itemless tab is the tab itself (Resume)', () => {
    const st = at();
    expect(navigate(st, 'up', 5, [])).toEqual({ kind: 'none' });
    expect(st.section).toBe(4);
    navigate(st, 'down', 5, []);
    expect(st.section).toBe(0);
    expect(navigate(st, 'select', 5, [])).toEqual({ kind: 'tab' });
    expect(navigate(st, 'back', 5, [])).toEqual({ kind: 'close' });
  });

  it('enters a section on its first enabled item, skips greyed ones, and activates', () => {
    const st = at(), list = items(false, true, false, true);
    navigate(st, 'right', 5, list);
    expect(st).toMatchObject({ focus: 'items', item: 1 });
    navigate(st, 'down', 5, list);
    expect(st.item).toBe(3);
    navigate(st, 'down', 5, list);
    expect(st.item).toBe(3); // the end: stays
    navigate(st, 'up', 5, list);
    expect(st.item).toBe(1);
    expect(navigate(st, 'select', 5, list)).toEqual({ kind: 'activate', item: 1 });
    navigate(st, 'back', 5, list);
    expect(st.focus).toBe('tabs');
  });

  it('left and right adjust a setting instead of leaving it', () => {
    const st: NavState = { section: 4, focus: 'items', item: 0 }, list: NavItem[] = [{ enabled: true, adjustable: true }];
    expect(navigate(st, 'left', 5, list)).toEqual({ kind: 'adjust', item: 0, by: -1 });
    expect(navigate(st, 'right', 5, list)).toEqual({ kind: 'adjust', item: 0, by: 1 });
    expect(st.focus).toBe('items');
  });

  it('right opens an item\'s parts, left closes them, and left again leaves for the tabs', () => {
    const st: NavState = { section: 1, focus: 'items', item: 0 };
    const shut: NavItem[] = [{ enabled: true, unfolded: false }, { enabled: true }], open: NavItem[] = [{ enabled: true, unfolded: true }, { enabled: true }];
    expect(navigate(st, 'right', 5, shut)).toEqual({ kind: 'fold', item: 0 });
    expect(navigate(st, 'right', 5, open)).toEqual({ kind: 'none' });
    expect(navigate(st, 'left', 5, open)).toEqual({ kind: 'fold', item: 0 });
    expect(navigate(st, 'back', 5, open)).toEqual({ kind: 'none' });
    expect(st.focus).toBe('tabs'); // back never folds
    st.focus = 'items';
    navigate(st, 'left', 5, shut);
    expect(st.focus).toBe('tabs');
  });

  it('a section with nothing enabled stays on the tabs', () => {
    const st = at();
    navigate(st, 'right', 5, items(false, false));
    expect(st.focus).toBe('tabs');
  });
});

describe('the menu on a gamepad', () => {
  const pad = (pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): PadState => {
    const buttons: boolean[] = [];
    for (const b of pressed) buttons[b] = true;
    return { buttons, axes };
  };

  it('Start toggles the menu once per press; A selects, B goes back', () => {
    expect(padMenuKeys(pad(), pad([PAD.START]))).toEqual(['menu']);
    expect(padMenuKeys(pad([PAD.START]), pad([PAD.START]))).toEqual([]); // held: nothing more
    expect(padMenuKeys(null, pad([PAD.A]))).toEqual(['select']);
    expect(padMenuKeys(pad(), pad([PAD.B]))).toEqual(['back']);
  });

  it('the D-pad and the left stick move, once per push', () => {
    expect(padMenuKeys(pad(), pad([PAD.DOWN]))).toEqual(['down']);
    expect(padMenuKeys(pad(), pad([], [0, -0.9, 0, 0]))).toEqual(['up']);
    expect(padMenuKeys(pad([], [0, -0.9, 0, 0]), pad([], [0, -0.95, 0, 0]))).toEqual([]);
    expect(padMenuKeys(pad(), pad([], [0.9, 0, 0, 0]))).toEqual(['right']);
    expect(padMenuKeys(pad(), pad([], [0.3, 0.3, 0, 0]))).toEqual([]); // a light tilt isn't a push
  });
});

describe('keys shared between the menu and the game', () => {
  it('the number keys switch scenarios from the menu too, offline and when not typing a room code', () => {
    expect(menuScenarioKey('Digit1', false, false)?.id).toBe('practice');
    expect(menuScenarioKey('Digit1', true, false)).toBeUndefined(); // typing the code
    expect(menuScenarioKey('Digit1', false, true)).toBeUndefined(); // online: the host picks from the list
    expect(menuScenarioKey('KeyQ', false, false)).toBeUndefined();
  });
});
