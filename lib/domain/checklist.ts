export type ViolationType = "floor" | "ac" | "fan" | "chair" | "window" | "trash" | "desk";

export type ChecklistItem = {
  type: ViolationType;
  label: string;
  rule: string;
};

/** 7 รายการที่ตรวจ — ตรงกับ AGENTS.md ข้อ 11.4 */
export const CHECKLIST: readonly ChecklistItem[] = [
  { type: "floor", label: "กวาดพื้น", rule: "มีขยะหรือสิ่งสกปรกที่เห็นได้ชัด" },
  { type: "ac", label: "ปิดแอร์", rule: "แอร์ยังทำงานอยู่" },
  { type: "fan", label: "ปิดพัดลม", rule: "พัดลมเพดานยังทำงานอยู่" },
  { type: "chair", label: "เก็บเก้าอี้", rule: "เก้าอี้ไม่ถูกเก็บเข้าที่" },
  { type: "window", label: "ปิดหน้าต่าง", rule: "หน้าต่างไม่สนิท" },
  { type: "trash", label: "ทิ้งขยะในถัง", rule: "ยังมีขยะอยู่ในถัง" },
  { type: "desk", label: "โต๊ะเรียนไม่เรียบร้อย", rule: "โต๊ะไม่เรียบร้อยหรือมีของวางอยู่" },
] as const;

const BY_TYPE = new Map<string, ChecklistItem>(CHECKLIST.map((item) => [item.type, item]));

export function checklistItem(type: string): ChecklistItem | undefined {
  return BY_TYPE.get(type);
}

export function isViolationType(value: string): value is ViolationType {
  return BY_TYPE.has(value);
}

export const UNAVAILABLE_REASONS = [
  "ห้องถูกล็อก",
  "ไม่พบผู้ดูแลเปิดห้อง",
  "งดการเรียนการสอน",
  "อื่น ๆ",
] as const;
