import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

/**
 * Client ฝั่ง server ที่อ่าน session จาก cookie
 * คืน null เมื่อยังไม่ได้ตั้งค่า Supabase เพื่อให้หน้าเว็บแสดงคำแนะนำได้
 */
export async function createClient() {
  if (!isSupabaseConfigured()) return null;

  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // เรียกจาก Server Component: ปล่อยให้ proxy.ts เป็นคน refresh cookie
        }
      },
    },
  });
}
