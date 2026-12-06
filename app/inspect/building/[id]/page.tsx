import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SetupNotice } from "@/components/ui/setup-notice";
import { fetchTodayStatuses } from "@/lib/data/inspection";
import { roomStatusLabel } from "@/lib/domain/inspection";
import { todayInBangkok } from "@/lib/domain/period";
import { BUILDINGS, allRoomCodes, isBuildingId, roomCode } from "@/lib/domain/rooms";
import { createClient } from "@/lib/supabase/server";

type BuildingParams = Promise<{ id: string }>;

export default async function BuildingPlanPage({ params }: { params: BuildingParams }) {
  const { id } = await params;
  const buildingId = Number(id);
  if (!isBuildingId(buildingId)) notFound();

  const supabase = await createClient();
  if (!supabase) return <SetupNotice />;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const today = todayInBangkok();
  const statuses = (await fetchTodayStatuses(today)) ?? new Map();
  const config = BUILDINGS[buildingId];
  const codes = allRoomCodes(buildingId);
  const inspected = codes.filter((code) => statuses.has(code)).length;
  const columns = config.roomsPerFloor === 4 ? 2 : 3;
  const floors = Array.from({ length: config.floors }, (_, index) => index + 1);

  return (
    <main className="shell">
      <div className="topbar">
        <Link href="/inspect" className="back" aria-label="ย้อนกลับ">
          ‹
        </Link>
        <div className="topbar-title">{config.name} · แผนผัง</div>
      </div>

      <p className="muted small">
        ตรวจแล้ว {inspected} / {codes.length} ห้อง · แตะห้องเพื่อบันทึกผลการตรวจ
      </p>

      <nav className="floor-nav" aria-label="เลือกชั้น">
        {floors.map((floor) => (
          <a key={floor} className="floor-link" href={`#floor-${floor}`}>
            {floor}
          </a>
        ))}
      </nav>

      {floors.map((floor) => (
        <section key={floor} id={`floor-${floor}`} className="floor-section">
          <h2 className="section-title">ชั้น {floor}</h2>
          <div
            className="plan-grid"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: config.roomsPerFloor }, (_, index) => {
              const code = roomCode(buildingId, floor, index + 1);
              const record = statuses.get(code);
              const classes = [
                "plan-room",
                record ? "is-done" : "is-pending",
                record?.status === "unavailable" ? "is-unavailable" : "",
                record && record.status === "done" && record.violationCount > 0 ? "is-problem" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <Link
                  key={code}
                  href={`/inspect/room/${code}`}
                  className={classes}
                  aria-label={`ห้อง ${code} ${roomStatusLabel(record)}`}
                >
                  <span className="plan-code">{code}</span>
                  <span className="plan-status">{roomStatusLabel(record)}</span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

      <p className="site-footer">
        สถานะสีเทา = ตรวจเสร็จแล้ว · สีส้ม = ตรวจไม่ได้ · สีขาว = ยังไม่ตรวจ
      </p>
    </main>
  );
}
