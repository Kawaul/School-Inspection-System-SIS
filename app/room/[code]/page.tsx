import Link from "next/link";
import { notFound } from "next/navigation";
import { SetupNotice } from "@/components/ui/setup-notice";
import { fetchEvidence, fetchRanking, fetchRoomDays } from "@/lib/data/public";
import { checklistItem } from "@/lib/domain/checklist";
import { summarizeRoomDay } from "@/lib/domain/inspection";
import { addDays, thaiDate, todayInBangkok } from "@/lib/domain/period";
import { BUILDINGS, parseRoomCode } from "@/lib/domain/rooms";
import { isTied, rankOf, rankRooms } from "@/lib/domain/scoring";
import { createAdminClient } from "@/lib/supabase/admin";

type RoomParams = Promise<{ code: string }>;

type EvidencePhoto = { type: string; url: string | null };

const TONE_COLOR = {
  info: "var(--muted)",
  warning: "var(--warning)",
  danger: "var(--danger)",
  success: "var(--success)",
} as const;

const TONE_BANNER = {
  info: "banner-info",
  warning: "banner-warn",
  danger: "banner-danger",
  success: "banner-success",
} as const;

function EvidenceGallery({ photos, refunded }: { photos: EvidencePhoto[]; refunded: boolean }) {
  const grid = (
    <div className="evidence-grid">
      {photos.map((photo, index) => {
        const label = checklistItem(photo.type)?.label ?? photo.type;
        return (
          <figure className="evidence-item" key={`${photo.type}-${index}`}>
            {photo.url ? (
              <a href={photo.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="evidence-photo"
                  src={photo.url}
                  alt={`หลักฐาน ${label}`}
                  loading="lazy"
                />
              </a>
            ) : (
              <div className="evidence-photo evidence-photo-empty">ไม่มีรูป</div>
            )}
            <figcaption className="small muted">{label}</figcaption>
          </figure>
        );
      })}
    </div>
  );

  if (!refunded) return grid;

  return (
    <details style={{ marginTop: 10 }}>
      <summary style={{ cursor: "pointer", fontWeight: 700, minHeight: 44 }}>
        ดูหลักฐานเดิม (คืนคะแนนแล้ว)
      </summary>
      {grid}
    </details>
  );
}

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
    fetchEvidence(code, from, today),
  ]);

  if (!week || !month || !term) return <SetupNotice />;

  // รูปหลักฐานอยู่ใน bucket private: สร้าง signed URL อายุสั้นให้หน้าเว็บสาธารณะใช้แสดง
  const admin = createAdminClient();
  const signed = new Map<string, string>();
  if (admin && evidence?.length) {
    const { data: urls } = await admin.storage
      .from("evidence")
      .createSignedUrls(evidence.map((item) => item.photo_path), 3600);

    for (const item of urls ?? []) {
      if (item.signedUrl && item.path) signed.set(item.path, item.signedUrl);
    }
  }

  // คะแนนที่ได้รับคืนจากคำร้องที่อนุมัติแล้ว (เก็บเป็นค่าลบใน ledger)
  const refundedByDate = new Map<string, number>();
  if (admin) {
    const { data: credits } = await admin
      .from("score_entries")
      .select("entry_date, points")
      .eq("room_code", code)
      .eq("source", "appeal_credit")
      .gte("entry_date", from)
      .lte("entry_date", today);

    for (const row of credits ?? []) {
      refundedByDate.set(
        row.entry_date,
        (refundedByDate.get(row.entry_date) ?? 0) + Math.abs(Number(row.points)),
      );
    }
  }

  const schoolRank = rankOf(week, code);
  const buildingRanked = rankRooms(week.filter((room) => room.building_id === parts.building));
  const buildingRank = rankOf(buildingRanked, code);

  const evidenceByDate = new Map<string, { type: string; url: string | null }[]>();
  for (const item of evidence ?? []) {
    const list = evidenceByDate.get(item.inspection_date) ?? [];
    list.push({ type: item.type, url: signed.get(item.photo_path) ?? null });
    evidenceByDate.set(item.inspection_date, list);
  }

  const daysByDate = new Map((days ?? []).map((day) => [day.inspection_date, day]));
  const history = Array.from({ length: 7 }, (_, index) => addDays(today, -index));
  const todayRecord = daysByDate.get(today);
  const todaySummary = summarizeRoomDay(
    todayRecord
      ? { status: todayRecord.status, violationCount: todayRecord.violation_count }
      : null,
    refundedByDate.get(today) ?? 0,
  );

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

      <div className={`banner ${TONE_BANNER[todaySummary.tone]}`} style={{ marginTop: 14 }}>
        วันนี้: {todaySummary.label}
      </div>

      <h2 className="section-title">ประวัติ 7 วัน</h2>
      <div className="stack">
        {history.map((date) => {
          const record = daysByDate.get(date);
          const photos = evidenceByDate.get(date) ?? [];
          const isToday = date === today;
          const summary = summarizeRoomDay(
            record ? { status: record.status, violationCount: record.violation_count } : null,
            refundedByDate.get(date) ?? 0,
          );

          return (
            <div className="card" key={date}>
              <div className="filter-row" style={{ justifyContent: "space-between" }}>
                <strong>
                  {isToday ? "วันนี้" : thaiDate(date, false)}
                  {isToday ? ` · ${thaiDate(date, false)}` : ""}
                </strong>
                <span style={{ color: TONE_COLOR[summary.tone], fontWeight: 800 }}>
                  {summary.label}
                </span>
              </div>

              {photos.length ? (
                <EvidenceGallery photos={photos} refunded={summary.refunded} />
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
