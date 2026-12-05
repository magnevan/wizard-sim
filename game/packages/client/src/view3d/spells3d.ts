/**
 * The spell effects in the game view: the effects kit (fx/) hosted on the court. A family with a real effect draws it
 * (fx/fire.ts, cold.ts, arcane.ts, earth.ts, water.ts, lightning.ts, life.ts, ice-stream.ts and the rest); every other
 * spell, and everything else the sim makes (walls, devices, wards, telegraphs, previews), draws as its stand-in
 * (fx/standins.ts: the sim's hit shape in the element's colour).
 *
 * The effects work in sim space (fx/from-sim.ts: sim (x, y) is three's (x, z), no offset) while the kit scene sits at
 * its own coordinates, the sim's origin at the room's toScene (scene-map.ts). Rather than move the kit (its stones,
 * decals and water are painted in world space), the effects are drawn with a second camera moved back by toScene
 * (FxStage.render's fxCamera), their lights sit in a group moved forward by it, and their ground heights are read at
 * the scene point (heightAt below).
 */
import * as THREE from 'three';
import { opt } from '../dev-options';
import { EL, MAX_SEATS, type World } from '@wizard-sim/sim';
import { ArcaneBeams } from './fx/arcane';
import { ColdNovas } from './fx/cold';
import { FireWaves } from './fx/fire-wave';
import { EarthFx } from './fx/earth';
import { FireFloor, FireSpray, type FireSheets } from './fx/fire';
import { SurfGrid, sprays } from './fx/from-sim';
import { SpellLights } from './fx/lights';
import { Infusion } from './fx/infusion';
import { FxStage } from './fx/stage';
import { Standins } from './fx/standins';
import { BodyStatuses } from './fx/statuses';
import { ZoneFogs } from './fx/zone-fog';
import { ZoneSigils } from './fx/zone-sigil';
import { ForceFields } from './fx/force-field';
import { ArcaneNovas } from './fx/arcane-nova';
import { WaterFx } from './fx/water';
import { SteamFx } from './fx/steam';
import { LightningFx } from './fx/lightning';
import { FlameArc } from './fx/arc-flame';
import { FrostArc } from './fx/arc-frost';
import { LifeArc } from './fx/arc-life';
import { ArcaneBoulder } from './fx/missile-arcane';
import { Fireball } from './fx/missile-fire';
import { FrostBoulder } from './fx/missile-frost';
import { IceVolley } from './fx/missile-ice';
import { MudBall } from './fx/missile-water';
import { ICE_VOLLEY, rockKey, STEAM } from './fx/missile-look';
import { SteamBoulder } from './fx/missile-steam';
import { LifeFx } from './fx/life';
import { IceStreamFx } from './fx/ice-stream';
import { StreamArcane } from './fx/stream-arcane';
import { StreamCold } from './fx/stream-cold';
import { StreamLightning } from './fx/stream-lightning';
import { StreamWater } from './fx/stream-water';
import { IceSpikesFx } from './fx/ice-spikes';
import { IceBodiesFx } from './fx/ice-bodies';
import { WindupTells } from './fx/windup';
import { applyFxOff, fxOff } from './fx-off';
import { sceneX, sceneZ } from './scene-map';
import { prof } from '../profiler';

const fxUrls = import.meta.glob<string>('../../../../content/generated/fx/fire-*.png', { eager: true, query: '?url', import: 'default' });

/** What the view hands each frame besides the world. */
export interface SpellFrame {
  /** How far toward the next step (0..1), for missiles in flight. */
  alpha?: number;
  /** The seat whose placement preview shows (-1: none). */
  localSeat?: number;
  /** The world camera (scene space): the effects' camera is made from it. */
  cam?: THREE.PerspectiveCamera;
  /** Where body i is drawn (sim u), when the view interpolates. */
  bodyAt?: (i: number) => [number, number];
  /** Where body i's spells leave its hands as drawn (sim x, height, sim y), or null: the spray's nozzle follows it. */
  castAt?: (i: number) => [number, number, number] | null;
}

