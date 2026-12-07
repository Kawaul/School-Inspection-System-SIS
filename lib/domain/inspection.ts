export type RoomStatusRecord = {
  status: "done" | "unavailable";
  violationCount: number;
};

/** ข้อความสถานะห้อง ต้องมีข้อความกำกับเสมอ ไม่ใช้สีอย่างเดียว */
export function roomStatusLabel(record: RoomStatusRecord | null | undefined): string {
  if (!record) return "ยังไม่ตรวจ";
  if (record.status === "unavailable") return "ตรวจไม่ได้";
  if (record.violationCount > 0) return `เสร็จสิ้น · ${record.violationCount} ข้อ`;
  return "เสร็จสิ้น · เรียบร้อย";
}

/**
 * สรุปสถานะของห้องในหนึ่งวัน โดยหักคะแนนที่ได้รับคืนจากคำร้องที่อนุมัติแล้ว
 * - วันที่ถูกคืนคะแนนจนเหลือ 0 จะแสดง "เรียบร้อย" เหมือนห้องที่ไม่มีปัญหา
 * - "ตรวจไม่ได้" ยังคงแจ้งว่าเข้าตรวจไม่ได้ แต่ระบุว่าคืนคะแนนแล้ว
 */
export type RoomDayTone = "info" | "warning" | "danger" | "success";

export type RoomDaySummary = {
  points: number;
  label: string;
  tone: RoomDayTone;
  refunded: boolean;
};

export function summarizeRoomDay(
  record: RoomStatusRecord | null | undefined,
  refundedPoints = 0,
): RoomDaySummary {
  const credit = Math.max(0, Math.trunc(refundedPoints));

  if (!record) {
    return { points: 0, label: "ยังไม่ตรวจ", tone: "info", refunded: false };
  }

  if (record.status === "unavailable") {
    const refunded = credit >= 1;
    return {
      points: refunded ? 0 : 1,
      label: refunded ? "ตรวจไม่ได้ · คืนคะแนนแล้ว" : "ตรวจไม่ได้",
      tone: "warning",
      refunded,
    };
  }

  const points = Math.max(0, record.violationCount - credit);
  return {
    points,
    label: points > 0 ? `พบ ${points} ข้อ` : "เรียบร้อย",
    tone: points > 0 ? "danger" : "success",
    refunded: points === 0 && record.violationCount > 0 && credit > 0,
  };
}

/**
 * เส้นทางรูปหลักฐานต้องอยู่ในรูปแบบ {วันที่}/{รหัสห้อง}/{ไฟล์}
 * ใช้ตรวจว่าผู้ใช้ไม่ได้อ้างอิงรูปของห้องหรือวันอื่น
 */
export function isEvidencePath(path: string, date: string, roomCode: string): boolean {
  const prefix = `${date}/${roomCode}/`;
  return path.startsWith(prefix) && path.length > prefix.length && !path.includes("..");
}
