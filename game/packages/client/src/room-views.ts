/**
 * A mode's own banner, the client's half of the sim's modes (sim mode.ts): what the battery, the yard or the infirmary
 * show in place of the wave count: a prompt beside the rune keys. The HUD calls this hook and never asks which mode it's in,
 * so a new chapter's banner is a new RoomView here, not another branch in hud-core.ts.
 */
import { atInfirmary, barrowNow, byMerchant, goingHome, inLakeTale, lengthsNow, machineNear, nearClass, nearSun, nearWar, sunSets, canTakeSpade, type ModeId, type World } from '@wizard-sim/sim';
import { yardPrompt, type YardPrompt } from './yard-text';
import { guardPrompt, infirmaryPrompt, wayPrompt } from './infirmary-text';
import { ambushPrompt } from './ambush-text';
import { drumPrompt } from './drum-text';
import { teachPrompt } from './teach-text';
import { basinPrompt } from './basin-text';
import { flamePrompt } from './flame-text';
import { icePrompt } from './ice-text';
import { courtPrompt } from './court-text';
import { harborPrompt } from './harbor-text';
import { quarryPrompt } from './quarry-text';
import { furrowLandPrompt, furrowPrompt } from './furrow-text';
import { lakePrompt } from './lake-text';
import { classPrompt } from './class-text';
import { sledgePrompt } from './sledge-text';
import { sunPrompt } from './sun-text';
import { antlersPrompt, stagPrompt } from './stag-text';
import { oathPrompt } from './oath-text';
import { bellPrompt } from './bell-text';
import { lobbyPrompt } from './lobby-text';
import { askPrompt, nightPrompt } from './night-text';

/** What the HUD lends a mode for its banner (hud-core.ts). */
export interface BannerKit {
  /** The battery's lesson: what to do now and its keys (hud-core.ts lesson). */
  lesson(w: World, t: number): void;
  /** The seat the HUD is drawn for. */
  seat(): number;
  /** Any lesson's prompt (a few words over its keys), or nothing (the yard's: yard-text.ts). */
  prompt(p: YardPrompt | undefined, t: number): void;
}

/** A prompt to hold X at a machine tells how far the work there has come, whoever is doing it. */
function atWork(p: YardPrompt | undefined, w: World, i: number): YardPrompt | undefined {
  const hold = p?.keys.some((k) => typeof k === 'object' && k.key === 'x' && k.hold), work = hold ? machineNear(w, i) : null;
  return work ? { ...p!, done: work.k } : p;
}

const TRADE: YardPrompt = { head: 'See the wares', keys: [{ key: 'x' }] };
/** Beside a merchant (sim merchant.ts). */
const tradePrompt = (w: World, i: number): YardPrompt | undefined => (byMerchant(w, i) ? TRADE : undefined);
const SPADE_OFFERED: YardPrompt = { head: 'Take the spade', keys: [{ key: 'x' }] };
/** On the roads through the wilds: a camp somebody asks for, then the stag's antlers, the long furrow's bell, the merchant, then the camp itself. */
const roadPrompt = (w: World, i: number): YardPrompt | undefined => askPrompt(w, i) ?? antlersPrompt(w, i) ?? furrowLandPrompt(w, i) ?? tradePrompt(w, i) ?? (sunSets(w, [i]) ? undefined : nightPrompt(w, i)) ?? stagPrompt(w, i) ?? (nearWar(w, [i]) ? sledgePrompt(w) : nearClass(w, [i]) ? classPrompt(w) : undefined) ?? (inLakeTale(w) ? lakePrompt(w, i) : undefined) ?? (canTakeSpade(w, i) ? SPADE_OFFERED : nearSun(w, [i]) ? sunPrompt(w, i) : undefined);

/** Between two of the three fights at the toll gate (sim lengths.ts): what comes, and how the last one went. */
export function lengthsPrompt(w: World, i: number): YardPrompt | undefined {
  const now = lengthsNow(w, i), won = now?.won;
  if (!now) return undefined;
  const how = won && `${Math.round(won.secs)} s, ${Math.round(won.lost)} health lost, ${won.runes.toFixed(1)} runes at the lowest`;
  if (how && !now.ready) return { head: `The ${won.name} fight: ${how}`, keys: [] };
  return { head: how ? `The ${now.next} fight is next. The ${won.name} one: ${how}` : `The ${now.next} fight waits at the gate`, keys: [] };
}