export class Spells3D {
  readonly stage = new FxStage();
  readonly lights = new SpellLights();
  /** The lights' holder in the world scene, at the sim origin's scene point. */
  readonly lightRoot = new THREE.Group();
  /** The effects' camera: the world camera moved into sim space. */
  readonly fxCam = new THREE.PerspectiveCamera();
  /** Every other spell's stand-in (fx/standins.ts). */
  readonly standins = new Standins();
  /** The Frost ring (fx/cold.ts), unless the stand-ins draw it (standins.drawCold). */
  readonly cold = new ColdNovas();
  /** Freezing fog (Cold's Place, the sim's frost zones: fx/zone-fog.ts). */
  readonly fogs: ZoneFogs;
  /** The Steam cloud (Fire + Water, Place): zone-fog.ts turned over, rising and warm. */
  readonly steamClouds: ZoneFogs;
  /** The Arcane blast's fuse (Arcane's Place: fx/zone-sigil.ts). */
  readonly sigils: ZoneSigils;
  /** The Fire ring and the Fire burst, one travelling wave (fx/fire-wave.ts), unless the stand-ins draw Fire (standins.drawFire). */
  readonly fireWaves = new FireWaves();
  /** The Arcane ring and burst: Fire's wave in Arcane's colours (fx/fire-wave.ts, element EL.arcane). */
  readonly arcWaves = new FireWaves(EL.arcane);
  /** The Arcane shockwave as a magic circle and a shell (fx/arcane-nova.ts), the default; ?arcnova=wave: the plasma wave. */
  readonly arcNovas = new ArcaneNovas();
  /** Each seat's cast windup: motes drawn in to the hand (fx/windup.ts). */
  readonly windups = new WindupTells();
  private spraysBy: FireSpray[] = [];
  /** The Frost spray per seat: Fire's spray in frost (fx/fire.ts, element 'cold'). */
  private coldSprays: FireSpray[] = [];
  /** The Water spray (FireSpray with element 'water'). */
  private waterSprays: FireSpray[] = [];
  /** The Scalding spray, Fire + Water (FireSpray with element 'steam'). */
  private steamSprays: FireSpray[] = [];
  /** Water's Splash ring, burst, Douse and Rain (fx/water.ts). */
  readonly water = new WaterFx();
  /** Steam's ring, burst, Scald and scalded bodies (fx/steam.ts); its spray is fire.ts's, its cloud zone-fog.ts's. */
  readonly steam = new SteamFx();
  /** Lightning's casts, Stunned and the scorch (fx/lightning.ts). */
  readonly lightning = new LightningFx();
  /** Life's beam, ring, burst, spring, Heal and healed bodies (fx/life.ts). */
  readonly life = new LifeFx();
  /** Ice's Shard stream: shards and the breath mist they leave (fx/ice-stream.ts). */
  readonly iceStream = new IceStreamFx();
  /** Ice's ring and burst: spikes out of the floor, the frost and chips they leave (fx/ice-spikes.ts). */
  readonly iceSpikes = new IceSpikesFx();
  /** Ice on bodies: shards stuck in them, a frozen body shattering, the ice melting where it falls. */
  readonly iceBodies = new IceBodiesFx();
  /** Shield's barriers: the force field (fx/force-field.ts), unless the stand-ins draw them (standins.drawShield). */
  readonly fields = new ForceFields();
  /** The effect time of the last frame (s), for the impact's jolt at render. */
  private shakeAt = 0;
  private grid: SurfGrid | null = null;
  private floor: FireFloor | null = null;
  /** Every Arcane beam (fx/arcane.ts); `.impact` picks its impact variant. */
  readonly arcane: ArcaneBeams;
  /** Plain Earth's rock in flight and its impact (fx/earth.ts); its stones sit in the world scene (lit, shadowed) under lightRoot. */
  readonly earth: EarthFx;
  /** What hangs off bodies with a status (fx/statuses.ts): flames, frost glints, sparks, drips. */
  readonly statuses: BodyStatuses;
  /** A party gaining an element: the ball of its light into each wizard (fx/infusion.ts). */
  readonly infusion: Infusion;
  /** The effect time and local seat of the last frame, for the infusion's jolt at render. */
  private infAt = 0;
  private infSeat = -1;
  private infJolt = new THREE.Vector3();

