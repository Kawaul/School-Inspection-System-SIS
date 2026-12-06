import Link from "next/link";
import { redirect } from "next/navigation";
import { SetupNotice } from "@/components/ui/setup-notice";
import { fetchRanking } from "@/lib/data/public";
import { PERIODS, isPeriod, todayInBangkok, type Period } from "@/lib/domain/period";
import { isBuildingId } from "@/lib/domain/rooms";

type SearchParams = Promise<{ period?: string; building?: string; points?: string }>;

export default async function TiedRoomsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const period: Period = isPeriod(params.period ?? "") ? (params.period as Period) : "week";
  const building = params.building ?? "all";
  const points = Number(params.points ?? "");

  if (!Number.isInteger(points) || points < 0) {
    redirect(`/ranking?period=${period}&building=${building}`);
  }

  const ranked = await fetchRanking(period, todayInBangkok());
  if (!ranked) return <SetupNotice />;

  const scoped = isBuildingId(building)
    ? ranked.filter((room) => room.building_id === Number(building))
    : ranked;
  const rooms = scoped.filter((room) => room.points === points);
  const rank = rooms[0]?.rank;
  const periodLabel = PERIODS.find((item) => item.id === period)?.label ?? "";
  const scopeLabel = isBuildingId(building) ? `ตึก ${building}` : "ทุกตึก";

  return (
    <main className="shell">
      <div className="topbar">
        <Link
          href={`/ranking?period=${period}&building=${building}`}
          className="back"
          aria-label="ย้อนกลับ"
        >
          ‹
        </Link>
        <div className="topbar-title">{rank ? `อันดับ ${rank} ร่วม` : "ไม่พบห้อง"}</div>
      </div>

      <p className="muted small">
        {periodLabel} · {scopeLabel} · {rooms.length} ห้อง · {points} ครั้ง
      </p>
      <p className="muted small">
        คะแนนเท่ากันจึงได้อันดับร่วม · แตะรหัสห้องเพื่อดูสถิติและยื่นคำร้องขอคืนคะแนน
      </p>

      {rooms.length ? (
        <div className="room-grid">
          {rooms.map((room) => (
            <Link
              key={room.room_code}
              className="room-tile"
              href={`/room/${room.room_code}`}
              aria-label={`ห้อง ${room.room_code}`}
            >
              {room.room_code}
            </Link>
          ))}
        </div>
      ) : (
        <p className="muted small">ไม่พบห้องในอันดับนี้</p>
      )}
    </main>
  );
}
