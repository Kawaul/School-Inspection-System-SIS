/**
 * การตั้งค่าระบบแจ้งเตือน LINE
 *
 * เก็บในตาราง app_settings (key = 'line') เพื่อให้ผู้ดูแลระบบเปิด/ปิดได้เอง
 * โดยไม่ต้องแก้ env หรือ deploy ใหม่
 *
 * ค่าเริ่มต้นคือ "ปิดใช้งาน + โหมดทดสอบ" เพื่อความปลอดภัย
 * ระบบจะไม่ส่งข้อความจริงจนกว่าจะเปิดสวิตช์หลักและปิดโหมดทดสอบ
 */

export const LINE_FEATURES = ["dutyReminder", "summary", "autoHoliday", "endOfDay"] as const;

export type LineFeature = (typeof LINE_FEATURES)[number];

export const LINE_FEATURE_INFO: Record<LineFeature, { label: string; description: string }> = {
  dutyReminder: {
    label: "แจ้งเตือนครูเวรประจำวัน",
    description: "ส่งเข้ากลุ่มครูเวรตอนเช้า พร้อมรายชื่อครูเวรของวัน",
  },
  summary: {
    label: "สรุปห้องที่มีปัญหา",
    description: "ส่งตอน 17:00 ถ้าตรวจครบ หรือ 17:30 เมื่อถึงเวลาสุดท้าย",
  },
  autoHoliday: {
    label: "วันหยุดอัตโนมัติ",
    description: "แจ้งผู้ดูแลระบบเมื่อไม่มีการตรวจ และตั้งวันหยุดให้ถ้ายังไม่มีการตรวจ",
  },
  endOfDay: {
    label: "ปิดวันและแจ้งห้องที่ยังไม่ตรวจ",
    description: "สรุปให้ผู้ดูแลระบบก่อนเที่ยงคืน และบันทึกคะแนนห้องที่ไม่ถูกตรวจ",
  },
};

export const LINE_TIME_KEYS = [
  "dutyReminder",
  "summary",
  "summaryGrace",
  "autoHolidayWarn",
  "autoHolidayDecide",
  "endOfDay",
] as const;

export type LineTimeKey = (typeof LINE_TIME_KEYS)[number];

export const LINE_TIME_INFO: Record<LineTimeKey, { label: string; description: string }> = {
  dutyReminder: {
    label: "แจ้งเตือนครูเวร",
    description: "เวลาส่งรายชื่อครูเวรประจำวัน (ยังไม่ยืนยันกับโรงเรียน)",
  },
  summary: {
    label: "สรุปครั้งแรก",
    description: "ถ้าตรวจครบก่อนเวลานี้ ระบบจะส่งสรุปทันที",
  },
  summaryGrace: {
    label: "เวลาสุดท้ายของสรุป",
    description: "ถ้ายังตรวจไม่ครบ ระบบจะส่งสรุปฉบับสุดท้ายตอนนี้",
  },
  autoHolidayWarn: {
    label: "เตือนก่อนตั้งวันหยุด",
    description: "แจ้งผู้ดูแลระบบทาง LINE ส่วนตัวเมื่อไม่มีการตรวจ",
  },
  autoHolidayDecide: {
    label: "ตัดสินวันหยุดอัตโนมัติ",
    description: "ถ้ายังไม่มีการตรวจ ระบบจะบันทึกวันนี้เป็นวันหยุด",
  },
  endOfDay: {
    label: "ปิดวัน",
    description: "ก่อนเที่ยงคืน 5 นาที เพื่อให้รอบอัตโนมัติทำงานทัน",
  },
};

export type LineSettings = {
  enabled: boolean;
  dryRun: boolean;
  channelAccessToken: string;
  groupTargetId: string;
  adminUserId: string;
  features: Record<LineFeature, boolean>;
  times: Record<LineTimeKey, string>;
};

export function defaultLineSettings(): LineSettings {
  return {
    enabled: false,
    dryRun: true,
    channelAccessToken: "",
    groupTargetId: "",
    adminUserId: "",
    features: {
      dutyReminder: true,
      summary: true,
      autoHoliday: true,
      endOfDay: true,
    },
    times: {
      dutyReminder: "07:30",
      summary: "17:00",
      summaryGrace: "17:30",
      autoHolidayWarn: "16:30",
      autoHolidayDecide: "16:50",
      endOfDay: "23:55",
    },
  };
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTimeString(value: string): boolean {
  return TIME_PATTERN.test(value);
}

/** "17:30" → 1050 */
export function minutesFromTime(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return 0;
  return hour * 60 + minute;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function readString(value: unknown, maxLength: number, fallback: string): string {
  if (typeof value !== "string") return fallback;
  return value.trim().slice(0, maxLength);
}

function readTime(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return isTimeString(trimmed) ? trimmed : fallback;
}

/**
 * รวมค่าที่บันทึกไว้กับค่าเริ่มต้นทีละฟิลด์
 * ฟิลด์ที่เสียหายจะกลับไปใช้ค่าเริ่มต้น ไม่ทำให้การตั้งค่าทั้งก้อนพัง
 */
export function normalizeLineSettings(value: unknown): LineSettings {
  const base = defaultLineSettings();
  if (!isRecord(value)) return base;

  const features = isRecord(value.features) ? value.features : {};
  const times = isRecord(value.times) ? value.times : {};

  return {
    enabled: readBoolean(value.enabled, base.enabled),
    dryRun: readBoolean(value.dryRun, base.dryRun),
    channelAccessToken: readString(value.channelAccessToken, 500, base.channelAccessToken),
    groupTargetId: readString(value.groupTargetId, 100, base.groupTargetId),
    adminUserId: readString(value.adminUserId, 100, base.adminUserId),
    features: {
      dutyReminder: readBoolean(features.dutyReminder, base.features.dutyReminder),
      summary: readBoolean(features.summary, base.features.summary),
      autoHoliday: readBoolean(features.autoHoliday, base.features.autoHoliday),
      endOfDay: readBoolean(features.endOfDay, base.features.endOfDay),
    },
    times: {
      dutyReminder: readTime(times.dutyReminder, base.times.dutyReminder),
      summary: readTime(times.summary, base.times.summary),
      summaryGrace: readTime(times.summaryGrace, base.times.summaryGrace),
      autoHolidayWarn: readTime(times.autoHolidayWarn, base.times.autoHolidayWarn),
      autoHolidayDecide: readTime(times.autoHolidayDecide, base.times.autoHolidayDecide),
      endOfDay: readTime(times.endOfDay, base.times.endOfDay),
    },
  };
}

/** มี token + ปลายทางกลุ่ม ครบพอจะส่งเข้ากลุ่มหรือยัง */
export function isLineConfigured(settings: LineSettings): boolean {
  return Boolean(settings.channelAccessToken && settings.groupTargetId);
}

export function hasAdminTarget(settings: LineSettings): boolean {
  return Boolean(settings.adminUserId);
}

/** แสดงเฉพาะท้ายของ token ไม่ให้หลุดทั้งค่า */
export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 4) return "••••";
  return `••••${value.slice(-4)}`;
}