  /** `heightAt(x, z)`: the scene's ground height (u) at scene point x, z. */
  constructor(world: THREE.Scene, private heightAt: (x: number, z: number) => number) {
    this.lightRoot.add(this.lights.group);
    world.add(this.lightRoot);
    this.standins.ground = (x, y) => this.simHeight(x, y);
    this.stage.scene.add(this.standins.group);
    this.arcane = new ArcaneBeams((x, z) => this.simHeight(x, z));
    this.stage.scene.add(this.arcane.group);
    this.stage.distort.add(this.arcane.haze);
    this.cold.heightAt = (x, y) => this.simHeight(x, y);
    this.stage.scene.add(this.cold.group);
    this.fireWaves.heightAt = (x, y) => this.simHeight(x, y);
    this.stage.scene.add(this.fireWaves.group);
    this.arcWaves.heightAt = (x, y) => this.simHeight(x, y);
    this.stage.scene.add(this.arcWaves.group);
    this.arcWaves.group.name = 'arcwave';
    this.arcNovas.heightAt = (x, y) => this.simHeight(x, y);
    this.stage.scene.add(this.arcNovas.group);
    this.water.heightAt = (x, y) => this.simHeight(x, y);
    this.water.group.name = 'water';
    this.stage.scene.add(this.water.group);
    this.steam.heightAt = (x, y) => this.simHeight(x, y);
    this.stage.scene.add(this.steam.group);
    this.lightning.heightAt = (x, y) => this.simHeight(x, y);
    this.lightning.carry(EL.fire, new FlameArc((x, z) => this.simHeight(x, z)));
    this.lightning.carry(EL.cold, new FrostArc((x, z) => this.simHeight(x, z)));
    this.lightning.carry(EL.life, new LifeArc((x, z) => this.simHeight(x, z)));
    this.lightning.group.name = 'lightning';
    this.stage.scene.add(this.lightning.group);
    this.life.heightAt = (x, y) => this.simHeight(x, y);
    this.life.group.name = 'life';
    this.stage.scene.add(this.life.group);
    this.iceStream.heightAt = (x, y) => this.simHeight(x, y);
    this.iceStream.group.name = 'ice';
    this.standins.iceShard = (w, j) => this.iceStream.has(w, j);
    this.standins.streamChain = () => this.iceStream.drawsChain();
    this.standins.carriedRock = (w, j) => this.earth.drawsCarried(w, j);
    this.standins.carriedCharge = (spec) => this.earth.chargesCarried(spec);
    this.stage.scene.add(this.iceStream.group);
    this.iceSpikes.heightAt = (x, y) => this.simHeight(x, y);
    this.iceSpikes.group.name = 'ice.ring'; this.iceSpikes.meshes.name = 'ice.spikes';
    this.stage.scene.add(this.iceSpikes.group);
    this.lightRoot.add(this.iceSpikes.meshes);
    this.iceSpikes.haze.name = 'ice.refract';
    this.stage.distort.add(this.iceSpikes.haze);
    this.stage.distort.add(this.fields.haze);
    this.iceBodies.heightAt = (x, y) => this.simHeight(x, y);
    this.iceBodies.group.name = 'ice.bodies'; this.iceBodies.meshes.name = 'ice.bodies.meshes';
    this.stage.scene.add(this.iceBodies.group);
    this.lightRoot.add(this.iceBodies.meshes);
    this.arcNovas.group.name = 'arcnova';
    this.stage.scene.add(this.windups.group);
    this.earth = new EarthFx((x, z) => this.simHeight(x, z));
    this.earth.carry(EL.fire, new Fireball((x, z) => this.simHeight(x, z)));
    this.earth.carry(EL.cold, new FrostBoulder((x, z) => this.simHeight(x, z)));
    this.earth.carry(EL.arcane, new ArcaneBoulder((x, z) => this.simHeight(x, z)));
    this.earth.carry(EL.water, new MudBall((x, z) => this.simHeight(x, z)));
    this.earth.carry(STEAM, new SteamBoulder((x, z) => this.simHeight(x, z)));
    const volley = new IceVolley((x, z) => this.simHeight(x, z));
    this.earth.carry(ICE_VOLLEY, volley);
    this.iceStream.alsoDraws = (w, j) => volley.byStream && rockKey(w, j) === ICE_VOLLEY;   // the volley's shards are the stream's
    // the Shard stream's extras (stream-extra.ts): each draws what its element changes where a shard lands
    this.iceStream.carry(EL.arcane, new StreamArcane((x, z) => this.simHeight(x, z)));
    this.iceStream.carry(EL.lightning, new StreamLightning((x, z) => this.simHeight(x, z)));
    this.lightning.streamHops = true;   // the chain's hops as Lightning's own
    this.iceStream.carry(EL.cold, new StreamCold((x, z) => this.simHeight(x, z)));
    this.iceStream.carry(EL.water, new StreamWater((x, z) => this.simHeight(x, z)));
    this.lightRoot.add(this.earth.meshes);
    this.stage.scene.add(this.earth.group);
    this.statuses = new BodyStatuses((x, z) => this.simHeight(x, z));
    this.stage.scene.add(this.statuses.group);
    this.infusion = new Infusion((x, z) => this.simHeight(x, z));
    this.stage.scene.add(this.infusion.group);
    this.fogs = new ZoneFogs((x, z) => this.simHeight(x, z));
    this.stage.scene.add(this.fogs.group);
    this.steamClouds = new ZoneFogs((x, z) => this.simHeight(x, z), true);
    this.stage.scene.add(this.steamClouds.group);
    this.sigils = new ZoneSigils((x, z) => this.simHeight(x, z));
    this.stage.scene.add(this.sigils.group);
    this.stage.scene.add(this.fields.group);
    // the whole effects' names for ?fxoff= (view3d/fx-off.ts)
    this.cold.group.name = 'cold'; this.fireWaves.group.name = 'wave'; this.windups.group.name = 'windup'; this.arcane.group.name = 'arcane';
    this.arcane.haze.name = 'arcane.haze'; this.earth.group.name = 'earth'; this.earth.meshes.name = 'earth.rocks'; this.statuses.group.name = 'statuses';
    this.standins.group.name = 'standins'; this.infusion.group.name = 'infusion';
  }

