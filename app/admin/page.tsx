import Link from "next/link";
import { loadLineSettings } from "@/lib/data/line";
import { fetchTodayRooms } from "@/lib/data/public";
import { thaiDate, todayInBangkok } from "@/lib/domain/period";
import {
  BUILDINGS,
  BUILDING_IDS,
  TOTAL_ROOMS,
  buildingRoomCount,
} from "@/lib/domain/rooms";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export default async function AdminHomePage() {
  const supabase = await createClient();
  const admin = createAdminClient();
  const today = todayInBangkok();

  const rooms = (await fetchTodayRooms(today)) ?? [];
  const inspected = rooms.length;
  const problems = rooms.filter((room) => room.status === "done" && room.violation_count > 0).length;
  const unavailable = rooms.filter((room) => room.status === "unavailable").length;
  const violations = rooms.reduce((total, room) => total + room.violation_count, 0);
  const notInspected = TOTAL_ROOMS - inspected;
  const percent = Math.round((inspected / TOTAL_ROOMS) * 100);

  const [pendingAppeals, activeTeachers, recentAppeals, lineSnapshot] = await Promise.all([
    supabase
      ? supabase
          .from("appeals")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending")
          .then((result) => result.count ?? 0)
      : Promise.resolve(0),
    supabase
      ? supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("is_active", true)
          .then((result) => result.count ?? 0)
      : Promise.resolve(0),
    supabase
      ? supabase
          .from("appeals")
          .select("id, reference, room_code, created_at")
          .eq("status", "pending")
          .order("created_at", { ascending: true })
          .limit(5)
          .then((result) => result.data ?? [])
      : Promise.resolve([]),
    admin ? loadLineSettings(admin) : Promise.resolve(null),
  ]);

  const lineStatus = !lineSnapshot || !lineSnapshot.installed
    ? "ยังไม่ติดตั้ง"
    : !lineSnapshot.settings.enabled
      ? "ปิดใช้งาน"
      : lineSnapshot.settings.dryRun
        ? "โหมดทดสอบ"
        : "เปิดส่งจริง";

  return (
    <>
      <div className="card" style={{ marginTop: 14 }}>
        <p className="muted small">{thaiDate(today)}</p>
        <h1 style={{ fontSize: 24, marginTop: 2 }}>ภาพรวมระบบวันนี้</h1>
        <p className="muted small">
          ตรวจแล้ว {inspected} จาก {TOTAL_ROOMS} ห้อง ({percent}%)
        </p>
        <div className="progress-bar" style={{ marginTop: 10 }}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-value">{inspected}</span>
            <span className="stat-label">ตรวจแล้ว</span>
          </div>
          <div className="stat">
            <span className="stat-value">{problems}</span>
            <span className="stat-label">ห้องมีปัญหา</span>
          </div>
          <div className="stat">
            <span className="stat-value">{violations}</span>
            <span className="stat-label">ข้อผิดพลาด</span>
          </div>
        </div>
        <p className="muted small" style={{ marginTop: 10 }}>
          ตรวจไม่ได้ {unavailable} ห้อง · ยังไม่ตรวจ {notInspected} ห้อง
        </p>
      </div>

      <h2 className="section-title">งานที่รอผู้ดูแลระบบ</h2>
      <div className="stack">
        <Link className="card building-link" href="/admin/appeals">
          <div className="filter-row" style={{ justifyContent: "space-between" }}>
            <strong>คำร้องขอคืนคะแนน</strong>
            <span className={`chip${pendingAppeals > 0 ? " chip-active" : ""}`} style={{ minHeight: 36 }}>
              รออนุมัติ {pendingAppeals}
            </span>
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>
            ตรวจหลักฐานและอนุมัติ/ไม่อนุมัติคำร้องของนักเรียน
          </p>
        </Link>
        <Link className="card building-link" href="/admin/users">
          <div className="filter-row" style={{ justifyContent: "space-between" }}>
            <strong>บัญชีครูเวร</strong>
            <span className="muted small">ใช้งานอยู่ {activeTeachers} บัญชี</span>
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>
            เพิ่มบัญชี ตั้งรหัสผ่านใหม่ และปิดการใช้งาน
          </p>
        </Link>
        <Link className="card building-link" href="/admin/calendar">
          <div className="filter-row" style={{ justifyContent: "space-between" }}>
            <strong>ปฏิทินและครูเวร</strong>
            <span className="muted small">วันหยุด / รายชื่อครูเวร</span>
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>
            กำหนดวันเปิดเรียน วันหยุด และครูเวรประจำวันสำหรับการแจ้งเตือน
          </p>
        </Link>
        <Link className="card building-link" href="/admin/notifications">
          <div className="filter-row" style={{ justifyContent: "space-between" }}>
            <strong>แจ้งเตือน LINE</strong>
            <span
              className={`chip${
                lineStatus === "เปิดส่งจริง" ? " chip-active" : ""
              }`}
              style={{ minHeight: 36 }}
            >
              {lineStatus}
            </span>
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>
            เปิด/ปิดการส่ง ตั้งเวลา และตรวจข้อความก่อนใช้งานจริง
          </p>
        </Link>
        <Link className="card building-link" href="/admin/reports">
          <div className="filter-row" style={{ justifyContent: "space-between" }}>
            <strong>รายงานสรุป</strong>
            <span className="muted small">PDF / Excel</span>
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>
            สรุปผลรายช่วงวันที่ แยกตามห้อง ตึก และประเภทปัญหา
          </p>
        </Link>
      </div>

      <h2 className="section-title">คำร้องล่าสุดที่ยังไม่ตัดสิน</h2>
      {recentAppeals.length ? (
        <div className="stack">
          {recentAppeals.map((appeal) => (
            <Link
              key={appeal.id}
              href={`/admin/appeals#appeal-${appeal.id}`}
              className="card building-link"
            >
              <div className="filter-row" style={{ justifyContent: "space-between" }}>
                <strong>ห้อง {appeal.room_code}</strong>
                <span className="muted small">{appeal.reference}</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <p className="banner banner-info">ไม่มีคำร้องที่รออนุมัติ</p>
      )}

      <h2 className="section-title">ความคืบหน้าตามตึก</h2>
      <div className="stack">
        {BUILDING_IDS.map((id) => {
          const total = buildingRoomCount(id);
          const done = rooms.filter((room) => Number(room.room_code[0]) === id).length;
          return (
            <div className="card" key={id}>
              <div className="filter-row" style={{ justifyContent: "space-between" }}>
                <strong>{BUILDINGS[id].name}</strong>
                <span className="muted small">
                  {done} / {total} ห้อง
                </span>
              </div>
              <div className="progress-bar" style={{ marginTop: 8 }}>
                <span style={{ width: `${Math.round((done / total) * 100)}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
