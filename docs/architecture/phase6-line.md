# Phase 6 — LINE notifications

> สถานะ: implement แล้ว (2026-12-07) — ยังไม่เปิดส่งจริง เพราะยังไม่มี LINE OA
> ระบบเริ่มต้นที่ **ปิดใช้งาน + โหมดทดสอบ** และจะไม่ส่งข้อความใด ๆ จนกว่าจะเปิดเอง

## 1. ขอบเขต

- แจ้งเตือนครูเวรประจำวัน (ส่งเข้ากลุ่ม LINE ของครูเวร)
- สรุปห้องที่มีปัญหา (ส่งเข้ากลุ่มครูเวร)
- วันหยุดอัตโนมัติ + แจ้งผู้ดูแลระบบทางข้อความส่วนตัว
- ปิดวัน: บันทึกคะแนนห้องที่ไม่ถูกตรวจ และแจ้งผู้ดูแลระบบ
- หน้าผู้ดูแลระบบสำหรับตั้งค่า เปิด/ปิด ตรวจข้อความล่วงหน้า และดูประวัติ
- ปฏิทินวันเปิดเรียน/วันหยุด + ตารางครูเวร

ไม่อยู่ในขอบเขต: ข้อความแบบมีรูป (LINE แนบรูปไม่ได้ตามข้อกำหนด), การตอบกลับอัตโนมัติ, rich menu

## 2. หลักความปลอดภัย (สำคัญที่สุด)

การแจ้งเตือนพลาดไม่ได้ จึงออกแบบให้ "พลาดแล้วส่งซ้ำได้" มากกว่า "ส่งซ้ำจนรบกวน"

| สวิตช์ | ผล |
|---|---|
| ปิดสวิตช์หลัก (`enabled = false`) | ไม่ส่ง ไม่บันทึก log และไม่แตะปฏิทิน/คะแนน |
| เปิด + โหมดทดสอบ (`dryRun = true`) | บันทึกว่า `dry_run` แต่ไม่ส่งจริง ไม่แก้ปฏิทิน/คะแนน และ **ไม่กินสิทธิ์ของวัน** |
| เปิด + ส่งจริง แต่ตั้งค่าไม่ครบ | บันทึกว่า `skipped` ไม่ส่ง และลองใหม่รอบถัดไป |
| เปิด + ส่งจริง + ตั้งค่าครบ | ส่งจริง 1 ครั้งต่อ kind ต่อวัน |

- การบันทึกสถานะใช้ `notification_log` ที่มี `unique (sent_date, kind)` เป็นตัวกันส่งซ้ำ
- ก่อนส่งจะ "จอง" แถวด้วยสถานะ `sending` แบบ compare-and-swap
  ถ้าอีก process จองไปแล้วจะไม่ส่งซ้ำ
- ถ้า process ตายกลางทาง แถวจะค้างที่ `sending` และรอบถัดไปจะลองใหม่เมื่อค้างเกิน 10 นาที
- `dry_run` และ `skipped` **ไม่นับว่าส่งแล้ว** เพื่อไม่ให้ข้อความหลุดทั้งวันเมื่อเปิดส่งจริงภายหลัง
- ถ้าตั้งค่าไม่ครบ หน้าผู้ดูแลระบบจะไม่ยอมบันทึกสถานะ "เปิดส่งจริง"

## 3. ไฟล์ที่เกี่ยวข้อง

```
lib/domain/line-settings.ts     ค่าเริ่มต้น + normalize + ตรวจเวลา + mask token
lib/domain/notifications.ts     กติกาเวลา ข้อความไทย และแผนการส่ง (pure functions)
lib/line/client.ts              เรียก LINE push/info + timeout + แปลง error
lib/line/credentials.ts         เลือกค่า DB ก่อน แล้ว fallback env
lib/data/line.ts                อ่าน/เขียน app_settings, duty, calendar, log
lib/notifications/run.ts        ตัวรัน: อ่านข้อมูล → วางแผน → จอง → ส่ง → บันทึก
app/api/notifications/run/route.ts   endpoint สำหรับ cron (ต้องมี CRON_SECRET)
app/api/line/webhook/route.ts        รับ Group ID / User ID (ตรวจ signature)
app/admin/notifications/        หน้าตั้งค่า + พรีวิว + ประวัติ
app/admin/calendar/             ปฏิทิน + ครูเวร
supabase/migrations/20261207120000_line_notifications.sql
```

## 4. ติดตั้งฐานข้อมูล (ต้องทำก่อนใช้งาน)

