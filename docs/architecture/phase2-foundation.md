# Phase 2 — Foundation Plan

สถานะ: **ข้อเสนอ รออนุมัติ**
อัปเดต: 2026-12-05

> เอกสารนี้แปลงข้อกำหนดใน `AGENTS.md` เป็นโครงสร้างทางเทคนิค
> ยังไม่มีการเขียนโค้ดแอปจริง จนกว่าเจ้าของโปรเจกต์จะอนุมัติ stack

## 1. ขอบเขตของ Phase 2

Phase 2 ยังไม่ทำหน้าจอครบทุกหน้า แต่ต้องได้ "ฐาน" ที่ทุกอย่างต่อยอดได้:

1. โปรเจกต์ Next.js + TypeScript + Tailwind ที่รันได้
2. เชื่อม Supabase (database, auth, storage)
3. Schema + seed ข้อมูลจริง (3 ตึก 144 ห้อง)
4. ระบบ login/logout และแยกสิทธิ์ teacher / admin
5. Domain logic ที่มีเทสต์: รหัสห้อง, คะแนน, อันดับร่วม, ช่วงเวลา
6. หน้า public อย่างน้อย 1 หน้า (อันดับ) ที่อ่านข้อมูลจากฐานข้อมูลจริง
7. CI พื้นฐาน: type check, lint, unit test, build

ผลลัพธ์ที่ตรวจได้: `npm run dev` แล้วเห็นหน้าอันดับที่ดึงจาก Supabase และ login เข้าระบบได้

## 2. Stack ที่ขออนุมัติ

| ชั้น | เลือก | เหตุผล |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | SSR สำหรับหน้า public, server actions ลด API boilerplate |
| Styling | Tailwind CSS | คุมขนาดตัวอักษร/ปุ่มตาม UX 60 ปีได้เร็ว |
| Database | Supabase Postgres | relational เหมาะกับคะแนน/อันดับ, RLS ช่วยเรื่องสิทธิ์ |
| Auth | Supabase Auth | ไม่ต้องเขียนระบบรหัสผ่านเอง |
| Storage | Supabase Storage | เก็บรูปหลักฐาน + ไฟล์คำร้อง |
| Hosting | Vercel | deploy ง่าย, รองรับ cron |
| LINE | Messaging API + LINE OA | LINE Notify ถูกยกเลิกแล้ว |
| Test | Vitest + Playwright | unit ของ domain logic + e2e flow ครูเวร |

## 3. โครงสร้างโฟลเดอร์

```
app/
  page.tsx                      หน้าแรกเลือกบทบาท
  login/page.tsx
  ranking/page.tsx              อันดับ (public)
  room/[code]/page.tsx          รายละเอียดห้อง (public)
  room/[code]/evidence/page.tsx
  room/[code]/appeal/page.tsx
  inspect/page.tsx              เลือกตึก
  inspect/[building]/page.tsx   แผนผัง
  inspect/[building]/[code]/page.tsx
  admin/...                     จัดการผู้ใช้ / คำร้อง / รายงาน
  api/line/...                  webhook + cron endpoints
components/
  ui/                           Button, Field, Card, StatusBadge
  inspection/                   ProblemCard, CameraCapture, FloorGrid
lib/
  supabase/client.ts            browser client
  supabase/server.ts            server client (cookies)
  supabase/admin.ts             service role (server only)
  domain/rooms.ts               รหัสห้อง, จำนวนห้องต่อชั้น
  domain/checklist.ts           7 รายการตรวจ
  domain/scoring.ts             คะแนน, ledger, อันดับร่วม
  domain/period.ts              สัปดาห์/เดือน/ภาคเรียน, เขตเวลา
supabase/
  migrations/                   SQL migration
  seed.sql                      144 ห้อง + admin คนแรก
tests/
  unit/                         Vitest
  e2e/                          Playwright
```

## 4. Data model (ข้อเสนอ)

### 4.1 ข้อมูลอ้างอิง

```sql
buildings(id smallint PK, name text, floors smallint, rooms_per_floor smallint)
-- seed: (2,'ตึก 2',9,6) (3,'ตึก 3',9,6) (4,'ตึก 4',9,4)

rooms(code text PK, building_id smallint, floor smallint, room_no smallint)
-- seed 144 แถว, code = building || floor || lpad(room_no,2)
```

### 4.2 ผู้ใช้

```sql
profiles(
  id uuid PK references auth.users,
  username text unique not null,
  display_name text not null,
  role text check (role in ('teacher','admin')),
  is_active boolean default true,
  created_at timestamptz
)
```

### 4.3 การตรวจ

