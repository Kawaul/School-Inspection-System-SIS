"use server";

import { revalidatePath } from "next/cache";
import { adminProfileOrNull } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";

export type UserActionState = { error?: string; ok?: string };

const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;
/** อีเมลภายในสำหรับบัญชีที่สร้างจากระบบ (ผู้ใช้เข้าสู่ระบบด้วย username) */
const EMAIL_DOMAIN = "sis.local";

export async function createTeacherAccount(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const profile = await adminProfileOrNull();
  if (!profile) return { error: "ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่" };

  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "teacher") === "admin" ? "admin" : "teacher";

  if (!USERNAME_PATTERN.test(username)) {
    return { error: "ชื่อผู้ใช้ใช้ a-z, 0-9, จุด, ขีดกลาง หรือขีดล่าง ยาว 3–32 ตัวอักษร" };
  }
  if (displayName.length < 2 || displayName.length > 100) {
    return { error: "ชื่อที่แสดงต้องยาว 2–100 ตัวอักษร" };
  }
  if (password.length < 8) return { error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร" };
  if (password.length > 200) return { error: "รหัสผ่านยาวเกินไป" };

  const admin = createAdminClient();
  if (!admin) return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();

  if (existing) return { error: "ชื่อผู้ใช้นี้ถูกใช้แล้ว" };

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: `${username}@${EMAIL_DOMAIN}`,
    password,
    email_confirm: true,
    user_metadata: { username, display_name: displayName },
  });

  if (createError || !created.user) {
    return { error: "สร้างบัญชีไม่สำเร็จ (ชื่อผู้ใช้อาจซ้ำ) กรุณาลองใหม่" };
  }

  // trigger สร้างโปรไฟล์ให้แล้ว — ปรับชื่อ/บทบาทตามที่ผู้ดูแลเลือก
  const { error: profileError } = await admin
    .from("profiles")
    .update({ username, display_name: displayName, role, is_active: true })
    .eq("id", created.user.id);

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: "สร้างโปรไฟล์ไม่สำเร็จ กรุณาลองใหม่" };
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return { ok: `สร้างบัญชี ${username} เรียบร้อยแล้ว` };
}

export async function resetTeacherPassword(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const profile = await adminProfileOrNull();
  if (!profile) return { error: "ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่" };

  const userId = String(formData.get("userId") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!userId) return { error: "ไม่พบบัญชีที่ต้องการตั้งรหัสผ่าน" };
  if (password.length < 8) return { error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร" };
  if (password.length > 200) return { error: "รหัสผ่านยาวเกินไป" };

  const admin = createAdminClient();
  if (!admin) return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) return { error: "ตั้งรหัสผ่านใหม่ไม่สำเร็จ กรุณาลองใหม่" };

  return { ok: "ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว" };
}

export async function toggleTeacherActive(formData: FormData): Promise<void> {
  const profile = await adminProfileOrNull();
  if (!profile) return;

  const userId = String(formData.get("userId") ?? "").trim();
  const nextActive = String(formData.get("nextActive") ?? "") === "true";
  if (!userId || userId === profile.id) return;

  const admin = createAdminClient();
  if (!admin) return;

  const { error } = await admin
    .from("profiles")
    .update({ is_active: nextActive })
    .eq("id", userId);

  if (error) return;

  // เพิ่มความปลอดภัย: บัญชีที่ปิดใช้งานต้องล็อกอินไม่ได้อีก
  await admin.auth.admin.updateUserById(userId, {
    ban_duration: nextActive ? "none" : "876000h",
  });

  revalidatePath("/admin/users");
  revalidatePath("/admin");
}
