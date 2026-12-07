/**
 * กติกาการแจ้งเตือน LINE (ฟังก์ชันบริสุทธิ์ ไม่แตะ network/ฐานข้อมูล)
 *
 * แยกออกมาเพื่อให้ทดสอบได้ว่าข้อความจะถูกส่ง "ตอนไหน" และ "เนื้อหาอะไร"
 * ก่อนนำไปใช้จริง เพราะการแจ้งเตือนครูพลาดไม่ได้
 */

import { minutesFromTime, type LineSettings } from "./line-settings";
import { parseDate, thaiDate } from "./period";
import { BUILDINGS, type BuildingId } from "./rooms";

export type NotificationKind =
  | "duty_reminder"
  | "summary"
  | "summary_late"
  | "auto_holiday_warn"
  | "auto_holiday"
  | "end_of_day";

export const NOTIFICATION_KIND_LABELS: Record<NotificationKind, string> = {
  duty_reminder: "แจ้งเตือนครูเวร",
  summary: "สรุปห้องที่มีปัญหา",
  summary_late: "แจ้งตรวจครบแล้ว",
  auto_holiday_warn: "เตือนก่อนตั้งวันหยุด",
  auto_holiday: "ตั้งวันหยุดอัตโนมัติ",
  end_of_day: "ปิดวัน",
};

export type DayInspection = {
  room_code: string;
  status: "done" | "unavailable";
  violation_count: number;
};

export type CalendarDay = {
  date: string;
  kind: "holiday" | "exam" | "event" | "school";
  note: string | null;
  is_auto: boolean;
};

export type PlannedMessage = {
  kind: NotificationKind;
  target: "group" | "admin";
  text: string;
  meta: Record<string, string | number | boolean | null>;
};

export type PlannedAction =
  | { type: "set_auto_holiday"; note: string }
  | { type: "cancel_auto_holiday" }
  | { type: "finalize_day"; date: string };

export type DayPlan = {
  messages: PlannedMessage[];
  actions: PlannedAction[];
  note?: string;
};

/** LINE แนะนำให้ข้อความยาวไม่เกิน 5,000 ตัวอักษร */
export const LINE_TEXT_LIMIT = 4900;

