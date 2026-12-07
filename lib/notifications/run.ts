/**
 * ตัวรันการแจ้งเตือน LINE
 *
 * หลักการกันข้อความซ้ำ/ข้อความหาย:
 * 1. จองสิทธิ์ใน notification_log ด้วย unique (sent_date, kind) ก่อนส่ง
 * 2. ส่งสำเร็จ → บันทึกสถานะ sent
 * 3. ส่งไม่สำเร็จ → บันทึก failed แล้วรอบถัดไปลองใหม่
 * 4. ถ้าจองแล้วค้าง (process ตายกลางทาง) เกิน 10 นาที รอบถัดไปลองใหม่
 */

import {
  isSchoolDay,
  planDay,
  type DayPlan,
  type NotificationKind,
  type PlannedMessage,
} from "@/lib/domain/notifications";
import { isRecord, type LineSettings } from "@/lib/domain/line-settings";
import { addDays, todayInBangkok } from "@/lib/domain/period";
import { TOTAL_ROOMS } from "@/lib/domain/rooms";
import {
  fetchCalendarDay,
  fetchDayInspections,
  fetchDutyNames,
  fetchLogsForDate,
  loadLineSettings,
  type NotificationLogRow,
} from "@/lib/data/line";
import { resolveLineCredentials, type LineCredentials } from "@/lib/line/credentials";
import { pushTextMessage } from "@/lib/line/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE_URL } from "@/lib/supabase/env";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

const CLAIM_TTL_MS = 10 * 60 * 1000;

export type NotificationOutcomeStatus =
  | "sent"
  | "dry_run"
  | "skipped"
  | "failed"
  | "already"
  | "in_progress";

export type NotificationOutcome = {
  date: string;
  kind: NotificationKind;
  outcome: NotificationOutcomeStatus;
  detail?: string;
};

export type NotificationRunResult = {
  ok: boolean;
  reason?: "setup" | "not-installed" | "disabled";
  ranAt: string;
  today: string;
  dryRun: boolean;
  /** ตั้งค่า token + ปลายทางทั้งสองครบหรือยัง */
  configured: boolean;
  dates: string[];
  outcomes: NotificationOutcome[];
};

export type NotificationPreview = {
  installed: boolean;
  error?: string;
  settings: LineSettings;
  today: string;
  dates: { date: string; plan: DayPlan }[];
};

function candidateDates(today: string): string[] {
  // ตรวจเมื่อวานด้วยทุกครั้ง เพื่อให้คะแนนห้องที่ไม่ถูกตรวจจบได้แม้ระบบล่มข้ามคืน
  // (การแจ้งเตือนของเมื่อวานจะส่งเฉพาะรอบก่อน 01:00 เท่านั้น)
  return [today, addDays(today, -1)];
}

