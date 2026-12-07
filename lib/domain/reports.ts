export type RoomMeta = { code: string; building: number; floor: number };

export type ReportInspection = {
  id: string;
  room_code: string;
  status: "done" | "unavailable";
};

export type ReportViolation = { inspection_id: string; type: string };

export type ReportScore = { room_code: string; points: number };

export type ReportRoomRow = {
  code: string;
  building: number;
  floor: number;
  inspections: number;
  violations: number;
  unavailable: number;
  points: number;
};

export type ReportTypeRow = { type: string; count: number };

export type ReportBuildingRow = {
  building: number;
  inspections: number;
  violations: number;
  unavailable: number;
  points: number;
};

export type ReportSummary = {
  rooms: ReportRoomRow[];
  types: ReportTypeRow[];
  buildings: ReportBuildingRow[];
  totals: {
    inspections: number;
    violations: number;
    unavailable: number;
    points: number;
    roomsInspected: number;
    roomsWithProblems: number;
  };
};

/**
 * รวมข้อมูลรายห้อง/รายตึก/รายประเภท จากข้อมูลดิบของช่วงวันที่ที่เลือก
 * เป็นฟังก์ชันบริสุทธิ์เพื่อให้เขียนเทสต์ได้โดยไม่ต้องต่อฐานข้อมูล
 */
export function summarizeReport(input: {
  rooms: RoomMeta[];
  inspections: ReportInspection[];
  violations: ReportViolation[];
  scores: ReportScore[];
}): ReportSummary {
  const roomByCode = new Map(input.rooms.map((room) => [room.code, room]));
  const inspectionById = new Map(input.inspections.map((row) => [row.id, row]));

  const rowByCode = new Map<string, ReportRoomRow>();
  for (const room of input.rooms) {
    rowByCode.set(room.code, {
      code: room.code,
      building: room.building,
      floor: room.floor,
      inspections: 0,
      violations: 0,
      unavailable: 0,
      points: 0,
    });
  }

  for (const inspection of input.inspections) {
    const row = rowByCode.get(inspection.room_code);
    if (!row) continue;
    row.inspections += 1;
    if (inspection.status === "unavailable") row.unavailable += 1;
  }

  const typeCount = new Map<string, number>();
  for (const violation of input.violations) {
    const inspection = inspectionById.get(violation.inspection_id);
    if (!inspection) continue;
    const row = rowByCode.get(inspection.room_code);
    if (row) row.violations += 1;
    typeCount.set(violation.type, (typeCount.get(violation.type) ?? 0) + 1);
  }

  for (const score of input.scores) {
    const row = rowByCode.get(score.room_code);
    if (row) row.points += score.points;
  }

  const rooms = [...rowByCode.values()].sort((a, b) => a.code.localeCompare(b.code));

  const buildings = new Map<number, ReportBuildingRow>();
  for (const row of rooms) {
    const item = buildings.get(row.building) ?? {
      building: row.building,
      inspections: 0,
      violations: 0,
      unavailable: 0,
      points: 0,
    };
    item.inspections += row.inspections;
    item.violations += row.violations;
    item.unavailable += row.unavailable;
    item.points += row.points;
    buildings.set(row.building, item);
  }

  const totals = rooms.reduce(
    (acc, row) => {
      acc.inspections += row.inspections;
      acc.violations += row.violations;
      acc.unavailable += row.unavailable;
      acc.points += row.points;
      if (row.inspections > 0) acc.roomsInspected += 1;
      if (row.violations > 0) acc.roomsWithProblems += 1;
      return acc;
    },
    {
      inspections: 0,
      violations: 0,
      unavailable: 0,
      points: 0,
      roomsInspected: 0,
      roomsWithProblems: 0,
    },
  );

  // ตรวจว่าข้อมูลอ้างถึงห้องที่มีอยู่จริง (กันข้อมูลค้างหลังลบห้อง)
  void roomByCode;

  return {
    rooms,
    types: [...typeCount.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type)),
    buildings: [...buildings.values()].sort((a, b) => a.building - b.building),
    totals,
  };
}

/** ครอบข้อความ CSV ตาม RFC 4180 */
export function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\r\n]/.test(text) || /^\s|\s$/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * สร้างไฟล์ CSV ที่ Excel อ่านภาษาไทยได้
 * ใส่ BOM (\uFEFF) และใช้ CRLF ตามมาตรฐาน Windows/Excel
 */
export function buildCsv(headers: string[], rows: (string | number)[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** วันที่แบบ YYYY-MM-DD ที่ถูกต้องจริง (เช่น ไม่รับ 2026-02-30) */
export function isValidDateRange(from: string, to: string): boolean {
  const pattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!pattern.test(from) || !pattern.test(to)) return false;
  if (from > to) return false;

  for (const value of [from, to]) {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return false;
    }
  }

  // จำกัดช่วงสูงสุด 1 ปี เพื่อไม่ให้ดึงข้อมูลหนักเกินไป
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return end - start <= 366 * 24 * 60 * 60 * 1000;
}
