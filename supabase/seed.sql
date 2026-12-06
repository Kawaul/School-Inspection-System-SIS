-- Seed ข้อมูลอ้างอิง: 3 ตึก 144 ห้อง
-- รหัสห้อง = [ตึก][ชั้น][ห้อง 2 หลัก] เช่น 3203

insert into public.buildings (id, name, floors, rooms_per_floor)
values
  (2, 'ตึก 2', 9, 6),
  (3, 'ตึก 3', 9, 6),
  (4, 'ตึก 4', 9, 4)
on conflict (id) do update
  set name = excluded.name,
      floors = excluded.floors,
      rooms_per_floor = excluded.rooms_per_floor;

insert into public.rooms (code, building_id, floor, room_no)
select
  b.id::text || f::text || lpad(r::text, 2, '0'),
  b.id,
  f,
  r
from public.buildings b
cross join lateral generate_series(1, b.floors) as f
cross join lateral generate_series(1, b.rooms_per_floor) as r
on conflict (code) do nothing;

-- ตรวจสอบจำนวนห้อง
-- select building_id, count(*) from public.rooms group by building_id order by building_id;
-- 2 -> 54, 3 -> 54, 4 -> 36
