export type Period = "week" | "month" | "term";

export const PERIODS: readonly { id: Period; label: string }[] = [
  { id: "week", label: "รายสัปดาห์" },
  { id: "month", label: "รายเดือน" },
  { id: "term", label: "ภาคเรียน" },
] as const;

export function isPeriod(value: string): value is Period {
  return value === "week" || value === "month" || value === "term";
}

/** วันที่ในรูปแบบ YYYY-MM-DD (ไม่ผูกกับ timezone ของเครื่อง) */
export function parseDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(value: string, days: number): string {
  const date = parseDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return formatDate(date);
}

/** วันนี้ตามเขตเวลา Asia/Bangkok */
export function todayInBangkok(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** สัปดาห์จันทร์–ศุกร์ */
export function weekRange(value: string): { from: string; to: string } {
  const date = parseDate(value);
  const weekday = date.getUTCDay(); // 0 = อาทิตย์, 1 = จันทร์
  const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
  const from = addDays(value, offsetToMonday);
  return { from, to: addDays(from, 4) };
}

export function monthRange(value: string): { from: string; to: string } {
  const date = parseDate(value);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const from = formatDate(new Date(Date.UTC(year, month, 1)));
  const to = formatDate(new Date(Date.UTC(year, month + 1, 0)));
  return { from, to };
}

/**
 * ภาคเรียนตามปฏิทินโรงเรียนไทยโดยประมาณ
 * ภาค 1 ประมาณ พ.ค.–ต.ค. / ภาค 2 ประมาณ พ.ย.–มี.ค.
 * วันจริงขึ้นกับประกาศของโรงเรียน (ดู missdata.md)
 */
export function termRange(value: string): { from: string; to: string; label: string } {
  const date = parseDate(value);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;

  if (month >= 5 && month <= 10) {
    return { from: `${year}-05-01`, to: `${year}-10-31`, label: `ภาคเรียนที่ 1/${year}` };
  }

  if (month >= 11) {
    return {
      from: `${year}-11-01`,
      to: `${year + 1}-03-31`,
      label: `ภาคเรียนที่ 2/${year}`,
    };
  }

  return {
    from: `${year - 1}-11-01`,
    to: `${year}-03-31`,
    label: `ภาคเรียนที่ 2/${year - 1}`,
  };
}

export function rangeFor(period: Period, value: string): { from: string; to: string } {
  if (period === "week") return weekRange(value);
  if (period === "month") return monthRange(value);
  const { from, to } = termRange(value);
  return { from, to };
}

const THAI_MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

/** 5 ธ.ค. 2569 */
export function thaiDate(value: string, withYear = true): string {
  const date = parseDate(value);
  const day = date.getUTCDate();
  const month = THAI_MONTHS[date.getUTCMonth()];
  const year = date.getUTCFullYear() + 543;
  return withYear ? `${day} ${month} ${year}` : `${day} ${month}`;
}

export function thaiDateRange(from: string, to: string): string {
  return `${thaiDate(from, false)} – ${thaiDate(to)}`;
}

export function shortWeekday(value: string): string {
  const date = parseDate(value);
  return ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."][date.getUTCDay()];
}
