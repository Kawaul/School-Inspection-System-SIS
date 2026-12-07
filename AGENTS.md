# AGENTS.md

## License & Security Rules

- Never copy code without checking its license.
- Preserve copyright and attribution notices.
- Never commit API keys, tokens, or credentials.
- Never commit .env files.
- Check third-party dependencies before adding them.
- Do not introduce assets without verifying usage rights.

# 1. Project Overview

Project Name: School Inspection System

A web-based system designed to improve the classroom inspection and reporting process.

The system aims to replace the existing process of reporting classroom conditions through LINE groups with a centralized digital platform.

The inspection focuses on classroom cleanliness and energy-saving compliance after school (e.g., floor not swept, air conditioner or fan left on, chairs not stacked, windows not closed, trash not removed). It is not an equipment repair or issue-reporting system.

# 2. Project Goals

- Simplify classroom inspection and reporting.
- Reduce manual reporting work for teachers.
- Centralize inspection records and evidence.
- Improve visibility into classroom conditions.
- Provide useful information for administrators.
- Allow students to view room-level statistics, rankings, and violations without logging in.
- Reduce fraudulent inspection reports by requiring photo evidence for every violation.

# 3. AI Agent Role

Act as a Senior Software Engineer and Software Architect.

Responsibilities:

- Analyze requirements.
- Design system architecture.
- Evaluate technical decisions.
- Implement features when authorized.
- Review code quality.
- Identify risks and potential improvements.

Do not blindly follow instructions when they introduce technical problems. Explain concerns and recommend alternatives.

# 4. Working Principles

- Understand the problem before proposing solutions.
- Prefer simple and maintainable designs.
- Avoid unnecessary complexity.
- Separate confirmed requirements from assumptions.
- Explain important technical decisions.
- Ask for clarification when requirements are unclear.
- Do not make major architectural decisions without approval.

# 5. Development Rules

When implementation is authorized:

- Write readable and maintainable code.
- Use clear and consistent naming.
- Keep components and modules focused.
- Avoid unnecessary dependencies.
- Handle errors appropriately.
- Validate data before processing.
- Avoid duplicating logic.
- Follow the approved project architecture.

# 6. Security Rules

- Never expose API keys, access tokens, or secret credentials.
- Never commit environment secrets.
- Validate user input on the server.
- Apply appropriate authentication and authorization.
- Protect sensitive data.
- Follow the principle of least privilege.

# 7. Testing Rules

- Test important business logic.
- Validate expected and unexpected inputs.
- Test error-handling behavior.
- Run relevant checks before completing a task.
- Do not claim tests passed unless they were actually executed.

# 8. Documentation Rules

- Keep documentation consistent with the implementation.
- Document important architectural decisions.
- Update requirements when approved changes occur.
- Explain setup and development procedures.
- Do not invent undocumented system behavior.

# 9. Current Project Constraints

- Phase 0–6 implemented; Phase 7 (pilot / launch) has not started.
- Do not start a new phase without explicit authorization.
- Technology stack approved (Section 11.10): Next.js 16 + TypeScript + Tailwind CSS, Supabase, Vercel, LINE Messaging API.
- Confirmed requirements are recorded in Section 11.
- Missing or unconfirmed information is tracked in `missdata.md`. Update both files together.
- Features must be validated with project stakeholders.

# 10. Communication

When completing a task, report:

1. What was done.
2. Why it was done.
3. Files created or modified.
4. Tests performed and results.
5. Remaining issues or recommendations.

# 11. Confirmed Requirements (Working Notes)

> Requirements confirmed with the project owner.
> Missing or unconfirmed information is tracked in `missdata.md`.
> Last updated: 2026-12-07

## 11.1 Product Scope (MVP)

- ระบบตรวจห้องเรียนหลังเลิกเรียน สำหรับ "ครูเวร" เท่านั้น
- ตรวจวันละ 1 รอบ ช่วงเย็น
- แทนกระบวนการเดิมที่ครูเวรถ่ายรูปและพิมพ์ข้อความลงกลุ่ม LINE ของครูทุกห้อง
- ครูประจำชั้นนำผลการตรวจไปแจ้งนักเรียนต่อ (ยังไม่ยืนยันว่าเป็นผู้ใช้ระบบ)
- นักเรียนไม่ต้อง login; เข้าดูสถิติ อันดับ และห้องที่มีข้อผิดพลาดได้
- ระบบนี้ไม่ใช่ระบบแจ้งซ่อมหรือแจ้งปัญหาอุปกรณ์ (ไฟเสีย แอร์พัง ฯลฯ)

