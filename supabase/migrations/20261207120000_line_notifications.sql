-- SIS Phase 6: LINE notification settings and duty roster
--
-- ตาราง school_calendar และ notification_log ถูกสร้างไว้แล้วใน migration แรก
-- ไฟล์นี้เพิ่มเฉพาะสิ่งที่ยังไม่มี:
--   1) app_settings  เก็บการตั้งค่า LINE (เปิด/ปิด, token, ปลายทาง, เวลา)
--   2) duty_assignments ครูเวรของแต่ละวัน (ใช้ส่งข้อความแจ้งเตือนตอนเช้า)
--
-- วิธีใช้: คัดลอกทั้งไฟล์ไปรันใน Supabase SQL Editor (รันซ้ำได้ ไม่พัง)

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

alter table public.app_settings enable row level security;

-- ตั้งใจไม่สร้าง RLS policy: ตารางนี้เก็บ token จึงเปิดให้เฉพาะ service_role
-- (โค้ดฝั่ง server) เท่านั้น ไม่ให้ anon/authenticated อ่านได้แม้จะล็อกอินเป็น admin
revoke all on public.app_settings from anon, authenticated;
grant all on public.app_settings to service_role;

create table if not exists public.duty_assignments (
  duty_date date not null,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (duty_date, profile_id)
);

create index if not exists duty_assignments_profile_idx
  on public.duty_assignments (profile_id);

-- เดิม school_calendar.kind รองรับแค่ holiday/exam/event
-- เพิ่ม 'school' เพื่อให้ผู้ดูแลระบบ "บังคับ" ให้วันเสาร์–อาทิตย์เป็นวันเปิดเรียนได้
alter table public.school_calendar
  drop constraint if exists school_calendar_kind_check;

alter table public.school_calendar
  add constraint school_calendar_kind_check
  check (kind in ('holiday', 'exam', 'event', 'school'));

alter table public.duty_assignments enable row level security;

-- อ่านได้เฉพาะ admin (การเขียนทำผ่าน service role ใน server action เท่านั้น)
drop policy if exists "duty admin read" on public.duty_assignments;
create policy "duty admin read" on public.duty_assignments
  for select to authenticated
  using (public.is_admin());

grant select on public.duty_assignments to authenticated;
grant all on public.duty_assignments to service_role;

-- ค่าเริ่มต้น: ปิดใช้งาน + โหมดทดสอบ (ต้องเปิดเองในหน้าผู้ดูแลระบบ)
insert into public.app_settings (key, value)
values (
  'line',
  jsonb_build_object(
    'enabled', false,
    'dryRun', true,
    'channelAccessToken', '',
    'groupTargetId', '',
    'adminUserId', '',
    'features', jsonb_build_object(
      'dutyReminder', true,
      'summary', true,
      'autoHoliday', true,
      'endOfDay', true
    ),
    'times', jsonb_build_object(
      'dutyReminder', '07:30',
      'summary', '17:00',
      'summaryGrace', '17:30',
      'autoHolidayWarn', '16:30',
      'autoHolidayDecide', '16:50',
      'endOfDay', '23:55'
    )
  )
)
on conflict (key) do nothing;
