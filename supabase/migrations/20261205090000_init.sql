-- SIS initial schema
-- ทุกวันที่และเวลาอ้างอิงเขตเวลา Asia/Bangkok

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. ข้อมูลอ้างอิง
-- ---------------------------------------------------------------------------

create table public.buildings (
  id smallint primary key,
  name text not null,
  floors smallint not null check (floors between 1 and 12),
  rooms_per_floor smallint not null check (rooms_per_floor between 1 and 20)
);

create table public.rooms (
  code text primary key check (code ~ '^[0-9]{4}$'),
  building_id smallint not null references public.buildings (id),
  floor smallint not null check (floor between 1 and 12),
  room_no smallint not null check (room_no between 1 and 20),
  unique (building_id, floor, room_no)
);

create index rooms_building_idx on public.rooms (building_id, floor, room_no);

-- ---------------------------------------------------------------------------
-- 2. ผู้ใช้
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._-]{3,32}$'),
  display_name text not null,
  role text not null default 'teacher' check (role in ('teacher', 'admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    lower(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1))),
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. การตรวจ
-- ---------------------------------------------------------------------------

create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references public.rooms (code),
  inspection_date date not null,
  status text not null check (status in ('done', 'unavailable')),
  unavailable_reason text,
  inspected_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (room_code, inspection_date),
  check (status = 'done' or unavailable_reason is not null)
);

create index inspections_date_idx on public.inspections (inspection_date);

create table public.violations (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  type text not null check (
    type in ('floor', 'ac', 'fan', 'chair', 'window', 'trash', 'desk')
  ),
  photo_path text not null,
  created_at timestamptz not null default now()
);

create index violations_inspection_idx on public.violations (inspection_id);

create table public.inspection_audit (
  id bigserial primary key,
  inspection_id uuid,
  action text not null,
  actor_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create index inspection_audit_inspection_idx on public.inspection_audit (inspection_id);

-- ---------------------------------------------------------------------------
-- 4. คะแนน
-- ---------------------------------------------------------------------------

create table public.score_entries (
  id bigserial primary key,
  room_code text not null references public.rooms (code),
  entry_date date not null,
  points smallint not null,
  source text not null check (
    source in ('inspection', 'unavailable', 'uninspected', 'appeal_credit')
  ),
  inspection_id uuid references public.inspections (id) on delete cascade,
  appeal_id uuid,
  created_at timestamptz not null default now()
);

create index score_entries_room_date_idx on public.score_entries (room_code, entry_date);

create unique index score_entries_inspection_uniq
  on public.score_entries (inspection_id, source)
  where inspection_id is not null;

create unique index score_entries_appeal_uniq
  on public.score_entries (appeal_id)
  where appeal_id is not null;

create unique index score_entries_uninspected_uniq
  on public.score_entries (room_code, entry_date)
  where source = 'uninspected';

-- ---------------------------------------------------------------------------
-- 5. คำร้องขอคืนคะแนน
-- ---------------------------------------------------------------------------

create table public.appeals (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  room_code text not null references public.rooms (code),
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);

create index appeals_status_idx on public.appeals (status, created_at desc);

create table public.appeal_files (
  id uuid primary key default gen_random_uuid(),
  appeal_id uuid not null references public.appeals (id) on delete cascade,
  path text not null,
  mime text not null,
  size_bytes integer not null check (size_bytes > 0)
);

alter table public.score_entries
  add constraint score_entries_appeal_fk
  foreign key (appeal_id) references public.appeals (id) on delete set null;

-- ---------------------------------------------------------------------------
-- 6. ปฏิทินและบันทึกการแจ้งเตือน
-- ---------------------------------------------------------------------------

create table public.school_calendar (
  date date primary key,
  kind text not null check (kind in ('holiday', 'exam', 'event')),
  note text,
  is_auto boolean not null default false
);

create table public.notification_log (
  id bigserial primary key,
  sent_date date not null,
  kind text not null,
  payload jsonb,
  sent_at timestamptz not null default now(),
  unique (sent_date, kind)
);

-- ---------------------------------------------------------------------------
-- 7. ฟังก์ชันช่วยเหลือ
-- ---------------------------------------------------------------------------

create or replace function public.bkk_today()
returns date
language sql
stable
as $$ select (now() at time zone 'Asia/Bangkok')::date $$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.is_active
  );
$$;

-- คำนวณคะแนนของผลตรวจหนึ่งรายการใหม่ทั้งก้อน
create or replace function public.recalc_inspection_score(p_inspection_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room text;
  v_date date;
  v_status text;
  v_count integer;
begin
  select room_code, inspection_date, status
    into v_room, v_date, v_status
  from public.inspections
  where id = p_inspection_id;

  if not found then
    delete from public.score_entries where inspection_id = p_inspection_id;
    return;
  end if;

  delete from public.score_entries where inspection_id = p_inspection_id;

  -- ถ้ามีการตรวจแล้ว ไม่นับเป็น "ไม่มีการตรวจ"
  delete from public.score_entries
  where room_code = v_room and entry_date = v_date and source = 'uninspected';

  if v_status = 'unavailable' then
    insert into public.score_entries (room_code, entry_date, points, source, inspection_id)
    values (v_room, v_date, 1, 'unavailable', p_inspection_id);
  else
    select count(*) into v_count from public.violations where inspection_id = p_inspection_id;
    insert into public.score_entries (room_code, entry_date, points, source, inspection_id)
    values (v_room, v_date, v_count, 'inspection', p_inspection_id);
  end if;
end;
$$;

create or replace function public.tg_inspection_score()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalc_inspection_score(coalesce(new.id, old.id));
  return null;
end;
$$;

create trigger inspection_score_ins
  after insert on public.inspections
  for each row execute function public.tg_inspection_score();

create trigger inspection_score_upd
  after update on public.inspections
  for each row execute function public.tg_inspection_score();

create trigger inspection_score_del
  after delete on public.inspections
  for each row execute function public.tg_inspection_score();

create or replace function public.tg_violation_score()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalc_inspection_score(coalesce(new.inspection_id, old.inspection_id));
  return null;
end;
$$;

create trigger violation_score_ins
  after insert on public.violations
  for each row execute function public.tg_violation_score();

create trigger violation_score_del
  after delete on public.violations
  for each row execute function public.tg_violation_score();

create or replace function public.tg_inspection_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.inspection_audit (inspection_id, action, actor_id, before, after)
  values (
    coalesce(new.id, old.id),
    case when tg_op = 'INSERT' then 'created' else 'updated' end,
    auth.uid(),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return null;
end;
$$;

create trigger inspection_audit_ins
  after insert on public.inspections
  for each row execute function public.tg_inspection_audit();

create trigger inspection_audit_upd
  after update on public.inspections
  for each row execute function public.tg_inspection_audit();

-- ปิดวัน: ห้องที่ไม่ถูกตรวจเลยได้ 1 คะแนน
create or replace function public.finalize_day(p_date date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted integer;
begin
  insert into public.score_entries (room_code, entry_date, points, source)
  select r.code, p_date, 1, 'uninspected'
  from public.rooms r
  where not exists (
    select 1 from public.inspections i
    where i.room_code = r.code and i.inspection_date = p_date
  )
  on conflict (room_code, entry_date) where source = 'uninspected' do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

-- คะแนนรวมต่อห้องตามช่วงวันที่ (ใช้ทำอันดับ)
create or replace function public.room_scores(p_from date, p_to date)
returns table (room_code text, building_id smallint, points bigint)
language sql
stable
security definer
set search_path = public
as $$
  select r.code, r.building_id, coalesce(sum(s.points), 0)::bigint
  from public.rooms r
  left join public.score_entries s
    on s.room_code = r.code
   and s.entry_date between p_from and p_to
  group by r.code, r.building_id
$$;

-- ---------------------------------------------------------------------------
-- 8. View สำหรับ public (ไม่เปิดข้อมูลครู)
-- ---------------------------------------------------------------------------

create view public.room_daily as
select
  i.room_code,
  i.inspection_date,
  i.status,
  (select count(*) from public.violations v where v.inspection_id = i.id)::integer as violation_count
from public.inspections i;

create view public.violation_evidence as
select
  v.id,
  i.room_code,
  i.inspection_date,
  v.type,
  v.photo_path
from public.violations v
join public.inspections i on i.id = v.inspection_id;

-- ---------------------------------------------------------------------------
-- 9. RLS
-- ---------------------------------------------------------------------------

alter table public.buildings enable row level security;
alter table public.rooms enable row level security;
alter table public.profiles enable row level security;
alter table public.inspections enable row level security;
alter table public.violations enable row level security;
alter table public.inspection_audit enable row level security;
alter table public.score_entries enable row level security;
alter table public.appeals enable row level security;
alter table public.appeal_files enable row level security;
alter table public.school_calendar enable row level security;
alter table public.notification_log enable row level security;

-- ข้อมูลอ้างอิง: ทุกคนอ่านได้
create policy "buildings readable" on public.buildings
  for select to anon, authenticated using (true);

create policy "rooms readable" on public.rooms
  for select to anon, authenticated using (true);

create policy "calendar readable" on public.school_calendar
  for select to anon, authenticated using (true);

create policy "calendar admin write" on public.school_calendar
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- โปรไฟล์: เจ้าของและ admin
create policy "profile self or admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "admin manages profiles" on public.profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ผลตรวจ: ครูที่ login อ่านได้, admin จัดการได้
create policy "inspections read" on public.inspections
  for select to authenticated using (true);

create policy "inspections insert own today" on public.inspections
  for insert to authenticated
  with check (
    inspected_by = auth.uid()
    and inspection_date = public.bkk_today()
  );

create policy "inspections update own today" on public.inspections
  for update to authenticated
  using (inspected_by = auth.uid() and inspection_date = public.bkk_today())
  with check (inspected_by = auth.uid() and inspection_date = public.bkk_today());

create policy "inspections delete own today" on public.inspections
  for delete to authenticated
  using (inspected_by = auth.uid() and inspection_date = public.bkk_today());

create policy "violations read" on public.violations
  for select to authenticated using (true);

create policy "violations insert own today" on public.violations
  for insert to authenticated
  with check (
    exists (
      select 1 from public.inspections i
      where i.id = inspection_id
        and i.inspected_by = auth.uid()
        and i.inspection_date = public.bkk_today()
    )
  );

create policy "violations delete own today" on public.violations
  for delete to authenticated
  using (
    exists (
      select 1 from public.inspections i
      where i.id = inspection_id
        and i.inspected_by = auth.uid()
        and i.inspection_date = public.bkk_today()
    )
  );

-- คะแนน: ครูอ่านได้, เขียนผ่าน trigger เท่านั้น
create policy "scores read" on public.score_entries
  for select to authenticated using (true);

-- audit: admin เท่านั้น
create policy "audit admin read" on public.inspection_audit
  for select to authenticated using (public.is_admin());

-- คำร้อง: admin เท่านั้น (นักเรียนส่งผ่าน server route ด้วย service role)
create policy "appeals admin read" on public.appeals
  for select to authenticated using (public.is_admin());

create policy "appeals admin update" on public.appeals
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "appeal files admin read" on public.appeal_files
  for select to authenticated using (public.is_admin());

-- notification log: admin เท่านั้น
create policy "notification admin read" on public.notification_log
  for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 10. Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('evidence', 'evidence', false), ('appeals', 'appeals', false)
on conflict (id) do nothing;

create policy "teachers upload evidence"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence');

create policy "teachers read evidence"
  on storage.objects for select to authenticated
  using (bucket_id = 'evidence');

-- ---------------------------------------------------------------------------
-- 11. สิทธิ์การเรียกฟังก์ชัน
-- ---------------------------------------------------------------------------

grant execute on function public.room_scores(date, date) to anon, authenticated;
grant select on public.room_daily to anon, authenticated;
grant select on public.violation_evidence to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 12. Table grants (same as supabase/grants.sql)
-- ---------------------------------------------------------------------------

-- ให้สิทธิ์การเข้าถึงตารางให้ role ของ Supabase
-- ต้องรันไฟล์นี้หลังสร้างตาราง (ปกติ Supabase ตั้ง default privilege ให้อัตโนมัติ
-- แต่บางโปรเจกต์/วิธีรัน SQL ไม่ได้ตั้งให้ ต้องรันเอง)

grant usage on schema public to anon, authenticated, service_role;

-- ผู้เยี่ยมชม (นักเรียน) อ่านได้อย่างเดียว และ RLS ยังกรองแถวตาม policy
grant select on all tables in schema public to anon;

-- ผู้ใช้ที่ login และ service role ใช้งานได้เต็ม แต่ยังถูก RLS ควบคุม
grant all on all tables in schema public to authenticated, service_role;
grant all on all sequences in schema public to authenticated, service_role;

grant execute on all functions in schema public to anon, authenticated, service_role;

-- ตารางที่สร้างในอนาคตให้ได้สิทธิ์เดียวกันโดยอัตโนมัติ
alter default privileges in schema public grant select on tables to anon;
alter default privileges in schema public grant all on tables to authenticated, service_role;
alter default privileges in schema public grant all on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
