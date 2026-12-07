import { timingSafeEqual } from "node:crypto";
import { runNotifications } from "@/lib/notifications/run";

/**
 * Endpoint สำหรับตัวตั้งเวลา (pg_cron + pg_net หรือ Vercel Cron)
 *
 * ต้องเรียกด้วย header: Authorization: Bearer <CRON_SECRET>
 * ถ้าไม่ได้ตั้ง CRON_SECRET ระบบจะปิด endpoint นี้ทันที (503)
 * เพื่อไม่ให้ใครกดยิงข้อความเข้ากลุ่มครูได้
 */

export const dynamic = "force-dynamic";

function readSecret(): string {
  return process.env.CRON_SECRET?.trim() ?? "";
}

function isAuthorized(request: Request, secret: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || !secret) return false;

  const provided = Buffer.from(token);
  const expected = Buffer.from(secret);
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

async function handle(request: Request) {
  const secret = readSecret();
  if (!secret) {
    return Response.json(
      { ok: false, error: "ยังไม่ได้ตั้งค่า CRON_SECRET" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  if (!isAuthorized(request, secret)) {
    return Response.json(
      { ok: false, error: "ไม่มีสิทธิ์เรียก endpoint นี้" },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  try {
    const result = await runNotifications(new Date(), { source: "cron" });
    return Response.json(result, {
      status: result.ok ? 200 : 500,
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    // ไม่ส่งรายละเอียดภายในออกไป และไม่ให้ endpoint ล้มทั้งรอบ
    console.error("notification run failed", error);
    return Response.json(
      { ok: false, error: "รันการแจ้งเตือนไม่สำเร็จ" },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}

export const GET = handle;
export const POST = handle;