คัดลอกไฟล์ `supabase/migrations/20261207120000_line_notifications.sql`
ไปรันใน **Supabase → SQL Editor** (รันซ้ำได้ ไม่พัง)

สิ่งที่เพิ่ม:

1. `app_settings` — เก็บ JSON ของการตั้งค่า LINE (key = `line`) และรายชื่อ Group/User ที่ webhook พบ (key = `line_contacts`)
   - เปิด RLS และ **ไม่สร้าง policy** → เข้าถึงได้เฉพาะ service role (โค้ดฝั่ง server)
2. `duty_assignments` — ครูเวรของแต่ละวัน (`duty_date`, `profile_id`)
   - admin อ่าน/เขียนได้ผ่าน RLS
3. ขยาย `school_calendar.kind` ให้รับค่า `school` (บังคับให้วันเสาร์–อาทิตย์เป็นวันเปิดเรียน)

> ถ้ายังไม่รัน SQL หน้า `/admin/notifications` จะขึ้นคำเตือนและบันทึกค่าไม่ได้
> ระบบจะไม่ส่งอะไรเลย (fail closed)

## 5. การตั้งค่า

| ฟิลด์ | ค่าเริ่มต้น | ความหมาย |
|---|---|---|
| `enabled` | `false` | สวิตช์หลัก |
| `dryRun` | `true` | โหมดทดสอบ (ไม่ส่งจริง) |
| `channelAccessToken` | ว่าง | ถ้าว่างใช้ `LINE_CHANNEL_ACCESS_TOKEN` |
| `groupTargetId` | ว่าง | กลุ่มครูเวร (C… หรือ R…) ถ้าว่างใช้ `LINE_GROUP_ID` |
| `adminUserId` | ว่าง | ผู้ดูแลระบบ (U…) ถ้าว่างใช้ `LINE_ADMIN_USER_ID` |
| `features.dutyReminder` | เปิด | แจ้งเตือนครูเวร |
| `features.summary` | เปิด | สรุปห้องที่มีปัญหา |
| `features.autoHoliday` | เปิด | วันหยุดอัตโนมัติ |
| `features.endOfDay` | เปิด | ปิดวัน |
| `times.dutyReminder` | `07:30` | ยังไม่ยืนยันกับโรงเรียน |
| `times.summary` | `17:00` | สรุปครั้งแรก |
| `times.summaryGrace` | `17:30` | เวลาสุดท้ายของสรุป |
| `times.autoHolidayWarn` | `16:30` | เตือน admin |
| `times.autoHolidayDecide` | `16:50` | ตัดสินเป็นวันหยุด |
| `times.endOfDay` | `23:55` | ปิดยอด (ไม่ใช่ 23:59 เพื่อให้รอบ 5 นาทีทำงานทัน) |

การบันทึกจะปฏิเสธเมื่อ: เวลารูปแบบผิด, `summaryGrace < summary`,
`autoHolidayDecide < autoHolidayWarn`, `endOfDay < summaryGrace`,
Group ID ไม่ขึ้นต้นด้วย C/R, User ID ไม่ขึ้นต้นด้วย U

## 6. กติกาเวลาและเนื้อข้อความ

ใช้เวลา `Asia/Bangkok` ทั้งหมด ตัวรันตรวจทุก 5 นาที

### 6.1 วันเปิดเรียน

1. ถ้ามีแถวใน `school_calendar` → ใช้ค่านั้น (`holiday` = หยุด, อื่น ๆ = เปิดเรียน)
2. ถ้าไม่มีแถว → จันทร์–ศุกร์เป็นวันเปิดเรียน, เสาร์–อาทิตย์เป็นวันหยุด

### 6.2 แจ้งเตือนครูเวร

- ส่งเมื่อถึงเวลาและมีรายชื่อครูเวรของวันนั้น (อย่างน้อย 1 คน)
- ส่งเข้ากลุ่มครูเวรครั้งเดียวต่อวัน
- ถ้าไม่ได้เลือกครูเวร ระบบจะไม่ส่ง (ไม่ส่งข้อความเปล่า)

### 6.3 สรุปห้องที่มีปัญหา

| สถานการณ์ | การทำงาน |
|---|---|
| ตรวจครบก่อน/หลัง 17:00 | ส่งสรุปทันทีเมื่อครบ (ครั้งเดียว) |
| ยังไม่ครบตอน 17:00–17:29 | เงียบ |
| ยังไม่ครบตอน 17:30 | ส่งสรุปฉบับ "ยังตรวจไม่ครบ" |
| ส่งฉบับไม่ครบแล้ว ต่อมาตรวจครบ | ส่ง "ตรวจครบแล้ว" (kind `summary_late`) ครั้งเดียว |
| ตรวจครบหลังเที่ยงคืนแต่ก่อน 01:00 | ส่ง "ตรวจครบแล้ว" ของเมื่อวานให้ถ้าเคยส่งฉบับไม่ครบ |

