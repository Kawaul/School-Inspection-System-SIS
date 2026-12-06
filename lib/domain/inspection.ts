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
 * เส้นทางรูปหลักฐานต้องอยู่ในรูปแบบ {วันที่}/{รหัสห้อง}/{ไฟล์}
 * ใช้ตรวจว่าผู้ใช้ไม่ได้อ้างอิงรูปของห้องหรือวันอื่น
 */
export function isEvidencePath(path: string, date: string, roomCode: string): boolean {
  const prefix = `${date}/${roomCode}/`;
  return path.startsWith(prefix) && path.length > prefix.length && !path.includes("..");
}
