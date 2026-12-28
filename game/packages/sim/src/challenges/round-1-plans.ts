import type { Round } from './challenge';

/** Six groups on which scripted wizards with different plans did differently: six plans, 24 tries each, a ward up from the start. */
export const PLANS_1: Round = {
  made: '2026-12-28', by: 'the trial of plans',
  fights: [
    {
      id: 'two-menders', name: 'A brute with two at his back', place: 'glade', sees: 7,
      groups: [{ who: [['brute', 9, 0], ['goblin', 9, -1.7], ['goblin', 9, 1.7], ['shaman', 12.5, -0.8, 'life'], ['shaman', 12.5, 0.8, 'life']] }],
      guess: { looks: 3, hard: 4, fun: 4, choice: 'Go past the brute to the two who mend him, or fight what is in front of you.', why: 'Going for the menders the script never fell; fighting whoever was nearest it fell in 58 of 100.' },
    },
    {
      id: 'open-ends', name: 'A passage open at both ends', place: 'verge', sees: 7,
      rocks: [[-16, -3, -8, -3], [-8, -3, 0, -3], [0, -3, 8, -3], [8, -3, 16, -3], [-16, 3, -8, 3], [-8, 3, 0, 3], [0, 3, 8, 3], [8, 3, 16, 3]],
      groups: [{ who: [['goblin', 9, -1.3], ['goblin', 9, 0], ['goblin', 9, 1.3], ['archer', 12, -0.7], ['archer', 12, 0.7], ['goblin', -9, -1.3], ['goblin', -9, 0], ['goblin', -9, 1.3], ['archer', -12, -0.7], ['archer', -12, 0.7]] }],
      guess: { looks: 3, hard: 5, fun: 3, choice: 'Run in at the archers of one end, or stay in the middle and be shot at from both.', why: 'Running in at one end the script fell in 41 of 100, keeping its distance in 87. A ward alone was not enough.' },
    },
    {
      id: 'hooks-in-front', name: 'Hooks in front, bows behind', place: 'timber', sees: 7,
      groups: [{ who: [['grabber', -9, -0.7], ['grabber', -9, 0.7], ['goblin', -9, -2], ['goblin', -9, 2], ['archer', -12, -2], ['archer', -12, -0.7], ['archer', -12, 0.7], ['archer', -12, 2]] }],
      guess: { looks: 4, hard: 3, fun: 3, choice: 'Shoot the archers from a distance while the hooks come for you, or run in among them.', why: 'Shooting from a distance the script fell in 4 of 100, running in in 41.' },
    },
    {
      id: 'drummer-between', name: 'Half of them on each side', place: 'village', sees: 7,
      groups: [{ who: [['brute', 9, 0], ['goblin', 9, -1.6], ['goblin', 9, 1.6], ['goblin', 10.3, 1.6], ['drummer', -12, 0], ['goblin', -9, -1.3], ['goblin', -9, 0], ['goblin', -9, 1.3]] }],
      guess: { looks: 4, hard: 2, fun: 3, choice: 'Silence the drummer first, or keep moving round them all.', why: 'Going for the drummer the script fell in 0 to 12 of 100, circling them in 20.' },
    },
    {
      id: 'two-brutes', name: 'Two big ones', place: 'glade', sees: 7,
      groups: [{ who: [['brute', 9, -1.2], ['brute', 9, 1.2], ['goblin', 9, -2.9], ['goblin', 9, 2.9], ['goblin', 10.6, -2.9], ['goblin', 10.6, 2.9]] }],
      guess: { looks: 4, hard: 3, fun: 2, choice: 'Stay close and walk round a brute, where his blows seldom land, or back away from him.', why: 'Circling close the script fell in 4 of 100, backing off in 50. Why is not known, so this is the least certain guess here: it may only be a hole in how the brute strikes.' },
    },
    {
      id: 'dozen', name: 'A dozen goblins', place: 'town', sees: 7,
      groups: [{ who: [-9, -10.3, 9, 10.3].flatMap((x) => [-1.3, 0, 1.3].map((y) => ['goblin', x, y] as const)) }],
      guess: { looks: 3, hard: 1, fun: 4, choice: 'None, on purpose: this one asks whether a crowd to blow up is fun by itself.', why: 'Every plan won, for a tenth to four tenths of its health.' },
    },
  ],
};
