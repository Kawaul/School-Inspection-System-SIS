import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { SetupNotice } from "@/components/ui/setup-notice";
import { fetchTodayRooms } from "@/lib/data/public";
import { thaiDate, todayInBangkok } from "@/lib/domain/period";
import { BUILDINGS, BUILDING_IDS, TOTAL_ROOMS, buildingRoomCount } from "@/lib/domain/rooms";
import { createClient } from "@/lib/supabase/server";

export default async function InspectPage() {
  const supabase = await createClient();
  if (!supabase) return <SetupNotice />;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, role")
    .eq("id", user.id)
    .maybeSingle();

  const today = todayInBangkok();
  const rooms = (await fetchTodayRooms(today)) ?? [];
  const inspected = rooms.length;
  const problems = rooms.filter((room) => room.status === "done" && room.violation_count > 0).length;
  const unavailable = rooms.filter((room) => room.status === "unavailable").length;
  const percent = Math.round((inspected / TOTAL_ROOMS) * 100);

  return (
    <main className="shell">
      <div className="topbar">
        <div className="topbar-title">หน้าครูเวร</div>
      </div>

      <div className="card">
        <p className="muted small">{thaiDate(today)}</p>
        <h1 style={{ fontSize: 24, marginTop: 2 }}>
          สวัสดี {profile?.display_name ?? "ครูเวร"}
        </h1>
        <p className="muted small">
          {profile?.role === "admin" ? "ผู้ดูแลระบบ" : "ครูเวร"} · เขตเวลา Asia/Bangkok
        </p>
      </div>

      {profile?.role === "admin" ? (
        <Link className="card building-link" href="/admin" style={{ marginTop: 14 }}>
          <div className="filter-row" style={{ justifyContent: "space-between" }}>
            <strong>หน้าผู้ดูแลระบบ</strong>
            <span className="muted small">คำร้อง · บัญชีครู · รายงาน</span>
          </div>
          <p className="muted small" style={{ marginTop: 6, color: "var(--primary)", fontWeight: 700 }}>
            เปิดหน้าผู้ดูแลระบบ ›
          </p>
        </Link>
      ) : null}

      <div className="card" style={{ marginTop: 14 }}>
        <div className="filter-row" style={{ justifyContent: "space-between" }}>
          <strong>ความคืบหน้าวันนี้</strong>
          <span className="muted small">
            {inspected} / {TOTAL_ROOMS} ห้อง
          </span>
        </div>
        <div className="progress-bar" style={{ marginTop: 10 }}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="muted small" style={{ marginTop: 8 }}>
          มีปัญหา {problems} ห้อง · ตรวจไม่ได้ {unavailable} ห้อง
        </p>
      </div>

      <h2 className="section-title">ตึก</h2>
      <div className="stack">
        {BUILDING_IDS.map((id) => {
          const total = buildingRoomCount(id);
          const done = rooms.filter((room) => Number(room.room_code[0]) === id).length;

          return (
            <Link
              className="card building-link"
              key={id}
              href={`/inspect/building/${id}`}
              aria-label={`เข้าตึก ${id}`}
            >
              <div className="filter-row" style={{ justifyContent: "space-between" }}>
                <strong>{BUILDINGS[id].name}</strong>
                <span className="muted small">
                  {done} / {total} ห้อง
                </span>
              </div>
              <p className="muted small" style={{ marginTop: 4 }}>
                {BUILDINGS[id].floors} ชั้น · {BUILDINGS[id].roomsPerFloor} ห้องต่อชั้น
              </p>
              <p className="muted small" style={{ marginTop: 8, color: "var(--primary)", fontWeight: 700 }}>
                แตะเพื่อเปิดแผนผัง ›
              </p>
            </Link>
          );
        })}
      </div>

      <div className="banner banner-info" style={{ marginTop: 18 }}>
        แตะตึกเพื่อเปิดแผนผังห้อง แล้วแตะห้องเพื่อบันทึกผลการตรวจ
      </div>

      <form action={signOut} style={{ marginTop: 14 }}>
        <button className="btn btn-outline" type="submit">
          ออกจากระบบ
        </button>
      </form>

      <p className="site-footer">
        <Link href="/ranking">ดูหน้าอันดับและสถิติ</Link>
      </p>
    </main>
  );
}
