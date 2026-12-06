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
