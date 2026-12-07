import Link from "next/link";
import { PrintButton } from "@/components/admin/print-button";
import { SetupNotice } from "@/components/ui/setup-notice";
import { fetchReport } from "@/lib/data/admin";
import { checklistItem } from "@/lib/domain/checklist";
import {
  monthRange,
  thaiDateRange,
  todayInBangkok,
  weekRange,
} from "@/lib/domain/period";
import { isValidDateRange } from "@/lib/domain/reports";
import { BUILDINGS } from "@/lib/domain/rooms";

type SearchParams = Promise<{ from?: string; to?: string }>;

export default async function AdminReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const { from: fromParam, to: toParam } = await searchParams;
  const today = todayInBangkok();
  const month = monthRange(today);

  const from = fromParam ?? month.from;
  const to = toParam ?? month.to;
  const valid = isValidDateRange(from, to);
  const range = valid ? { from, to } : month;
  const report = await fetchReport(range.from, range.to);
  if (!report) return <SetupNotice />;

  const week = weekRange(today);
  const totalViolations = report.totals.violations;
  const roomRows = report.rooms
    .filter((room) => room.inspections > 0 || room.points !== 0)
    .sort((a, b) => b.points - a.points || a.code.localeCompare(b.code));

  return (
    <>
      <div className="card" style={{ marginTop: 14 }}>
        <h1 style={{ fontSize: 24 }}>รายงานสรุปผลการตรวจ</h1>
        <p className="muted small">
          {thaiDateRange(range.from, range.to)} ({range.from} ถึง {range.to})
        </p>
      </div>

      <form className="card report-filter" method="get" style={{ marginTop: 14 }}>
        <label className="field">
          <span>ตั้งแต่วันที่</span>
          <input type="date" name="from" defaultValue={range.from} max={today} />
        </label>
        <label className="field">
          <span>ถึงวันที่</span>
          <input type="date" name="to" defaultValue={range.to} max={today} />
        </label>
        <button className="btn btn-primary" type="submit">
          ดูรายงาน
        </button>
      </form>

      {!valid ? (
        <p className="banner banner-danger" style={{ marginTop: 12 }}>
          ช่วงวันที่ไม่ถูกต้อง (ต้องเป็นวันที่จริง เริ่มก่อนสิ้นสุด และไม่เกิน 1 ปี) — แสดงรายงานของเดือนนี้แทน
        </p>
      ) : null}

      <nav className="tabs" style={{ marginTop: 12 }} aria-label="ช่วงเวลาด่วน">
        <Link
          className="chip"
          href={`/admin/reports?from=${week.from}&to=${week.to}`}
        >
          สัปดาห์นี้
        </Link>
        <Link
          className="chip"
          href={`/admin/reports?from=${month.from}&to=${month.to}`}
        >
          เดือนนี้
        </Link>
        <Link
          className="chip"
          href={`/admin/reports?from=${today}&to=${today}`}
        >
          วันนี้
        </Link>
      </nav>

      <div className="card" style={{ marginTop: 14 }}>
        <h2 className="section-title" style={{ marginTop: 0 }}>
          ภาพรวม
        </h2>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-value">{report.totals.inspections}</span>
            <span className="stat-label">ครั้งที่ตรวจ</span>
          </div>
          <div className="stat">
            <span className="stat-value">{totalViolations}</span>
            <span className="stat-label">ข้อผิดพลาด</span>
          </div>
          <div className="stat">
            <span className="stat-value">{report.totals.points}</span>
            <span className="stat-label">คะแนนที่ถูกหัก</span>
          </div>
        </div>
        <p className="muted small" style={{ marginTop: 10 }}>
          ห้องที่ถูกตรวจ {report.totals.roomsInspected} ห้อง · ห้องที่มีปัญหา{" "}
          {report.totals.roomsWithProblems} ห้อง · ตรวจไม่ได้ {report.totals.unavailable} ครั้ง
        </p>
        <div className="filter-row" style={{ marginTop: 12 }}>
          <PrintButton />
          <a
            className="btn btn-outline"
            href={`/admin/reports/export?from=${range.from}&to=${range.to}&dataset=rooms`}
            style={{ width: "auto", minHeight: 48 }}
          >
            ดาวน์โหลด Excel (รายห้อง)
          </a>
          <a
            className="btn btn-outline"
            href={`/admin/reports/export?from=${range.from}&to=${range.to}&dataset=types`}
            style={{ width: "auto", minHeight: 48 }}
          >
            ดาวน์โหลด Excel (รายประเภท)
          </a>
        </div>
      </div>

      <h2 className="section-title">สรุปตามตึก</h2>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ตึก</th>
              <th>ตรวจ</th>
              <th>ข้อผิดพลาด</th>
              <th>ตรวจไม่ได้</th>
              <th>คะแนน</th>
            </tr>
          </thead>
          <tbody>
            {report.buildings.map((row) => (
              <tr key={row.building}>
                <td>{BUILDINGS[row.building as 2 | 3 | 4]?.name ?? `ตึก ${row.building}`}</td>
                <td>{row.inspections}</td>
                <td>{row.violations}</td>
                <td>{row.unavailable}</td>
                <td>{row.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="section-title">ปัญหาที่พบบ่อย</h2>
      {report.types.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>รายการ</th>
                <th>จำนวน</th>
                <th>สัดส่วน</th>
              </tr>
            </thead>
            <tbody>
              {report.types.map((row) => (
                <tr key={row.type}>
                  <td>{checklistItem(row.type)?.label ?? row.type}</td>
                  <td>{row.count}</td>
                  <td>
                    {totalViolations
                      ? `${Math.round((row.count / totalViolations) * 100)}%`
                      : "0%"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="banner banner-info">ไม่มีข้อผิดพลาดในช่วงนี้</p>
      )}

      <h2 className="section-title">รายละเอียดรายห้อง</h2>
      {roomRows.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ห้อง</th>
                <th>ตรวจ</th>
                <th>ข้อผิดพลาด</th>
                <th>ตรวจไม่ได้</th>
                <th>คะแนน</th>
              </tr>
            </thead>
            <tbody>
              {roomRows.map((row) => (
                <tr key={row.code}>
                  <td>
                    <Link href={`/room/${row.code}`}>{row.code}</Link>
                  </td>
                  <td>{row.inspections}</td>
                  <td>{row.violations}</td>
                  <td>{row.unavailable}</td>
                  <td>{row.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="banner banner-info">ยังไม่มีข้อมูลการตรวจในช่วงนี้</p>
      )}
      <p className="muted small" style={{ marginTop: 8 }}>
        ตารางแสดงเฉพาะห้องที่มีการตรวจหรือมีคะแนนในช่วงนี้ · ไฟล์ Excel มีครบทั้ง 144 ห้อง
      </p>
      <p className="muted small">
        หมายเหตุ: คะแนนเป็นยอดสุทธิหลังหัก/คืนคะแนนจากคำร้องที่อนุมัติแล้ว
      </p>
    </>
  );
}
