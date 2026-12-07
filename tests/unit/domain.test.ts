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
import { isEvidencePath, roomStatusLabel, summarizeRoomDay } from "@/lib/domain/inspection";
import { creditForInspection } from "@/lib/domain/appeals";
import {
  buildCsv,
  csvCell,
  isValidDateRange,
  summarizeReport,
} from "@/lib/domain/reports";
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

describe("appeal credit", () => {
  it("returns exactly the points charged for the inspection", () => {
    expect(
      creditForInspection({ status: "done", chargedPoints: 3, violationCount: 3 }),
    ).toBe(3);
    expect(
      creditForInspection({ status: "unavailable", chargedPoints: 1, violationCount: 0 }),
    ).toBe(1);
  });

  it("falls back to violations when the ledger row is missing", () => {
    expect(creditForInspection({ status: "done", chargedPoints: null, violationCount: 2 })).toBe(2);
    expect(
      creditForInspection({ status: "unavailable", chargedPoints: null, violationCount: 0 }),
    ).toBe(1);
  });

  it("never returns a negative credit", () => {
    expect(creditForInspection({ status: "done", chargedPoints: -2, violationCount: 0 })).toBe(0);
  });
});

describe("reports", () => {
  const rooms = [
    { code: "2101", building: 2, floor: 1 },
    { code: "2102", building: 2, floor: 1 },
    { code: "3101", building: 3, floor: 1 },
  ];
  const inspections = [
    { id: "i1", room_code: "2101", status: "done" as const },
    { id: "i2", room_code: "2102", status: "unavailable" as const },
  ];
  const violations = [
    { inspection_id: "i1", type: "floor" },
    { inspection_id: "i1", type: "ac" },
  ];
  const scores = [
    { room_code: "2101", points: 2 },
    { room_code: "2102", points: 1 },
    { room_code: "2101", points: -1 },
  ];

  it("summarizes rooms, buildings, types, and totals", () => {
    const summary = summarizeReport({ rooms, inspections, violations, scores });

    expect(summary.rooms).toHaveLength(3);
    expect(summary.rooms.find((row) => row.code === "2101")).toMatchObject({
      inspections: 1,
      violations: 2,
      points: 1,
    });
    expect(summary.buildings.find((row) => row.building === 2)).toMatchObject({
      inspections: 2,
      violations: 2,
      unavailable: 1,
      points: 2,
    });
    expect(summary.types).toEqual([
      { type: "ac", count: 1 },
      { type: "floor", count: 1 },
    ]);
    expect(summary.totals).toMatchObject({
      inspections: 2,
      violations: 2,
      unavailable: 1,
      points: 2,
      roomsInspected: 2,
      roomsWithProblems: 1,
    });
  });

  it("includes rooms without activity at zero", () => {
    const summary = summarizeReport({ rooms, inspections: [], violations: [], scores: [] });
    expect(summary.rooms).toHaveLength(3);
    expect(summary.totals.roomsInspected).toBe(0);
  });

  it("quotes CSV cells that Excel would break", () => {
    expect(csvCell("ปกติ")).toBe("ปกติ");
    expect(csvCell("ห้อง 2101, ชั้น 1")).toBe('"ห้อง 2101, ชั้น 1"');
    expect(csvCell('พูดว่า "ดี"')).toBe('"พูดว่า ""ดี"""');
  });

  it("adds a BOM and CRLF so Excel reads Thai correctly", () => {
    const csv = buildCsv(["ห้อง", "คะแนน"], [["2101", 3]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("ห้อง,คะแนน\r\n2101,3\r\n");
  });

  it("validates real date ranges up to one year", () => {
    expect(isValidDateRange("2026-12-01", "2026-12-31")).toBe(true);
    expect(isValidDateRange("2026-12-31", "2026-12-01")).toBe(false);
    expect(isValidDateRange("2026-02-30", "2026-03-01")).toBe(false);
    expect(isValidDateRange("2026-01-01", "2027-06-01")).toBe(false);
  });
});

describe("room day with refunded points", () => {
  it("labels an un-inspected day", () => {
    expect(summarizeRoomDay(null)).toMatchObject({
      label: "ยังไม่ตรวจ",
      tone: "info",
      points: 0,
      refunded: false,
    });
  });

  it("labels a clean room and a room with problems", () => {
    expect(summarizeRoomDay({ status: "done", violationCount: 0 }).label).toBe("เรียบร้อย");
    expect(summarizeRoomDay({ status: "done", violationCount: 2 })).toMatchObject({
      label: "พบ 2 ข้อ",
      tone: "danger",
      points: 2,
    });
  });

  it("shows a fully refunded day as clean", () => {
    expect(summarizeRoomDay({ status: "done", violationCount: 1 }, 1)).toEqual({
      label: "เรียบร้อย",
      tone: "success",
      points: 0,
      refunded: true,
    });
  });

  it("subtracts a partial refund from the remaining points", () => {
    const summary = summarizeRoomDay({ status: "done", violationCount: 2 }, 1);
    expect(summary.label).toBe("พบ 1 ข้อ");
    expect(summary.refunded).toBe(false);
  });

  it("keeps unavailable but marks the refund", () => {
    expect(summarizeRoomDay({ status: "unavailable", violationCount: 0 })).toMatchObject({
      label: "ตรวจไม่ได้",
      points: 1,
      refunded: false,
    });
    expect(summarizeRoomDay({ status: "unavailable", violationCount: 0 }, 1)).toMatchObject({
      label: "ตรวจไม่ได้ · คืนคะแนนแล้ว",
      points: 0,
      refunded: true,
    });
  });

  it("does not mark a clean room as refunded", () => {
    expect(summarizeRoomDay({ status: "done", violationCount: 0 }, 1).refunded).toBe(false);
  });
});
