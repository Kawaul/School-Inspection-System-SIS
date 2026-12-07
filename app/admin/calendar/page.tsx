import Link from "next/link";
import { CalendarDayForm, type CalendarKind } from "@/components/admin/calendar-day-form";
import { DutyForm } from "@/components/admin/duty-form";
import { SetupNotice } from "@/components/ui/setup-notice";
import { fetchActiveTeachers, fetchCalendarRange, fetchDutyProfileIds } from "@/lib/data/line";
import { weekdayOf, type CalendarDay } from "@/lib/domain/notifications";
import { monthRange, thaiDate, todayInBangkok } from "@/lib/domain/period";
import { createAdminClient } from "@/lib/supabase/admin";

type SearchParams = Promise<{ month?: string; date?: string }>;

const THAI_MONTHS_FULL = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const WEEKDAY_HEADERS = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"];

function normalizeMonth(value: string | undefined, fallback: string): string {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return fallback;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  if (year < 2020 || year > 2100 || month < 1 || month > 12) return fallback;
  return value;
}

function shiftMonth(month: string, delta: number): string {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1 + delta;
  const date = new Date(Date.UTC(year, index, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function dayLabel(
  row: CalendarDay | undefined,
  date: string,
): { text: string; className: string } {
  if (row) {
    if (row.kind === "holiday") {
      return { text: row.is_auto ? "หยุด*" : "หยุด", className: "is-holiday" };
    }
    if (row.kind === "exam") return { text: "สอบ", className: "is-school" };
    if (row.kind === "event") return { text: "กิจ.", className: "is-school" };
    return { text: "เปิด", className: "is-school" };
  }

  const weekday = weekdayOf(date);
  if (weekday === 0 || weekday === 6) return { text: "หยุด", className: "is-holiday" };
  return { text: "เปิด", className: "is-school" };
}

export default async function AdminCalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const admin = createAdminClient();
  if (!admin) return <SetupNotice />;

  const params = await searchParams;
  const today = todayInBangkok();
  const month = normalizeMonth(params.month, today.slice(0, 7));
  const { from, to } = monthRange(`${month}-01`);
  const daysInMonth = Number(to.slice(8, 10));

  const [rows, teachers] = await Promise.all([
    fetchCalendarRange(admin, from, to),
    fetchActiveTeachers(admin),
  ]);

  const calendarByDate = new Map((rows ?? []).map((row) => [row.date, row]));

  const requestedDate =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) && params.date.startsWith(month)
      ? params.date
      : null;
  const selected = requestedDate ?? (today.startsWith(month) ? today : from);

  const dutyIds = await fetchDutyProfileIds(admin, selected);
  const selectedRow = calendarByDate.get(selected);
  const selectedKind: CalendarKind = selectedRow
    ? (selectedRow.kind as CalendarKind)
    : "auto";

  const leadingBlanks = (weekdayOf(from) + 6) % 7;
  const cells: ({ date: string; day: number } | null)[] = [];
  for (let index = 0; index < leadingBlanks; index += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ date: `${month}-${String(day).padStart(2, "0")}`, day });
  }

  const monthTitle = `${THAI_MONTHS_FULL[Number(month.slice(5, 7)) - 1]} ${Number(month.slice(0, 4)) + 543}`;

  return (
    <>
      <div className="card" style={{ marginTop: 14 }}>
        <h1 style={{ fontSize: 24 }}>ปฏิทินวันเปิดเรียนและครูเวร</h1>
        <p className="muted small">
          ตั้งวันหยุด/วันสอบ/วันกิจกรรม และกำหนดครูเวรของแต่ละวันเพื่อส่งข้อความแจ้งเตือนตอนเช้า
        </p>
        <p className="banner banner-info" style={{ marginTop: 10 }}>
          วันเสาร์–อาทิตย์ถือเป็นวันหยุดโดยค่าเริ่มต้น และระบบจะไม่แจ้งเตือน
          ถ้ามีเรียนชดเชยให้เลือก &quot;วันเปิดเรียน (บังคับ)&quot;
        </p>
      </div>

      {!rows ? (
        <p className="banner banner-danger" style={{ marginTop: 12 }}>
          อ่านปฏิทินไม่สำเร็จ — ตรวจสอบการเชื่อมต่อฐานข้อมูล
        </p>
      ) : null}

      <div className="card" style={{ marginTop: 14 }}>
        <div className="filter-row" style={{ justifyContent: "space-between" }}>
          <Link className="chip" href={`/admin/calendar?month=${shiftMonth(month, -1)}`}>
            ‹ ก่อนหน้า
          </Link>
          <strong>{monthTitle}</strong>
          <Link className="chip" href={`/admin/calendar?month=${shiftMonth(month, 1)}`}>
            ถัดไป ›
          </Link>
        </div>

        <div className="calendar-grid" style={{ marginTop: 12 }} aria-hidden="true">
          {WEEKDAY_HEADERS.map((label) => (
            <span className="calendar-head" key={label}>
              {label}
            </span>
          ))}
        </div>

        <div className="calendar-grid" role="list" aria-label={`ปฏิทิน ${monthTitle}`}>
          {cells.map((cell, index) =>
            cell ? (
              <Link
                key={cell.date}
                role="listitem"
                href={`/admin/calendar?month=${month}&date=${cell.date}`}
                className={`calendar-cell ${dayLabel(calendarByDate.get(cell.date), cell.date).className}${
                  cell.date === selected ? " is-selected" : ""
                }${cell.date === today ? " is-today" : ""}`}
                aria-label={`${thaiDate(cell.date)} ${dayLabel(calendarByDate.get(cell.date), cell.date).text}`}
                aria-current={cell.date === selected ? "true" : undefined}
              >
                <span className="calendar-day">{cell.day}</span>
                <span className="calendar-kind">
                  {dayLabel(calendarByDate.get(cell.date), cell.date).text}
                </span>
              </Link>
            ) : (
              <span className="calendar-cell is-empty" key={`blank-${index}`} />
            ),
          )}
        </div>

        <div className="calendar-legend" style={{ marginTop: 10 }}>
          <span>เปิด = วันเปิดเรียน</span>
          <span>หยุด = วันหยุด</span>
          <span>สอบ = วันสอบ</span>
          <span>กิจ. = วันกิจกรรม</span>
          <span>* = ตั้งอัตโนมัติ</span>
        </div>
      </div>

      <h2 className="section-title">{thaiDate(selected)}</h2>
      <div className="card">
        <p style={{ fontWeight: 700 }}>ประเภทของวัน</p>
        <CalendarDayForm
          date={selected}
          kind={selectedKind}
          note={selectedRow?.note ?? ""}
          isAuto={Boolean(selectedRow?.is_auto)}
        />
      </div>

      <h2 className="section-title">ครูเวรประจำวัน</h2>
      <div className="card">
        {dutyIds === null ? (
          <p className="banner banner-danger">
            อ่านรายชื่อครูเวรไม่สำเร็จ — ถ้ายังไม่ได้ติดตั้งตาราง{" "}
            <code>duty_assignments</code> กรุณารันไฟล์{" "}
            <code>supabase/migrations/20261207120000_line_notifications.sql</code> ใน
            Supabase SQL Editor ก่อน
          </p>
        ) : dutyIds.length ? (
          <p className="muted small">
            เลือกไว้ {dutyIds.length} คน — ระบบจะส่งรายชื่อนี้ในข้อความแจ้งเตือนตอนเช้า
          </p>
        ) : (
          <p className="banner banner-warn">
            ยังไม่ได้เลือกครูเวรของวันนี้ ระบบจะไม่ส่งข้อความแจ้งเตือนตอนเช้า
          </p>
        )}
        {teachers && dutyIds !== null ? (
          <DutyForm date={selected} teachers={teachers} selected={dutyIds ?? []} />
        ) : (
          <p className="banner banner-danger">อ่านรายชื่อครูไม่สำเร็จ</p>
        )}
      </div>
    </>
  );
}
