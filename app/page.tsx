import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  let isTeacher = false;
  const supabase = await createClient();
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    isTeacher = Boolean(data.user);
  }

  return (
    <main className="shell">
      <div className="login-hero">
        <div className="logo" aria-hidden="true">
          SIS
        </div>
        <h1>ระบบตรวจห้องเรียน</h1>
        <p className="muted">เลือกสิ่งที่ต้องการทำ</p>
      </div>

      <div className="role-list">
        <Link href={isTeacher ? "/inspect" : "/login"} className="role-card role-primary">
          <span className="role-title">{isTeacher ? "ไปหน้าครูเวร" : "เข้าสู่ระบบ"}</span>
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
