export const BUILDINGS = {
  2: { name: "ตึก 2", floors: 9, roomsPerFloor: 6 },
  3: { name: "ตึก 3", floors: 9, roomsPerFloor: 6 },
  4: { name: "ตึก 4", floors: 9, roomsPerFloor: 4 },
} as const;

export type BuildingId = keyof typeof BUILDINGS;

export const BUILDING_IDS = [2, 3, 4] as const;

export const TOTAL_ROOMS = BUILDING_IDS.reduce(
  (total, id) => total + BUILDINGS[id].floors * BUILDINGS[id].roomsPerFloor,
  0,
);

export function isBuildingId(value: number | string): value is BuildingId {
  return value === 2 || value === 3 || value === 4;
}

/** รหัสห้อง = [ตึก][ชั้น][ห้อง 2 หลัก] เช่น 3203 */
export function roomCode(building: BuildingId, floor: number, roomNo: number): string {
  return `${building}${floor}${String(roomNo).padStart(2, "0")}`;
}

export type RoomParts = { building: BuildingId; floor: number; roomNo: number };

export function parseRoomCode(code: string): RoomParts | null {
  if (!/^[234][1-9]\d{2}$/.test(code)) return null;
  const building = Number(code[0]);
  if (!isBuildingId(building)) return null;
  const floor = Number(code[1]);
  const roomNo = Number(code.slice(2));
  const config = BUILDINGS[building];
  if (floor < 1 || floor > config.floors) return null;
  if (roomNo < 1 || roomNo > config.roomsPerFloor) return null;
  return { building, floor, roomNo };
}

export function isValidRoomCode(code: string): boolean {
  return parseRoomCode(code) !== null;
}

export function allRoomCodes(building?: BuildingId): string[] {
  const ids: BuildingId[] = building ? [building] : [...BUILDING_IDS];
  const codes: string[] = [];
  for (const id of ids) {
    const config = BUILDINGS[id];
    for (let floor = 1; floor <= config.floors; floor += 1) {
      for (let roomNo = 1; roomNo <= config.roomsPerFloor; roomNo += 1) {
        codes.push(roomCode(id, floor, roomNo));
      }
    }
  }
  return codes;
}

export function buildingRoomCount(building: BuildingId): number {
  const config = BUILDINGS[building];
  return config.floors * config.roomsPerFloor;
}
