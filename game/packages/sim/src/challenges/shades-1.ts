import type { Foe, Foes, Round } from './challenge';

/** `n` of a kind round x, y: `far` u from it, evenly, beginning at the top. */
const ring = (who: Foe, n: number, x: number, y: number, far: number): Foes[] => Array.from({ length: n }, (_, k): Foes => {
  const a = ((k + 0.5) / n) * 2 * Math.PI;
  return [who, Math.round((x + Math.sin(a) * far) * 10) / 10, Math.round((y - Math.cos(a) * far) * 10) / 10];
});

/** The three shades, each alone first and then together: what running is worth against somebody who means to be where you run to. why: design/2027-01-02-shades-turn-running-against-you */
export const SHADES_1: Round = {
  made: '2027-01-02', by: 'Claude',
  fights: [
    {
      id: 'smoke-in-the-grass', name: 'Smoke in the grass', place: 'verge', start: [0, 2], sudden: true, night: true,
      groups: [{ who: ring('shade', 6, 0, -12, 3) }],
      aim: { feel: 'Tested', most: 'react', beside: 'habit' },
      guess: { looks: 2, hard: 3, fun: 4, choice: 'Spend spells on the smoke, or wait until one stands up, step back out of its reach and hit it then.', why: 'On the page with dots a wizard who read them lost little, and one who ran circles was struck as often as one who stood still. The scripted wizard won 8 of 8 for 0.3 of a health bar.' },
    },
    {
      id: 'dark-footprints', name: 'Dark footprints', place: 'crossroads', start: [0, 2], sudden: true, night: true,
      groups: [{ who: ring('follower', 7, 0, -12, 3) }],
      aim: { feel: 'Clever', most: 'escape', beside: 'habit' },
      guess: { looks: 3, hard: 2, fun: 4, choice: 'They come where you walked: run a line and burn it behind you, and mind where your own circle closes.', why: 'They come one behind the other, which suits every spell with a line. I guess the trick is found soon and then feels good. The scripted wizard won 7 of 8 for 0.5 of a health bar.' },
    },
    {
      id: 'the-long-arm', name: 'The long arm', place: 'glade', start: [0, 2], sudden: true, night: true,
      groups: [{ who: [['tall shade', -4, -12], ...ring('shade', 3, 4, -12, 2)] }, { left: 1, who: [['tall shade', 24, -2], ['shade', 25, -7], ['shade', 26, -4]] }],
      aim: { feel: 'Tested', most: 'escape', beside: 'react' },
      guess: { looks: 3, hard: 3, fun: 3, choice: 'In close to the tall one, where its arm goes by, or far off, with the others about you either way.', why: 'The arm alone is easy to learn. The smoke beside it is what makes the step in cost something. The scripted wizard won 8 of 8 for 0.5 of a health bar.' },
    },
    {
      id: 'three-kinds-of-dark', name: 'Three kinds of dark', place: 'verge', start: [0, 2], sudden: true, night: true, roams: true,
      groups: [{ who: [['tall shade', 0, -14], ...ring('shade', 4, -3, -11, 2.5)] }, { left: 2, at: 25, who: [['follower', 24, -2], ['follower', 25, 0], ['follower', 26, 2], ['follower', 27, 4], ['shade', 24, 6]] }, { left: 2, at: 55, who: [['shade', -24, -2], ['shade', -25, 2], ['shade', -26, -5], ['follower', -27, 5], ['follower', -28, 3]] }],
      aim: { feel: 'Stretched', most: 'escape', beside: 'react' },
      guess: { looks: 4, hard: 5, fun: 4, choice: 'Which to end first: the chain behind you, the smoke beside you, or the arm that shuts the way.', why: 'On the page the three together beat a wizard who ran circles in 7 of 12 tries and one who read them in none. The scripted wizard won 3 of 8 for 1.3 health bars.' },
    },
  ],
};
