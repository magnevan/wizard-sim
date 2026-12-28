/**
 * What stands in the yard behind a village's house, told by who lives there. village.mjs fences the yard, deals each house one of these
 * and lays it. To add one is to add an entry here: `node tools/wilds/region-scene.mjs landb13675bf` then lays it like the others.
 *
 * Everything is in u from the middle of the house's back wall: [s along the wall, t away from it]. The yard is `wide` u or more across and
 * DEEP u deep, with a rail fence round it; its way in is by the house's corner on the side where s is above 0, 3 u wide, so keep
 * that corner free. Half the yards are laid mirrored (s and turns change sign).
 *   `for`: only these buildings (village-<name>); any house if left out.   `wide`: u across that it needs.
 *   `things`: [piece, s, t, turn = 0, scale = 1]. Turn 0 has its front to the house; clockwise, in degrees.
 *   `worn`: ground trodden bare, [width in u, ...points [s, t]]. Every yard has the way in from the corner already.
 */
export const DEEP = 8.6;
export const YARDS = {
  greens: { wide: 11.5, things: [['dress.cabbage-bed', -2.7, 6], ['dress.cabbage-bed', 2.7, 6]], worn: [[1.5, [-3, 3.6], [3, 3.6]]] },
  bed: { wide: 9, things: [['dress.cabbage-bed', -1, 6], ['dress.herb-pots', -3.4, 1.8]], worn: [] },
  washing: { wide: 9, things: [['dress.washing-line', -0.6, 5.6], ['dress.wash-tub', -2.6, 2.4], ['dress.baskets', 2.6, 6.6]], worn: [[2.4, [-2.4, 3.2], [1, 4]]] },
  wood: { wide: 9, things: [['dress.firewood', -3, 6.4, 20], ['dress.firewood', -0.4, 6.9, 160], ['dress.sawhorse', -2.6, 3], ['dress.chopping-block', 1.4, 4.6]], worn: [[3, [-1.6, 4], [1, 4.4]]] },
  bees: { wide: 11.5, things: [['dress.straw-hives', -3.4, 6.6], ['dress.straw-hives', -0.4, 6.8, 8], ['dress.cabbage-bed', 3.2, 6.4]], worn: [] },
  turf: { wide: 9, things: [['dress.turf-stack', -2.6, 6.2, 12], ['dress.handcart', 0.8, 5.4, 70], ['dress.baskets', -3, 2]], worn: [[2.2, [-1.6, 4.4], [1.6, 3.6]]] },
};