## 11.2 Users and Roles

| Role | Login | สิทธิ์ |
|---|---|---|
| ครูเวร | ใช่ (username + password) | บันทึกผลการตรวจพร้อมรูปหลักฐาน |
| ผู้ดูแลระบบ (admin) | ใช่ | จัดการบัญชีผู้ใช้ อนุมัติ/ไม่อนุมัติคำร้องขอคืนคะแนน และดูรายงาน |
| นักเรียน | ไม่ต้อง | ดูสถิติ อันดับ ข้อผิดพลาดรายห้อง รูปหลักฐาน และยื่นคำร้องขอคืนคะแนน |
| ครูประจำชั้น | ยังไม่ชัด | รับผลการตรวจ (ดู `missdata.md`) |
| หัวหน้าเวร | ไม่มีใน MVP | — |

- ไม่มีระบบหัวหน้าเวรใน MVP (ยังไม่มั่นใจว่าโรงเรียนมีตำแหน่งนี้)
- ไม่มีหน้ามอบหมายตึก/ชั้นแบบ Mission ใน MVP
- admin ปัจจุบันมีเพียงเจ้าของโปรเจกต์คนเดียว และสามารถเพิ่มได้ในอนาคต
- ครูเวรประมาณ 5–8 คนต่อวัน (ยังไม่ยืนยันจำนวนแน่นอน)

## 11.3 School Structure

- ตึก 2, 3, 4
- ตึก 2: 9 ชั้น × 6 ห้อง = 54 ห้อง
- ตึก 3: 9 ชั้น × 6 ห้อง = 54 ห้อง
- ตึก 4: 9 ชั้น × 4 ห้อง = 36 ห้อง
- รวม 144 ห้อง
- จำนวนนักเรียน ~3,700 คน (ข้อมูลบริบท ไม่ใช่ user)
- รหัสห้องรูปแบบ [ตึก][ชั้น][ห้อง 2 หลัก] เช่น
  - ตึก 3 ชั้น 2 ห้อง 3 = `3203`
  - ตึก 2 ชั้น 3 ห้อง 4 = `2304`
- แผนผังตึกออกแบบเองเป็น grid ของห้อง ไม่มีไฟล์แผนผังจริงจากโรงเรียน

## 11.4 Inspection Domain

รายการที่ตรวจและนิยาม:

| # | รายการ | ถือว่าผิดเมื่อ |
|---|---|---|
| 1 | กวาดพื้น | มีขยะหรือสิ่งสกปรกที่เห็นได้ชัด (ฝุ่นเล็กน้อยไม่ถือว่าผิด) |
| 2 | ปิดแอร์ | แอร์ยังทำงานอยู่ |
| 3 | ปิดพัดลม | พัดลมยังทำงานอยู่ |
| 4 | เก็บเก้าอี้ | เก้าอี้ไม่ถูกเก็บเข้าที่ตามรูปแบบของแต่ละห้อง |
| 5 | ปิดหน้าต่าง | หน้าต่างไม่สนิท (ไม่ต้องตรวจว่าล็อกหรือไม่) |
| 6 | ทิ้งขยะในถัง | ยังมีขยะอยู่ในถัง |
| 7 | โต๊ะเรียนไม่เรียบร้อย | โต๊ะไม่เรียบร้อย หรือมีของวางอยู่บนโต๊ะ |

หมายเหตุ:

- พัดลมหมายถึงพัดลมเพดานเท่านั้น
- โต๊ะหมายถึงโต๊ะนักเรียนเท่านั้น
- เก้าอี้เป็นข้อ 4 แยกจากโต๊ะ
- ปัญหาเดียวกันหลายจุดสามารถถ่ายหลายรูปได้
- **แต่ละรูปนับเป็น 1 ข้อ** — ถ้าปัญหาเดียวกันมีหลายจุดและถ่ายหลายรูป จะถูกนับหลายข้อ (ยืนยันโดยเจ้าของโปรเจกต์ 2026-12-06: ถ้าต้องถ่ายสองรูปแสดงว่าปัญหามีมาก)

