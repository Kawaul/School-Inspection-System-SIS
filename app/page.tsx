import Link from "next/link";

export default function HomePage() {
  return (
    <main className="shell">
      <div className="login-hero">
        <div className="logo" aria-hidden="true">
          SRIS
        </div>
        <h1>ระบบตรวจห้องเรียน</h1>
        <p className="muted">เลือกสิ่งที่ต้องการทำ</p>
      </div>

      <div className="role-list">
        <Link href="/login" className="role-card role-primary">
          <span className="role-title">เข้าสู่ระบบ</span>
          <span className="role-desc">สำหรับครูเวร · บันทึกผลการตรวจห้อง</span>
        </Link>
        <Link href="/ranking" className="role-card">
          <span className="role-title">ดูอันดับและสถิติ</span>
          <span className="role-desc">สำหรับนักเรียน · ดูได้โดยไม่ต้องเข้าสู่ระบบ</span>
        </Link>
      </div>

      <p className="muted center small">นักเรียนไม่ต้องเข้าสู่ระบบ</p>
    </main>
  );
}
