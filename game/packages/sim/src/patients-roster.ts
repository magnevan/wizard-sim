/**
 * Bram, and who comes to the freed well from the road (patients.ts). A patient's place in this list is their slot in the world's state, and
 * their id is what a save keeps, so neither changes: new people go at the end. The names are placeholders until the
 * script stage. Spots are u from the well.
 */
export interface Patient {
  readonly id: string;
  readonly name: string;
  /** The live model they are drawn with (client view3d/patients.ts). */
  readonly model: string;
  /** What they fought with, by the name of the model's prop: in hand on their feet, on the ground beside them while they are down. */
  readonly carries?: 'soldier-shield' | 'soldier-bow';
  /** They are sinking: whoever isn't healed in time passes out. */
  readonly sinking: boolean;
  /** They come only with this many wizards. */
  readonly wizards: number;
  /** Where they lie or sit down, and where they stand once mended. */
  readonly spot: readonly [number, number];
  readonly stand: readonly [number, number];
  /** u behind the first of them on the road, so that the sinking ones all sit down at once, and the rest just after. */
  readonly back: number;
  /** The way in, from the end of the road (WAY_IN) to the spot. */
  readonly way: readonly (readonly [number, number])[];
  /** Sinking: the cot a nurse takes them to (its kit scene id), and the way there; its last point is the cot's foot. */
  readonly cot?: `cot-${'n1' | 'n2'}-${number}`;
  readonly toCot?: readonly (readonly [number, number])[];
}

const sitter = (id: string, name: string, model: string, wizards: number, back: number, x: number, y: number): Patient =>
  ({ id, name, model, sinking: false, wizards, back, spot: [x, y], stand: [x, y], way: [] });

export const PATIENTS: readonly Patient[] = [
  // the yard's old soldier, alone on a stretcher in the open, by the nearest tent with a row of the hurt (camp.ts)
  { id: 'old', name: 'Bram', model: 'old-soldier', sinking: false, wizards: 1, back: 0, spot: [-21.2, 4.3], stand: [-21.2, 4.3], way: [] },
  { id: 'shield', name: 'Maren', model: 'wounded2', carries: 'soldier-shield', sinking: true, wizards: 1, back: 0, spot: [-10, 8.5], stand: [-6.8, 6.2],
    way: [[4, 6.6], [-4, 7]], cot: 'cot-n1-3', toCot: [[-11.5, 4], [-15, -1], [-17, -4], [-17.8, -7.5], [-17, -10.2]] },
  { id: 'archer', name: 'Tobin', model: 'wounded', carries: 'soldier-bow', sinking: true, wizards: 1, back: 12, spot: [13, 1], stand: [7.2, -0.6],
    way: [], cot: 'cot-n2-1', toCot: [[15, -6.5], [16.3, -10.2]] },
  { id: 'third', name: 'Edda', model: 'wounded2', sinking: true, wizards: 3, back: 4, spot: [7, -7.2], stand: [9.4, -4.4],
    way: [[12, 5]], cot: 'cot-n2-2', toCot: [[11.5, -5.8], [17, -7], [19.4, -10.4]] },
  // the rest sit down in a bunch, the first three close enough for one ring
  sitter('wick', 'Wick', 'wounded', 1, 16, 5.4, 9.2),
  sitter('joss', 'Joss', 'young-soldier', 1, 17.5, 7.6, 8.6),
  sitter('hanne', 'Hanne', 'wounded2', 1, 19, 6.4, 11.2),
  sitter('rolf', 'Rolf', 'wounded', 2, 20.5, 8.7, 10.6),
  sitter('corin', 'Corin', 'wounded2', 2, 22, 3.6, 10.9),
  sitter('perrin', 'Perrin', 'wounded', 3, 23.5, 9.8, 8.6),
  sitter('bette', 'Bette', 'young-soldier', 4, 25, 3.4, 8.7),
  sitter('anselm', 'Anselm', 'wounded2', 4, 26.5, 8.3, 12.6),
];

/** The place of the old soldier in PATIENTS. */
export const OLD = 0;
