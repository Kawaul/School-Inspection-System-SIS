import { describe, expect, it } from "vitest";
import {
  addDays,
  monthRange,
  termRange,
  thaiDate,
  todayInBangkok,
  weekRange,
} from "@/lib/domain/period";
import {
  allRoomCodes,
  buildingRoomCount,
  isValidRoomCode,
  parseRoomCode,
  roomCode,
  TOTAL_ROOMS,
} from "@/lib/domain/rooms";
import { isEvidencePath, roomStatusLabel } from "@/lib/domain/inspection";
import {
  compareForAward,
  groupRanked,
  isTied,
  rankOf,
  rankRooms,
  type ScoreRow,
} from "@/lib/domain/scoring";

describe("rooms", () => {
  it("has the confirmed 144 rooms", () => {
    expect(TOTAL_ROOMS).toBe(144);
    expect(buildingRoomCount(2)).toBe(54);
    expect(buildingRoomCount(3)).toBe(54);
    expect(buildingRoomCount(4)).toBe(36);
    expect(allRoomCodes()).toHaveLength(144);
  });

  it("builds and parses room codes", () => {
    expect(roomCode(3, 2, 3)).toBe("3203");
    expect(roomCode(4, 9, 4)).toBe("4904");
    expect(parseRoomCode("3203")).toEqual({ building: 3, floor: 2, roomNo: 3 });
  });

  it("rejects codes that do not exist", () => {
    expect(isValidRoomCode("3203")).toBe(true);
    expect(isValidRoomCode("2207")).toBe(false); // ตึก 2 มี 6 ห้องต่อชั้น
    expect(isValidRoomCode("4905")).toBe(false); // ตึก 4 มี 4 ห้องต่อชั้น
    expect(isValidRoomCode("3210")).toBe(false); // ไม่มีชั้น 10
    expect(isValidRoomCode("9999")).toBe(false);
    expect(isValidRoomCode("320")).toBe(false);
  });
});

describe("ranking", () => {
  const rows: ScoreRow[] = [
    { room_code: "3201", building_id: 3, points: 2 },
    { room_code: "2101", building_id: 2, points: 0 },
    { room_code: "3101", building_id: 3, points: 0 },
    { room_code: "4101", building_id: 4, points: 0 },
    { room_code: "2102", building_id: 2, points: 2 },
    { room_code: "3102", building_id: 3, points: 1 },
  ];

  it("uses competition ranks (1,1,1,4)", () => {
    const ranked = rankRooms(rows);
    expect(ranked.map((room) => room.rank)).toEqual([1, 1, 1, 4, 5, 5]);
  });

  it("orders ties by room code for display only", () => {
    const ranked = rankRooms(rows);
    expect(ranked.slice(0, 3).map((room) => room.room_code)).toEqual(["2101", "3101", "4101"]);
  });

  it("finds a room and detects ties", () => {
    const ranked = rankRooms(rows);
    expect(rankOf(ranked, "3102")?.rank).toBe(4);
    expect(isTied(ranked, "2101")).toBe(true);
    expect(isTied(ranked, "3102")).toBe(false);
  });

  it("does not mutate the input", () => {
    const copy = [...rows];
    rankRooms(rows);
    expect(rows).toEqual(copy);
  });

  it("groups tied rooms into a single row", () => {
    const groups = groupRanked(rankRooms(rows));
    expect(groups.map((group) => [group.rank, group.points, group.rooms.length])).toEqual([
      [1, 0, 3],
      [4, 1, 1],
      [5, 2, 2],
    ]);
    expect(groups[0].rooms.map((room) => room.room_code)).toEqual(["2101", "3101", "4101"]);
  });

  it("keeps a single room as its own group", () => {
    const groups = groupRanked(rankRooms([{ room_code: "3203", building_id: 3, points: 4 }]));
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ rank: 1, points: 4 });
  });
});

describe("award tiebreakers", () => {
  const base = {
    roomCode: "3101",
    daysWithViolation: 2,
    unavailableCount: 0,
    longerRangePoints: 10,
  };

  it("prefers fewer days with violations", () => {
    expect(compareForAward({ ...base, daysWithViolation: 1 }, base)).toBeLessThan(0);
  });

  it("prefers fewer unavailable inspections", () => {
    expect(compareForAward({ ...base, unavailableCount: 1 }, base)).toBeGreaterThan(0);
  });

  it("falls back to room code so the result is stable", () => {
    expect(compareForAward({ ...base, roomCode: "3101" }, { ...base, roomCode: "3102" })).toBeLessThan(0);
  });
});

describe("inspection status", () => {
  it("labels every room state with text", () => {
    expect(roomStatusLabel(null)).toBe("ยังไม่ตรวจ");
    expect(roomStatusLabel({ status: "done", violationCount: 0 })).toBe("เสร็จสิ้น · เรียบร้อย");
    expect(roomStatusLabel({ status: "done", violationCount: 3 })).toBe("เสร็จสิ้น · 3 ข้อ");
    expect(roomStatusLabel({ status: "unavailable", violationCount: 0 })).toBe("ตรวจไม่ได้");
  });

  it("accepts evidence only for the same day and room", () => {
    expect(isEvidencePath("2026-12-06/2503/a.jpg", "2026-12-06", "2503")).toBe(true);
    expect(isEvidencePath("2026-12-05/2503/a.jpg", "2026-12-06", "2503")).toBe(false);
    expect(isEvidencePath("2026-12-06/2504/a.jpg", "2026-12-06", "2503")).toBe(false);
    expect(isEvidencePath("2026-12-06/2503/", "2026-12-06", "2503")).toBe(false);
    expect(isEvidencePath("2026-12-06/2503/../2504/a.jpg", "2026-12-06", "2503")).toBe(false);
  });
});

describe("periods", () => {
  it("uses Monday to Friday for the week", () => {
    // 5 ธ.ค. 2026 เป็นวันเสาร์
    expect(weekRange("2026-12-05")).toEqual({ from: "2026-11-30", to: "2026-12-04" });
  });

  it("handles the month range", () => {
    expect(monthRange("2026-12-05")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(monthRange("2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  it("maps terms to the Thai school calendar", () => {
    expect(termRange("2026-12-05")).toMatchObject({
      from: "2026-11-01",
      to: "2027-03-31",
    });
    expect(termRange("2026-07-01")).toMatchObject({
      from: "2026-05-01",
      to: "2026-10-31",
    });
  });

  it("converts to Bangkok time and Buddhist dates", () => {
    expect(todayInBangkok(new Date("2026-12-05T17:30:00Z"))).toBe("2026-12-06");
    expect(thaiDate("2026-12-05")).toBe("5 ธ.ค. 2569");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