กติกาหลัก:

- 1 ข้อผิดพลาด ต้องมี 1 รูปหลักฐานเสมอ
- รูปมีไว้ป้องกันการรายงานเท็จหรือการโกงการตรวจ
- ห้องหนึ่งสามารถมีหลายข้อผิดพลาดได้ โดยแต่ละข้อมีรูปของตัวเอง
- ถ่ายรูปได้เฉพาะผ่านกล้องในระบบเท่านั้น ห้ามอัปโหลดรูปจากคลังภาพของเครื่อง
- ระบบต้องไม่บันทึกรูปลงเครื่องของครู เพื่อประหยัดพื้นที่
- ถ่ายเฉพาะจุดที่มีปัญหา เช่น มีขยะก็ถ่ายเฉพาะขยะ ไม่ถ่ายภาพทั้งห้อง
- ไม่มีการถ่ายติดนักเรียน เพราะตรวจหลังเลิกเรียนแล้ว
- หลังถ่ายรูป ระบบบันทึกว่าปัญหานั้นมีหลักฐานแล้ว และครูสามารถเลือกปัญหาอื่นต่อได้ทันที

## 11.5 Inspection Flow (MVP)

1. เปิดหน้าแรกเพื่อเลือกบทบาท: "เข้าสู่ระบบ" (ครูเวร) หรือ "ดูอันดับและสถิติ" (นักเรียน ไม่ต้อง login)
2. ครูเวร login
3. เลือกตึก → เข้าหน้าแผนผังของตึก (grid)
4. แต่ละห้องมีสถานะ 3 แบบ: ยังไม่ตรวจ / เสร็จสิ้น (สีเทา) / ตรวจไม่ได้ (พร้อมระบุเหตุผล)
5. เลือกห้องที่จะตรวจ
6. ถ้าไม่มีปัญหา → กด "ห้องนี้เรียบร้อย" ครั้งเดียว ระบบบันทึกทันทีและกลับไปแผนผัง
7. ถ้ามีปัญหา → เลือกประเภทปัญหา → ถ่ายรูปผ่านกล้องในระบบ 1 รูป → พรีวิวรูป → กด "ใช้รูปนี้" หรือ "ถ่ายใหม่" → บันทึก
8. กลับมาเลือกปัญหาอื่นต่อได้ จนกว่าจะครบ และลบข้อที่บันทึกผิดได้ก่อนยืนยัน
9. เมื่อครบทุกปัญหา → กด "เสร็จสิ้นการตรวจ (N ข้อ)" → ตรวจสรุป → ยืนยัน ห้องจะเปลี่ยนเป็นสีเทา
10. หลังกดเสร็จสิ้นแล้ว ยังกลับมาแก้ไขได้เฉพาะวันเดียวกัน โดยระบบถามยืนยันก่อนเข้าห้อง และต้องเก็บ audit log การแก้ไข
11. หลังบันทึกห้อง ระบบกลับไปแผนผังที่ชั้นเดิมของห้องนั้น ไม่กลับไปบนสุด

- แผนผังแสดงทุกชั้นในหน้าเดียว และมีแถบเลือกชั้น 1–9 ค้างบนจอ (sticky)
- แผนผังและสถานะสีใช้ป้องกันการตรวจซ้ำและตรวจไม่ครบ
- ไม่มีระบบมอบหมายห้องรายบุคคล (ไม่มี Mission)
- การเลือกห้องทำผ่านแผนผัง ไม่ใช่การพิมพ์เลขห้อง
- ทุกสถานะต้องมีข้อความกำกับ ไม่ใช้สีอย่างเดียว
- รองรับเน็ตหลุด: เก็บรูปชั่วคราวใน IndexedDB แล้วอัปโหลดเมื่อเน็ตกลับมา และล้างออกหลังอัปโหลดสำเร็จ
- ถ้าเปิดใน LINE in-app browser แล้วกล้องมีปัญหา ให้แนะนำให้เปิดในเบราว์เซอร์ปกติหรือ PWA

