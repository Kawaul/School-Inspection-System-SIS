import Link from "next/link";
import { signOut } from "@/app/actions";
import { AdminNav } from "@/components/admin/admin-nav";
import { SetupNotice } from "@/components/ui/setup-notice";
import { requireAdminProfile } from "@/lib/auth/admin";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireAdminProfile();
  if (!profile) return <SetupNotice />;

  return (
    <main className="shell">
      <div className="topbar">
        <Link href="/inspect" className="back" aria-label="กลับหน้าครูเวร">
          ‹
        </Link>
        <div className="topbar-title">ผู้ดูแลระบบ</div>
      </div>

      <div className="card">
        <div className="filter-row" style={{ justifyContent: "space-between" }}>
          <div>
            <strong>{profile.displayName}</strong>
            <p className="muted small">@{profile.username} · ผู้ดูแลระบบ</p>
          </div>
          <form action={signOut}>
            <button className="btn btn-ghost" type="submit" style={{ width: "auto", minHeight: 44 }}>
              ออกจากระบบ
            </button>
          </form>
        </div>
      </div>

      <AdminNav />

      {children}

      <p className="site-footer">
        <Link href="/inspect">กลับหน้าครูเวร</Link> · <Link href="/ranking">หน้าอันดับสาธารณะ</Link>
      </p>
    </main>
  );
}