export function clampLineText(text: string, limit = LINE_TEXT_LIMIT): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit - 1)}…`;
}

const BANGKOK_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** นาทีของวันตามเวลาไทย เช่น 17:30 → 1050 */
export function bangkokMinutes(now: Date): number {
  const parts = BANGKOK_TIME.formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

/** 0 = อาทิตย์, 1 = จันทร์ */
export function weekdayOf(date: string): number {
  return parseDate(date).getUTCDay();
}

/**
 * วันเปิดเรียนหรือไม่
 * - ถ้าผู้ดูแลระบบทำเครื่องหมายไว้ ใช้ค่านั้น
 * - ถ้าไม่ได้ทำเครื่องหมาย ให้จันทร์–ศุกร์เป็นวันเปิดเรียน (กันการเตือนผิดในวันเสาร์–อาทิตย์)
 */
export function isSchoolDay(calendar: CalendarDay | null, date: string): boolean {
  if (calendar) return calendar.kind !== "holiday";
  const weekday = weekdayOf(date);
  return weekday >= 1 && weekday <= 5;
}

export type InspectionSummary = {
  inspected: number;
  totalRooms: number;
  missing: number;
  problems: number;
  violations: number;
  unavailable: number;
  complete: boolean;
  problemRooms: DayInspection[];
};

export function summarizeInspections(
  inspections: DayInspection[],
  totalRooms: number,
): InspectionSummary {
  const problemRooms = inspections
    .filter((room) => room.status === "done" && room.violation_count > 0)
    .sort((a, b) => a.room_code.localeCompare(b.room_code));
  const unavailable = inspections.filter((room) => room.status === "unavailable").length;
  // ห้องที่ตรวจไม่ได้นับเป็นข้อผิดพลาด 1 ครั้ง ให้ตรงกับกติกาคะแนน
  const violations =
    problemRooms.reduce((total, room) => total + room.violation_count, 0) + unavailable;
  const inspected = inspections.length;

  return {
    inspected,
    totalRooms,
    missing: Math.max(0, totalRooms - inspected),
    problems: problemRooms.length,
    violations,
    unavailable,
    complete: inspected >= totalRooms,
    problemRooms,
  };
}

/** "ตึก 2: 2101 (2), 2102 (1)" */
export function formatProblemList(problemRooms: DayInspection[]): string {
  const grouped = new Map<number, string[]>();

  for (const room of problemRooms) {
    const building = Number(room.room_code[0]);
    const list = grouped.get(building) ?? [];
    list.push(`${room.room_code} (${room.violation_count})`);
    grouped.set(building, list);
  }

  return [...grouped.keys()]
    .sort((a, b) => a - b)
    .map((building) => {
      const name = BUILDINGS[building as BuildingId]?.name ?? `ตึก ${building}`;
      return `${name}: ${(grouped.get(building) ?? []).sort().join(", ")}`;
    })
    .join("\n");
}

export function buildDutyReminderText(input: {
  date: string;
  names: string[];
  totalRooms: number;
  siteUrl: string;
}): string {
  const lines = [
    "แจ้งเตือนครูเวรประจำวัน",
    `วันที่ ${thaiDate(input.date)}`,
    "",
    "ครูเวรวันนี้",
    ...input.names.map((name, index) => `${index + 1}. ${name}`),
    "",
    `กรุณาตรวจห้องเรียนให้ครบ ${input.totalRooms} ห้อง หลังเลิกเรียน`,
    "บันทึกผลได้ถึง 23:59 น.",
    `เปิดแผนผัง: ${input.siteUrl}/inspect`,
  ];
  return clampLineText(lines.join("\n"));
}

export function buildSummaryText(input: {
  date: string;
  summary: InspectionSummary;
  complete: boolean;
  late?: boolean;
  siteUrl: string;
}): string {
  const { summary } = input;
  const lines: string[] = [];

  if (input.late) {
    lines.push("ตรวจครบแล้ว");
  } else if (input.complete) {
    lines.push("สรุปผลการตรวจห้องเรียน");
  } else {
    lines.push("สรุปผลการตรวจห้องเรียน (ยังตรวจไม่ครบ)");
  }

  lines.push(`วันที่ ${thaiDate(input.date)}`, "");
  lines.push(`ตรวจแล้ว ${summary.inspected}/${summary.totalRooms} ห้อง`);
  lines.push(
    `ห้องที่มีปัญหา ${summary.problems} ห้อง · ข้อผิดพลาด ${summary.violations} ข้อ`,
  );

  if (summary.unavailable > 0) {
    lines.push(`ตรวจไม่ได้ ${summary.unavailable} ห้อง`);
  }
  if (!input.complete) {
    lines.push(`ยังไม่ตรวจ ${summary.missing} ห้อง`);
  }

  lines.push("", "ห้องที่มีปัญหา");
  lines.push(
    summary.problemRooms.length ? formatProblemList(summary.problemRooms) : "ไม่มีห้องที่มีปัญหา",
  );

  if (!input.complete) {
    lines.push("", "ระบบจะแจ้งอีกครั้งเมื่อตรวจครบ");
  }

  lines.push("", `ดูรายละเอียด: ${input.siteUrl}/ranking`);
  return clampLineText(lines.join("\n"));
}

export function buildAutoHolidayWarnText(input: {
  date: string;
  decideTime: string;
  siteUrl: string;
}): string {
  const lines = [
    "[ระบบ SIS] ยังไม่มีการตรวจห้องเรียนวันนี้",
    `วันที่ ${thaiDate(input.date)}`,
    "",
    `หากถึงเวลา ${input.decideTime} ยังไม่มีการตรวจ ระบบจะบันทึกวันนี้เป็นวันหยุดอัตโนมัติ`,
    "ถ้าวันนี้เป็นวันเปิดเรียน กรุณาแจ้งครูเวรหรือเข้าตรวจห้อง",
    "",
    `เปิดแผนผัง: ${input.siteUrl}/inspect`,
  ];
  return clampLineText(lines.join("\n"));
}

export function buildAutoHolidayText(input: {
  date: string;
  decideTime: string;
  siteUrl: string;
}): string {
  const lines = [
    "[ระบบ SIS] บันทึกวันหยุดอัตโนมัติ",
    `วันที่ ${thaiDate(input.date)}`,
    `ไม่มีการตรวจห้องภายในเวลา ${input.decideTime} น.`,
    "",
    "หากมีการตรวจภายหลัง ระบบจะยกเลิกวันหยุดอัตโนมัติให้เอง",
    `แก้ไขได้ที่: ${input.siteUrl}/admin/calendar?date=${input.date}`,
  ];
  return clampLineText(lines.join("\n"));
}

export function buildEndOfDayText(input: {
  date: string;
  summary: InspectionSummary;
  siteUrl: string;
}): string {
  const lines = [
    "[ระบบ SIS] ปิดยอดการตรวจ",
    `วันที่ ${thaiDate(input.date)}`,
    "",
    `ตรวจแล้ว ${input.summary.inspected}/${input.summary.totalRooms} ห้อง`,
    `ยังไม่ตรวจ ${input.summary.missing} ห้อง (บันทึกเป็นข้อผิดพลาดห้องละ 1 ครั้ง)`,
    "",
    "ตรวจเพิ่มได้ถึงเที่ยงคืน ระบบจะคำนวณคะแนนใหม่ให้อัตโนมัติ",
    `ดูรายละเอียด: ${input.siteUrl}/admin/reports`,
  ];
  return clampLineText(lines.join("\n"));
}

export type PlanInput = {
  date: string;
  now: Date;
  isToday: boolean;
  /** วันเปิดเรียน (คำนวณจากปฏิทินหรือวันจันทร์–ศุกร์) */
  schoolDay: boolean;
  settings: LineSettings;
  calendar: CalendarDay | null;
  inspections: DayInspection[];
  totalRooms: number;
  /** kind ที่จัดการแล้วของวันนั้น (sent/dry_run/skipped/กำลังส่ง) */
  completedKinds: ReadonlySet<string>;
  /** สรุปที่ส่งไปแล้วเป็นฉบับ "ยังตรวจไม่ครบ" หรือไม่ */
  summaryWasIncomplete: boolean;
  dutyTeachers: string[];
  siteUrl: string;
};

export function planDay(input: PlanInput): DayPlan {
  const messages: PlannedMessage[] = [];
  const actions: PlannedAction[] = [];
  const minutes = bangkokMinutes(input.now);
  const summary = summarizeInspections(input.inspections, input.totalRooms);
  const hasInspections = input.inspections.length > 0;
  const { settings } = input;
  const completed = (kind: NotificationKind) => input.completedKinds.has(kind);

  const autoHoliday = input.calendar?.kind === "holiday" && input.calendar.is_auto;
  const cancelAutoHoliday = Boolean(autoHoliday && hasInspections);
  if (cancelAutoHoliday) actions.push({ type: "cancel_auto_holiday" });

  // วันหยุดที่ยังไม่มีใครตรวจ (หรือวันหยุดที่ผู้ดูแลระบบกำหนด) ไม่ต้องแจ้งอะไร
  if (!input.schoolDay || (input.calendar?.kind === "holiday" && !cancelAutoHoliday)) {
    return { messages, actions, note: "วันหยุด" };
  }

  // รอบเช้ามืด: ปิดยอดของเมื่อวานที่อาจพลาดไปตอนเที่ยงคืน
  if (!input.isToday) {
    // ตรวจครบหลังส่งสรุปฉบับ "ยังไม่ครบ" ไปแล้ว แต่ระบบไม่ได้รันก่อนเที่ยงคืน
    if (
      settings.features.summary &&
      minutes <= 59 &&
      summary.complete &&
      input.summaryWasIncomplete &&
      !completed("summary_late")
    ) {
      messages.push({
        kind: "summary_late",
        target: "group",
        text: buildSummaryText({
          date: input.date,
          summary,
          complete: true,
          late: true,
          siteUrl: input.siteUrl,
        }),
        meta: {
          complete: true,
          inspected: summary.inspected,
          problems: summary.problems,
        },
      });
    }

    if (settings.features.endOfDay && !summary.complete && !completed("end_of_day")) {
      actions.push({ type: "finalize_day", date: input.date });
      // แจ้ง admin เฉพาะรอบก่อน 01:00 เพื่อไม่ให้มีข้อความย้อนหลังมากวนตอนสาย
      if (minutes <= 59) {
        messages.push({
          kind: "end_of_day",
          target: "admin",
          text: buildEndOfDayText({
            date: input.date,
            summary,
            siteUrl: input.siteUrl,
          }),
          meta: { inspected: summary.inspected, missing: summary.missing },
        });
      }
    }
    return { messages, actions };
  }

  // 1) แจ้งเตือนครูเวรประจำวัน
  if (settings.features.dutyReminder && input.dutyTeachers.length > 0) {
    const at = minutesFromTime(settings.times.dutyReminder);
    if (minutes >= at && !completed("duty_reminder")) {
      messages.push({
        kind: "duty_reminder",
        target: "group",
        text: buildDutyReminderText({
          date: input.date,
          names: input.dutyTeachers,
          totalRooms: input.totalRooms,
          siteUrl: input.siteUrl,
        }),
        meta: { teachers: input.dutyTeachers.length },
      });
    }
  }

  // 2) วันหยุดอัตโนมัติ
  let willBeHoliday = false;
  if (settings.features.autoHoliday && !hasInspections && !autoHoliday) {
    const warnAt = minutesFromTime(settings.times.autoHolidayWarn);
    const decideAt = minutesFromTime(settings.times.autoHolidayDecide);

    if (minutes >= warnAt && minutes < decideAt && !completed("auto_holiday_warn")) {
      messages.push({
        kind: "auto_holiday_warn",
        target: "admin",
        text: buildAutoHolidayWarnText({
          date: input.date,
          decideTime: settings.times.autoHolidayDecide,
          siteUrl: input.siteUrl,
        }),
        meta: { decideAt: settings.times.autoHolidayDecide },
      });
    }

    // ตั้งวันหยุดเฉพาะวันที่ผู้ดูแลระบบยังไม่ได้ทำเครื่องหมายไว้
    if (minutes >= decideAt && !input.calendar) {
      willBeHoliday = true;
      actions.push({
        type: "set_auto_holiday",
        note: `ไม่มีการตรวจภายในเวลา ${settings.times.autoHolidayDecide}`,
      });
      if (!completed("auto_holiday")) {
        messages.push({
          kind: "auto_holiday",
          target: "admin",
          text: buildAutoHolidayText({
            date: input.date,
            decideTime: settings.times.autoHolidayDecide,
            siteUrl: input.siteUrl,
          }),
          meta: { decideAt: settings.times.autoHolidayDecide },
        });
      }
    }
  }

  // 3) สรุปห้องที่มีปัญหา
  if (settings.features.summary && !willBeHoliday) {
    const firstAt = minutesFromTime(settings.times.summary);
    const graceAt = minutesFromTime(settings.times.summaryGrace);

    if (summary.complete) {
      if (!completed("summary") && minutes >= firstAt) {
        messages.push({
          kind: "summary",
          target: "group",
          text: buildSummaryText({
            date: input.date,
            summary,
            complete: true,
            siteUrl: input.siteUrl,
          }),
          meta: {
            complete: true,
            inspected: summary.inspected,
            problems: summary.problems,
          },
        });
      } else if (completed("summary") && input.summaryWasIncomplete) {
        // ส่งฉบับ "ยังไม่ครบ" ไปแล้ว และตอนนี้ตรวจครบแล้ว
        if (!completed("summary_late") && minutes >= graceAt) {
          messages.push({
            kind: "summary_late",
            target: "group",
            text: buildSummaryText({
              date: input.date,
              summary,
              complete: true,
              late: true,
              siteUrl: input.siteUrl,
            }),
            meta: {
              complete: true,
              inspected: summary.inspected,
              problems: summary.problems,
            },
          });
        }
      }
    } else if (minutes >= graceAt && !completed("summary")) {
      messages.push({
        kind: "summary",
        target: "group",
        text: buildSummaryText({
          date: input.date,
          summary,
          complete: false,
          siteUrl: input.siteUrl,
        }),
        meta: {
          complete: false,
          inspected: summary.inspected,
          problems: summary.problems,
        },
      });
    }
  }

  // 4) ปิดวัน: บันทึกคะแนนห้องที่ไม่ถูกตรวจ และแจ้งผู้ดูแลระบบ
  if (settings.features.endOfDay && !willBeHoliday && !summary.complete) {
    const endAt = minutesFromTime(settings.times.endOfDay);
    if (minutes >= endAt) {
      actions.push({ type: "finalize_day", date: input.date });
      if (!completed("end_of_day")) {
        messages.push({
          kind: "end_of_day",
          target: "admin",
          text: buildEndOfDayText({
            date: input.date,
            summary,
            siteUrl: input.siteUrl,
          }),
          meta: { inspected: summary.inspected, missing: summary.missing },
        });
      }
    }
  }

  return { messages, actions };
}
