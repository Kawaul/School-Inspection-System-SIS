import type { createAdminClient } from "@/lib/supabase/admin";
import {
  defaultLineSettings,
  isRecord,
  normalizeLineSettings,
  type LineSettings,
} from "@/lib/domain/line-settings";
import type { CalendarDay, DayInspection } from "@/lib/domain/notifications";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

const SETTINGS_KEY = "line";

type StorageError = { code?: string; message?: string } | null;

/** PostgREST คืน PGRST205 เมื่อไม่พบตารางใน schema cache */
export function isMissingTable(error: StorageError): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  return /does not exist|schema cache/i.test(error.message ?? "");
}

export type LineSettingsSnapshot = {
  installed: boolean;
  settings: LineSettings;
  updatedAt: string | null;
  error?: string;
};

export async function loadLineSettings(admin: AdminClient): Promise<LineSettingsSnapshot> {
  const { data, error } = await admin
    .from("app_settings")
    .select("value, updated_at")
    .eq("key", SETTINGS_KEY)
    .maybeSingle();

  if (error) {
    if (isMissingTable(error)) {
      return { installed: false, settings: defaultLineSettings(), updatedAt: null };
    }
    return {
      installed: true,
      settings: defaultLineSettings(),
      updatedAt: null,
      error: "อ่านการตั้งค่า LINE ไม่สำเร็จ — ระบบปิดการส่งไว้ก่อนเพื่อความปลอดภัย",
    };
  }

  return {
    installed: true,
    settings: normalizeLineSettings(data?.value),
    updatedAt: (data?.updated_at as string | null) ?? null,
  };
}

export async function saveLineSettings(
  admin: AdminClient,
  settings: LineSettings,
  updatedBy: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await admin.from("app_settings").upsert(
    {
      key: SETTINGS_KEY,
      value: settings,
      updated_at: new Date().toISOString(),
      updated_by: updatedBy,
    },
    { onConflict: "key" },
  );

  if (!error) return { ok: true };
  if (isMissingTable(error)) {
    return {
      ok: false,
      error:
        "ยังไม่ได้สร้างตาราง app_settings — กรุณารัน SQL จาก docs/architecture/phase6-line.md ใน Supabase SQL Editor",
    };
  }
  return { ok: false, error: "บันทึกการตั้งค่าไม่สำเร็จ กรุณาลองใหม่" };
}

export async function fetchCalendarRange(
  admin: AdminClient,
  from: string,
  to: string,
): Promise<CalendarDay[] | null> {
  const { data, error } = await admin
    .from("school_calendar")
    .select("date, kind, note, is_auto")
    .gte("date", from)
    .lte("date", to)
    .order("date");

  if (error) return null;
  return (data ?? []) as unknown as CalendarDay[];
}

export async function fetchCalendarDay(
  admin: AdminClient,
  date: string,
): Promise<CalendarDay | null> {
  const { data, error } = await admin
    .from("school_calendar")
    .select("date, kind, note, is_auto")
    .eq("date", date)
    .maybeSingle();

  if (error) return null;
  return (data as unknown as CalendarDay | null) ?? null;
}

export async function fetchDayInspections(
  admin: AdminClient,
  date: string,
): Promise<DayInspection[] | null> {
  const { data, error } = await admin
    .from("room_daily")
    .select("room_code, status, violation_count")
    .eq("inspection_date", date);

  if (error) return null;
  return (data ?? []) as unknown as DayInspection[];
}

export type NotificationLogRow = {
  kind: string;
  payload: Record<string, unknown> | null;
  sent_at: string;
};

export async function fetchLogsForDate(
  admin: AdminClient,
  date: string,
): Promise<NotificationLogRow[] | null> {
  const { data, error } = await admin
    .from("notification_log")
    .select("kind, payload, sent_at")
    .eq("sent_date", date);

  if (error) return null;
  return (data ?? []) as unknown as NotificationLogRow[];
}

export async function fetchRecentLogs(
  admin: AdminClient,
  limit = 20,
): Promise<(NotificationLogRow & { sent_date: string })[] | null> {
  const { data, error } = await admin
    .from("notification_log")
    .select("sent_date, kind, payload, sent_at")
    .order("sent_at", { ascending: false })
    .limit(limit);

  if (error) return null;
  return (data ?? []) as unknown as (NotificationLogRow & { sent_date: string })[];
}

/** ชื่อครูเวรของวันที่ระบุ (เรียงตามลำดับที่บันทึก) */
export async function fetchDutyNames(admin: AdminClient, date: string): Promise<string[] | null> {
  const { data: rows, error } = await admin
    .from("duty_assignments")
    .select("profile_id")
    .eq("duty_date", date);

  if (error) return null;
  const ids = (rows ?? []).map((row) => row.profile_id as string);
  if (!ids.length) return [];

  const { data: profiles, error: profileError } = await admin
    .from("profiles")
    .select("id, display_name")
    .in("id", ids);

  if (profileError) return null;
  const byId = new Map((profiles ?? []).map((row) => [row.id as string, row.display_name as string]));
  return ids.map((id) => byId.get(id)).filter((name): name is string => Boolean(name));
}

