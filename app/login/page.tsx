import Link from "next/link";
import { redirect } from "next/navigation";
import { SetupNotice } from "@/components/ui/setup-notice";
import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const supabase = await createClient();
  if (!supabase) return <SetupNotice />;

  const { data } = await supabase.auth.getUser();
  if (data.user) redirect("/inspect");

  return (
    <main className="shell">
      <div className="topbar">
        <Link href="/" className="back" aria-label="ย้อนกลับ">
          ‹
        </Link>
        <div className="topbar-title">เข้าสู่ระบบ</div>
      </div>

      <div className="login-hero">
        <div className="logo" aria-hidden="true">
          SRIS
        </div>
        <h1>ระบบตรวจห้องเรียน</h1>
        <p className="muted">เข้าสู่ระบบสำหรับครูเวร</p>
      </div>

      <LoginForm />

      <p className="muted center small" style={{ marginTop: 16 }}>
        นักเรียนดูอันดับได้โดยไม่ต้องเข้าสู่ระบบ
      </p>
    </main>
  );
}