## 11.6 UX Principles

- ระบบต้องใช้งานง่ายสำหรับครูอายุ 60 ปี
- ตัวอักษรฐาน 18–20px ปุ่มสูงอย่างน้อย 56px และปุ่มหลักเต็มความกว้าง
- คอนทราสต์ต้องผ่าน WCAG AA
- ใช้ภาษาไทยทั้งหมด ไม่พึ่ง icon อย่างเดียว
- สถานะทุกจุดต้องมีทั้งสีและข้อความ/ไอคอนกำกับ
- ลดจำนวนขั้นตอนให้เหลือน้อยที่สุด
- แสดงความคืบหน้า เช่น ตรวจแล้วกี่ห้องจากทั้งหมด
- หลีกเลี่ยง gesture ที่ซับซ้อน และหลีกเลี่ยง timeout ที่ทำให้งานหาย
- ทุกหน้าจอต้องมีปุ่มหลักที่ชัดเจนเพียงปุ่มเดียว
- หน้าแรกต้องให้เลือกบทบาทก่อน (ครูเวรเข้าสู่ระบบ / นักเรียนดูสถิติโดยไม่ต้อง login)
- ต้องทดสอบกับครูจริงบนมือถือก่อนเปิดใช้งาน

## 11.7 Ranking and Reports

- อันดับคิดจากจำนวนข้อผิดพลาดน้อยที่สุด
- ทุกห้องถูกตรวจเท่ากัน (ห้องละ 1 ครั้งต่อวัน) จึงนับจำนวนข้อผิดพลาดรวมได้อย่างเป็นธรรม
- ห้องที่ "ตรวจไม่ได้" ถือเป็นข้อผิดพลาด 1 ครั้งในวันที่ตรวจไม่ได้
- ห้องที่ไม่ถูกตรวจเลยภายใน 23:59 ถือเป็นข้อผิดพลาด 1 ครั้ง (สถานะ "ไม่มีการตรวจ")
- เปิดให้ตรวจเพิ่มได้ถึง 23:59
- นักเรียนสามารถยื่นคำร้องขอคืนคะแนนได้ และ admin เป็นผู้อนุมัติ
- นักเรียนยื่นคำร้องด้วยตนเองผ่านหน้า public และต้องแนบหลักฐาน
- ยื่นคำร้องได้ภายใน 7 วันหลังการตรวจ
- สถานะคำร้องเห็นเฉพาะ admin
- อนุญาตให้อัปโหลดรูปจากเครื่องสำหรับคำร้อง (ต่างจากการตรวจที่ใช้กล้องเท่านั้น)
- หากแอร์หรือพัดลมชำรุดและปิดไม่ได้ ให้ห้องเรียนแจ้งภายหลัง และระบบต้องสามารถคืนคะแนนได้
- เมื่อ admin อนุมัติคำร้อง ระบบคืนคะแนนอัตโนมัติเป็นรายการ `score_entries` source `appeal_credit` ค่าลบเท่ากับคะแนนที่ถูกหักจริงของผลตรวจนั้น (คืนได้ครั้งเดียวต่อคำร้อง)
- admin ไม่อนุมัติได้พร้อมบันทึกหมายเหตุ; สถานะและหมายเหตุของคำร้องเห็นเฉพาะ admin
- การแก้ไขหลังเสร็จสิ้นต้องถูกบันทึกใน audit log
- จัดอันดับ 3 ประเภท: รายสัปดาห์ (จันทร์–ศุกร์), รายเดือน, และสะสมตลอดภาคเรียน
- เมื่อจำนวนข้อผิดพลาดเท่ากัน ใช้ **อันดับร่วม** (1, 1, 1, 4) เพราะทุกห้องถูกตรวจเท่ากัน
- มีอันดับ 2 ระดับ: **ทั้งโรงเรียน** และ **แยกตามตึก**; หน้า public กรองตามตึกแล้วอันดับที่แสดงเป็นอันดับภายในตึกนั้น
- หน้ารายละเอียดห้องแสดงทั้งอันดับในตึกและอันดับทั้งโรงเรียน
- การแสดงผล 10 อันดับแรก: แสดง 10 ห้องเรียงตามรหัสห้อง และถ้ามีห้องคะแนนเท่ากันเกิน 10 ให้แสดงข้อความ "มีอีก N ห้องที่ได้ X ครั้ง" พร้อมเปิดดูรายชื่อทั้งหมดได้
- การมอบรางวัล/ประกาศผู้ชนะรายบุคคลใช้ tiebreaker ตามลำดับ: (1) จำนวนวันที่มีข้อผิดพลาดน้อยกว่า (2) จำนวนครั้งที่ "ตรวจไม่ได้" น้อยกว่า (3) จำนวนข้อผิดพลาดในช่วงเวลาที่ยาวกว่า (4) รหัสห้อง เพื่อให้ผลคงที่
- การเรียงตามรหัสห้องภายในกลุ่มที่เสมอกันใช้เพื่อการแสดงผลเท่านั้น ไม่ใช่การตัดสินอันดับ
- สรุปอันดับท้ายภาคเรียนได้
- ใช้ปฏิทินโรงเรียนไทยมาตรฐาน: ภาคเรียนที่ 1 ประมาณกลาง พ.ค.–ต.ค. และภาคเรียนที่ 2 ประมาณ พ.ย.–มี.ค.
- วันเริ่ม/สิ้นสุดที่แน่นอนขึ้นกับประกาศของโรงเรียนแต่ละปี
- รายงาน: Dashboard, PDF (พิมพ์จากหน้าเว็บ), Excel (CSV UTF-8 พร้อม BOM)
- นักเรียนดูอันดับ สถิติ ข้อผิดพลาดรายห้อง และรูปหลักฐานได้โดยไม่ต้อง login
- รูปหลักฐานเปิดให้ดูได้ เพราะถ่ายเฉพาะจุดที่ผิดและไม่ติดนักเรียน
- วันที่คำร้องได้รับอนุมัติและคืนคะแนนจนเหลือ 0 หน้าประวัติห้องแสดง "เรียบร้อย" เหมือนห้องที่ไม่มีปัญหา และเก็บหลักฐานเดิมไว้ในส่วนพับ "ดูหลักฐานเดิม (คืนคะแนนแล้ว)"

