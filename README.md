# SIS — School Room Inspection System

ระบบตรวจห้องเรียนหลังเลิกเรียน แทนการรายงานผ่านกลุ่ม LINE ด้วยเว็บแอปที่เก็บผลการตรวจ รูปหลักฐาน และอันดับห้องเรียนไว้ในที่เดียว

- ครูเวรเข้าสู่ระบบเพื่อบันทึกผลการตรวจพร้อมรูปหลักฐาน
- นักเรียนดูอันดับ สถิติ ข้อผิดพลาดรายห้อง และรูปหลักฐานได้โดยไม่ต้องเข้าสู่ระบบ
- ผู้ดูแลระบบจัดการบัญชี อนุมัติคำร้องขอคืนคะแนน และออกรายงาน

## สถานะโปรเจกต์

| ขั้น | สถานะ |
|---|---|
| Phase 0 — Requirements | เสร็จ (ติดตามข้อค้างใน `missdata.md`) |
| Phase 1 — UX / Prototype | เสร็จ (prototype คลิกได้ 28 เทสต์ผ่าน) |
| Phase 2 — Foundation | เสร็จ (โครงแอป + ฐานข้อมูล + login + หน้าอันดับ) |
| Phase 3 — Core inspection | เสร็จ (แผนผังห้อง, กล้องในระบบ, บันทึก/แก้ไขผลตรวจ, คิวอัปโหลดเมื่อเน็ตหลุด) |
| Phase 4 — Ranking / public | เสร็จ (หน้าอันดับอันดับร่วม, รายละเอียดห้อง, รูปหลักฐาน, ยื่นคำร้องขอคืนคะแนน) |
| Phase 5 — Admin / reports | เสร็จ (ภาพรวม, อนุมัติคำร้อง+คืนคะแนน, บัญชีครู, รายงาน CSV/พิมพ์ PDF) |
| Phase 6 — LINE notification | เสร็จ (สวิตช์เปิด/ปิด + โหมดทดสอบ, แจ้งเตือนครูเวร, สรุป, วันหยุดอัตโนมัติ, ปฏิทิน/ครูเวร) |
| Phase 7 — Pilot / launch | ยังไม่เริ่ม |

## โครงสร้างโปรเจกต์

```
app/                   หน้าจอ Next.js (App Router)
components/            UI ที่ใช้ซ้ำ
lib/domain/            กติกาธุรกิจ: รหัสห้อง, คะแนน, อันดับ, ช่วงเวลา
lib/data/              query ข้อมูลจาก Supabase
lib/supabase/          client สำหรับ browser / server / service role
supabase/migrations/   SQL schema
supabase/seed.sql      ข้อมูล 3 ตึก 144 ห้อง
tests/unit/            เทสต์ Vitest
proxy.ts               ต่ออายุ session (Next.js 16)
prototype/             prototype คลิกได้ (HTML/CSS/JS ไม่มี dependency)
docs/ux/               user flow และ wireframe
docs/architecture/     แผนสถาปัตยกรรมและ data model
```

## สิ่งที่ต้องมี

- Node.js 20.9 ขึ้นไป (ทดสอบด้วย Node 24)
- บัญชี Supabase (free tier พอสำหรับเริ่ม)
- Git

## วิธีรัน

### 1. ติดตั้ง dependency

```bash
npm install
```

### 2. สร้างโปรเจกต์ Supabase

1. เข้า https://supabase.com/dashboard แล้วสร้างโปรเจกต์ใหม่
2. เลือก region ที่ใกล้ไทยที่สุด (Singapore)
3. ไปที่ **Project Settings → API** แล้วจดค่า
   - Project URL
   - `anon` public key
   - `service_role` secret key (ห้ามใส่ฝั่ง client)

### 3. สร้างตาราง

เปิด **SQL Editor** ใน Supabase แล้วรันตามลำดับ

1. เนื้อหาไฟล์ `supabase/migrations/20261205090000_init.sql`
2. เนื้อหาไฟล์ `supabase/seed.sql`
3. เนื้อหาไฟล์ `supabase/migrations/20261207120000_line_notifications.sql` (Phase 6 — ต้องรันก่อนใช้หน้าแจ้งเตือน)

หรือใช้ Supabase CLI ถ้าติดตั้งไว้แล้ว

```bash
supabase link --project-ref <project-ref>
supabase db push
```

ตรวจว่ามี 144 ห้อง

```sql
select building_id, count(*) from public.rooms group by building_id order by building_id;
-- 2 -> 54, 3 -> 54, 4 -> 36
```

### 4. ตั้งค่า environment

```bash
copy .env.example .env.local        # Windows
cp .env.example .env.local          # macOS / Linux
```

เติมค่าใน `.env.local`

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

> `.env.local` ถูก ignore ไม่ถูก commit ขึ้น Git

### 5. สร้างบัญชีผู้ใช้คนแรก

1. ไปที่ **Authentication → Users → Add user**
2. ใส่อีเมลและรหัสผ่าน และเลือก **Auto Confirm User**
3. ระบบจะสร้างแถวใน `public.profiles` ให้อัตโนมัติ โดย username มาจากส่วนหน้าของอีเมล
4. ตั้งชื่อที่แสดงและสิทธิ์ผ่าน SQL Editor

```sql
update public.profiles
set display_name = 'ครูสมชาย', role = 'admin', username = 'somchai'
where username = 'somchai';  -- ตรวจ username จริงก่อน
```

ดูรายชื่อผู้ใช้

```sql
select id, username, display_name, role, is_active from public.profiles;
```

