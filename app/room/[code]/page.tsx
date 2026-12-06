import Link from "next/link";
import { notFound } from "next/navigation";
import { SetupNotice } from "@/components/ui/setup-notice";
import { fetchEvidenceTypes, fetchRanking, fetchRoomDays } from "@/lib/data/public";
import { checklistItem } from "@/lib/domain/checklist";
import { addDays, thaiDate, todayInBangkok } from "@/lib/domain/period";
import { BUILDINGS, parseRoomCode } from "@/lib/domain/rooms";
import { isTied, rankOf, rankRooms } from "@/lib/domain/scoring";

type RoomParams = Promise<{ code: string }>;

export default async function RoomPage({ params }: { params: RoomParams }) {
  const { code } = await params;
  const parts = parseRoomCode(code);
  if (!parts) notFound();

  const today = todayInBangkok();
  const from = addDays(today, -6);

  const [week, month, term, days, evidence] = await Promise.all([
    fetchRanking("week", today),
    fetchRanking("month", today),
    fetchRanking("term", today),
    fetchRoomDays(code, from, today),
    fetchEvidenceTypes(code, from, today),
  ]);

  if (!week || !month || !term) return <SetupNotice />;

  const schoolRank = rankOf(week, code);
  const buildingRanked = rankRooms(week.filter((room) => room.building_id === parts.building));
  const buildingRank = rankOf(buildingRanked, code);

  const typesByDate = new Map<string, string[]>();
  for (const item of evidence ?? []) {
    const list = typesByDate.get(item.inspection_date) ?? [];
    list.push(item.type);
    typesByDate.set(item.inspection_date, list);
  }

  const daysByDate = new Map((days ?? []).map((day) => [day.inspection_date, day]));
  const history = Array.from({ length: 7 }, (_, index) => addDays(today, -index));
  const todayRecord = daysByDate.get(today);

  return (
    <main className="shell">
      <div className="topbar">
        <Link href="/ranking" className="back" aria-label="ย้อนกลับ">
          ‹
        </Link>
        <div className="topbar-title">
          {code} · {BUILDINGS[parts.building].name} ชั้น {parts.floor}
        </div>
      </div>

      <div className="card">
        <p className="detail-rank">
          อันดับ {buildingRank?.rank ?? "-"}
          {buildingRank && isTied(buildingRanked, code) ? " ร่วม" : ""} · ตึก {parts.building}
        </p>
        <p className="muted small center">
          อันดับ {schoolRank?.rank ?? "-"}
          {schoolRank && isTied(week, code) ? " ร่วม" : ""} ทั้งโรงเรียน · สัปดาห์นี้
        </p>

        <div className="stat-grid">
          <div className="stat">
            <span className="stat-value">{schoolRank?.points ?? 0}</span>
            <span className="stat-label">สัปดาห์</span>
          </div>
          <div className="stat">
            <span className="stat-value">{rankOf(month, code)?.points ?? 0}</span>
            <span className="stat-label">เดือน</span>
          </div>
          <div className="stat">
            <span className="stat-value">{rankOf(term, code)?.points ?? 0}</span>
            <span className="stat-label">ภาคเรียน</span>
          </div>
        </div>
        <p className="muted small center" style={{ marginTop: 8 }}>
          จำนวนข้อผิดพลาด (น้อยกว่าดีกว่า)
        </p>
      </div>

      <div
        className={`banner ${
          !todayRecord
            ? "banner-info"
            : todayRecord.status === "unavailable"
              ? "banner-warn"
              : todayRecord.violation_count > 0
                ? "banner-danger"
                : "banner-success"
        }`}
        style={{ marginTop: 14 }}
      >
        วันนี้:{" "}
        {!todayRecord
          ? "ยังไม่ตรวจ"
          : todayRecord.status === "unavailable"
            ? "ตรวจไม่ได้"
            : todayRecord.violation_count > 0
              ? `พบ ${todayRecord.violation_count} ข้อ`
              : "เรียบร้อย"}
      </div>

      <h2 className="section-title">ประวัติ 7 วัน</h2>
      <div className="stack">
        {history.map((date) => {
          const record = daysByDate.get(date);
          const types = typesByDate.get(date) ?? [];
          const isToday = date === today;
          const statusText = !record
            ? "ยังไม่ตรวจ"
            : record.status === "unavailable"
              ? "ตรวจไม่ได้"
              : record.violation_count > 0
                ? `พบ ${record.violation_count} ข้อ`
                : "เรียบร้อย";
          const statusColor = !record
            ? undefined
            : record.status === "unavailable"
              ? "var(--warning)"
              : record.violation_count > 0
                ? "var(--danger)"
                : "var(--success)";

          return (
            <div className="card" key={date}>
              <div className="filter-row" style={{ justifyContent: "space-between" }}>
                <strong>
                  {isToday ? "วันนี้" : thaiDate(date, false)}
                  {isToday ? ` · ${thaiDate(date, false)}` : ""}
                </strong>
                <span style={{ color: statusColor, fontWeight: 800 }}>{statusText}</span>
              </div>

              {types.length ? (
                <div className="filter-row" style={{ marginTop: 10 }}>
                  {types.map((type, index) => (
                    <span key={`${type}-${index}`} className="chip" style={{ minHeight: 36, padding: "4px 12px", fontSize: 15 }}>
                      {checklistItem(type)?.label ?? type}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <Link className="btn btn-primary" href={`/room/${code}/appeal`} style={{ marginTop: 18 }}>
        ยื่นคำร้องขอคืนคะแนน
      </Link>

      <p className="site-footer">
        ยื่นคำร้องได้ภายใน 7 วันหลังการตรวจ · สถานะคำร้องเห็นได้เฉพาะผู้ดูแลระบบ
      </p>
    </main>
  );
}
