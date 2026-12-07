import type { LineSettings } from "@/lib/domain/line-settings";

export type LineCredentials = {
  token: string;
  groupId: string;
  adminUserId: string;
};

/**
 * ค่าที่บันทึกในหน้าผู้ดูแลระบบมาก่อน ถ้ายังว่างจึงใช้ค่าจาก env
 * (env มีไว้ตอน deploy ครั้งแรกหรือกรณีฉุกเฉิน โดยไม่ต้องแก้ฐานข้อมูล)
 */
export function resolveLineCredentials(settings: LineSettings): LineCredentials {
  return {
    token: settings.channelAccessToken || process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim() || "",
    groupId: settings.groupTargetId || process.env.LINE_GROUP_ID?.trim() || "",
    adminUserId: settings.adminUserId || process.env.LINE_ADMIN_USER_ID?.trim() || "",
  };
}

/** ค่าที่ต้องมีก่อนเปิดส่งจริง (แยกตามปลายทาง) */
export function missingCredentials(
  settings: LineSettings,
  credentials: LineCredentials,
): string[] {
  const missing: string[] = [];
  if (!credentials.token) missing.push("Channel access token");
  if (settings.features.summary || settings.features.dutyReminder) {
    if (!credentials.groupId) missing.push("Group ID ของกลุ่มครูเวร");
  }
  if (settings.features.autoHoliday || settings.features.endOfDay) {
    if (!credentials.adminUserId) missing.push("User ID ของผู้ดูแลระบบ");
  }
  return missing;
}
