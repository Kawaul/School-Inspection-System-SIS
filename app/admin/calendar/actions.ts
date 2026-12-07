"use server";

import { revalidatePath } from "next/cache";
import { adminProfileOrNull } from "@/lib/auth/admin";
import { saveDutyAssignments } from "@/lib/data/line";
import { formatDate, parseDate } from "@/lib/domain/period";
import { createAdminClient } from "@/lib/supabase/admin";

export type CalendarActionState = { error?: string; ok?: string };

const CALENDAR_KINDS = new Set(["holiday", "exam", "event", "school"]);

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return formatDate(parseDate(value)) === value;
}

export async function saveCalendarDay(
  _prev: CalendarActionState,
  formData: FormData,
): Promise<CalendarActionState> {
  const profile = await adminProfileOrNull();
  if (!profile) return { error: "ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่" };

  const admin = createAdminClient();
  if (!admin) return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const date = String(formData.get("date") ?? "").trim();
  const kind = String(formData.get("kind") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!isValidDate(date)) return { error: "วันที่ไม่ถูกต้อง" };
  if (note.length > 200) return { error: "หมายเหตุยาวเกินไป (ไม่เกิน 200 ตัวอักษร)" };

  if (kind === "auto") {
    const { error } = await admin.from("school_calendar").delete().eq("date", date);
    if (error) return { error: "ล้างเครื่องหมายปฏิทินไม่สำเร็จ กรุณาลองใหม่" };
    revalidatePath("/admin/calendar");
    revalidatePath("/admin/notifications");
    return { ok: "ล้างเครื่องหมายแล้ว ระบบจะใช้ค่าเริ่มต้น (จ.–ศ. เปิดเรียน, ส.–อา. หยุด)" };
  }

  if (!CALENDAR_KINDS.has(kind)) return { error: "ประเภทวันที่ไม่ถูกต้อง" };

  const { error } = await admin.from("school_calendar").upsert(
    {
      date,
      kind,
      note: note || null,
      // ผู้ดูแลระบบตั้งเอง จึงยกเลิกเครื่องหมาย "อัตโนมัติ" เดิม
      is_auto: false,
    },
    { onConflict: "date" },
  );

  if (error) return { error: "บันทึกปฏิทินไม่สำเร็จ กรุณาลองใหม่" };

  revalidatePath("/admin/calendar");
  revalidatePath("/admin/notifications");
  return { ok: "บันทึกปฏิทินแล้ว" };
}

export async function saveDuty(
  _prev: CalendarActionState,
  formData: FormData,
): Promise<CalendarActionState> {
  const profile = await adminProfileOrNull();
  if (!profile) return { error: "ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่" };

  const admin = createAdminClient();
  if (!admin) return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const date = String(formData.get("date") ?? "").trim();
  if (!isValidDate(date)) return { error: "วันที่ไม่ถูกต้อง" };

  const ids = [
    ...new Set(
      formData
        .getAll("teacherIds")
        .map((value) => String(value).trim())
        .filter((value) => /^[0-9a-f-]{36}$/i.test(value)),
    ),
  ];

  if (ids.length > 30) return { error: "เลือกครูเวรได้ไม่เกิน 30 คนต่อวัน" };

  const saved = await saveDutyAssignments(admin, date, ids);
  if (!saved.ok) return { error: saved.error };

  revalidatePath("/admin/calendar");
  revalidatePath("/admin/notifications");
  return {
    ok: ids.length ? `บันทึกครูเวร ${ids.length} คนแล้ว` : "ล้างรายชื่อครูเวรของวันนี้แล้ว",
  };
}
