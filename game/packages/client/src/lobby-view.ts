/**
 * Where the lobby's picture is taken from and where its wizards stand: shared by the live wizards (lobby-scene.ts) and
 * the script that photographs the start court behind them (scripts/lobby-art.mjs), so the two line up. Units are the
 * game's (u), from `at`: x right, y up, z toward the camera.
 */
export const VIEW = {
  /** The spot in the start court (the `opening` room) that everything here is measured from. */
  at: [347, 0, 170],
  /** The picture's shape; the page crops it, never stretches it. */
  w: 1600, h: 900, fov: 32,
  cam: [-1.6, 3.0, 11.4], look: [-1.6, 1.95, -14],
  /** How far right the picture's middle is moved (px of w), so the party stands left of the panel. */
  shift: 345,
  /** The part of the picture the party is in (px of it), which the page keeps in sight. */
  party: { x: 20, w: 900 },
  /** The part the wizards are drawn over: the party and its shadows. */
  drawn: { x: 0, y: 200, w: 1140, h: 700 },
  /** The way to the sun: from the front left, so faces are lit and shadows fall behind. */
  sun: [-0.5, 0.7, 0.62],
} as const;

/** Each seat's spot and turn (radians, positive toward the picture's left), in seat order. */
export const SPOTS: readonly { x: number; z: number; turn: number }[] = [
  { x: -3.85, z: -1.2, turn: 0.1 }, { x: -2.2, z: -2.2, turn: 0 }, { x: -0.55, z: -1.3, turn: -0.12 }, { x: 1.05, z: -2.1, turn: -0.1 },
];
/** The trunk the third wizard sits on: in the photograph. */
export const TRUNK = { x: -0.55, z: -1.82, turn: 0.12 };

/** Where a spot on the court's ground is in the picture (px of it). The camera looks straight up the court, so only its pitch counts. */
export function onPicture(p: { x: number; z: number }): { x: number; y: number } {
  const [cx, cy, cz] = VIEW.cam, pitch = Math.atan2(VIEW.look[1] - cy, cz - VIEW.look[2]);
  const f = VIEW.h / 2 / Math.tan((VIEW.fov * Math.PI) / 360), ahead = cz - p.z;
  const depth = ahead * Math.cos(pitch) - cy * Math.sin(pitch), up = -cy * Math.cos(pitch) - ahead * Math.sin(pitch);
  return { x: VIEW.w / 2 - VIEW.shift + (f * (p.x - cx)) / depth, y: VIEW.h / 2 - (f * up) / depth };
}
