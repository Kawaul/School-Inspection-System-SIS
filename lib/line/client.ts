/**
 * LINE Messaging API client
 *
 * ข้อกำหนดสำคัญ:
 * - ห้ามให้ token หรือข้อความลับหลุดออกไปใน error message
 * - ต้องมี timeout เพื่อไม่ให้ server action ค้าง
 * - บอกให้ชัดว่า error แบบไหน "ลองใหม่ได้" (429/5xx/network)
 */

const LINE_API = "https://api.line.me/v2/bot";

export type LinePushResult =
  | { ok: true; messageId: string | null }
  | { ok: false; status: number; message: string; retryable: boolean };

export type LineBotInfo =
  | { ok: true; displayName: string; basicId: string }
  | { ok: false; status: number; message: string };

function readableStatus(status: number): string {
  switch (status) {
    case 400:
      return "LINE ปฏิเสธคำขอ (รูปแบบข้อความหรือปลายทางไม่ถูกต้อง)";
    case 401:
      return "token ของ LINE ไม่ถูกต้องหรือหมดอายุ";
    case 403:
      return "บอทไม่มีสิทธิ์ส่งเข้ากลุ่มนี้ (ยังไม่ได้เชิญ OA เข้ากลุ่ม)";
    case 404:
      return "ไม่พบปลายทางที่ระบุ";
    case 429:
      return "ส่งถี่เกินกำหนด LINE ให้รอแล้วลองใหม่";
    default:
      return status >= 500 ? "เซิร์ฟเวอร์ LINE ขัดข้อง" : `LINE ตอบกลับสถานะ ${status}`;
  }
}

function safeDetail(body: string): string {
  const cleaned = body.replace(/\s+/g, " ").trim();
  return cleaned.length > 200 ? `${cleaned.slice(0, 200)}…` : cleaned;
}

export async function pushTextMessage(input: {
  token: string;
  to: string;
  text: string;
  timeoutMs?: number;
}): Promise<LinePushResult> {
  try {
    const response = await fetch(`${LINE_API}/message/push`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${input.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        to: input.to,
        messages: [{ type: "text", text: input.text }],
      }),
      signal: AbortSignal.timeout(input.timeoutMs ?? 10_000),
      cache: "no-store",
    });

    if (response.ok) {
      const body = (await response.json().catch(() => null)) as {
        sentMessages?: { id?: string }[];
      } | null;
      return { ok: true, messageId: body?.sentMessages?.[0]?.id ?? null };
    }

    const detail = safeDetail(await response.text().catch(() => ""));
    return {
      ok: false,
      status: response.status,
      message: [readableStatus(response.status), detail].filter(Boolean).join(" — "),
      retryable: response.status === 429 || response.status >= 500,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "เชื่อมต่อ LINE ไม่ได้";
    return {
      ok: false,
      status: 0,
      message: `เชื่อมต่อ LINE ไม่ได้: ${message}`,
      retryable: true,
    };
  }
}

/** ตรวจ token ว่าใช้ได้ และได้ชื่อบอทกลับมา (ใช้ในปุ่ม "ทดสอบการเชื่อมต่อ") */
export async function getBotInfo(token: string, timeoutMs = 10_000): Promise<LineBotInfo> {
  try {
    const response = await fetch(`${LINE_API}/info`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });

    if (response.ok) {
      const body = (await response.json().catch(() => null)) as {
        displayName?: string;
        basicId?: string;
      } | null;
      return {
        ok: true,
        displayName: body?.displayName ?? "ไม่ทราบชื่อ",
        basicId: body?.basicId ?? "",
      };
    }

    const detail = safeDetail(await response.text().catch(() => ""));
    return {
      ok: false,
      status: response.status,
      message: [readableStatus(response.status), detail].filter(Boolean).join(" — "),
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      message: `เชื่อมต่อ LINE ไม่ได้: ${error instanceof Error ? error.message : "ไม่ทราบสาเหตุ"}`,
    };
  }
}
