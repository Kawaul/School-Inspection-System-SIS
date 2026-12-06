import { rangeFor, type Period } from "@/lib/domain/period";
import { rankRooms, type RankedRoom, type ScoreRow } from "@/lib/domain/scoring";
import { createClient } from "@/lib/supabase/server";

type ScoreRpcRow = {
  room_code: string;
  building_id: number;
  points: number | string;
};

export async function fetchRanking(
  period: Period,
  today: string,
): Promise<RankedRoom[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { from, to } = rangeFor(period, today);
  const { data, error } = await supabase.rpc("room_scores", { p_from: from, p_to: to });
  if (error || !data) return null;

  const rows: ScoreRow[] = (data as unknown as ScoreRpcRow[]).map((row) => ({
    room_code: row.room_code,
    building_id: Number(row.building_id),
    points: Number(row.points),
  }));

  return rankRooms(rows);
}

export type RoomDay = {
  room_code: string;
  inspection_date: string;
  status: "done" | "unavailable";
  violation_count: number;
};

export async function fetchRoomDays(
  roomCode: string,
  from: string,
  to: string,
): Promise<RoomDay[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("room_daily")
    .select("room_code, inspection_date, status, violation_count")
    .eq("room_code", roomCode)
    .gte("inspection_date", from)
    .lte("inspection_date", to)
    .order("inspection_date", { ascending: false });

  if (error || !data) return null;
  return data as unknown as RoomDay[];
}

export type TodayRoom = {
  room_code: string;
  status: "done" | "unavailable";
  violation_count: number;
};

export async function fetchTodayRooms(today: string): Promise<TodayRoom[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("room_daily")
    .select("room_code, status, violation_count")
    .eq("inspection_date", today);

  if (error || !data) return null;
  return data as unknown as TodayRoom[];
}

export type EvidenceRow = {
  room_code: string;
  inspection_date: string;
  type: string;
  photo_path: string;
};

export async function fetchEvidence(
  roomCode: string,
  from: string,
  to: string,
): Promise<EvidenceRow[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("violation_evidence")
    .select("room_code, inspection_date, type, photo_path")
    .eq("room_code", roomCode)
    .gte("inspection_date", from)
    .lte("inspection_date", to)
    .order("inspection_date", { ascending: false });

  if (error || !data) return null;
  return data as unknown as EvidenceRow[];
}
