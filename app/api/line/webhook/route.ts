import { createHmac, timingSafeEqual } from "node:crypto";
import { recordDiscoveredContact } from "@/lib/data/line";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * LINE webhook — ใช้เพียงเพื่อ "ค้นหา" Group ID และ User ID
 *
 * ผู้ดูแลระบบไม่สามารถคัดลอก Group ID จากที่ไหนได้โดยตรง จึงต้องให้ LINE
 * ส่ง event มาที่ endpoint นี้ตอนที่บอทถูกเชิญเข้ากลุ่มหรือมีคนพิมพ์ในกลุ่ม
 *
 * ความปลอดภัย:
 * - ต้องตรวจ x-line-signature ด้วย LINE_CHANNEL_SECRET ทุกครั้ง
 * - ถ้ายังไม่ได้ตั้ง secret จะปิด endpoint (503)
 * - ไม่บันทึกเนื้อหาข้อความ เก็บเฉพาะ id + ชื่อที่แสดง
 */

export const dynamic = "force-dynamic";

type LineSource = {
  type?: string;
  groupId?: string;
  roomId?: string;
  userId?: string;
};

type LineEvent = {
  type?: string;
  source?: LineSource;
};

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  const secret = process.env.LINE_CHANNEL_SECRET?.trim() ?? "";
  if (!secret) {
    return Response.json({ ok: false }, { status: 503 });
  }

  const body = await request.text();
  const signature = request.headers.get("x-line-signature") ?? "";
  const expected = createHmac("sha256", secret).update(body).digest("base64");

  if (!safeEqual(signature, expected)) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false }, { status: 503 });

  let events: LineEvent[] = [];
  try {
    const parsed = JSON.parse(body) as { events?: LineEvent[] };
    events = Array.isArray(parsed.events) ? parsed.events : [];
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  for (const event of events) {
    const source = event.source;
    if (!source) continue;

    if (source.type === "group" && source.groupId) {
      await recordDiscoveredContact(admin, "group", source.groupId, "กลุ่ม LINE");
    } else if (source.type === "room" && source.roomId) {
      await recordDiscoveredContact(admin, "group", source.roomId, "ห้องแชทหลายคน");
    } else if (source.type === "user" && source.userId) {
      await recordDiscoveredContact(admin, "user", source.userId, "ผู้ใช้ LINE");
    }
  }

  return Response.json({ ok: true });
}
