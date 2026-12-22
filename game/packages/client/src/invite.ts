/** The invite link to a room, and the player's name, kept in this browser. */
import { cleanName } from './net/room-msg';

const NAME_KEY = 'wizard-sim-name';
export const inviteLink = (code: string): string => `${location.origin}${location.pathname}?join=${code}`;
export function loadName(): string { try { return cleanName(localStorage.getItem(NAME_KEY) ?? ''); } catch { return ''; } }
export function saveName(name: string): void { try { localStorage.setItem(NAME_KEY, cleanName(name)); } catch { /* private window */ } }
