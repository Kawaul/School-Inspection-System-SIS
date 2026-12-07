/**
 * คะแนนที่จะคืนให้ห้องจากการอนุมัติคำร้อง
 *
 * - ใช้คะแนนที่ถูกหักจริงของผลตรวจนั้น (ledger) เพื่อให้ยอดวันนั้นกลับเป็น 0
 * - ถ้ายังไม่มีแถวคะแนน (ข้อมูลเก่า) ใช้จำนวนข้อผิดพลาด หรือ 1 สำหรับ "ตรวจไม่ได้"
 * - ไม่คืนเกินกว่าที่ถูกหัก และไม่คืนค่าติดลบ
 */
export function creditForInspection(input: {
  status: "done" | "unavailable";
  chargedPoints: number | null;
  violationCount: number;
}): number {
  const fallback = input.status === "unavailable" ? 1 : input.violationCount;
  const charged = input.chargedPoints ?? fallback;
  return Math.max(0, Math.trunc(charged));
}
