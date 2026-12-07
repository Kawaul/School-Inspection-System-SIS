"use server";

import { revalidatePath } from "next/cache";
import { adminProfileOrNull } from "@/lib/auth/admin";
import { loadLineSettings, saveLineSettings } from "@/lib/data/line";
import {
  LINE_FEATURES,
  LINE_TIME_INFO,
  LINE_TIME_KEYS,
  minutesFromTime,
  isTimeString,
  type LineFeature,
  type LineSettings,
  type LineTimeKey,
} from "@/lib/domain/line-settings";
import { thaiDate, todayInBangkok } from "@/lib/domain/period";
import { getBotInfo, pushTextMessage } from "@/lib/line/client";
import { missingCredentials, resolveLineCredentials } from "@/lib/line/credentials";
import { runNotifications } from "@/lib/notifications/run";
import { createAdminClient } from "@/lib/supabase/admin";

export type LineActionState = {
  error?: string;
  ok?: string;
  detail?: string;
};

function outcomeSummary(outcomes: { outcome: string }[]): string {
  if (!outcomes.length) return "ไม่มีข้อความที่ถึงเวลาส่งในตอนนี้";
  const counts = new Map<string, number>();
  for (const item of outcomes) {
    counts.set(item.outcome, (counts.get(item.outcome) ?? 0) + 1);
  }
  const labels: Record<string, string> = {
    sent: "ส่งจริง",
    dry_run: "ซ้อม (dry run)",
    skipped: "ข้าม",
    failed: "ล้มเหลว",
    already: "ส่งไปแล้ว",
    in_progress: "กำลังส่งรอบอื่น",
  };
  const parts = [...counts.entries()].map(
    ([key, count]) => `${labels[key] ?? key} ${count}`,
  );
  return `ตรวจแล้ว ${outcomes.length} รายการ · ${parts.join(" · ")}`;
}

export async function saveLineConfiguration(
  _prev: LineActionState,
  formData: FormData,
): Promise<LineActionState> {
  const profile = await adminProfileOrNull();
  if (!profile) return { error: "ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่" };

  const admin = createAdminClient();
  if (!admin) return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const snapshot = await loadLineSettings(admin);
  if (!snapshot.installed) {
    return {
      error:
        "ยังไม่ได้สร้างตาราง app_settings — กรุณารัน SQL จาก docs/architecture/phase6-line.md ใน Supabase SQL Editor ก่อน",
    };
  }

  const current = snapshot.settings;
  const tokenInput = String(formData.get("channelAccessToken") ?? "").trim();
  const clearToken = formData.get("clearToken") === "on";

  let token = current.channelAccessToken;
  if (clearToken) {
    token = "";
  } else if (tokenInput) {
    if (tokenInput.length > 500 || /\s/.test(tokenInput)) {
      return { error: "Channel access token ไม่ถูกต้อง (ต้องไม่มีช่องว่าง และไม่เกิน 500 ตัวอักษร)" };
    }
    token = tokenInput;
  }

  const groupTargetId = String(formData.get("groupTargetId") ?? "").trim();
  const adminUserId = String(formData.get("adminUserId") ?? "").trim();

  if (groupTargetId.length > 100) return { error: "Group ID ยาวเกินไป" };
  if (adminUserId.length > 100) return { error: "User ID ของผู้ดูแลระบบยาวเกินไป" };

  // LINE ใช้ C ขึ้นต้นสำหรับกลุ่ม, R สำหรับห้องแชท และ U สำหรับผู้ใช้
  if (groupTargetId && !/^[CR]/.test(groupTargetId)) {
    return { error: "Group ID ต้องขึ้นต้นด้วย C (กลุ่ม) หรือ R (ห้องแชท) ตามรูปแบบของ LINE" };
  }
  if (adminUserId && !/^U/.test(adminUserId)) {
    return { error: "User ID ของผู้ดูแลระบบต้องขึ้นต้นด้วย U ตามรูปแบบของ LINE" };
  }

  const times = {} as Record<LineTimeKey, string>;
  for (const key of LINE_TIME_KEYS) {
    const value = String(formData.get(`time_${key}`) ?? "").trim();
    if (!isTimeString(value)) {
      return { error: `เวลาไม่ถูกต้อง: ${LINE_TIME_INFO[key].label} (ต้องอยู่ในรูปแบบ HH:MM)` };
    }
    times[key] = value;
  }

  if (minutesFromTime(times.summaryGrace) < minutesFromTime(times.summary)) {
    return { error: "เวลาสุดท้ายของสรุปต้องไม่ก่อนเวลาสรุปครั้งแรก" };
  }
  if (minutesFromTime(times.autoHolidayDecide) < minutesFromTime(times.autoHolidayWarn)) {
    return { error: "เวลาตัดสินวันหยุดอัตโนมัติต้องไม่ก่อนเวลาแจ้งเตือน" };
  }
  if (minutesFromTime(times.endOfDay) < minutesFromTime(times.summaryGrace)) {
    return { error: "เวลาปิดวันต้องไม่ก่อนเวลาสุดท้ายของสรุป" };
  }

  const features = Object.fromEntries(
    LINE_FEATURES.map((key) => [key, formData.get(`feature_${key}`) === "on"]),
  ) as Record<LineFeature, boolean>;

  const settings: LineSettings = {
    enabled: formData.get("enabled") === "on",
    dryRun: formData.get("dryRun") === "on",
    channelAccessToken: token,
    groupTargetId,
    adminUserId,
    features,
    times,
  };

  const credentials = resolveLineCredentials(settings);

  // กันการเปิดส่งจริงโดยที่ยังตั้งค่าไม่ครบ
  if (settings.enabled && !settings.dryRun) {
    const missing = missingCredentials(settings, credentials);
    if (missing.length) {
      return { error: `ยังเปิดส่งจริงไม่ได้ เพราะยังขาด: ${missing.join(", ")}` };
    }
  }

  const saved = await saveLineSettings(admin, settings, profile.id);
  if (!saved.ok) return { error: saved.error };

  revalidatePath("/admin/notifications");
  revalidatePath("/admin");
  return {
    ok: settings.enabled
      ? settings.dryRun
        ? "บันทึกแล้ว — ระบบเปิดอยู่แต่เป็นโหมดทดสอบ (ไม่ส่งจริง)"
        : "บันทึกแล้ว — ระบบจะส่งข้อความจริงตามเวลาที่ตั้งไว้"
      : "บันทึกแล้ว — ระบบแจ้งเตือนปิดอยู่",
  };
}

