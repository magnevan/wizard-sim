/**
 * What a recording is watched on (main.ts): the game's own characters (view3d/bodies.ts) and spell effects (view3d/spells3d.ts) at the
 * game's camera, on a plain field in place of the room's scene. The scene is most of what the game downloads and compiles, and none of
 * how a fight goes: what blocks anybody is drawn as plain stones, from the same walls the sim has.
 * why: code/2026-12-30-recordings-are-replays
 */
import * as THREE from 'three';
import { AIM_UNIT, KIND, MAX_BODIES, MAX_SEATS, QUEUE_MAX, challengeNow, chiefOf, HOUR, isDark, moment, townLamp, hasTwist, type PlayerInput, type World } from '@wizard-sim/sim';
import * as X from '../art/px';
import { liveModel, setLiveClock } from '../art/model-pose';
import { Captions } from '../captions';
import { HudCore } from '../hud-core';
import { FriendRunes } from '../friend-runes';
import { PaintedHud } from '../painted-hud';
import { SelfMarks } from '../self-marks';
import { Bodies3D } from '../view3d/bodies';
import { BodyTrack, modelOf } from '../view3d/bodies-track';
import { ChairView, chairBodyFx } from '../view3d/chair';
import { DeadRise } from '../view3d/dead-rise';
import { Dashes } from '../view3d/dash';
import { Camera3D, FOV, PITCH, VIEW_H } from '../view3d/camera3d';
import { EnemyMagicView } from '../view3d/enemy-magic';
import { fxTexReady } from '../view3d/fx/tex-ready';
import { HudMarks, overBar, overHead } from '../view3d/hud-marks';
import { HurlView } from '../view3d/hurl';
import { MomentView, momentBodyFx, momentShows } from '../view3d/moment-view';
import { sceneX, sceneZ, setSceneOrigin, simX, simY } from '../view3d/scene-map';
import { ShadesView, hasShades } from '../view3d/shades';
import { Stillness, between } from '../view3d/stillness';
import { Spells3D } from '../view3d/spells3d';
import { TownLamps, townLamps } from '../view3d/town-lamps';
import { IndoorLight } from '../view3d/indoor-light';
import { PlaceView, lookOf, moodOf } from '../view3d/places';
import { PostView } from '../view3d/post';
import { MOODS, applyMood, nightK, skyOf, sunAt, type Mood } from '../world/mood';
import { SetPieceView } from '../view3d/set-piece';
import { paintRoof } from '../view3d/roof-marker';
import { TwistView } from '../view3d/twists';
import { GangView, gangBodyFx } from '../view3d/gang';
import { highwaymanBodyFx } from '../view3d/highwayman-moves';
import { WarDrums, hasDrum } from '../view3d/war-drums';
import { loadKitArt, useKitArt } from '../world/kit-render';
import { setHour } from '../world/hours';
import { setGrade } from '../view3d/fx/stage';
import { setupStage } from '../world/stage-lights';
import grassUrl from '../../../../content/generated/textures/lawn.png?url';

/** u of ground a narrow screen shows across, at the least: a phone held upright is taken further back for it. */
const ACROSS = 21;
/** How tall a view must be (u, Camera3D.viewH) to show that much on a screen `aspect` as wide as it is tall. */
export const across = (aspect: number): number => ACROSS / (aspect * Math.sin(PITCH));
/** How near and how far the view may be brought, times its own distance. */
export const ZOOM = [0.45, 1.8] as const;
/** The field (u), and the u one tile of its grass covers. */
const FIELD = 240, TILE = 9;
/** Only stones this near the view's middle are drawn (u). */
const NEAR = 60;
/** The shadow town's lamp, as the kit names it. */
const LAMP = 'iron-street-lamp';
/** A wizard who goes further than this in a tick has blinked. */
const JUMP = 1.5;

