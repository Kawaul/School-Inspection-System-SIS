import { SetupNotice } from "@/components/ui/setup-notice";
import {
  CreateTeacherForm,
  ResetPasswordForm,
  ToggleActiveButton,
} from "@/components/admin/user-forms";
import { getSessionProfile } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";

type ProfileRow = {
  id: string;
  username: string;
  display_name: string;
  role: "teacher" | "admin";
  is_active: boolean;
  created_at: string;
};

export default async function AdminUsersPage() {
  const supabase = await createClient();
  const session = await getSessionProfile();
  if (!supabase) return <SetupNotice />;
  if (!session.ok) return <SetupNotice />;

  const { data } = await supabase
    .from("profiles")
    .select("id, username, display_name, role, is_active, created_at")
    .order("created_at", { ascending: true });

  const profiles = (data ?? []) as ProfileRow[];

  return (
    <>
      <div className="card" style={{ marginTop: 14 }}>
        <h1 style={{ fontSize: 24 }}>บัญชีครูเวร</h1>
        <p className="muted small">
          ครูเข้าสู่ระบบด้วย username และรหัสผ่าน · บัญชีที่ปิดการใช้งานจะเข้าสู่ระบบไม่ได้
        </p>
      </div>

      <h2 className="section-title">เพิ่มบัญชีใหม่</h2>
      <div className="card">
        <CreateTeacherForm />
      </div>

      <h2 className="section-title">บัญชีทั้งหมด ({profiles.length})</h2>
      <div className="stack">
        {profiles.map((profile) => {
          const isSelf = profile.id === session.profile.id;
          return (
            <article className="card" key={profile.id}>
              <div className="filter-row" style={{ justifyContent: "space-between" }}>
                <div>
                  <strong style={{ fontSize: 19 }}>{profile.display_name}</strong>
                  <p className="muted small">
                    @{profile.username} · {profile.role === "admin" ? "ผู้ดูแลระบบ" : "ครูเวร"}
                    {isSelf ? " · บัญชีของคุณ" : ""}
                  </p>
                </div>
                <span className={`status-badge status-${profile.is_active ? "approved" : "rejected"}`}>
                  {profile.is_active ? "ใช้งานอยู่" : "ปิดใช้งาน"}
                </span>
              </div>

              <div className="filter-row" style={{ marginTop: 10, alignItems: "center" }}>
                <ToggleActiveButton
                  userId={profile.id}
                  active={profile.is_active}
                  disabled={isSelf}
                />
                {isSelf ? <span className="muted small">ปิดการใช้งานบัญชีตัวเองไม่ได้</span> : null}
              </div>

              <details style={{ marginTop: 8 }}>
                <summary style={{ cursor: "pointer", fontWeight: 700, minHeight: 44 }}>
                  ตั้งรหัสผ่านใหม่
                </summary>
                <ResetPasswordForm userId={profile.id} />
              </details>
            </article>
          );
        })}
      </div>
    </>
  );
}
