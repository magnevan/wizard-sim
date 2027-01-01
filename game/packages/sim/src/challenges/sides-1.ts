import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind side by side, `gap` u apart, the middle one at x, y; `up`: one behind the other up the screen instead, for who walks in from a side. */
const row = (who: Foe, n: number, x: number, y: number, gap: number, up = false): Foes[] => Array.from({ length: n }, (_, k): Foes => { const o = Math.round((k - (n - 1) / 2) * gap * 10) / 10; return up ? [who, x, y + o] : [who, x + o, y]; });
/** `n` of a kind on a bow round the place's middle, `r` u off up and down the screen and a third farther to the sides, `gap` degrees apart, the middle one at `at` degrees (0: right, 90: down the screen). */
const bow = (who: Foe, n: number, at: number, r: number, gap: number): Foes[] => Array.from({ length: n }, (_, k): Foes => { const a = ((at + (k - (n - 1) / 2) * gap) * Math.PI) / 180; return [who, Math.round(Math.cos(a) * r * 13) / 10, Math.round(Math.sin(a) * r * 10) / 10]; });

/**
 * Small fights whose enemies don't let themselves be gathered on one side of you, where running circles costs more than in the fights in steps.
 * why: design/2027-01-01-threats-from-more-than-one-side
 */
export const SIDES_1: Round = {
  made: '2027-01-01', by: 'Claude', fights: [
    {
      id: 'bows-all-round', name: 'Five bows', place: 'verge', start: [0, 4], sudden: true,
      groups: [{ who: row('archer', 5, 0, -11, 4) }, { at: 7, who: [...row('archer', 3, -24, 4, 4, true), ...row('skeleton', 2, 24, 4, 3, true)] }, { at: 15, who: [...row('archer', 3, 24, 4, 4, true), ...row('skeleton', 2, -24, 4, 3, true)] }],
      aim: { feel: 'Tested', most: 'far', beside: 'escape' },
      guess: { looks: 2, hard: 3, fun: 3, choice: 'Deal with the bows in front while more walk in on both sides, or move on before you are between them.', why: 'Archers in waves around you, as the user suggested. The wizard at their level won 32 of 32 and lost half a health bar. They keep more bodies on more sides of you than the fights in steps, but there are few at a time.' },
    },
    {
      id: 'pack-around', name: 'Bones all round', place: 'verge', start: [0, 0], sudden: true,
      groups: [{ who: [...[30, 150, 270].flatMap((a) => bow('skeleton', 4, a, 12, 8)), ['dead knight', 0, 8.5], ...bow('dead knight', 1, 210, 13, 0), ...bow('archer', 3, 330, 13, 16)] }],
      aim: { feel: 'Stretched', most: 'escape', beside: 'room' },
      guess: { looks: 4, hard: 4, fun: 3, choice: 'Burn a way out through the skeletons, or stand and ward while they leap and the knights charge.', why: 'A wizard who only ran circles here lost 1.5 health bars in 10 s, against 0.3 to 0.8 in most of the fights the user won, and skeletons leap at who runs. The wizard at their level won 24 of 32.' },
    },
    {
      id: 'front-and-sides', name: 'Two knights and their bows', place: 'verge', start: [0, 5.5], sudden: true,
      rocks: [[-13, -3, -6, -3], [6, -3, 13, -3]],
      groups: [{ who: [...row('archer', 4, 0, -12, 4), ...row('dead knight', 2, 0, -9, 7)] }, { at: 10, who: [...row('skeleton', 4, -24, 5, 2, true), ...row('skeleton', 4, 24, 5, 2, true)] }],
      aim: { feel: 'Tested', most: 'escape', beside: 'react' },
      guess: { looks: 3, hard: 3, fun: 4, choice: 'Push through the front before its sides close, or give up your ground to keep them all ahead of you.', why: "A front that has you busy and skeletons from both sides ten seconds later, with two stones in the way of running. The wizard at the user's level won 24 of 32 and lost a health bar. The user's best-liked fights also had stones and a second group from the sides." },
    },
  ],
};
