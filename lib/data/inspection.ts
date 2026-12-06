import { createClient } from "@/lib/supabase/server";
import type { RoomStatusRecord } from "@/lib/domain/inspection";

type RoomDailyRow = {
  room_code: string;
  status: "done" | "unavailable";
  violation_count: number;
};

/** สถานะห้องทั้งหมดของวันที่ระบุ (อ่านจาก view public) */
export async function fetchTodayStatuses(
  today: string,
): Promise<Map<string, RoomStatusRecord> | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("room_daily")
    .select("room_code, status, violation_count")
    .eq("inspection_date", today);

  if (error || !data) return null;

  const map = new Map<string, RoomStatusRecord>();
  for (const row of data as RoomDailyRow[]) {
    map.set(row.room_code, {
      status: row.status,
      violationCount: row.violation_count,
    });
  }
  return map;
}
