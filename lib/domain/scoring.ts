export type ScoreRow = {
  room_code: string;
  building_id: number;
  points: number;
};

export type RankedRoom = ScoreRow & { rank: number };

/** กลุ่มอันดับเดียวกัน — ห้องที่คะแนนเท่ากันจะอยู่แถวเดียวกัน */
export type RankGroup = {
  rank: number;
  points: number;
  rooms: RankedRoom[];
};


/**
 * อันดับร่วม (competition ranking): คะแนนเท่ากันได้อันดับเดียวกัน
 * และอันดับถัดไปข้ามไป เช่น 1, 1, 1, 4
 * การเรียงภายในกลุ่มที่เสมอใช้รหัสห้องเพื่อการแสดงผลเท่านั้น
 */
export function rankRooms(rows: ScoreRow[]): RankedRoom[] {
  const sorted = [...rows].sort(
    (a, b) => a.points - b.points || a.room_code.localeCompare(b.room_code),
  );

  let lastPoints: number | null = null;
  let lastRank = 0;

  return sorted.map((row, index) => {
    if (row.points !== lastPoints) {
      lastRank = index + 1;
      lastPoints = row.points;
    }
    return { ...row, rank: lastRank };
  });
}

export function rankOf(ranked: RankedRoom[], code: string): RankedRoom | null {
  return ranked.find((room) => room.room_code === code) ?? null;
}

export function isTied(ranked: RankedRoom[], code: string): boolean {
  const room = rankOf(ranked, code);
  if (!room) return false;
  return ranked.filter((item) => item.points === room.points).length > 1;
}

export function roomsWithPoints(ranked: RankedRoom[], points: number): RankedRoom[] {
  return ranked.filter((room) => room.points === points);
}

/**
 * รวมห้องที่คะแนนเท่ากันเป็นกลุ่มเดียว (อันดับร่วม)
 * ต้องรับผลลัพธ์จาก rankRooms ซึ่งเรียงตามคะแนนแล้ว
 */
export function groupRanked(ranked: RankedRoom[]): RankGroup[] {
  const groups: RankGroup[] = [];

  for (const room of ranked) {
    const last = groups.at(-1);
    if (last && last.points === room.points) {
      last.rooms.push(room);
    } else {
      groups.push({ rank: room.rank, points: room.points, rooms: [room] });
    }
  }

  return groups;
}

/**
 * tiebreaker สำหรับมอบรางวัลเท่านั้น (ไม่ใช้บนหน้าเว็บ)
 * ลำดับ: น้อยวันผิด -> น้อยครั้งที่ตรวจไม่ได้ -> ช่วงเวลาที่ยาวกว่า -> รหัสห้อง
 */
export type TiebreakInput = {
  roomCode: string;
  daysWithViolation: number;
  unavailableCount: number;
  longerRangePoints: number;
};

export function compareForAward(a: TiebreakInput, b: TiebreakInput): number {
  if (a.daysWithViolation !== b.daysWithViolation) {
    return a.daysWithViolation - b.daysWithViolation;
  }
  if (a.unavailableCount !== b.unavailableCount) {
    return a.unavailableCount - b.unavailableCount;
  }
  if (a.longerRangePoints !== b.longerRangePoints) {
    return a.longerRangePoints - b.longerRangePoints;
  }
  return a.roomCode.localeCompare(b.roomCode);
}
