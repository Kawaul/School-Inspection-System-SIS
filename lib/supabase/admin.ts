import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./env";

/**
 * Service role client — ใช้ได้เฉพาะฝั่ง server
 * ใช้สำหรับงานที่ผู้ใช้ทั่วไปไม่ควรทำได้ เช่น ค้นหา username ตอน login,
 * สร้างเลขที่คำร้อง, อ่านไฟล์คำร้อง, เรียก LINE
 */
export function createAdminClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL || !serviceKey) return null;

  return createSupabaseClient(SUPABASE_URL, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
