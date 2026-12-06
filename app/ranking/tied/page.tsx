import Link from "next/link";
import { redirect } from "next/navigation";
import { RankingList } from "@/components/ranking-list";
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
        <div className="topbar-title">ห้องที่ได้ {points} ครั้ง</div>
      </div>

      <p className="muted small">
        {periodLabel} · {scopeLabel} · {rooms.length} ห้อง
      </p>
      <p className="muted small">
        อันดับเท่ากันเพราะจำนวนข้อผิดพลาดเท่ากัน · แตะห้องเพื่อดูรายละเอียด
      </p>

      <RankingList rooms={rooms} />
    </main>
  );
}