```sql
inspections(
  id uuid PK,
  room_code text references rooms,
  inspection_date date,                -- ตามเขตเวลา Asia/Bangkok
  status text check (status in ('done','unavailable')),
  unavailable_reason text,
  inspected_by uuid references profiles,
  created_at timestamptz,
  updated_at timestamptz,
  unique (room_code, inspection_date)  -- 1 ห้อง 1 ครั้งต่อวัน
)

violations(
  id uuid PK,
  inspection_id uuid references inspections on delete cascade,
  type text check (type in ('floor','ac','fan','chair','window','trash','desk')),
  photo_path text not null,            -- 1 ข้อผิดพลาด 1 รูป
  created_at timestamptz
)

inspection_audit(
  id bigserial PK,
  inspection_id uuid,
  action text,                         -- created | edited | violation_removed | status_changed
  actor_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz default now()
)
```

### 4.4 คะแนน (สำคัญ)

ใช้ **score ledger** เป็นแหล่งความจริงเดียว แทนการคำนวณสดจากตาราง inspections:

```sql
score_entries(
  id bigserial PK,
  room_code text references rooms,
  entry_date date,
  points smallint not null,            -- +1 ต่อ 1 ข้อผิดพลาด
  source text check (source in ('inspection','unavailable','uninspected','appeal_credit')),
  inspection_id uuid,
  appeal_id uuid,
  created_at timestamptz default now(),
  unique (inspection_id, source),
  unique (room_code, entry_date, source)
)
```

เหตุผล:

- อันดับ = `sum(points)` ตามช่วงวันที่ → query เร็วและตรวจสอบย้อนหลังได้
- "ตรวจไม่ได้" = 1 คะแนน, "ไม่มีการตรวจถึง 23:59" = 1 คะแนน จาก job รายวัน
- อนุมัติคำร้อง = เพิ่มแถว `appeal_credit` ค่าลบ → ไม่ต้องแก้ข้อมูลเดิม (audit ครบ)
- ถ้ามีการแก้ไขผลตรวจหลังบ้าน ให้ลบ/เพิ่มแถวพร้อมบันทึกใน `inspection_audit`

### 4.5 คำร้องขอคืนคะแนน

```sql
appeals(
  id uuid PK,
  reference text unique,               -- AP-000123
  room_code text references rooms,
  inspection_id uuid references inspections,
  reason text not null,
  status text check (status in ('pending','approved','rejected')) default 'pending',
  decided_by uuid references profiles,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz default now()
)

appeal_files(id uuid PK, appeal_id uuid, path text, mime text, size_bytes int)
```

- ยื่นได้ไม่ต้อง login → ต้องมี rate limit ต่อ IP และ honeypot กันสแปม
- ตรวจเงื่อนไข 7 วันจาก `inspection_date` ฝั่ง server เท่านั้น

### 4.6 ปฏิทินและ notification

```sql
school_calendar(date date PK, kind text check (kind in ('holiday','exam','event')), note text, is_auto boolean default false)

notification_log(
  id bigserial PK,
  sent_date date,
  kind text,                           -- admin_1630 | admin_1650 | summary_1700 | summary_1730 | followup_complete | eod_admin
  payload jsonb,
  sent_at timestamptz default now(),
  unique (sent_date, kind)             -- กันส่งซ้ำ
)
```

## 5. กติกาคะแนนและอันดับ (สรุปเป็นโค้ดได้)

- `violations` ของห้องในวันนั้น = จำนวนข้อผิดพลาด
- ห้อง `done` + 0 violation → 0 คะแนน
- ห้อง `unavailable` → 1 คะแนน
- ห้องไม่ถูกตรวจเมื่อจบวัน (23:59) → 1 คะแนน (job)
- อันดับ = น้อยที่สุดก่อน, เสมอ = อันดับร่วม (1,1,1,4)
- ช่วงเวลา: สัปดาห์ = จันทร์–ศุกร์, เดือน = เดือนปฏิทิน, ภาคเรียน = ตาม `school_calendar`
- อันดับ 2 ระดับ: ทั้งโรงเรียน และภายในตึก
- tiebreaker สำหรับรางวัลเท่านั้น: น้อยวันผิด → น้อยครั้งตรวจไม่ได้ → ช่วงเวลาที่ยาวกว่า → รหัสห้อง

## 6. Auth: username + password บน Supabase

Supabase Auth ใช้ email เป็นหลัก แต่ผู้ใช้กรอก username

แนวทางที่เสนอ: เก็บ `username` ใน `profiles` และแปลงเป็น email ภายใน (`{username}@sris.local`) ที่ server ก่อนเรียก `signInWithPassword`

- ผู้ใช้เห็นและกรอกเฉพาะ username
- ไม่ต้องเขียนระบบ hash รหัสผ่านเอง
- ต้องมี rate limit ที่หน้า login และข้อความ error แบบไม่บอกว่าผิดที่ username หรือ password
- admin สร้างบัญชีผ่าน service role และตั้งรหัสผ่านชั่วคราว + บังคับเปลี่ยนครั้งแรก

