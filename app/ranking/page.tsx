import Link from "next/link";
import { redirect } from "next/navigation";
import { RankingList } from "@/components/ranking-list";
import { SetupNotice } from "@/components/ui/setup-notice";
import { fetchRanking, fetchTodayRooms } from "@/lib/data/public";
import {
  PERIODS,
  isPeriod,
  monthRange,
  rangeFor,
  termRange,
  thaiDateRange,
  todayInBangkok,
  weekRange,
  type Period,
} from "@/lib/domain/period";
import { BUILDING_IDS, isBuildingId, isValidRoomCode } from "@/lib/domain/rooms";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Promise<{ period?: string; building?: string; q?: string }>;

function rankingHref(period: Period, building: string) {
  const params = new URLSearchParams({ period, building });
  return `/ranking?${params.toString()}`;
}

function rangeLabel(period: Period, today: string) {
  if (period === "week") {
    const { from, to } = weekRange(today);
    return `สัปดาห์ ${thaiDateRange(from, to)}`;
  }
  if (period === "month") {
    const { from, to } = monthRange(today);
    return thaiDateRange(from, to);
  }
  const { from, to, label } = termRange(today);
  return `${label} · ${thaiDateRange(from, to)}`;
}

export default async function RankingPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const period: Period = isPeriod(params.period ?? "") ? (params.period as Period) : "week";
  const building = params.building ?? "all";
  const today = todayInBangkok();

  const ranked = await fetchRanking(period, today);
  if (!ranked) return <SetupNotice />;

  // ถ้าครูเวรล็อกอินอยู่ ปุ่มย้อนกลับต้องกลับหน้าครูเวร ไม่ใช่หน้าแรก
  let isTeacher = false;
  const supabase = await createClient();
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    isTeacher = Boolean(data.user);
  }
  const backHref = isTeacher ? "/inspect" : "/";
  const backLabel = isTeacher ? "กลับหน้าครูเวร" : "กลับหน้าแรก";

  const query = (params.q ?? "").trim();
  if (query && isValidRoomCode(query)) redirect(`/room/${query}`);

  const scoped = building !== "all" && isBuildingId(building)
    ? ranked.filter((room) => room.building_id === Number(building))
    : ranked;

  const top = scoped.slice(0, 10);
  const cutoff = top.at(-1);
  const shownAtCutoff = cutoff ? top.filter((room) => room.points === cutoff.points).length : 0;
  const tiedTotal = cutoff ? scoped.filter((room) => room.points === cutoff.points).length : 0;
  const extraTied = Math.max(tiedTotal - shownAtCutoff, 0);

  const todayRooms = await fetchTodayRooms(today);
  const problemMap = new Map<string, { room_code: string; violation_count: number }>();
  for (const room of todayRooms ?? []) {
    if (room.status === "done" && room.violation_count > 0) {
      problemMap.set(room.room_code, room);
    }
  }
  const problemRooms = [...problemMap.values()].sort((a, b) =>
    a.room_code.localeCompare(b.room_code),
  );

  const scopeTitle = isBuildingId(building) ? `อันดับตึก ${building}` : "อันดับทั้งโรงเรียน";
  const { from, to } = rangeFor(period, today);

  return (
    <main className="shell">
      <div className="topbar">
        <Link href={backHref} className="back" aria-label={backLabel}>
          ‹
        </Link>
        <div className="topbar-title">สถิติและอันดับ</div>
      </div>

      <p className="muted small">
        {isTeacher ? "โหมดครูเวร · ดูได้โดยไม่ต้องเข้าสู่ระบบ" : "โหมดนักเรียน · ดูได้โดยไม่ต้องเข้าสู่ระบบ"}
      </p>

      <form action="/ranking" method="get" className="search-row">
        <input type="hidden" name="period" value={period} />
        <input type="hidden" name="building" value={building} />
        <input
          name="q"
          inputMode="numeric"
          maxLength={4}
          placeholder="ค้นหารหัสห้อง เช่น 3203"
          aria-label="ค้นหารหัสห้อง"
        />
        <button className="btn btn-primary search-btn" type="submit">
          ดูห้อง
        </button>
      </form>

      {query ? (
        <p className="banner banner-danger" role="alert">
          รหัสห้อง {query} ไม่ถูกต้อง ต้องเป็น 4 หลัก เช่น 3203
        </p>
      ) : null}

      <div className="tabs">
        {PERIODS.map((item) => (
          <Link
            key={item.id}
            href={rankingHref(item.id, building)}
            className={`chip ${item.id === period ? "chip-active" : ""}`}
            aria-current={item.id === period ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </div>

      <div className="filter-row" style={{ marginTop: 8 }}>
        <Link
          href={rankingHref(period, "all")}
          className={`chip ${building === "all" ? "chip-active" : ""}`}
        >
          ทุกตึก
        </Link>
        {BUILDING_IDS.map((id) => (
          <Link
            key={id}
            href={rankingHref(period, String(id))}
            className={`chip ${building === String(id) ? "chip-active" : ""}`}
          >
            ตึก {id}
          </Link>
        ))}
      </div>

      <p className="muted small" style={{ marginTop: 14 }}>
        10 อันดับแรก · {scopeTitle} · ห้องที่ผิดน้อยที่สุด
      </p>
      <p className="muted small">{rangeLabel(period, today)}</p>

      <RankingList rooms={top} />

      {extraTied > 0 && cutoff ? (
        <Link
          className="tie-link"
          href={`/ranking/tied?period=${period}&building=${building}&points=${cutoff.points}`}
        >
          มีอีก {extraTied} ห้องที่ได้ {cutoff.points} ครั้ง · ดูทั้งหมด
        </Link>
      ) : null}

      <h2 className="section-title">ห้องที่มีปัญหาวันนี้</h2>
      {problemRooms.length ? (
        <div className="filter-row">
          {problemRooms.slice(0, 6).map((room) => (
            <Link key={room.room_code} className="chip" href={`/room/${room.room_code}`}>
              {room.room_code} · {room.violation_count} ข้อ
            </Link>
          ))}
        </div>
      ) : (
        <p className="muted small">วันนี้ยังไม่มีห้องที่มีปัญหา (หรือยังตรวจไม่เสร็จ)</p>
      )}

      <p className="site-footer">
        ข้อมูลจากระบบตรวจห้องเรียน · ช่วง {from} ถึง {to}
      </p>
    </main>
  );
}
