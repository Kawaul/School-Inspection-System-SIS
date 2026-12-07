import { adminProfileOrNull } from "@/lib/auth/admin";
import { fetchReport } from "@/lib/data/admin";
import { checklistItem } from "@/lib/domain/checklist";
import { buildCsv, isValidDateRange } from "@/lib/domain/reports";
import { BUILDINGS } from "@/lib/domain/rooms";

const DATASETS = new Set(["rooms", "types", "buildings"]);

export async function GET(request: Request) {
  const profile = await adminProfileOrNull();
  if (!profile) {
    return new Response("ไม่มีสิทธิ์เข้าถึงไฟล์นี้", { status: 403 });
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const dataset = url.searchParams.get("dataset") ?? "rooms";

  if (!isValidDateRange(from, to)) {
    return new Response("ช่วงวันที่ไม่ถูกต้อง", { status: 400 });
  }
  if (!DATASETS.has(dataset)) {
    return new Response("ไม่พบชุดข้อมูลที่ขอ", { status: 400 });
  }

  const report = await fetchReport(from, to);
  if (!report) {
    return new Response("ดึงข้อมูลไม่สำเร็จ กรุณาลองใหม่", { status: 500 });
  }

  let csv = "";

  if (dataset === "types") {
    csv = buildCsv(
      ["รายการ", "รหัส", "จำนวน"],
      report.types.map((row) => [checklistItem(row.type)?.label ?? row.type, row.type, row.count]),
    );
  } else if (dataset === "buildings") {
    csv = buildCsv(
      ["ตึก", "ครั้งที่ตรวจ", "ข้อผิดพลาด", "ตรวจไม่ได้", "คะแนน"],
      report.buildings.map((row) => [
        BUILDINGS[row.building as 2 | 3 | 4]?.name ?? `ตึก ${row.building}`,
        row.inspections,
        row.violations,
        row.unavailable,
        row.points,
      ]),
    );
  } else {
    csv = buildCsv(
      ["ห้อง", "ตึก", "ชั้น", "ครั้งที่ตรวจ", "ข้อผิดพลาด", "ตรวจไม่ได้", "คะแนน"],
      report.rooms.map((row) => [
        row.code,
        BUILDINGS[row.building as 2 | 3 | 4]?.name ?? `ตึก ${row.building}`,
        row.floor,
        row.inspections,
        row.violations,
        row.unavailable,
        row.points,
      ]),
    );
  }

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="sis-report-${from}-${to}-${dataset}.csv"`,
      "cache-control": "no-store",
    },
  });
}