## 7. รูปภาพ

- ถ่ายผ่าน `getUserMedia` ในเบราว์เซอร์เท่านั้น (ต้อง HTTPS) ไม่มี input file ในหน้าตรวจ
- ย่อขนาดฝั่ง client ก่อนอัปโหลด (ด้านยาวสุด ≤ 1600px, JPEG quality ~0.8, ตั้งเป้า ≤ 300KB)
- ลบ EXIF อัตโนมัติจากการวาดลง canvas
- เก็บใน bucket **private** เส้นทาง `inspections/{date}/{room}/{violationId}.jpg`
- หน้า public ใช้ signed URL อายุสั้น (เช่น 10 นาที) ที่สร้างฝั่ง server
- ไฟล์คำร้องเก็บ bucket private แยก และดูได้เฉพาะ admin
- ไม่เก็บรูปใน localStorage/IndexedDB ระยะยาว — คิวออฟไลน์เก็บเฉพาะ blob ที่ยังอัปโหลดไม่สำเร็จ และลบทันทีที่สำเร็จ

## 8. LINE และ cron

ข้อจำกัด: Vercel Hobby ตั้ง cron ได้จำกัด (โดยทั่วไป 2 job และวันละครั้ง) แต่ระบบต้องยิงเวลา 16:30 / 16:50 / 17:00 / 17:30 / 23:59

ทางเลือก:

| ทางเลือก | ข้อดี | ข้อเสีย |
|---|---|---|
| Vercel Pro + cron ทุก 5 นาที | ดูแลง่าย | มีค่าใช้จ่ายรายเดือน |
| Supabase `pg_cron` + Edge Function | อยู่ใน DB, เวลาแม่น, ฟรี | ต้องดูแล SQL job |
| GitHub Actions schedule | ฟรี | เวลาเหลื่อมได้ 5–15 นาที |

**ข้อเสนอ:** Supabase `pg_cron` เรียก Edge Function ทุก 5 นาที แล้วให้ function ตัดสินใจเองว่าถึงเวลาส่งอะไร โดยเช็ค `notification_log` กันส่งซ้ำ

## 9. Security / RLS

- เปิด RLS ทุกตาราง
- `anon` อ่านได้เฉพาะ view ที่ปลอดภัย: อันดับ, สถิติห้อง, ผลตรวจ, รายการข้อผิดพลาด (ไม่รวมข้อมูลครู)
- เขียน `inspections`/`violations` ได้เฉพาะ teacher ที่ login และเฉพาะวันที่ปัจจุบัน
- `appeals` insert ผ่าน server route (service role) ไม่เปิด anon insert ตรง ๆ
- `profiles` อ่านได้เฉพาะตัวเอง; admin อ่านทั้งหมด
- service role key อยู่ฝั่ง server เท่านั้น ห้ามขึ้น client bundle
- ตรวจสอบ input ทุกจุดด้วย zod ที่ boundary

## 10. Environment variables

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY        # server only
LINE_CHANNEL_ACCESS_TOKEN        # server only
LINE_CHANNEL_SECRET              # server only
LINE_GROUP_ID                    # กลุ่มครูเวร
CRON_SECRET                      # ป้องกัน endpoint ถูกเรียกนอกระบบ
NEXT_PUBLIC_SITE_URL
```

`.env.example` จะ commit, `.env.local` ถูก ignore

## 11. Milestones

| # | งาน | ผลลัพธ์ตรวจได้ |
|---|---|---|
| 2.1 | Scaffold + Tailwind + โครงหน้า | `npm run dev` เห็นหน้าแรกเลือกบทบาท |
| 2.2 | Supabase project + migration + seed 144 ห้อง | query ได้ 144 แถว |
| 2.3 | Login/logout + role guard | teacher เข้า /admin ไม่ได้ |
| 2.4 | Domain logic + unit test | อันดับร่วม, ช่วงเวลา, รหัสห้องผ่านเทสต์ |
| 2.5 | หน้าอันดับอ่าน DB จริง | เห็นอันดับจากข้อมูล seed |
| 2.6 | CI + `.env.example` + deploy preview | push แล้ว CI เขียว |

## 12. สิ่งที่ต้องตัดสินก่อนเริ่ม

1. อนุมัติ stack (Next.js + Supabase + Vercel + Tailwind)
2. แผน Vercel: Hobby + Supabase pg_cron หรือ Pro
3. ชื่อโดเมน/URL ที่จะใช้ (มีผลกับ LINE link และ HTTPS ของกล้อง)
4. ใครเป็นผู้ถือบัญชี Supabase/Vercel/LINE OA
5. นโยบายเก็บรูป: เก็บตลอดภาคเรียน หรือลบหลัง X วัน
6. ต้องมีหน้า "เกี่ยวกับการจัดอันดับ" สำหรับนักเรียนหรือไม่