export async function runNotificationsNow(): Promise<LineActionState> {
  const profile = await adminProfileOrNull();
  if (!profile) return { error: "ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่" };

  const result = await runNotifications(new Date(), { source: "admin" });

  if (!result.ok) {
    if (result.reason === "setup") return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };
    if (result.reason === "not-installed") {
      return { error: "ยังไม่ได้สร้างตาราง app_settings — กรุณารัน SQL ก่อน" };
    }
    if (result.reason === "disabled") {
      return { error: "ระบบแจ้งเตือน LINE ปิดอยู่ — เปิดสวิตช์หลักก่อน" };
    }
    return { error: "ตรวจการแจ้งเตือนไม่สำเร็จ" };
  }

  revalidatePath("/admin/notifications");

  const failed = result.outcomes.filter((item) => item.outcome === "failed");
  return {
    ok: outcomeSummary(result.outcomes),
    detail: result.dryRun
      ? "โหมดทดสอบ: ระบบบันทึกข้อความไว้แต่ไม่ได้ส่งจริง และไม่แก้ปฏิทินหรือคะแนน"
      : failed.length
        ? `มีข้อความล้มเหลว ${failed.length} รายการ ระบบจะลองใหม่ในรอบถัดไป`
        : undefined,
  };
}

export async function testLineConnection(): Promise<LineActionState> {
  const profile = await adminProfileOrNull();
  if (!profile) return { error: "ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่" };

  const admin = createAdminClient();
  if (!admin) return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const { settings } = await loadLineSettings(admin);
  const credentials = resolveLineCredentials(settings);
  if (!credentials.token) return { error: "ยังไม่ได้ตั้งค่า Channel access token" };

  const info = await getBotInfo(credentials.token);
  if (!info.ok) return { error: `เชื่อมต่อ LINE ไม่สำเร็จ: ${info.message}` };

  return {
    ok: `เชื่อมต่อได้: ${info.displayName}${info.basicId ? ` (${info.basicId})` : ""}`,
  };
}

export async function sendTestMessage(): Promise<LineActionState> {
  const profile = await adminProfileOrNull();
  if (!profile) return { error: "ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่" };

  const admin = createAdminClient();
  if (!admin) return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const { settings } = await loadLineSettings(admin);
  if (!settings.enabled) {
    return { error: "เปิดสวิตช์หลักของระบบแจ้งเตือนก่อนจึงจะส่งข้อความทดสอบได้" };
  }
  if (settings.dryRun) {
    return {
      error: "อยู่ในโหมดทดสอบ (dry run) — ยังไม่ส่งจริง ปิดโหมดทดสอบก่อนแล้วลองใหม่",
    };
  }

  const credentials = resolveLineCredentials(settings);
  if (!credentials.token || !credentials.groupId) {
    return { error: "ยังไม่ได้ตั้งค่า token หรือ Group ID ของกลุ่มครูเวร" };
  }

  const now = new Date();
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);

  const result = await pushTextMessage({
    token: credentials.token,
    to: credentials.groupId,
    text: [
      "[ทดสอบ] ระบบแจ้งเตือน SIS",
      `วันที่ ${thaiDate(todayInBangkok(now))} เวลา ${time} น.`,
      "",
      "ถ้าได้รับข้อความนี้ แปลว่าระบบส่งเข้ากลุ่มครูเวรได้ถูกต้อง",
    ].join("\n"),
  });

  if (!result.ok) {
    return { error: `ส่งข้อความทดสอบไม่สำเร็จ: ${result.message}` };
  }

  return { ok: "ส่งข้อความทดสอบเข้ากลุ่มครูเวรแล้ว" };
}