ข้อความสรุปมี: วันที่, ตรวจแล้ว x/144, จำนวนห้องที่มีปัญหา, จำนวนข้อผิดพลาด,
จำนวนห้องที่ตรวจไม่ได้, จำนวนที่ยังไม่ตรวจ, รายชื่อห้องที่มีปัญหาแยกตามตึก และลิงก์

> "ข้อผิดพลาด" นับห้องที่ตรวจไม่ได้เป็น 1 ข้อ ด้วย เพื่อให้ตรงกับกติกาคะแนน

### 6.4 วันหยุดอัตโนมัติ

- เงื่อนไข: ยังไม่มีการตรวจเลย และวันนั้นยังไม่มีแถวในปฏิทิน
- 16:30–16:49 → แจ้ง admin ทางข้อความส่วนตัวครั้งเดียว
- ตั้งแต่ 16:50 → บันทึก `school_calendar` เป็น `holiday` + `is_auto = true` และแจ้ง admin
- ถ้ามีการตรวจภายหลัง → ลบแถวที่ `is_auto = true` แล้วกลับมาทำงานปกติรอบถัดไป
- วันหยุดที่ admin ตั้งเองจะไม่ถูกยกเลิกอัตโนมัติ

### 6.5 ปิดวัน

- ตั้งแต่ 23:55 ถ้ายังตรวจไม่ครบ → เรียก `finalize_day(today)` (idempotent) และแจ้ง admin ครั้งเดียว
- `finalize_day` บันทึกคะแนน `uninspected` ให้ห้องที่ยังไม่ตรวจ
- ถ้ามีการตรวจภายหลัง trigger `recalc_inspection_score` จะลบคะแนน `uninspected` ให้เอง
- หลังเที่ยงคืน ทุกรอบจะตรวจเมื่อวานด้วย ถ้ายังปิดยอดไม่ครบจะเรียก `finalize_day` ให้
  (แจ้ง admin เฉพาะรอบก่อน 01:00 เพื่อไม่ให้มีข้อความย้อนหลังมากวนตอนสาย)

## 7. การตั้งเวลาเรียก endpoint

endpoint: `POST /api/notifications/run` (รับ `GET` ด้วย)
ต้องมี header `Authorization: Bearer <CRON_SECRET>` ทุกครั้ง
ถ้าไม่ได้ตั้ง `CRON_SECRET` endpoint จะตอบ 503 (ปิดไว้ก่อน)

### 7.1 Supabase pg_cron + pg_net (แนะนำ)

เปิด extension `pg_cron` และ `pg_net` ใน **Database → Extensions** แล้วรันใน SQL Editor

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'sis_project_url');
select vault.create_secret('<CRON_SECRET>', 'sis_cron_secret');

