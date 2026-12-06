import Link from "next/link";
import { notFound } from "next/navigation";
import { SetupNotice } from "@/components/ui/setup-notice";
import { addDays, thaiDate, todayInBangkok } from "@/lib/domain/period";
import { BUILDINGS, parseRoomCode } from "@/lib/domain/rooms";
import { createAdminClient } from "@/lib/supabase/admin";
import { AppealForm, type AppealOption } from "./appeal-form";

type RoomParams = Promise<{ code: string }>;

type InspectionRow = {
  id: string;
  inspection_date: string;
  status: "done" | "unavailable";
};

export default async function AppealPage({ params }: { params: RoomParams }) {
  const { code } = await params;
  const parts = parseRoomCode(code);
  if (!parts) notFound();

  const admin = createAdminClient();
  if (!admin) return <SetupNotice />;

  const today = todayInBangkok();
  const from = addDays(today, -6);

  const { data: inspectionData } = await admin
    .from("inspections")
    .select("id, inspection_date, status")
    .eq("room_code", code)
    .gte("inspection_date", from)
    .lte("inspection_date", today)
    .order("inspection_date", { ascending: false });

  const inspections = (inspectionData ?? []) as InspectionRow[];
  const ids = inspections.map((row) => row.id);

  const violationCounts = new Map<string, number>();
  const appealed = new Set<string>();

  if (ids.length) {
    const [{ data: violations }, { data: appeals }] = await Promise.all([
      admin.from("violations").select("inspection_id").in("inspection_id", ids),
      admin.from("appeals").select("inspection_id, status").in("inspection_id", ids),
    ]);

    for (const item of violations ?? []) {
      violationCounts.set(item.inspection_id, (violationCounts.get(item.inspection_id) ?? 0) + 1);
    }
    for (const item of appeals ?? []) {
      if (item.status === "pending" || item.status === "approved") {
        appealed.add(item.inspection_id);
      }
    }
  }

  const options: AppealOption[] = inspections
    .filter((row) => !appealed.has(row.id))
    .map((row) => ({
      id: row.id,
      label: thaiDate(row.inspection_date),
      status: row.status,
      violations: violationCounts.get(row.id) ?? 0,
    }))
    .filter((row) => row.status === "unavailable" || row.violations > 0);

  return (
    <main className="shell">
      <div className="topbar">
        <Link href={`/room/${code}`} className="back" aria-label="ย้อนกลับ">
          ‹
        </Link>
        <div className="topbar-title">ยื่นคำร้องขอคืนคะแนน</div>
      </div>

      <div className="card">
        <strong>
          ห้อง {code} · {BUILDINGS[parts.building].name} ชั้น {parts.floor}
        </strong>
        <p className="muted small" style={{ marginTop: 6 }}>
          ยื่นได้ภายใน 7 วันหลังการตรวจ · ต้องแนบหลักฐาน 1 รูป
        </p>
      </div>

      {options.length ? (
        <AppealForm roomCode={code} options={options} />
      ) : (
        <p className="banner banner-info" style={{ marginTop: 14 }}>
          ไม่มีรายการที่ยื่นคำร้องได้ใน 7 วันล่าสุด (หรือยื่นครบแล้ว)
        </p>
      )}

      <p className="site-footer">
        คำร้องจะถูกตรวจสอบโดยผู้ดูแลระบบ · สถานะคำร้องเห็นได้เฉพาะผู้ดูแลระบบ
      </p>
    </main>
  );
}
