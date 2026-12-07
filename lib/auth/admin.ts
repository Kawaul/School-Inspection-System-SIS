import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SessionProfile = {
  id: string;
  username: string;
  displayName: string;
  role: "teacher" | "admin";
};

export type SessionResult =
  | { ok: true; profile: SessionProfile }
  | { ok: false; reason: "setup" | "anonymous" | "no-profile" };

/** อ่านโปรไฟล์ของผู้ใช้ที่ล็อกอินอยู่ (ใช้ได้เฉพาะฝั่ง server) */
export async function getSessionProfile(): Promise<SessionResult> {
  const supabase = await createClient();
  if (!supabase) return { ok: false, reason: "setup" };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: "anonymous" };

  const { data } = await supabase
    .from("profiles")
    .select("username, display_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!data) return { ok: false, reason: "no-profile" };

  return {
    ok: true,
    profile: {
      id: user.id,
      username: data.username as string,
      displayName: data.display_name as string,
      role: data.role === "admin" ? "admin" : "teacher",
    },
  };
}

/** ใช้ใน layout ของ /admin — เด้งออกถ้าไม่ใช่ admin */
export async function requireAdminProfile(): Promise<SessionProfile | null> {
  const session = await getSessionProfile();
  if (!session.ok) {
    if (session.reason === "anonymous") redirect("/login");
    return null;
  }
  if (session.profile.role !== "admin") redirect("/inspect");
  return session.profile;
}

/** ใช้ใน server action — คืน null แทนการ redirect เพื่อให้ส่งข้อความผิดพลาดกลับได้ */
export async function adminProfileOrNull(): Promise<SessionProfile | null> {
  const session = await getSessionProfile();
  return session.ok && session.profile.role === "admin" ? session.profile : null;
}