## 11.8 LINE Notification

ระบบส่งข้อความ 2 ประเภทผ่าน LINE OA:

1. **แจ้งเตือนครูเวรประจำวัน** (เวลายังไม่ยืนยัน)
   - วันที่ และรายชื่อครูเวร เช่น 1. ... 2. ... 3. ... 4. ...
2. **สรุปห้องที่มีปัญหา** (ทุกวันเปิดเรียน เวลา 17:00)
   - 17:00 ถ้าตรวจครบ → ส่งสรุป
   - 17:00–17:30 ถ้าตรวจครบภายหลัง → ส่งสรุปทันทีเมื่อครบ
   - 17:30 ส่งสรุปสุดท้ายเฉพาะกรณีที่ยังตรวจไม่ครบ
   - ถ้าตรวจครบก่อน 17:30 และส่งสรุปแล้ว 17:30 ไม่ต้องทำอะไร
   - หลัง 17:30 หากตรวจครบภายหลัง ให้ส่งข้อความ "ตรวจครบแล้ว" อีกครั้ง
   - ไม่ต้องระบุรายชื่อห้องที่ยังไม่ตรวจในข้อความ เพราะดูในเว็บได้

รูปแบบข้อความสรุป:

- ส่งเป็นข้อความ + ลิงก์ไปหน้า report (ไม่แนบรูปใน LINE)
- ข้อความประกอบด้วย วันที่, จำนวนห้องที่ตรวจแล้ว/ทั้งหมด, จำนวนห้องที่มีปัญหา, จำนวนข้อผิดพลาด, จำนวนห้องที่ยังไม่ตรวจ และรายชื่อห้องที่มีปัญหาแยกตามตึก
- ถ้าไม่มีปัญหา ให้ส่งข้อความแจ้งว่าตรวจครบและไม่มีปัญหา

