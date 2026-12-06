"use server";

import { addDays, todayInBangkok } from "@/lib/domain/period";
import { isValidRoomCode } from "@/lib/domain/rooms";
import { createAdminClient } from "@/lib/supabase/admin";

export type AppealState = {
  error?: string;
  reference?: string;
};

const MAX_BYTES = 5 * 1024 * 1024;

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function makeReference(today: string) {
  const compact = today.replace(/-/g, "").slice(2);
  const random = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
  return `SIS-${compact}-${random}`;
}

export async function submitAppeal(
  _prev: AppealState,
  formData: FormData,
): Promise<AppealState> {
  const roomCode = String(formData.get("roomCode") ?? "").trim();
  const inspectionId = String(formData.get("inspectionId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const photo = formData.get("photo");

  if (!isValidRoomCode(roomCode)) return { error: "รหัสห้องไม่ถูกต้อง" };
  if (!inspectionId) return { error: "กรุณาเลือกวันที่ต้องการขอคืนคะแนน" };
  if (reason.length < 10) return { error: "กรุณาอธิบายเหตุผลอย่างน้อย 10 ตัวอักษร" };
  if (reason.length > 2000) return { error: "เหตุผลยาวเกินไป (ไม่เกิน 2,000 ตัวอักษร)" };

  if (!(photo instanceof File) || photo.size === 0) {
    return { error: "กรุณาแนบรูปหลักฐาน 1 รูป" };
  }
  if (photo.size > MAX_BYTES) return { error: "รูปใหญ่เกิน 5 MB" };

  const extension = MIME_EXT[photo.type];
  if (!extension) return { error: "รองรับเฉพาะรูป JPG, PNG หรือ WEBP" };

  const admin = createAdminClient();
  if (!admin) return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const today = todayInBangkok();
  const from = addDays(today, -6);

  const { data: inspection } = await admin
    .from("inspections")
    .select("id, room_code, inspection_date, status")
    .eq("id", inspectionId)
    .maybeSingle();

  if (!inspection || inspection.room_code !== roomCode) {
    return { error: "ไม่พบผลการตรวจที่เลือก" };
  }

  if (inspection.inspection_date < from || inspection.inspection_date > today) {
    return { error: "ยื่นคำร้องได้ภายใน 7 วันหลังการตรวจเท่านั้น" };
  }

  const { count } = await admin
    .from("violations")
    .select("id", { count: "exact", head: true })
    .eq("inspection_id", inspectionId);

  if (inspection.status !== "unavailable" && (count ?? 0) === 0) {
    return { error: "ผลการตรวจนี้ไม่มีข้อผิดพลาดให้ขอคืนคะแนน" };
  }

  const { data: existing } = await admin
    .from("appeals")
    .select("id")
    .eq("inspection_id", inspectionId)
    .in("status", ["pending", "approved"])
    .maybeSingle();

  if (existing) return { error: "ผลการตรวจนี้มีคำร้องอยู่แล้ว" };

  const reference = makeReference(today);
  const path = `${roomCode}/${reference}.${extension}`;

  const { error: uploadError } = await admin.storage
    .from("appeals")
    .upload(path, photo, { contentType: photo.type, upsert: false });

  if (uploadError) return { error: "อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่" };

  const { data: appeal, error: insertError } = await admin
    .from("appeals")
    .insert({ reference, room_code: roomCode, inspection_id: inspectionId, reason })
    .select("id")
    .single();

  if (insertError || !appeal) {
    await admin.storage.from("appeals").remove([path]);
    return { error: "บันทึกคำร้องไม่สำเร็จ กรุณาลองใหม่" };
  }

  const { error: fileError } = await admin.from("appeal_files").insert({
    appeal_id: appeal.id,
    path,
    mime: photo.type,
    size_bytes: photo.size,
  });

  if (fileError) {
    await admin.from("appeals").delete().eq("id", appeal.id);
    await admin.storage.from("appeals").remove([path]);
    return { error: "บันทึกหลักฐานไม่สำเร็จ กรุณาลองใหม่" };
  }

  return { reference };
}