  /** The floor's height (u) under sim point (x, z); 0 off the scene. */
  private simHeight(x: number, z: number): number { const h = this.heightAt(sceneX(x), sceneZ(z)); return Number.isNaN(h) ? 0 : h; }

  /** Load the painted sheets and make the effects (they take the sheets as they're made). */
  async load(): Promise<void> {
    const loader = new THREE.TextureLoader();
    const sheet = (name: string) => {
      const url = Object.entries(fxUrls).find(([p]) => p.endsWith(`/${name}.png`))?.[1];
      return url ? loader.loadAsync(url).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }).catch(() => null) : Promise.resolve(null);
    };
    const [wisps, tongues] = await Promise.all([sheet('fire-wisps'), sheet('fire-tongues')]);
    const sheets: FireSheets = { wisps, tongues };
    const simHeight = (x: number, z: number) => this.simHeight(x, z);
    for (let s = 0; s < MAX_SEATS; s++) {
      const f = new FireSpray('b', sheets, 11 + s * 17);
      f.group.name = 'spray';
      f.fan.heightAt = simHeight;
      this.spraysBy.push(f); this.stage.scene.add(f.group);
      const c = new FireSpray('b', sheets, 13 + s * 19, 'cold');
      c.group.name = 'spray.cold';
      c.fan.heightAt = simHeight;
      this.coldSprays.push(c); this.stage.scene.add(c.group);
      const wt = new FireSpray('b', sheets, 17 + s * 23, 'water');
      wt.group.name = 'spray.water';
      wt.fan.heightAt = simHeight;
      this.waterSprays.push(wt); this.stage.scene.add(wt.group);
      const st = new FireSpray('b', sheets, 19 + s * 29, 'steam');
      st.group.name = 'spray.steam';
      st.fan.heightAt = simHeight;
      this.steamSprays.push(st); this.stage.scene.add(st.group);
    }
    this.grid = new SurfGrid(simHeight);
    this.floor = new FireFloor('b', sheets, this.grid, 23);
    this.floor.group.name = 'floor';
    this.stage.scene.add(this.floor.group);
  }

  /** After each shown step: the sprays' aim trails keep every tick, and the step's events become stand-ins. */
  afterStep(w: World): void {
    this.standins.afterStep(w);
    this.fields.afterStep(w);
    // the beams' trails keep every tick too, so sparks fly from where the beam was even in a frozen frame
    if (!this.standins.drawArcane) this.arcane.update(w, w.clock[0] / 60, null);
    this.cold.afterStep(w);
    this.fireWaves.afterStep(w);
    this.arcWaves.afterStep(w);
    this.arcNovas.afterStep(w);
    this.earth.afterStep(w);
    this.infusion.afterStep(w);
    this.water.afterStep(w);
    this.steam.afterStep(w);
    this.lightning.afterStep(w);
    this.life.afterStep(w);
    this.iceStream.afterStep(w);
    this.iceSpikes.afterStep(w);
    this.iceBodies.afterStep(w);
    if (!this.spraysBy.length) return;
    const t = w.clock[0] / 60, all = sprays(w);
    for (let s = 0; s < MAX_SEATS; s++) {
      this.spraysBy[s].update(t, all.find((p) => p.seat === s && p.kind === 'fire') ?? null, this.groundUnder(w, s), null);
      this.coldSprays[s].update(t, all.find((p) => p.seat === s && p.kind === 'cold') ?? null, this.groundUnder(w, s), null);
      this.waterSprays[s].update(t, all.find((p) => p.seat === s && p.kind === 'water') ?? null, this.groundUnder(w, s), null);
      this.steamSprays[s].update(t, all.find((p) => p.seat === s && p.kind === 'scald') ?? null, this.groundUnder(w, s), null);
    }
  }

  /** After a replayed step (rollback): its events, once each. */
  replayStep(w: World): void { this.standins.afterStep(w); this.fields.afterStep(w); this.cold.afterStep(w); this.fireWaves.afterStep(w); this.arcWaves.afterStep(w); this.arcNovas.afterStep(w); this.earth.afterStep(w); this.water.afterStep(w); this.steam.afterStep(w); this.lightning.afterStep(w); this.life.afterStep(w); this.iceStream.afterStep(w); this.iceSpikes.afterStep(w); this.iceBodies.afterStep(w); this.infusion.afterStep(w); }

  /** A rewind put the world back to its tick: what came after is dropped (the replay brings it back). */
  rewind(w: World): void { this.standins.rewind(w.clock[0]); this.fields.rewind(w); this.cold.rewind(w.clock[0]); this.fireWaves.rewind(w.clock[0]); this.arcWaves.rewind(w.clock[0]); this.arcNovas.rewind(w.clock[0]); this.earth.rewind(w); this.water.rewind(w.clock[0]); this.steam.rewind(w.clock[0]); this.lightning.rewind(w.clock[0]); this.life.rewind(w.clock[0]); this.iceStream.rewind(w.clock[0]); this.iceSpikes.rewind(w.clock[0]); this.iceBodies.rewind(w.clock[0]); this.infusion.rewind(w.clock[0]); }

  /** Each frame, before render: effect time `t` (s). */
  frame(w: World, t: number, o: SpellFrame = {}): void {
    this.lightRoot.position.set(sceneX(0), 0, sceneZ(0));
    if (o.cam) this.syncCam(o.cam);
    this.lights.begin();
    // Fire as its stand-in too (its effects hidden): the lab's ?standins=all
    const fireB = !this.standins.drawFire;
    for (const f of this.spraysBy) f.group.visible &&= fireB;
    for (const c of this.coldSprays) c.group.visible &&= !this.standins.drawCold;
    for (const c of this.waterSprays) c.group.visible &&= !this.standins.drawWater;
    for (const c of this.steamSprays) c.group.visible &&= !this.standins.drawSteam;
    if (this.floor) this.floor.group.visible &&= fireB;
    if (this.grid && this.floor && fireB) {
      const all = sprays(w);
      prof.begin('sprays');
      for (let s = 0; s < MAX_SEATS; s++) {
        this.spraysBy[s].update(t, all.find((p) => p.seat === s && p.kind === 'fire') ?? null, this.groundUnder(w, s), this.lights, o.castAt?.(s) ?? null);
        this.coldSprays[s].update(t, all.find((p) => p.seat === s && p.kind === 'cold') ?? null, this.groundUnder(w, s), this.lights, o.castAt?.(s) ?? null);
        this.waterSprays[s].update(t, all.find((p) => p.seat === s && p.kind === 'water') ?? null, this.groundUnder(w, s), this.lights, o.castAt?.(s) ?? null);
        this.steamSprays[s].update(t, all.find((p) => p.seat === s && p.kind === 'scald') ?? null, this.groundUnder(w, s), this.lights, o.castAt?.(s) ?? null);
      }
      prof.end();
      prof.begin('fire floor'); this.grid.update(w); this.floor.update(t, this.lights); prof.end();
    }
    // the Arcane beam as its stand-in too: the lab's ?standins=all
    this.arcane.group.visible = this.arcane.haze.visible = !this.standins.drawArcane;
    prof.begin('arcane beam'); if (this.arcane.group.visible) this.arcane.update(w, t, this.lights); prof.end();
    this.cold.group.visible = !this.standins.drawCold;
    prof.begin('cold'); if (this.cold.group.visible) this.cold.update(t, this.lights); prof.end();
    this.fogs.group.visible = !this.standins.drawCold;
    prof.begin('fogs'); if (this.fogs.group.visible) this.fogs.update(w, t, (x, z) => this.simHeight(x, z), this.lights); prof.end();
    this.steamClouds.group.visible = !this.standins.drawSteam;
    prof.begin('steam clouds'); if (this.steamClouds.group.visible) this.steamClouds.update(w, t, (x, z) => this.simHeight(x, z), this.lights); prof.end();
    this.sigils.group.visible = !this.standins.drawArcane;
    prof.begin('sigils'); if (this.sigils.group.visible) this.sigils.update(w, t, (x, z) => this.simHeight(x, z), this.lights); prof.end();
    prof.begin('fields'); if (!this.standins.drawShield) this.fields.update(w, t, (x, z) => this.simHeight(x, z), this.lights); else this.fields.group.visible = this.fields.haze.visible = false; prof.end();
    this.fireWaves.group.visible = fireB;
    prof.begin('fire waves'); if (fireB) this.fireWaves.update(t, this.lights); prof.end();
    const arcWave = opt('arcnova') === 'wave';
    this.arcWaves.group.visible = !this.standins.drawArcane && arcWave;
    if (this.arcWaves.group.visible) this.arcWaves.update(t, this.lights);
    this.arcNovas.group.visible = !this.standins.drawArcane && !arcWave;
    prof.begin('arcane novas'); if (this.arcNovas.group.visible) this.arcNovas.update(t, this.lights, o.localSeat ?? -1, o.castAt); prof.end();
    this.water.group.visible = !this.standins.drawWater;
    prof.begin('water'); if (this.water.group.visible) this.water.update(w, t, this.lights, this.grid ?? null); prof.end();
    this.steam.group.visible = !this.standins.drawSteam;
    prof.begin('steam'); if (this.steam.group.visible) this.steam.update(w, t, this.lights, (i) => o.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]]); prof.end();
    this.lightning.group.visible = !this.standins.drawLightning;
    this.life.group.visible = !this.standins.drawLife;
    prof.begin('life'); if (this.life.group.visible) this.life.update(w, t, this.lights, (i) => o.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]]); prof.end();
    prof.begin('ice');
    if (this.standins.drawIce) this.iceStream.group.visible = false;
    else this.iceStream.update(w, t, o.alpha ?? 0, this.lights);
    this.iceSpikes.meshes.visible = this.iceSpikes.group.visible = !this.standins.drawIce;
    if (this.iceSpikes.group.visible) this.iceSpikes.update(w, t, this.lights);
    else this.iceSpikes.haze.visible = false;
    if (!this.standins.drawIce && this.iceBodies.busy) this.iceBodies.update(w, t, this.lights);
    else { this.iceBodies.group.visible = false; this.iceBodies.meshes.visible = false; }
    prof.end();
    prof.begin('lightning'); if (this.lightning.group.visible) this.lightning.update(w, t, this.lights, (i) => o.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]]); prof.end();
    this.earth.meshes.visible = this.earth.group.visible = !this.standins.drawEarth;
    prof.begin('earth');
    if (!this.standins.drawEarth) { this.earth.update(w, t, o.alpha ?? 0, (i) => o.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]], this.lights); this.shakeAt = t + (o.alpha ?? 0) / 60; }
    prof.end();
    // Burn's flare: the caster's flames surge up for a moment as the spell goes off, then settle into Burning; Chill's
    // (below 0): its frost bursts out round the caster
    const now = w.clock[0] + (o.alpha ?? 0);
    const pulse = (a: number, len: number): number => (a < 0.06 ? a / 0.06 : Math.max(0, 1 - (a - 0.06) / len));
    const flare = (i: number): number => {
      if (i >= MAX_SEATS) return 0;
      const f = pulse(this.standins.selfAge(i, now, EL.fire), 0.3);
      return f > 0 ? f : -pulse(this.standins.selfAge(i, now, EL.cold), 0.5);
    };
    prof.begin('statuses'); this.statuses.update(w, t, (i) => o.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]], this.lights, flare); prof.end();
    prof.begin('windups'); this.windups.update(w, o.alpha ?? 0, (i) => o.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]], (x, y) => this.simHeight(x, y)); prof.end();
    this.infAt = t + (o.alpha ?? 0) / 60; this.infSeat = o.localSeat ?? -1;
    prof.begin('infusion'); this.infusion.update(w, this.infAt, (i) => o.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]], this.lights, this.fxCam); prof.end();
    prof.begin('stand-ins'); this.standins.draw(w, { t, alpha: o.alpha ?? 0, localSeat: o.localSeat ?? -1, cam: this.fxCam, lights: this.lights, bodyAt: o.bodyAt }); prof.end();
    if (fxOff('lights')) this.lights.begin();
    this.lights.end();
    applyFxOff([this.stage.scene, this.stage.distort, this.lightRoot]);
  }

  private syncCam(cam: THREE.PerspectiveCamera): void {
    this.fxCam.copy(cam);
    this.fxCam.position.x -= sceneX(0); this.fxCam.position.z -= sceneZ(0);
    this.fxCam.updateMatrixWorld();
  }

  /** The world and the effects, tone-mapped to the screen (or into `box` of it: FxStage.render). */
  render(renderer: THREE.WebGLRenderer, world: THREE.Scene, cam: THREE.PerspectiveCamera, box?: { x: number; y: number; w: number; h: number }): void {
    // a rock's impact jolts the view for a moment (fx/earth-impact.ts shake), then the camera is put back
    let jolt = this.standins.drawEarth ? null : this.earth.shake(this.shakeAt);
    // the infusion's release jolts the receiver's view a little (fx/infusion.ts)
    const inf = this.infSeat >= 0 ? this.infusion.shake(this.infSeat, this.infAt, this.infJolt) : null;
    if (inf) jolt = jolt ? jolt.clone().add(inf) : inf;
    if (jolt) cam.position.add(jolt);
    this.syncCam(cam);
    this.stage.render(renderer, world, cam, box, this.fxCam);
    if (jolt) { cam.position.sub(jolt); cam.updateMatrixWorld(); this.syncCam(cam); }
  }

  /** Forget every remembered event and the floor's burn ages (a lab drawing another world with the same effects). */
  reset(): void { this.standins.rewind(-1); this.fields.reset(); this.cold.reset(); this.fogs.reset(); this.steamClouds.reset(); this.fireWaves.reset(); this.arcWaves.reset(); this.arcNovas.reset(); this.earth.reset(); this.water.reset(); this.steam.reset(); this.lightning.reset(); this.life.reset(); this.iceStream.reset(); this.iceSpikes.reset(); this.iceBodies.reset(); this.infusion.reset(); this.floor?.reset();
    for (const f of [...this.spraysBy, ...this.coldSprays, ...this.waterSprays, ...this.steamSprays]) f.reset();
    this.arcane.reset();
  }

  /**
   * After each step, when the host doesn't draw every step (a lab stepping a world on to a frozen moment): the fire
   * floor notes which cells lit and went out this tick, as a game frame would, so a frame drawn later shows each cell at
   * its true age (flaring, burning, charring) rather than all of it found burning at once.
   */
  watchFloor(w: World): void {
    if (!this.grid || !this.floor || this.standins.drawFire) return;
    this.grid.update(w);
    this.floor.update(w.clock[0] / 60, null);
  }

  private groundUnder(w: World, s: number): number { return this.simHeight(w.bodies.x[s], w.bodies.y[s]); }
}
