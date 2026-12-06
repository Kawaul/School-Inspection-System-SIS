import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { RoomInspector, type ExistingInspection } from "@/components/inspect/room-inspector";
import { SetupNotice } from "@/components/ui/setup-notice";
import { thaiDate, todayInBangkok } from "@/lib/domain/period";
import { BUILDINGS, parseRoomCode } from "@/lib/domain/rooms";
import { createClient } from "@/lib/supabase/server";

type RoomParams = Promise<{ code: string }>;

type ViolationRow = { type: string; photo_path: string };

export default async function InspectRoomPage({ params }: { params: RoomParams }) {
  const { code } = await params;
  const parts = parseRoomCode(code);
  if (!parts) notFound();

  const supabase = await createClient();
  if (!supabase) return <SetupNotice />;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const today = todayInBangkok();

  const { data: inspection } = await supabase
    .from("inspections")
    .select("id, status, unavailable_reason, inspected_by")
    .eq("room_code", code)
    .eq("inspection_date", today)
    .maybeSingle();

  let existing: ExistingInspection | null = null;

  if (inspection) {
    const { data: rows } = await supabase
      .from("violations")
      .select("type, photo_path")
      .eq("inspection_id", inspection.id)
      .order("created_at", { ascending: true });

    const violations = (rows ?? []) as ViolationRow[];
    const urls = new Map<string, string>();

    if (violations.length) {
      const { data: signed } = await supabase.storage
        .from("evidence")
        .createSignedUrls(
          violations.map((item) => item.photo_path),
          3600,
        );

      for (const item of signed ?? []) {
        if (item.signedUrl && item.path) urls.set(item.path, item.signedUrl);
      }
    }

    existing = {
      status: inspection.status as "done" | "unavailable",
      unavailableReason: inspection.unavailable_reason as string | null,
      violations: violations.map((item) => ({
        type: item.type,
        path: item.photo_path,
        url: urls.get(item.photo_path) ?? null,
      })),
    };
  }

  return (
    <main className="shell">
      <div className="topbar">
        <Link
          href={`/inspect/building/${parts.building}#floor-${parts.floor}`}
          className="back"
          aria-label="ย้อนกลับ"
        >
          ‹
        </Link>
        <div className="topbar-title">ห้อง {code}</div>
      </div>

      <p className="muted small">
        {BUILDINGS[parts.building].name} · ชั้น {parts.floor} · {thaiDate(today)}
      </p>

      <RoomInspector
        roomCode={code}
        building={parts.building}
        floor={parts.floor}
        today={today}
        existing={existing}
        canEdit={inspection ? inspection.inspected_by === user.id : true}
      />
    </main>
  );
}
