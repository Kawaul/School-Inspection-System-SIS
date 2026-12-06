import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell">
      <div className="login-hero">
        <h1>ไม่พบหน้าที่ต้องการ</h1>
        <p className="muted">ลิงก์อาจไม่ถูกต้อง หรือข้อมูลถูกลบไปแล้ว</p>
      </div>
      <div className="stack">
        <Link className="btn btn-primary" href="/ranking">
          ดูอันดับและสถิติ
        </Link>
        <Link className="btn btn-outline" href="/">
          กลับหน้าแรก
        </Link>
      </div>
    </main>
  );
}