export async function fetchDutyProfileIds(
  admin: AdminClient,
  date: string,
): Promise<string[] | null> {
  const { data, error } = await admin
    .from("duty_assignments")
    .select("profile_id")
    .eq("duty_date", date);

  if (error) return null;
  return (data ?? []).map((row) => row.profile_id as string);
}

export type TeacherOption = {
  id: string;
  username: string;
  displayName: string;
};

export async function fetchActiveTeachers(admin: AdminClient): Promise<TeacherOption[] | null> {
  const { data, error } = await admin
    .from("profiles")
    .select("id, username, display_name")
    .eq("is_active", true)
    .order("display_name");

  if (error) return null;
  return (data ?? []).map((row) => ({
    id: row.id as string,
    username: row.username as string,
    displayName: row.display_name as string,
  }));
}

export async function saveDutyAssignments(
  admin: AdminClient,
  date: string,
  profileIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: existing, error: readError } = await admin
    .from("duty_assignments")
    .select("profile_id")
    .eq("duty_date", date);

  if (readError) {
    if (isMissingTable(readError)) {
      return {
        ok: false,
        error:
          "ยังไม่ได้ติดตั้งตาราง duty_assignments — กรุณารัน SQL จาก docs/architecture/phase6-line.md ก่อน",
      };
    }
    return { ok: false, error: "อ่านรายชื่อครูเวรเดิมไม่สำเร็จ กรุณาลองใหม่" };
  }

  const current = new Set((existing ?? []).map((row) => row.profile_id as string));
  const wanted = new Set(profileIds);
  const toAdd = profileIds.filter((id) => !current.has(id));
  const toRemove = [...current].filter((id) => !wanted.has(id));

  // ลบเฉพาะคนที่ถูกเอาออก เพื่อไม่ให้ช่วงสั้น ๆ ที่รายชื่อว่างจนแจ้งเตือนพลาด
  if (toRemove.length) {
    const { error } = await admin
      .from("duty_assignments")
      .delete()
      .eq("duty_date", date)
      .in("profile_id", toRemove);
    if (error) return { ok: false, error: "บันทึกรายชื่อครูเวรไม่สำเร็จ กรุณาลองใหม่" };
  }

  if (!toAdd.length) return { ok: true };

  const { error } = await admin
    .from("duty_assignments")
    .insert(toAdd.map((profileId) => ({ duty_date: date, profile_id: profileId })));

  if (error) {
    if (error.code === "23503") {
      return { ok: false, error: "มีบัญชีครูที่ถูกลบไปแล้ว กรุณาเลือกใหม่" };
    }
    if (error.code === "23505") return { ok: true }; // มีคนอื่นเพิ่มให้แล้ว
    return { ok: false, error: "บันทึกรายชื่อครูเวรไม่สำเร็จ กรุณาลองใหม่" };
  }

  return { ok: true };
}

/**
 * รายชื่อ Group ID / User ID ที่ LINE ส่งมาให้ webhook
 * เก็บใน app_settings key "line_contacts" (จำกัด 10 รายการล่าสุดต่อชนิด)
 */
export type DiscoveredContact = {
  id: string;
  name: string;
  lastSeen: string;
};

type ContactMap = { groups: DiscoveredContact[]; users: DiscoveredContact[] };

const CONTACTS_KEY = "line_contacts";
const CONTACTS_LIMIT = 10;

export async function recordDiscoveredContact(
  admin: AdminClient,
  kind: "group" | "user",
  id: string,
  name: string,
): Promise<void> {
  if (!id) return;

  const { data, error } = await admin
    .from("app_settings")
    .select("value")
    .eq("key", CONTACTS_KEY)
    .maybeSingle();

  if (error) return; // ยังไม่ได้ติดตั้งตาราง — ไม่ทำให้ webhook ล้ม

  const stored = isRecord(data?.value) ? data.value : {};
  const readList = (value: unknown): DiscoveredContact[] =>
    Array.isArray(value)
      ? value
          .filter((item): item is DiscoveredContact => isRecord(item) && typeof item.id === "string")
          .map((item) => ({
            id: item.id,
            name: typeof item.name === "string" ? item.name : "",
            lastSeen: typeof item.lastSeen === "string" ? item.lastSeen : "",
          }))
      : [];

  const contacts: ContactMap = {
    groups: readList(stored.groups),
    users: readList(stored.users),
  };

  const list = kind === "group" ? contacts.groups : contacts.users;
  const next = [
    { id, name, lastSeen: new Date().toISOString() },
    ...list.filter((item) => item.id !== id),
  ].slice(0, CONTACTS_LIMIT);

  if (kind === "group") contacts.groups = next;
  else contacts.users = next;

  await admin.from("app_settings").upsert(
    {
      key: CONTACTS_KEY,
      value: contacts,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );
}

export async function fetchDiscoveredContacts(admin: AdminClient): Promise<ContactMap> {
  const { data, error } = await admin
    .from("app_settings")
    .select("value")
    .eq("key", CONTACTS_KEY)
    .maybeSingle();

  if (error || !isRecord(data?.value)) return { groups: [], users: [] };
  const stored = data.value;
  const readList = (value: unknown): DiscoveredContact[] =>
    Array.isArray(value)
      ? value.filter(
          (item): item is DiscoveredContact =>
            isRecord(item) && typeof item.id === "string",
        )
      : [];

  return { groups: readList(stored.groups), users: readList(stored.users) };
}