function claimTime(
  payload: Record<string, unknown>,
  log: Pick<NotificationLogRow, "sent_at">,
): number {
  const raw = typeof payload.claimed_at === "string" ? payload.claimed_at : log.sent_at;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function collectDayPlan(
  admin: AdminClient,
  date: string,
  today: string,
  now: Date,
  settings: LineSettings,
): Promise<DayPlan> {
  const [calendar, inspections, logs, duty] = await Promise.all([
    fetchCalendarDay(admin, date),
    fetchDayInspections(admin, date),
    fetchLogsForDate(admin, date),
    date === today ? fetchDutyNames(admin, date) : Promise.resolve([]),
  ]);

  const completedKinds = new Set<string>();
  let summaryWasIncomplete = false;

  for (const log of logs ?? []) {
    const payload = isRecord(log.payload) ? log.payload : {};
    const status = typeof payload.status === "string" ? payload.status : "sent";
    const freshClaim =
      status === "sending" && now.getTime() - claimTime(payload, log) < CLAIM_TTL_MS;

    // เฉพาะที่ส่งจริงหรือกำลังส่งอยู่เท่านั้นที่นับว่าจบแล้ว
    // dry_run / skipped ต้องลองใหม่ได้ เพื่อไม่ให้ข้อความหลุดทั้งวัน
    if (status === "sent" || freshClaim) {
      completedKinds.add(log.kind);
    }

    if (
      log.kind === "summary" &&
      status === "sent" &&
      payload.complete === false
    ) {
      summaryWasIncomplete = true;
    }
  }

  return planDay({
    date,
    now,
    isToday: date === today,
    schoolDay: isSchoolDay(calendar, date),
    settings,
    calendar,
    inspections: inspections ?? [],
    totalRooms: TOTAL_ROOMS,
    completedKinds,
    summaryWasIncomplete,
    dutyTeachers: duty ?? [],
    siteUrl: SITE_URL,
  });
}

/**
 * แสดงข้อความที่ "จะถูกส่ง" ในตอนนี้ โดยไม่ส่งและไม่บันทึก log
 * ใช้ในหน้าผู้ดูแลระบบเพื่อตรวจข้อความก่อนเปิดใช้จริง
 */
export async function previewNotifications(
  now: Date = new Date(),
): Promise<NotificationPreview | null> {
  const admin = createAdminClient();
  if (!admin) return null;

  const snapshot = await loadLineSettings(admin);
  const today = todayInBangkok(now);
  const dates = candidateDates(today);

  if (!snapshot.installed) {
    return {
      installed: false,
      error: snapshot.error,
      settings: snapshot.settings,
      today,
      dates: [],
    };
  }

  const rows: { date: string; plan: DayPlan }[] = [];
  for (const date of dates) {
    rows.push({ date, plan: await collectDayPlan(admin, date, today, now, snapshot.settings) });
  }

  return {
    installed: true,
    error: snapshot.error,
    settings: snapshot.settings,
    today,
    dates: rows,
  };
}

export async function runNotifications(
  now: Date = new Date(),
  options: { source?: "cron" | "admin" } = {},
): Promise<NotificationRunResult> {
  const ranAt = now.toISOString();
  const today = todayInBangkok(now);
  const empty: NotificationRunResult = {
    ok: true,
    ranAt,
    today,
    dryRun: true,
    configured: false,
    dates: [],
    outcomes: [],
  };

  const admin = createAdminClient();
  if (!admin) return { ...empty, ok: false, reason: "setup" };

  const snapshot = await loadLineSettings(admin);
  if (!snapshot.installed) return { ...empty, ok: false, reason: "not-installed" };

  const settings = snapshot.settings;
  const credentials = resolveLineCredentials(settings);
  const configured = Boolean(
    credentials.token && credentials.groupId && credentials.adminUserId,
  );

  if (!settings.enabled) {
    return { ...empty, reason: "disabled", dryRun: settings.dryRun, configured };
  }

  const dates = candidateDates(today);
  const outcomes: NotificationOutcome[] = [];

  for (const date of dates) {
    const plan = await collectDayPlan(admin, date, today, now, settings);
    // โหมดทดสอบต้องไม่มีผลข้างเคียง: ไม่แตะปฏิทินและไม่ปิดยอดคะแนน
    const failedActions = settings.dryRun
      ? new Set<string>()
      : await executeActions(admin, date, plan.actions);

    for (const message of plan.messages) {
      outcomes.push(
        await deliverMessage(
          admin,
          date,
          message,
          settings,
          credentials,
          now,
          options.source ?? "cron",
          failedActions,
        ),
      );
    }
  }

  return {
    ok: true,
    ranAt,
    today,
    dryRun: settings.dryRun,
    configured,
    dates,
    outcomes,
  };
}

async function executeActions(
  admin: AdminClient,
  date: string,
  actions: DayPlan["actions"],
): Promise<Set<string>> {
  const failed = new Set<string>();

  for (const action of actions) {
    if (action.type === "set_auto_holiday") {
      const { error } = await admin.from("school_calendar").upsert(
        { date, kind: "holiday", note: action.note, is_auto: true },
        { onConflict: "date", ignoreDuplicates: true },
      );
      if (error) failed.add("set_auto_holiday");
    } else if (action.type === "cancel_auto_holiday") {
      const { error } = await admin
        .from("school_calendar")
        .delete()
        .eq("date", date)
        .eq("is_auto", true);
      if (error) failed.add("cancel_auto_holiday");
    } else if (action.type === "finalize_day") {
      const { error } = await admin.rpc("finalize_day", { p_date: action.date });
      if (error) failed.add("finalize_day");
    }
  }

  return failed;
}

async function claimLog(
  admin: AdminClient,
  date: string,
  message: PlannedMessage,
  now: Date,
  source: "cron" | "admin",
): Promise<"claimed" | "already" | "in_progress" | "error"> {
  const payload = {
    status: "sending",
    claimed_at: now.toISOString(),
    source,
    target: message.target,
    text: message.text,
    meta: message.meta,
  };

  const { error } = await admin
    .from("notification_log")
    .insert({ sent_date: date, kind: message.kind, payload, sent_at: now.toISOString() });

  if (!error) return "claimed";
  if (error.code !== "23505") return "error";

  const { data, error: readError } = await admin
    .from("notification_log")
    .select("payload, sent_at")
    .eq("sent_date", date)
    .eq("kind", message.kind)
    .maybeSingle();

  if (readError || !data) return "in_progress";

  const existing = isRecord(data.payload) ? data.payload : {};
  const status = typeof existing.status === "string" ? existing.status : "sent";

  if (status === "sent") return "already";

  if (status === "sending" && now.getTime() - claimTime(existing, data) < CLAIM_TTL_MS) {
    return "in_progress";
  }

  // สถานะที่ลองใหม่ได้: failed / sending ที่ค้างนาน / dry_run / skipped
  // สถานะอื่นที่ไม่รู้จักถือว่าจบแล้วเพื่อความปลอดภัย (กันส่งซ้ำ)
  const reclaimable = status === "failed" || status === "sending" || status === "dry_run" || status === "skipped";
  if (!reclaimable) return "already";

  // จองซ้ำด้วยเงื่อนไขสถานะเดิม (compare-and-swap)
  // ถ้ามีอีกรอบจองไปก่อนแล้ว การอัปเดตจะไม่ตรงเงื่อนไขและไม่เกิดการส่งซ้ำ
  const claimUpdate = {
    payload,
    sent_at: now.toISOString(),
  };
  const { data: updated, error: updateError } = await admin
    .from("notification_log")
    .update(claimUpdate)
    .eq("sent_date", date)
    .eq("kind", message.kind)
    .eq("payload->>status", status)
    .select("id");

  if (updateError || !updated?.length) return "in_progress";
  return "claimed";
}

async function finishLog(
  admin: AdminClient,
  date: string,
  kind: NotificationKind,
  status: "sent" | "failed" | "dry_run" | "skipped",
  payload: Record<string, unknown>,
): Promise<boolean> {
  const finishedAt = new Date().toISOString();
  const { error } = await admin.from("notification_log").upsert(
    {
      sent_date: date,
      kind,
      payload: { ...payload, status, finished_at: finishedAt },
      sent_at: finishedAt,
    },
    { onConflict: "sent_date,kind" },
  );
  return !error;
}

async function deliverMessage(
  admin: AdminClient,
  date: string,
  message: PlannedMessage,
  settings: LineSettings,
  credentials: LineCredentials,
  now: Date,
  source: "cron" | "admin",
  failedActions: Set<string>,
): Promise<NotificationOutcome> {
  if (message.kind === "auto_holiday" && failedActions.has("set_auto_holiday")) {
    return {
      date,
      kind: message.kind,
      outcome: "failed",
      detail: "ตั้งวันหยุดอัตโนมัติไม่สำเร็จ จึงยังไม่ส่งข้อความ",
    };
  }

  if (message.kind === "end_of_day" && failedActions.has("finalize_day")) {
    return {
      date,
      kind: message.kind,
      outcome: "failed",
      detail: "บันทึกคะแนนห้องที่ไม่ถูกตรวจไม่สำเร็จ จึงยังไม่ส่งข้อความ",
    };
  }

  const claimed = await claimLog(admin, date, message, now, source);
  if (claimed !== "claimed") {
    if (claimed === "error") {
      return { date, kind: message.kind, outcome: "failed", detail: "จองคิวแจ้งเตือนไม่สำเร็จ" };
    }
    return {
      date,
      kind: message.kind,
      outcome: claimed === "already" ? "already" : "in_progress",
    };
  }

  const target = message.target === "group" ? credentials.groupId : credentials.adminUserId;
  const base = {
    kind: message.kind,
    target: message.target,
    text: message.text,
    meta: message.meta,
    source,
    at: now.toISOString(),
  };

  if (settings.dryRun) {
    await finishLog(admin, date, message.kind, "dry_run", base);
    return { date, kind: message.kind, outcome: "dry_run" };
  }

  if (!credentials.token || !target) {
    const reason = !credentials.token
      ? "ยังไม่ได้ตั้งค่า Channel access token"
      : message.target === "group"
        ? "ยังไม่ได้ตั้งค่า Group ID ของกลุ่มครูเวร"
        : "ยังไม่ได้ตั้งค่า User ID ของผู้ดูแลระบบ";
    await finishLog(admin, date, message.kind, "skipped", { ...base, reason });
    return { date, kind: message.kind, outcome: "skipped", detail: reason };
  }

  const result = await pushTextMessage({
    token: credentials.token,
    to: target,
    text: message.text,
  });

  if (result.ok) {
    const logged = await finishLog(admin, date, message.kind, "sent", {
      ...base,
      message_id: result.messageId,
      target_id: target,
    });
    return {
      date,
      kind: message.kind,
      outcome: "sent",
      detail: logged ? undefined : "ส่งข้อความแล้ว แต่บันทึก log ไม่สำเร็จ",
    };
  }

  await finishLog(admin, date, message.kind, "failed", {
    ...base,
    error: result.message,
    status_code: result.status,
    retryable: result.retryable,
  });

  return { date, kind: message.kind, outcome: "failed", detail: result.message };
}