- โรงเรียนยังไม่มี LINE OA
- จะสร้าง LINE OA ใหม่สำหรับระบบและใช้ Messaging API
- เจ้าของ OA คือเจ้าของโปรเจกต์ และต้องเชิญ OA เข้ากลุ่มครูเวร
- ใช้เขตเวลา Asia/Bangkok
- admin (เจ้าของโปรเจกต์) เป็นผู้ดูแลปฏิทินวันเปิดเรียน/วันหยุด
- auto-holiday:
  - 16:30 แจ้งเตือน admin ทาง LINE ส่วนตัว หากไม่มีการตรวจเลยและไม่ใช่วันหยุด
  - 16:50 ตัดสินเป็น auto-holiday หากยังไม่มีการตรวจ
  - แจ้งเฉพาะ admin ไม่ส่งเข้ากลุ่มครูเวร
  - หากมีการตรวจภายหลัง ให้ยกเลิก auto-holiday และส่งสรุปย้อนหลังได้
- จบวัน (23:59) หากยังมีห้องที่ไม่ถูกตรวจ ให้แจ้ง admin ทาง LINE ส่วนตัว
- ระบบต้องบันทึก auto-holiday ไว้ให้ admin ตรวจสอบและแก้ไขได้

การนำไปใช้ (Phase 6):

- มี **สวิตช์เปิด/ปิดระบบ LINE** และ **โหมดทดสอบ (dry run)** ที่หน้า `/admin/notifications`
  ค่าเริ่มต้นคือปิด + ทดสอบ เพื่อไม่ให้ส่งข้อความระหว่างพัฒนา
- เปิด/ปิดแยก 4 รายการ (แจ้งเตือนครูเวร, สรุป, วันหยุดอัตโนมัติ, ปิดวัน) และตั้งเวลาได้จากหน้าเว็บ
- เก็บค่าในตาราง `app_settings` (service role เท่านั้น) โดยใช้ env เป็น fallback
- ตัวรันคือ `POST /api/notifications/run` ป้องกันด้วย `CRON_SECRET`
  เรียกด้วย `pg_cron` + `pg_net` ทุก 5 นาที (ทดแทน Edge Function ที่ยัง deploy ไม่ได้)
- กันส่งซ้ำด้วย `notification_log` unique `(sent_date, kind)` + การจองแบบ compare-and-swap
- สถานะ `dry_run` / `skipped` ไม่กินสิทธิ์ของวัน ระบบจะลองใหม่เมื่อพร้อม
- ปิดวันใช้เวลา 23:55 (ไม่ใช่ 23:59) เพื่อให้รอบ 5 นาทีทำงานทัน และ `finalize_day` เป็น idempotent
- `/api/line/webhook` ใช้ค้นหา Group ID / User ID โดยตรวจ `x-line-signature`

## 11.9 Out of Scope (MVP)

- ระบบหัวหน้าเวร
- การมอบหมายตึก/ชั้นแบบ Mission
- Student login
- การแจ้งซ่อมอุปกรณ์ (ไฟ แอร์ ฯลฯ)
- การระบุตัวนักเรียนรายบุคคล

## 11.10 Technical Decisions (Approved)

> อนุมัติโดยเจ้าของโปรเจกต์เมื่อ 2026-12-06

- Frontend: Next.js 16 (App Router) + TypeScript + Tailwind CSS
- Backend / Database / Auth / Storage: Supabase
- Hosting: Vercel
- LINE integration: Messaging API + LINE OA
- Authentication: Supabase Auth ด้วย email + password ภายใน โดยผู้ใช้กรอก **username** และ server แปลงเป็นบัญชี Auth ที่ผูกไว้
- ตารางเวลาแจ้งเตือน LINE: Supabase `pg_cron` + `pg_net` เรียก `POST /api/notifications/run` (ตรวจทุก 5 นาที, ป้องกันด้วย `CRON_SECRET`, กันส่งซ้ำด้วย `notification_log`) — เดิมอนุมัติเป็น Edge Function แต่ยัง deploy ไม่ได้ด้วยเครื่องมือปัจจุบัน จึงใช้ route handler ของ Next.js แทน
- คะแนน: เก็บเป็น ledger ในตาราง `score_entries`; อันดับ = ผลรวมคะแนนตามช่วงวันที่
- รูปหลักฐาน: bucket private + signed URL อายุสั้น (public ยังดูได้ผ่านหน้าเว็บ)
- ไลบรารีที่ใช้ต้องมีสัญญาอนุญาตชัดเจนและบันทึกใน `THIRD-PARTY.md`

