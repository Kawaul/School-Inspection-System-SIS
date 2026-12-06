export function SetupNotice() {
  return (
    <main className="shell">
      <div className="topbar">
        <div className="topbar-title">ยังไม่ได้ตั้งค่าฐานข้อมูล</div>
      </div>
      <div className="card stack">
        <p>แอปนี้ต้องเชื่อมต่อ Supabase ก่อนจึงจะแสดงข้อมูลจริงได้</p>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li>สร้างโปรเจกต์ที่ supabase.com</li>
          <li>
            คัดลอก <code>.env.example</code> เป็น <code>.env.local</code>
          </li>
          <li>ใส่ URL, anon key และ service role key</li>
          <li>รัน migration และ seed ตาม README</li>
        </ol>
        <p className="muted small">
          ไฟล์ <code>.env.local</code> ถูก ignore ไม่ถูก commit ขึ้น Git
        </p>
      </div>
    </main>
  );
}