select cron.schedule(
  'sis-line-notifications',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'sis_project_url')
           || '/api/notifications/run',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' ||
        (select decrypted_secret from vault.decrypted_secrets where name = 'sis_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);
```

ตรวจว่า schedule ทำงาน

```sql
select jobid, jobname, schedule, active from cron.job;
select * from cron.job_run_details order by start_time desc limit 10;
```

> ใช้ `pg_net` เพราะ `pg_cron` เรียก HTTP เองไม่ได้
> และไม่ใช้ Supabase Edge Function เนื่องจากยัง deploy ไม่ได้ด้วยเครื่องมือปัจจุบัน

### 7.2 ทางเลือก: Vercel Cron

ถ้าใช้แพลนที่ตั้ง cron ทุก 5 นาทีได้ (Pro) ให้เพิ่ม `vercel.json`

```json
{ "crons": [{ "path": "/api/notifications/run", "schedule": "*/5 * * * *" }] }
```

Vercel จะส่ง `Authorization: Bearer $CRON_SECRET` ให้เองเมื่อตั้ง env `CRON_SECRET` ไว้
(Vercel Hobby ตั้ง cron ถี่กว่ารายวันไม่ได้)

### 7.3 ทางเลือก: กดเอง

หน้า `/admin/notifications` → ปุ่ม "ตรวจเดี๋ยวนี้"
ใช้เมื่อสงสัยว่ารอบอัตโนมัติพลาด และปลอดภัยเพราะไม่ส่งซ้ำรายการที่ส่งจริงแล้ว

## 8. การเอา Group ID / User ID

LINE ไม่มีหน้าจอให้คัดลอก Group ID ระบบจึงรับจาก webhook

1. ตั้ง Webhook URL = `https://<โดเมนจริง>/api/line/webhook` ใน LINE Developers Console
2. เปิด Use webhook
3. ตั้ง `LINE_CHANNEL_SECRET` ใน `.env.local` / Vercel
4. เชิญ OA เข้ากลุ่มครูเวร แล้วพิมพ์ข้อความใดก็ได้
5. เปิด `/admin/notifications` → คัดลอก Group ID ที่พบไปวางในช่องตั้งค่า
6. ผู้ดูแลระบบ: เพิ่ม OA เป็นเพื่อนแล้วส่งข้อความหา OA → จะได้ User ID ของตัวเอง

webhook ตรวจ `x-line-signature` ด้วย HMAC-SHA256 ทุกครั้ง ไม่เก็บเนื้อหาข้อความ
เก็บเฉพาะ id + เวลา (สูงสุด 10 รายการต่อชนิด)

## 9. เช็กลิสต์ก่อนเปิดส่งจริง

- [ ] รัน migration แล้ว
- [ ] สร้าง LINE OA + เปิด Messaging API + ออก Channel access token
- [ ] เชิญ OA เข้ากลุ่มครูเวร และยืนยันว่าไม่ได้ตั้งเป็น "ตอบกลับอัตโนมัติ" จนรบกวน
- [ ] ตั้ง Webhook URL + `LINE_CHANNEL_SECRET`
- [ ] กรอก token / Group ID / User ID ในหน้า admin
- [ ] กด "ทดสอบการเชื่อมต่อ" ต้องได้ชื่อ OA
- [ ] เปิดสวิตช์หลัก แต่ **คงโหมดทดสอบไว้ 1–2 วัน** แล้วตรวจข้อความในหน้า preview
- [ ] ปิดโหมดทดสอบ แล้วกด "ส่งข้อความทดสอบ" เข้ากลุ่มจริง
- [ ] ตั้ง pg_cron หรือ Vercel Cron และตรวจ `cron.job_run_details`
- [ ] ตรวจ `notification_log` ว่ามีสถานะ `sent` ตามเวลา
- [ ] เตรียมแผนสำรอง: ถ้า cron ล่ม ให้กด "ตรวจเดี๋ยวนี้" ด้วยมือ

## 10. การทดสอบ

- unit test: `tests/unit/domain.test.ts` (59 เทสต์) ครอบคลุม
  - ค่าเริ่มต้นปลอดภัย, normalize ค่าที่เสียหาย, ตรวจเวลา, mask token
  - กติกาวันเปิดเรียน/วันหยุด
  - เวลาและเนื้อหาข้อความทุก kind
  - กรณีตรวจครบ/ไม่ครบ/สาย, วันหยุดอัตโนมัติ, ปิดวัน, ตามเก็บของเมื่อวาน
- endpoint: ไม่มี secret → 503, secret ผิด → 401, secret ถูกแต่ยังไม่ติดตั้งตาราง → 500 `not-installed` และไม่ส่งอะไร
- E2E โหมดทดสอบ: ต้องรัน migration ก่อน (ตรวจว่า log เป็น `dry_run` และไม่มีข้อความออกจาก LINE)

## 11. ข้อจำกัดที่ยังต้องรู้

- ถ้า Vercel/Supabase ล่มเกิน 5 นาที ระบบจะส่งช้ากว่ากำหนด แต่จะไม่ข้าม (เพราะสถานะยังไม่ `sent`)
- ถ้าส่งสำเร็จแต่บันทึก log ไม่สำเร็จ (เน็ตขาดจังหวะสุดท้าย) รอบถัดไปอาจส่งซ้ำได้ 1 ครั้ง — ยอมรับได้เพื่อไม่ให้ข้อความหาย
- ข้อความ LINE ยาวไม่เกิน 5,000 ตัวอักษร ระบบตัดที่ 4,900 ตัวอักษรพร้อม `…`
- ลิงก์ในข้อความใช้ `NEXT_PUBLIC_SITE_URL` ซึ่งตอนพัฒนาคือ `http://localhost:3000` จะกดจากมือถือไม่ได้จนกว่าจะ deploy
- ยังไม่มีการแจ้งเตือน admin เมื่อ cron ไม่ทำงานเลย (ต้องดูจาก `notification_log` หรือเพิ่มภายหลัง)
