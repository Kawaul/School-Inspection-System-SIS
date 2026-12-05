# SRIS — School Room Inspection System

ระบบตรวจห้องเรียนหลังเลิกเรียน แทนการรายงานผ่านกลุ่ม LINE ด้วยเว็บแอปที่เก็บผลการตรวจ รูปหลักฐาน และอันดับห้องเรียนไว้ในที่เดียว

- ครูเวรเข้าสู่ระบบเพื่อบันทึกผลการตรวจพร้อมรูปหลักฐาน
- นักเรียนดูอันดับ สถิติ ข้อผิดพลาดรายห้อง และรูปหลักฐานได้โดยไม่ต้องเข้าสู่ระบบ
- ผู้ดูแลระบบจัดการบัญชี อนุมัติคำร้องขอคืนคะแนน และออกรายงาน

## สถานะโปรเจกต์

| ขั้น | สถานะ |
|---|---|
| Phase 0 — Requirements | เสร็จ (ติดตามข้อค้างใน `missdata.md`) |
| Phase 1 — UX / Prototype | เสร็จ (prototype คลิกได้ 28 เทสต์ผ่าน) |
| Phase 2 — Foundation | กำลังเตรียมเริ่ม |
| Phase 3 — Core inspection | ยังไม่เริ่ม |
| Phase 4 — Ranking / public | ยังไม่เริ่ม |
| Phase 5 — Admin / reports | ยังไม่เริ่ม |
| Phase 6 — LINE notification | ยังไม่เริ่ม |
| Phase 7 — Pilot / launch | ยังไม่เริ่ม |

## โครงสร้างโปรเจกต์

```
AGENTS.md              ข้อกำหนดที่ยืนยันแล้ว + กติกาการทำงานของ agent
missdata.md            คำถามที่ยังไม่ได้รับคำตอบ
docs/ux/               user flow และ wireframe
docs/architecture/     แผนสถาปัตยกรรมและ data model
Architecture/          ไดอะแกรมสถาปัตยกรรม (Excalidraw)
prototype/             prototype คลิกได้ (HTML/CSS/JS ไม่มี dependency)
```

## เปิดดู prototype

เปิด `prototype/index.html` ในเบราว์เซอร์ได้เลย ไม่ต้องติดตั้งอะไร

รัน smoke test:

```bash
node prototype/smoke-test.js
```

รายละเอียดขอบเขตของ prototype อยู่ใน `prototype/README.md`

## เอกสาร

- ข้อกำหนดที่ยืนยันแล้ว: `AGENTS.md` หัวข้อ 11
- ลำดับหน้าจอและกติกา UX: `docs/ux/user-flow.md`
- Wireframe: `docs/ux/wireframes.md`
- แผน Phase 2 (โครงแอปจริง): `docs/architecture/phase2-foundation.md`

## เทคโนโลยีที่เสนอ (รออนุมัติ)

Next.js + TypeScript + Tailwind CSS · Supabase (Postgres, Auth, Storage) · Vercel · LINE Messaging API

> ยังไม่เริ่มเขียนโค้ดแอปจริงจนกว่าเจ้าของโปรเจกต์จะอนุมัติ
