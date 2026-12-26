/** The invite link to a room, and the player's name, kept in this browser. */
import { cleanName } from './net/room-msg';

const NAME_KEY = 'wizard-sim-name';
/** Where a friend opens the game when that isn't here: the built copy beside a dev server (tools/servers/friend.mjs sets WIZARD_INVITE_AT). */
declare const __INVITE_AT__: string | undefined;
const INVITE_AT = import.meta.env.DEV && typeof __INVITE_AT__ === 'string' ? __INVITE_AT__ : '';
export const inviteLink = (code: string): string => `${INVITE_AT || `${location.origin}${location.pathname}`}?join=${code}`;
export function loadName(): string { try { return cleanName(localStorage.getItem(NAME_KEY) ?? ''); } catch { return ''; } }
export function saveName(name: string): void { try { localStorage.setItem(NAME_KEY, cleanName(name)); } catch { /* private window */ } }
