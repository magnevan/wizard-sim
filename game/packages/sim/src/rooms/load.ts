import type { RoomDef } from '../room';
import { registerRoom, type Room } from '../world';
import { ROOM_LOADERS } from './loaders.gen';

/**
 * Loading a room's layout. It sits in rooms/, outside the sim's own files, because it is async and imports dynamically,
 * which the purity test bans there: nothing in a step can call it, only the client before it makes a world.
 */

/** Fetches a room's layout (once; later calls are free). A world in the room can be made from then on. */
export const loadRoom = async (id: Room): Promise<RoomDef> => registerRoom(id, await ROOM_LOADERS[id]());
export const loadRooms = async (ids: readonly Room[]): Promise<void> => { await Promise.all(ids.map(loadRoom)); };
