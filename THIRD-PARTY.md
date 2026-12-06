# Third-party notices

โปรเจกต์นี้ใช้ไลบรารีและฟอนต์จากบุคคลที่สามตามรายการด้านล่าง
ไม่มีการคัดลอกโค้ดจากแหล่งอื่นเข้ามาใน repository นี้ โค้ดทั้งหมดใน `app/`, `lib/`, `components/`, `prototype/` เขียนขึ้นสำหรับโปรเจกต์นี้

## Runtime dependencies

| แพ็กเกจ | เวอร์ชัน | สัญญาอนุญาต | แหล่งที่มา |
|---|---|---|---|
| next | 16.5.0 | MIT | https://github.com/vercel/next.js |
| react | 19.3.1 | MIT | https://github.com/facebook/react |
| react-dom | 19.3.1 | MIT | https://github.com/facebook/react |
| @supabase/supabase-js | 2.120.0 | MIT | https://github.com/supabase/supabase-js |
| @supabase/ssr | 0.12.7 | MIT | https://github.com/supabase/ssr |
| zod | 4.6.7 | MIT | https://github.com/colinhacks/zod |

## Development dependencies

| แพ็กเกจ | เวอร์ชัน | สัญญาอนุญาต |
|---|---|---|
| typescript | 5.9.3 | Apache-2.0 |
| tailwindcss | 4.3.3 | MIT |
| @tailwindcss/turbopack | 4.3.3 | MIT |
| eslint | 10.16.0 | MIT |
| eslint-config-next | 16.5.0 | MIT |
| vitest | 3.2.7 | MIT |
| @types/node | 20.x | MIT |
| @types/react | 19.x | MIT |
| @types/react-dom | 19.x | MIT |

## Fonts

| ฟอนต์ | สัญญาอนุญาต | ไฟล์สัญญาอนุญาต |
|---|---|---|
| Sarabun | SIL Open Font License 1.1 | `licenses/Sarabun-OFL.txt` |

ฟอนต์ถูกโหลดผ่าน `next/font/google` ซึ่งดาวน์โหลดและ self-host ตอน build
ข้อกำหนด OFL ข้อ 2 อนุญาตให้รวมฟอนต์กับซอฟต์แวร์ได้โดยต้องแนบ copyright notice และสัญญาอนุญาตนี้ไปด้วย
จึงเก็บไฟล์ `licenses/Sarabun-OFL.txt` ไว้ใน repository

## Assets

- ไม่มีรูปภาพ ไอคอน หรือไฟล์เสียงจากบุคคลที่สามในโปรเจกต์นี้
- ไอคอนที่เห็นใน UI เป็นตัวอักษร (‹, ›, ตัวเลข) ไม่ได้ใช้ชุดไอคอนสำเร็จรูป

## การตรวจสอบก่อนเพิ่ม dependency ใหม่

1. ตรวจสัญญาอนุญาตว่าเข้ากับการใช้งานของโรงเรียนได้
2. หลีกเลี่ยง dependency ที่ไม่ได้ใช้งานจริง
3. เพิ่มรายการในตารางนี้ทุกครั้ง
