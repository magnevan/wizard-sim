import { ROOM_HASH, loadRooms, type Room } from '@wizard-sim/sim';

await loadRooms(Object.keys(ROOM_HASH) as Room[]);