/** In the barrow (sim barrow.ts): what its hall waits for, and what its stairs do. */
const BARROW: Record<NonNullable<ReturnType<typeof barrowNow>>, YardPrompt> = { waits: { head: 'The door falls once everyone is inside', keys: [] }, out: { head: 'You are through. The stairs start the barrow over', keys: [] } };
const barrowPrompt = (w: World): YardPrompt | undefined => { const now = barrowNow(w); return now && BARROW[now]; };

export interface RoomView {
  /** The banner, drawn by the mode instead of the wave count. */
  banner?(k: BannerKit, w: World, t: number): void;
}

const NONE: RoomView = {};

const VIEWS: Partial<Record<ModeId, RoomView>> = {
  battery: { banner: (k, w, t) => k.lesson(w, t) },
  infirmary: { banner: (k, w, t) => k.prompt(infirmaryPrompt(w, k.seat()), t) },
  yard: { banner: (k, w, t) => k.prompt(yardPrompt(w, k.seat()), t) },
  drum: { banner: (k, w, t) => k.prompt(drumPrompt(w, k.seat()), t) },
  // you see it as you walk; only a camp and a merchant ask something of you
  trip: { banner: (k, w, t) => k.prompt(roadPrompt(w, k.seat()), t) },
  road: { banner: (k, w, t) => k.prompt(roadPrompt(w, k.seat()), t) },
  lobby: { banner: (k, w, t) => k.prompt(lobbyPrompt(w, k.seat()), t) },
  barrow: { banner: (k, w, t) => k.prompt(barrowPrompt(w), t) },
  furrow: { banner: (k, w, t) => k.prompt(furrowPrompt(w, k.seat()), t) },
  lake: { banner: (k, w, t) => k.prompt(lakePrompt(w, k.seat()), t) },
  stag: { banner: (k, w, t) => k.prompt(stagPrompt(w, k.seat()), t) },
  class: { banner: (k, w, t) => k.prompt(classPrompt(w), t) },
  sledge: { banner: (k, w, t) => k.prompt(sledgePrompt(w), t) },
  pit: { banner: (k, w, t) => k.prompt(sunPrompt(w, k.seat()), t) },
  oath: { banner: (k, w, t) => k.prompt(oathPrompt(w), t) },
  bell: { banner: (k, w, t) => k.prompt(bellPrompt(w), t) },
  lengths: { banner: (k, w, t) => k.prompt(lengthsPrompt(w, k.seat()), t) },
  wilds: { banner: () => { /* no waves, and nothing to say: you see what they are at */ } },
  flame: { banner: (k, w, t) => k.prompt(atWork(flamePrompt(w, k.seat()), w, k.seat()), t) },
  ice: { banner: (k, w, t) => k.prompt(icePrompt(w, k.seat()), t) },
  // the one world: the shield fight's prompt once it is on, the quarry's, the harbor's, the drill's prompt on the yard's floor, the infirmary's near its well, the ambush's on its lawn, else the battery's lesson once it has begun
  opening: {
    banner: (k, w, t) => {
      if (goingHome(w)) { k.prompt(undefined, t); return; }   // nothing is asked of anybody any more
      const p = basinPrompt(w, k.seat()) ?? flamePrompt(w, k.seat()) ?? quarryPrompt(w, k.seat()) ?? courtPrompt(w, k.seat()) ?? harborPrompt(w, k.seat()) ?? teachPrompt(w, k.seat()) ?? drumPrompt(w, k.seat()) ?? (atInfirmary(w) ? infirmaryPrompt(w, k.seat()) : guardPrompt(w, k.seat())) ?? wayPrompt(w, k.seat()) ?? ambushPrompt(w, k.seat());
      if (p || !w.battery) k.prompt(atWork(p, w, k.seat()), t); else k.lesson(w, t);
    },
  },
};

/** The world's mode's view (an empty one for modes that add nothing). */
export const roomView = (w: World): RoomView => VIEWS[w.mode.id] ?? NONE;
