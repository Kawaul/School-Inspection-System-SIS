import {
  summarizeReport,
  type ReportInspection,
  type ReportScore,
  type ReportSummary,
  type ReportViolation,
  type RoomMeta,
} from "@/lib/domain/reports";
import { createClient } from "@/lib/supabase/server";

/**
 * ดึงข้อมูลดิบของช่วงวันที่ที่เลือก แล้วสรุปเป็นรายงาน
 * ใช้ session ของผู้ดูแลระบบ (RLS อนุญาตให้ admin อ่านผลตรวจและคะแนน)
 */
export async function fetchReport(from: string, to: string): Promise<ReportSummary | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const [roomsResult, inspectionsResult, scoresResult, violationsResult] = await Promise.all([
    supabase.from("rooms").select("code, building_id, floor"),
    supabase
      .from("inspections")
      .select("id, room_code, status")
      .gte("inspection_date", from)
      .lte("inspection_date", to),
    supabase
      .from("score_entries")
      .select("room_code, points")
      .gte("entry_date", from)
      .lte("entry_date", to),
    supabase
      .from("violations")
      .select("inspection_id, type, inspections!inner(inspection_date)")
      .gte("inspections.inspection_date", from)
      .lte("inspections.inspection_date", to),
  ]);

  if (
    roomsResult.error ||
    inspectionsResult.error ||
    scoresResult.error ||
    violationsResult.error ||
    !roomsResult.data ||
    !inspectionsResult.data ||
    !scoresResult.data ||
    !violationsResult.data
  ) {
    return null;
  }

  const rooms: RoomMeta[] = roomsResult.data.map((row) => ({
    code: row.code as string,
    building: Number(row.building_id),
    floor: Number(row.floor),
  }));

  const inspections: ReportInspection[] = inspectionsResult.data.map((row) => ({
    id: row.id as string,
    room_code: row.room_code as string,
    status: row.status === "unavailable" ? "unavailable" : "done",
  }));

  const scores: ReportScore[] = scoresResult.data.map((row) => ({
    room_code: row.room_code as string,
    points: Number(row.points),
  }));

  const violations: ReportViolation[] = violationsResult.data.map((row) => ({
    inspection_id: row.inspection_id as string,
    type: row.type as string,
  }));

  return summarizeReport({ rooms, inspections, violations, scores });
}
