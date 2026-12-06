"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error: string };

const LoginSchema = z.object({
  username: z.string().trim().min(3).max(32),
  password: z.string().min(1).max(200),
});

// ข้อความเดียวกันทั้งกรณีไม่มีผู้ใช้และรหัสผิด เพื่อไม่ให้เดาชื่อผู้ใช้ได้
const GENERIC_ERROR = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse({
    username: String(formData.get("username") ?? ""),
    password: String(formData.get("password") ?? ""),
  });

  if (!parsed.success) return { error: "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน" };

  const supabase = await createClient();
  const admin = createAdminClient();

  if (!supabase || !admin) {
    return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล กรุณาติดต่อผู้ดูแลระบบ" };
  }

  const username = parsed.data.username.toLowerCase();

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, is_active")
    .eq("username", username)
    .maybeSingle();

  if (profileError) return { error: "เชื่อมต่อฐานข้อมูลไม่ได้ กรุณาลองใหม่อีกครั้ง" };
  if (!profile || !profile.is_active) return { error: GENERIC_ERROR };

  const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
  if (userError || !userData.user?.email) return { error: GENERIC_ERROR };

  const { error } = await supabase.auth.signInWithPassword({
    email: userData.user.email,
    password: parsed.data.password,
  });

  if (error) return { error: GENERIC_ERROR };

  redirect("/inspect");
}