/** A material's name that is the same each time this build runs, for the list of those a recording draws with: a hash of what its shader is made from. */
function wears(m: THREE.Material): string {
  const { vertexShader: v = '', fragmentShader: f = '', defines = {} } = m as THREE.ShaderMaterial;
  let h = 5381;
  for (const s of [m.type, m.name, v, f, JSON.stringify(defines), m.customProgramCacheKey()]) for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const flat = { heightAt: () => 0, hitGround: () => null, loadedAt: 0 };

/** What main.ts plays a recording on. */
export interface Watched {
  readonly renderer: THREE.WebGLRenderer;
  resize(): void;
  /** Another fight. */
  begin(w: World, seat: number): void;
  /** The world was put to another moment of this one. */
  jumped(w: World): void;
  beforeStep(w: World): void;
  afterStep(w: World): void;
  /** Pose everybody without a picture, on the way to a moment. */
  pass(w: World): void;
  draw(w: World, alpha: number, dt: number, aim: PlayerInput): void;
  zoomBy(k: number): void;
}

export class Stage implements Watched {
  readonly renderer: THREE.WebGLRenderer;
  /** What the viewer brought the view nearer or further by. */
  zoom = 1;
  private readonly scene = new THREE.Scene();
  private readonly sun: THREE.DirectionalLight;
  private readonly camera = new Camera3D(flat);
  private readonly bodies: Bodies3D;
  private readonly spells: Spells3D;
  private readonly hurls = new HurlView();
  private drums: WarDrums | null = null;
  private twists: TwistView | null = null;
  private gang: GangView | null = null;
  private post: PostView | null = null;
  private piece: SetPieceView | null = null;
  private places: PlaceView | null = null;
  private indoorLight: IndoorLight | null = null;
  /** The light of a fight's own place, while one is drawn, or the night's. */
  private own: Mood | null = null;
  /** Which light it is: a mood's name, `day` or `night`. */
  private light = 'day';
  /** Is it dimmed for a fight under ground, and the sun and sky as they are without. */
  private under = false; private was: [number, number] | null = null;
  private risen: DeadRise | null = null;
  private magic: EnemyMagicView | null = null;
  private shades: ShadesView | null = null;
  private lamps: TownLamps | null = null;
  private chair: ChairView | null = null;
  /** While the fight stands still the view goes in on whoever acts, as in the game: without it a recording seems to have stopped. */
  private readonly near: MomentView;
  /** Whether there is something to go in on: what belongs to the room's scene isn't on the field. */
  private seen = true;
  private readonly spoken: Captions;
  private readonly field: THREE.Mesh;
  private stones: THREE.InstancedMesh | null = null;
  private readonly hudCanvas = document.createElement('canvas');
  private readonly art = X.canvas(1, 1);
  private readonly marks = new HudMarks();
  private core = new HudCore(0);
  private readonly self: SelfMarks;
  private readonly friends: FriendRunes;
  /** The runes of the wizard that is followed, as the game shows them, and the height they take (CSS px). */
  private readonly paint: PaintedHud;
  private foot = 0;
  /** Blinks run by the body, as in the game. */
  private readonly dash = new Dashes();
  private readonly prevX = new Float64Array(MAX_BODIES);
  private readonly prevY = new Float64Array(MAX_BODIES);
  private readonly prevKind = new Uint8Array(MAX_BODIES);
  private base = 1; private w = 1; private h = 1; private last = 0;

  /** After `ready()`: the effects read their painted textures as they are made. */
  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.info.autoReset = false;
    this.renderer.domElement.className = 'world';
    host.append(this.renderer.domElement, this.hudCanvas);
    this.sun = setupStage(this.renderer, this.scene);
    // (the game's reach 45 u and are 4096 across: too much for a phone, and nothing here is as tall as its walls)
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28 }); this.sun.shadow.camera.updateProjectionMatrix();
    setSceneOrigin({ w: 0, h: 0 });
    this.field = this.layField();
    this.bodies = new Bodies3D(this.scene);
    this.spells = new Spells3D(this.scene, (x, z) => this.places?.ground(simX(x), simY(z)) ?? 0);
    this.spells.nudge = this.dash;
    this.friends = new FriendRunes(host);
    this.self = new SelfMarks(host);
    this.paint = new PaintedHud(host); this.paint.watched = true;
    this.near = new MomentView(host, true); this.spoken = new Captions(host);
    this.marks.over = (s) => (s === this.seat ? Math.max(0, this.self.room / this.base - 6) : this.friends.room[s] / this.base);
  }

  static ready(): Promise<void> { return fxTexReady(); }
  load(): Promise<void> { return this.spells.load(); }

  private layField(): THREE.Mesh {
    const map = new THREE.TextureLoader().load(grassUrl);
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.repeat.setScalar(FIELD / TILE);
    // (lighter and darker patches, wider than a tile, so that the tiles aren't seen)
    const geo = new THREE.PlaneGeometry(FIELD, FIELD, 96, 96), at = geo.attributes.position, col = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i), k = 0.9 + 0.09 * Math.sin(x * 0.21 + 1.3 * Math.sin(y * 0.13)) + 0.07 * Math.sin(y * 0.29 + 1.7 * Math.sin(x * 0.17));
      col[i * 3] = k * 0.86; col[i * 3 + 1] = k * 0.86; col[i * 3 + 2] = k;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.95 }));
    m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  /** The room's own walls near (x, y), as stones. */
  private layStones(w: World, x: number, y: number): void {
    const t = w.terrain, at: THREE.Matrix4[] = [], o = new THREE.Object3D();
    for (let k = 0; k < t.n; k++) {
      const mx = (t.x1[k] + t.x2[k]) / 2, my = (t.y1[k] + t.y2[k]) / 2, dx = t.x2[k] - t.x1[k], dy = t.y2[k] - t.y1[k], long = Math.hypot(dx, dy);
      if (t.bank[k] || Math.hypot(mx - x, my - y) > NEAR) continue;
      const n = Math.max(1, Math.round(long / 1.1));
      for (let q = 0; q < n; q++) {
        const u = (q + 0.5) / n, r = 0.55 + 0.25 * Math.abs(Math.sin(k * 7.1 + q * 3.7));
        o.position.set(sceneX(t.x1[k] + dx * u), r * 0.35, sceneZ(t.y1[k] + dy * u)); o.rotation.set(k + q, k * 1.7 + q, q); o.scale.set(r * 1.15, t.low[k] ? r * 0.5 : r, r); o.updateMatrix();
        at.push(o.matrix.clone());
      }
    }
    this.stones?.removeFromParent(); this.stones?.geometry.dispose();
    this.stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x8d8778, roughness: 0.95, flatShading: true }), Math.max(1, at.length));
    this.stones.count = at.length; at.forEach((m, i) => this.stones!.setMatrixAt(i, m));
    this.stones.castShadow = this.stones.receiveShadow = true; this.stones.frustumCulled = false;
    this.scene.add(this.stones);
  }

  /** The models of whoever is in `w` now, asked for: the recording's first run through finds them all before it is shown. */
  readonly models = (() => {
    const track = new BodyTrack(), asked = new Map<string, Promise<unknown>>();
    const see = (w: World): void => {
      // (the shadow town's lamps are the one thing of the scene that decides how a fight goes: no shade comes into their light)
      if (townLamp(w, 0) && !asked.has(LAMP)) asked.set(LAMP, import('../view3d/kit-assets').then(({ KIT_URLS }) => { useKitArt({ urls: KIT_URLS, models: [LAMP], textures: [] }); return loadKitArt(); }));
      const look = lookOf(w);
      if (look && !asked.has(look)) asked.set(look, (this.places ??= new PlaceView(this.scene, this.spells.stage)).prepare(w));
      if (!this.chair && chiefOf(w) >= 0) { this.chair = new ChairView(this.scene); asked.set('the chair', this.chair.ready); }
      for (let i = 0; i < MAX_BODIES; i++) {
        const slug = w.bodies.kind[i] ? modelOf(track.rigState(w, i, 0, 0)) : null;
        if (!slug || asked.has(slug)) continue;
        const p = liveModel(slug); p.catch(() => {});   // (told by all())
        asked.set(slug, p);
      }
    };
    return { see, all: () => Promise.all(asked.values()) };
  })();

  /** Compile what `used` names (usedNow, noted while the recording was made); with no list each compiles as it first shows. */
  async warm(used: ReadonlySet<string> | null, ready: (k: number) => void): Promise<void> {
    await this.spells.warmOnly(this.renderer, this.scene, this.camera.cam, (m) => used?.has(wears(m)) ?? false, (done, of) => ready(done / Math.max(1, of)));
  }
  /** The materials that have been drawn with, by name (wears). */
  usedNow(into: Set<string>): void {
    for (const s of [this.scene, this.spells.stage.scene, this.spells.stage.distort]) s.traverse((o) => { for (const m of [(o as THREE.Mesh).material ?? []].flat()) if ((this.renderer.properties.get(m) as { currentProgram?: unknown }).currentProgram) into.add(wears(m)); });
  }

  /** A stamp of a picture with hardly a shadow, for going through a recording fast (scripts/make-recording.mjs). */
  small(): void {
    this.renderer.setPixelRatio(0.15); this.sun.shadow.mapSize.set(128, 128); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    this.spells.stage.samples = 0; this.resize();
  }

  resize(): void {
    this.w = Math.max(1, this.host.clientWidth); this.h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(this.w, this.h, false); this.camera.resize(this.w, this.h);
    this.base = Math.max(1, Math.floor(this.h / 270));
    this.hudCanvas.width = this.w; this.hudCanvas.height = this.h;
    this.art.c.width = Math.ceil(this.w / this.base); this.art.c.height = Math.ceil(this.h / this.base);
    this.art.x.imageSmoothingEnabled = false; this.art.x._fs = null;
    this.self.resize(this.h); this.friends.resize(this.h);
    this.foot = this.paint.resize(this.w, this.h).h; this.spoken.resize();
  }

  /** The world was put somewhere else: another fight, or another moment of this one. */
  jumped(w: World): void {
    this.dash.reset(); this.spells.reset(); this.bodies.startOver(); this.marks.reset(); this.core = new HudCore(this.seat); this.camera.reset(); this.near.jumped(w);
    this.magic?.rewind(w); this.gang?.rewind(w.clock[0]); this.shades?.startOver(); this.lamps?.startOver();
    this.prevX.set(w.bodies.x); this.prevY.set(w.bodies.y); this.prevKind.set(w.bodies.kind);
    this.last = -1;
  }
  /** Another fight. */
  begin(w: World, seat: number): void { this.seat = seat; this.marks.own = seat; this.laid = null; this.jumped(w); }

  /** The field and its stones, laid again once (x, y) has come far from where they were laid last. */
  private lay(w: World, x: number, y: number): void {
    if (this.laid && Math.hypot(x - this.laid.x, y - this.laid.y) < NEAR / 3) return;
    this.laid = { x, y };
    this.field.position.set(Math.round(sceneX(x) / TILE) * TILE, 0, Math.round(sceneZ(y) / TILE) * TILE);
    this.layStones(w, x, y);
  }
  private laid: { x: number; y: number } | null = null;
  /** The seat that is followed. */
  private seat = 0;

  private still = new Stillness();
  beforeStep(w: World): void {
    if (this.still.before(w)) return;
    this.prevX.set(w.bodies.x); this.prevY.set(w.bodies.y); this.prevKind.set(w.bodies.kind);
    this.bodies.beforeStep(w);
  }

  afterStep(w: World): void {
    if (this.still.standing) return;
    const b = w.bodies, t = w.clock[0] / 60, s = w.seats;
    for (const e of w.events) if (e.kind === 'blink' && e.who >= 0) { this.prevX[e.who] = b.x[e.who]; this.prevY[e.who] = b.y[e.who]; }
    for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] && (this.prevKind[i] !== b.kind[i] || (i < MAX_SEATS && Math.hypot(b.x[i] - this.prevX[i], b.y[i] - this.prevY[i]) > JUMP))) { this.prevX[i] = b.x[i]; this.prevY[i] = b.y[i]; }
    if (hasTwist(w, 'bones') || this.risen) (this.risen ??= new DeadRise(this.spells.stage.scene, () => {})).afterStep(w);
    this.dash.afterStep(w);
    this.bodies.afterStep(w);
    if (w.magic) (this.magic ??= new EnemyMagicView(this.scene)).afterStep(w);
    if (w.gang) (this.gang ??= new GangView(this.scene)).afterStep(w);
    this.spells.afterStep(w);
    this.core.noteStep(w);
    for (const e of w.events) {
      this.core.onEvent(e.kind, e.who, e.look, e.text, t);
      this.marks.onEvent(e.kind, e.who, e.x, e.y, e.amount, e.text, e.tick, t);
      if (e.kind === 'cast' && e.who === this.seat) for (let k = 0; k < s.castLen[this.seat]; k++) this.core.spent(s.castQueue[this.seat * QUEUE_MAX + k], t);
    }
  }

  /** Pose everybody without a picture, on the way to a moment: a fall starts as it is first seen. */
  pass(w: World): void { this.near.jumped(w); this.bodies.update(this.spells.statusView(w, w.clock[0] / 60), 0, (w.clock[0] / 60) * 1000, (x, y) => new THREE.Vector3(sceneX(x), 0, sceneZ(y))); }

  /** Draw `w`, `alpha` of the way from its last step to the next. `aim`: what the followed seat plays, for the mark where it points. `dt`: real seconds since the last frame. */
  draw(w: World, alpha: number, dt: number, aim: PlayerInput): void {
    // (in a moment the world's clocks stand where its last step left them: view3d.ts)
    const more = alpha; alpha = moment(w) ? 1 : between(w, alpha);
    const now = (w.clock[0] + alpha) / 60, t = w.clock[0] / 60, still = this.last === now, ground = (x: number, y: number): THREE.Vector3 => new THREE.Vector3(sceneX(x), this.places?.ground(x, y) ?? 0, sceneZ(y));
    this.last = now;
    setLiveClock(() => now);
    this.dash.frame(w, w.clock[0] + alpha);
    const at = (i: number): [number, number] => [this.prevX[i] + (w.bodies.x[i] - this.prevX[i]) * alpha + this.dash.x[i], this.prevY[i] + (w.bodies.y[i] - this.prevY[i]) * alpha + this.dash.y[i]];
    // (as far back as it takes for a narrow screen to show enough across)
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2)), aspect = this.w / this.h;
    this.camera.viewH = Math.max(VIEW_H, across(aspect)) / this.zoom;
    const [mx, my] = at(this.seat);
    this.lay(w, mx, my);
    const near = this.near.frame(w, dt, this.seat), acts = moment(w);
    if (acts) this.seen = momentShows(acts);
    if (!this.seen) near.k = near.over = 0;
    this.camera.pull = 1 + (near.pull - 1) * near.k;
    this.camera.follow([{ x: mx + (near.x - mx) * near.over, y: my + (near.y - my) * near.over }], dt);
    const { target, cam } = this.camera, dist = (this.camera.span() * Math.sin(PITCH)) / (2 * tan);
    cam.far = dist * 4; cam.updateProjectionMatrix();
    const under = !!(w.piece && challengeNow(w)?.fight.dark && !lookOf(w));
    if (under !== this.under) { this.under = under; const sky = skyOf(this.scene)!; this.was ??= [this.sun.intensity, sky.intensity]; this.sun.intensity = this.was[0] * (under ? 0.6 : 1); sky.intensity = this.was[1] * (under ? 0.7 : 1); }
    this.goPlace(w, now, at);
    sunAt(this.own ?? MOODS.day, target, this.sun.position); this.sun.target.position.copy(target); this.sun.target.updateMatrixWorld();

    const drawn = this.spells.statusView(w, t), infT = now;
    this.bodies.fx = (i, x, y) => this.dash.bodyFx(w, i, w.clock[0] + alpha, ground) ?? (w.hurls ? this.hurls.bodyFx(w, i, alpha, x, y, (q) => this.bodies.fists(q), ground) : null)
      ?? momentBodyFx(w, i, more) ?? highwaymanBodyFx(w, i, alpha) ?? gangBodyFx(w, i, alpha) ?? this.risen?.bodyFx(w, i, alpha) ?? chairBodyFx(w, i, alpha, more) ?? this.magic?.bodyFx(w, i, alpha) ?? this.spells.weather.bodyFx(w, i, infT) ?? this.spells.mending.bodyFx(w, i, infT, x, y) ?? this.spells.infusion.bodyFx(i, infT, x, y);
    this.bodies.standAt = (i) => (this.spells.weather.hides(w, i) ? false : null);
    this.bodies.update(drawn, alpha, now * 1000, ground, this.dash);
    this.spells.frame(w, t, {
      alpha, localSeat: this.seat, cam, groundY: ground(w.bodies.x[this.seat] || 0, w.bodies.y[this.seat] || 0).y, bodyAt: at,
      bearersOf: (i) => this.bodies.bearersOf(i), weaponAt: (i) => this.bodies.weaponAt(i), weaponBase: (i) => this.bodies.weaponBase(i),
      guardAt: (i) => this.bodies.guardAt(i), staffTip: (i) => this.bodies.staffTip(i), wardMesh: (i) => this.bodies.wardMesh(i),
      castAt: (i) => { const p = this.bodies.castAt(i); return p ? [p.x - sceneX(0), p.y, p.z - sceneZ(0)] : null; },
      openHand: (i) => { const p = this.bodies.fists(i)?.[0]; return p ? [p.x - sceneX(0), p.y, p.z - sceneZ(0)] : null; },
    });
    const lit = lookOf(w) ? this.places?.lit() : undefined;
    if (lit) (this.indoorLight ??= new IndoorLight(this.scene, this.spells.stage, this.spells.lights, true)).sync(w, now, lit, ground, at, this.camera.floorSeen()); else this.indoorLight?.off();
    if (townLamp(w, 0)) (this.lamps ??= new TownLamps(this.scene)).sync(townLamps(w), now, ground); else this.lamps?.hide();
    if (this.shades || hasShades(w)) (this.shades ??= new ShadesView(this.spells.stage.scene)).sync(w, now, this.bodies, cam, at, (x, y) => ground(x, y).y);
    if (hasDrum(w) || this.drums) (this.drums ??= new WarDrums(this.scene)).sync(w, now, ground);
    if (!w.piece) this.piece?.hide();
    if (w.post) (this.post ??= new PostView(this.scene)).sync(w, now, ground, 0, () => false, at); else this.post?.hide();
    if (w.piece) (this.piece ??= new SetPieceView(this.scene)).sync(w, now, at, ground, 0); else this.piece?.hide();
    if (TwistView.shows(w)) (this.twists ??= new TwistView(this.scene)).sync(w, now, alpha, at, ground); else this.twists?.hide();
    if (GangView.shows(w)) (this.gang ??= new GangView(this.scene)).sync(w, now, alpha, at, ground); else this.gang?.hide();
    this.risen?.sync(w, alpha, ground);
    if (chiefOf(w) >= 0) this.chair?.sync(w, alpha, at, ground, (i) => this.bodies.fists(i), more); else this.chair?.hide();
    if (w.magic) this.magic?.sync(w, now, this.bodies, cam, ground); else this.magic?.hide();
    this.renderer.info.reset();
    this.spells.render(this.renderer, this.scene, cam);
    this.hud(drawn, now, (i) => (this.spells.weather.hides(w, i) ? [NaN, NaN] : at(i)), still, aim);
  }

  /** To a fight's own place and back to the field. */
  private goPlace(w: World, now: number, at: (i: number) => readonly [number, number]): void {
    const look = lookOf(w), night = !look && (!!challengeNow(w)?.fight.night || isDark(w)), to = look ? moodOf(look) : night ? 'night' : 'day';
    if (to !== this.light) {
      const st = { renderer: this.renderer, scene: this.scene, sun: this.sun }, m = applyMood(night ? 'golden' : to, st);
      setGrade(0); this.own = night ? setHour(HOUR.late, st, true) : look ? m : null;
      this.light = to; this.under = false; this.was = null; this.spells.lights.dark = nightK(this.own ?? MOODS.day);
    }
    // (by night a light goes with each wizard, as in the game)
    if (night) this.spells.lights.carried(Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s] && w.bodies.kind[s] === KIND.wizard).map((s) => { const [x, y] = at(s); return new THREE.Vector3(sceneX(x), 0, sceneZ(y)); }), 1);
    this.field.visible = !look; if (this.stones) this.stones.visible = !look;
    if (look) (this.places ??= new PlaceView(this.scene, this.spells.stage)).sync(w, now, 0, at, [simX(this.camera.target.x), simY(this.camera.target.z)], (size) => this.camera.jolt(size)); else this.places?.hide();
  }

  private hud(w: World, now: number, at: (i: number) => [number, number], still: boolean, aim: PlayerInput): void {
    const c = this.art.x, k = this.base, hudW = this.art.c.width, hudH = this.art.c.height;
    const toHud = (x: number, y: number, h: number): { x: number; y: number } => { const p = this.camera.project(sceneX(x), h, sceneZ(y)); return { x: p.x / k, y: p.y / k }; };
    c.clearRect(0, 0, hudW, hudH); c._fs = null;
    this.friends.update(w, this.seat, now, (s) => {
      const [sx, sy] = at(s), m = toHud(sx, sy, 1), p = overBar(w, s, { at, toHud, lift: (i) => this.spells.weather.lift(i, now) });
      return m.x > 0 && m.x < hudW && m.y > 0 && m.y < hudH ? { x: p.x * k, y: p.y * k } : null;
    });
    this.marks.draw(c, w, { at, toHud, lift: (i) => this.spells.weather.lift(i, now) }, now, now);
    const me = this.seat, [x, y] = at(me), feet = toHud(x, y, 0), head = overHead(w, me, { at, toHud, lift: (i) => this.spells.weather.lift(i, now) }), seen = w.bodies.kind[me] > 0;
    this.core.update(w, now);
    this.self.update(w, me, now, this.core.info, seen ? { head: { x: head.x * k, y: head.y * k }, feet: { x: feet.x * k, y: feet.y * k } } : null, { x: this.w / 2, y: this.h - this.foot }, { x1: this.w, y1: this.h - this.foot });
    this.paint.update(w, now, this.core);
    const m = Math.round(this.h * 0.02);
    this.spoken.update(w, me, { view: { x0: m, y0: m, x1: this.w - m, y1: this.h - this.foot - m }, own: this.self.lies, at, now, toScreen: (px, py, up) => this.camera.project(sceneX(px), up, sceneZ(py)) });
    const o = this.hudCanvas.getContext('2d')!;
    o.clearRect(0, 0, this.w, this.h); o.imageSmoothingEnabled = false;
    o.drawImage(this.art.c, 0, 0, hudW * k, hudH * k);
    paintRoof(o, w, me, x, this.w, this.h - this.foot, now, (px, py) => this.camera.project(sceneX(px), 0, sceneZ(py)));
    if (!still || seen) this.pointer(o, toHud(x + aim.aimX * AIM_UNIT, y + aim.aimY * AIM_UNIT, 0), k);
  }

  /** Where the player's mouse is, as the arrow it was. */
  private pointer(o: CanvasRenderingContext2D, p: { x: number; y: number }, k: number): void {
    o.save(); o.translate(Math.max(4, Math.min(this.w - 14, p.x * k)), Math.max(4, Math.min(this.h - 18, p.y * k)));
    o.beginPath(); for (const [x, y] of [[0, 0], [0, 17], [4.2, 13.2], [7, 19.4], [10, 18], [7.2, 12], [12.6, 11.6]]) o.lineTo(x, y); o.closePath();
    o.fillStyle = '#fff'; o.strokeStyle = '#1a1210'; o.lineWidth = 1.6; o.lineJoin = 'round'; o.fill(); o.stroke(); o.restore();
  }

  /** Give the graphics card back: another view takes over. */
  dispose(): void {
    this.renderer.dispose(); this.renderer.forceContextLoss();
    this.host.querySelectorAll(':scope > :not(#wait, #who)').forEach((e) => e.remove());
  }

  /** Pinched or wheeled by `k`. */
  zoomBy(k: number): void { this.zoom = Math.max(ZOOM[0], Math.min(ZOOM[1], this.zoom * k)); }
  get cost(): string { const { render, programs } = this.renderer.info; return `${render.calls} draws, ${Math.round(render.triangles / 1000)}k triangles, ${programs?.length ?? 0} shaders`; }
}
