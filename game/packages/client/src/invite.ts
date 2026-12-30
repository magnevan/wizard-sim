/** The invite link to a room, and what this browser keeps for the next one: the player's name, and whether their network sees their rooms. */
import { cleanName } from './net/room-msg';

const NAME_KEY = 'wizard-sim-name';
/** Where a friend opens the game when that isn't here: the built copy beside a dev server (tools/servers/friend.mjs sets WIZARD_INVITE_AT). */
declare const __INVITE_AT__: string | undefined;
const INVITE_AT = import.meta.env.DEV && typeof __INVITE_AT__ === 'string' ? __INVITE_AT__ : '';
export const inviteLink = (code: string): string => `${INVITE_AT || `${location.origin}${location.pathname}`}?join=${code}`;
export function loadName(): string { try { return cleanName(localStorage.getItem(NAME_KEY) ?? ''); } catch { return ''; } }
export function saveName(name: string): void { try { localStorage.setItem(NAME_KEY, cleanName(name)); } catch { /* private window */ } }

const NEAR_KEY = 'wizard-sim-near';
export function loadNear(): boolean { try { return localStorage.getItem(NEAR_KEY) !== 'off'; } catch { return true; } }
export function saveNear(near: boolean): void { try { localStorage.setItem(NEAR_KEY, near ? 'on' : 'off'); } catch { /* private window */ } }