> ห้ามเริ่ม implementation ของ Phase ถัดไปโดยไม่มีการอนุมัติขอบเขต

# 12. Domain Glossary

- ครูเวร: ครูที่ได้รับมอบหมายให้ตรวจห้องในวันนั้น
- ครูประจำชั้น: ครูที่ดูแลห้องเรียนหนึ่งห้อง
- การตรวจ: รอบตรวจห้องหลังเลิกเรียน 1 ครั้งต่อวัน
- ข้อผิดพลาด (violation): รายการที่ครูเวรยังไม่ได้ทำ เช่น ไม่ปิดแอร์
- หลักฐาน: รูปถ่าย 1 รูปต่อ 1 ข้อผิดพลาด

# 13. Requirement Change Log

| Date | Change |
|---|---|
| 2026-12-04 | ยืนยัน MVP สำหรับครูเวร, โครงสร้างตึก, รายการตรวจ, กติการูปหลักฐาน, การจัดอันดับ, รายงาน, LINE แจ้งเตือน |
| 2026-12-04 | เพิ่มแผนผังตึกพร้อมสถานะสีห้อง, ปุ่มห้องเรียบร้อย/เสร็จสิ้น, กล้องในระบบเท่านั้น, ไม่บันทึกรูปลงเครื่อง, เปิดรูปหลักฐานให้ public, ทุกห้องตรวจเท่ากัน |
| 2026-12-04 | กำหนดรหัสห้อง [ตึก][ชั้น][ห้อง 2 หลัก], แผนผังเป็น grid, 2 สถานะ, ถ่ายรูปแล้วเลือกปัญหาต่อได้, แก้ไขหลังเสร็จสิ้นได้, เพิ่ม UX Principles สำหรับผู้อายุ 60 ปี |
| 2026-12-04 | อนุมัติข้อแนะนำ: เพิ่มสถานะ "ตรวจไม่ได้", พรีวิวรูปก่อนบันทึก, แก้ไขเฉพาะวันเดียวกันพร้อม audit log, offline queue, UX accessibility |
| 2026-12-04 | ยืนยันตึก 4: 9 ชั้น × 4 ห้อง = 36 ห้อง รวมทั้งหมด 144 ห้อง |
| 2026-12-04 | ยืนยันอันดับรายสัปดาห์/รายเดือน/สะสมภาคเรียน, มี admin, โรงเรียนยังไม่มี LINE OA |
| 2026-12-04 | admin มีเพียงเจ้าของโปรเจกต์, สัปดาห์ จันทร์–ศุกร์, สร้าง LINE OA ใหม่โดยเจ้าของโปรเจกต์ |
| 2026-12-04 | ห้องที่ตรวจไม่ได้นับเป็นข้อผิดพลาด 1 ครั้ง |
| 2026-12-04 | เพิ่มนิยามรายการตรวจ 8 ข้อ, ใช้ปฏิทินโรงเรียนไทยมาตรฐาน |
| 2026-12-04 | รวมข้อโต๊ะเป็นข้อเดียว (7 ข้อ), พัดลมเพดาน, โต๊ะนักเรียน, ครูเวร 5–8 คน, คืนคะแนนเมื่ออุปกรณ์ชำรุด |
| 2026-12-05 | เพิ่มสรุปห้องที่มีปัญหาส่ง LINE OA ทุกวันเปิดเรียน 18:00 |
| 2026-12-05 | admin ดูแลปฏิทินวันเปิดเรียน/วันหยุด |
| 2026-12-05 | เพิ่ม auto-holiday เมื่อไม่มีการตรวจเลยใกล้ 18:00 |
| 2026-12-05 | กำหนดรูปแบบสรุป LINE เป็นข้อความ + ลิงก์ ไม่แนบรูป |
| 2026-12-05 | กำหนด auto-holiday 17:30 แจ้ง admin / 17:50 ตัดสิน / ยกเลิกได้เมื่อมีการตรวจภายหลัง |
| 2026-12-05 | เลื่อนสรุปเป็น 17:00, grace ถึง 17:30, auto-holiday 16:30/16:50, ไม่ระบุห้องที่ยังไม่ตรวจในข้อความ |
| 2026-12-05 | 17:30 ส่งสรุปเฉพาะเมื่อยังไม่ครบ; ถ้าครบก่อน 17:30 ให้ส่งทันทีเมื่อครบและไม่ทำงานที่ 17:30 |
| 2026-12-05 | ห้องไม่ถูกตรวจถึง 23:59 นับเป็นผิด 1 ครั้ง, เปิดตรวจถึง 23:59, นักเรียนร้องขอคืนคะแนนได้, จบวันแจ้ง admin |
| 2026-12-05 | นักเรียนยื่นคำร้องเองผ่าน public, แนบหลักฐาน, ภายใน 7 วัน, admin อนุมัติ, สถานะเห็นเฉพาะ admin |
| 2026-12-05 | ห้องเรียบร้อยบันทึกด้วย 1 แตะ; ปุ่ม "ห้องนี้เรียบร้อย" ซ่อนเมื่อมีปัญหา; เพิ่มปุ่มลบข้อผิดพลาดที่บันทึกผิด |
| 2026-12-05 | แตะห้องที่ยืนยันแล้วต้องยืนยันก่อนแก้ไข; ออกกลางทางโดยไม่บันทึกให้ทิ้งการแก้ไข |
| 2026-12-05 | แผนผังหน้าเดียว + แถบเลือกชั้น 1–9 ค้างบนจอ; หลังบันทึกห้องกลับไปชั้นเดิม |
| 2026-12-05 | เพิ่มหน้าแรกเลือกบทบาท (ครูเวร / นักเรียน) ก่อน login และระบุว่านักเรียนไม่ต้องเข้าสู่ระบบ |
| 2026-12-06 | อนุมัติ stack: Next.js 16 + Supabase + Vercel; auth ด้วย username ผ่าน Supabase Auth; LINE cron ด้วย pg_cron + Edge Function |
| 2026-12-06 | เริ่ม Phase 2: โครงแอปจริง, schema + seed 144 ห้อง, login, หน้าอันดับอ่านฐานข้อมูลจริง |
| 2026-12-06 | เปลี่ยนชื่อระบบจาก SRIS เป็น **SIS** (School Inspection System) ทุกไฟล์ |
| 2026-12-06 | หน้าอันดับรวมห้องที่อันดับร่วมไว้แถวเดียวกัน + หน้ารวมห้องของอันดับนั้น + ยื่นคำร้องขอคืนคะแนนจากหน้าห้องได้ (แนบรูป, ภายใน 7 วัน) |
| 2026-12-06 | Phase 3: แผนผังห้องรายตึก, บันทึกผลตรวจด้วยกล้องในระบบ, สถานะห้อง, แก้ไขผลตรวจพร้อม audit log, คิวอัปโหลดรูปเมื่อเน็ตหลุด |
| 2026-12-06 | ยืนยันกติกาคะแนน: **1 รูป = 1 ข้อ** ถ้าปัญหาเดียวกันมีหลายจุดให้ถ่ายหลายรูปและนับหลายข้อ |
| 2026-12-07 | Phase 5: หน้า admin ภาพรวม, อนุมัติ/ไม่อนุมัติคำร้องพร้อมคืนคะแนนอัตโนมัติ, จัดการบัญชีครู (สร้าง/ตั้งรหัสผ่าน/ปิดใช้งาน), รายงานสรุป + CSV/พิมพ์ PDF |
| 2026-12-07 | หน้าประวัติห้อง: วันที่ได้รับคืนคะแนนเต็มจำนวนแสดง "เรียบร้อย" และพับหลักฐานเดิมไว้ใน "ดูหลักฐานเดิม (คืนคะแนนแล้ว)" |
| 2026-12-07 | Phase 6: สวิตช์เปิด/ปิด LINE + โหมดทดสอบ, แจ้งเตือนครูเวร/สรุป/วันหยุดอัตโนมัติ/ปิดวัน, ปฏิทิน+ครูเวร, webhook ค้นหา Group ID, cron endpoint |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