> ครูเวรใช้ `role = 'teacher'` (ค่าเริ่มต้น) และเข้าสู่ระบบด้วย **username** ไม่ใช่อีเมล

### 6. รันเว็บ

```bash
npm run dev
```

เปิด http://localhost:3000

- ปุ่ม "เข้าสู่ระบบ" → ใช้ username + รหัสผ่านที่สร้างไว้
- ปุ่ม "ดูอันดับและสถิติ" → เปิดได้ทันที ไม่ต้อง login

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
|---|---|
| `npm run dev` | รันเว็บโหมดพัฒนา (hot reload) |
| `npm run build` | build สำหรับ production |
| `npm start` | รันผลลัพธ์จาก build |
| `npm run lint` | ตรวจ ESLint |
| `npm run typecheck` | ตรวจ TypeScript |
| `npm run check:env` | ตรวจการเชื่อมต่อ Supabase ใน `.env.local` |
| `npm test` | รัน unit test |
| `node prototype/smoke-test.js` | ทดสอบ prototype |

## หมายเหตุทางเทคนิค

- ทุกวันที่และเวลาอ้างอิง `Asia/Bangkok` ผ่านฟังก์ชัน `bkk_today()` และ `lib/domain/period.ts`
- คะแนนเก็บใน `score_entries` เป็น ledger: อันดับ = ผลรวมคะแนนตามช่วงวันที่
- อันดับใช้ "อันดับร่วม" (1, 1, 1, 4) และมี 2 ระดับ: ทั้งโรงเรียนและภายในตึก
- รูปหลักฐานจะเก็บใน bucket แบบ private และแสดงผ่าน signed URL (Phase 3–4)
- ผลการตรวจ 1 ห้องต่อ 1 วัน · **1 รูปหลักฐาน = 1 ข้อ** · แก้ไขได้เฉพาะวันเดียวกันและถูกบันทึกใน `inspection_audit`
- รูปที่ลบออกจากการแก้ไขจะถูกลบออกจาก Storage ด้วย (ผ่าน service role ฝั่ง server)
- คำร้องที่อนุมัติแล้วจะสร้างรายการ `score_entries` source `appeal_credit` เป็นค่าลบเท่ากับคะแนนที่ถูกหักจริง (คืนได้ครั้งเดียวต่อคำร้อง)
- วันที่ได้คะแนนคืนเต็มจำนวน หน้าประวัติห้องจะแสดง "เรียบร้อย" และซ่อนหลักฐานเดิมไว้ในส่วนพับ "ดูหลักฐานเดิม (คืนคะแนนแล้ว)"
- บัญชีที่ปิดใช้งานจะถูก ban ใน Supabase Auth ด้วย เพื่อห้ามล็อกอินใหม่และตัดการต่ออายุ session (access token เดิมอาจใช้ได้จนหมดอายุ)
- หน้า admin อยู่ที่ `/admin` (ภาพรวม), `/admin/appeals`, `/admin/users`, `/admin/calendar`, `/admin/notifications`, `/admin/reports` — ต้องเป็น `role = 'admin'`
- รายงานดาวน์โหลดเป็น CSV UTF-8 (BOM) เปิดใน Excel ได้ และพิมพ์/บันทึก PDF จากหน้าเว็บได้
- `proxy.ts` ทำหน้าที่ต่ออายุ session แทน `middleware.ts` ของ Next.js รุ่นก่อน

### LINE notification (Phase 6)

- ระบบเริ่มต้นที่ **ปิดใช้งาน + โหมดทดสอบ** ต้องเปิดเองที่ `/admin/notifications`
- ตั้งเวลาและเปิด/ปิดแต่ละรายการได้ในหน้าเว็บ ไม่ต้อง deploy ใหม่
- ตัวรันอยู่ที่ `POST /api/notifications/run` ป้องกันด้วย `CRON_SECRET`
  ตั้งเวลาเรียกด้วย Supabase `pg_cron` + `pg_net` (หรือ Vercel Cron) — ดู `docs/architecture/phase6-line.md`
- กันส่งซ้ำด้วย `notification_log` unique `(sent_date, kind)` + การจองแบบ compare-and-swap
- `dry_run` / `skipped` ไม่นับว่าส่งแล้ว ระบบจะลองใหม่เมื่อพร้อม เพื่อไม่ให้ข้อความหลุดทั้งวัน
- ต้องตั้ง `LINE_CHANNEL_SECRET` เพื่อให้ webhook ค้นหา Group ID / User ID ได้
- ค่าในฐานข้อมูลจะถูกใช้ก่อน ถ้าว่างจึงใช้ env (`LINE_CHANNEL_ACCESS_TOKEN`, `LINE_GROUP_ID`, `LINE_ADMIN_USER_ID`)

## เอกสาร

- ข้อกำหนดที่ยืนยันแล้ว: `AGENTS.md` หัวข้อ 11
- ลำดับหน้าจอและกติกา UX: `docs/ux/user-flow.md`
- Wireframe: `docs/ux/wireframes.md`
- แผน Phase 2: `docs/architecture/phase2-foundation.md`
- แผน Phase 5: `docs/architecture/phase5-admin.md`
- แผน Phase 6 (LINE): `docs/architecture/phase6-line.md`
- สัญญาอนุญาตของไลบรารีที่ใช้: `THIRD-PARTY.md`

## เทคโนโลยี

Next.js 16 + TypeScript + Tailwind CSS · Supabase (Postgres, Auth, Storage) · Vercel · LINE Messaging API

## License

ยังไม่ได้เลือกสัญญาอนุญาตสำหรับโปรเจกต์ (รอเจ้าของโปรเจกต์ตัดสิน)
