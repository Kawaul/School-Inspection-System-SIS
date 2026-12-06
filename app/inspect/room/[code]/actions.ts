"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UNAVAILABLE_REASONS, isViolationType } from "@/lib/domain/checklist";
import { isEvidencePath } from "@/lib/domain/inspection";
import { todayInBangkok } from "@/lib/domain/period";
import { isValidRoomCode, parseRoomCode } from "@/lib/domain/rooms";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const ViolationSchema = z.object({
  type: z.string().max(20),
  path: z.string().min(1).max(400),
});

const SaveSchema = z.object({
  roomCode: z.string().max(4),
  mode: z.enum(["done", "unavailable"]),
  reason: z.string().max(200).optional(),
  violations: z.array(ViolationSchema).max(30),
});

export type SaveResult = { ok: true } | { ok: false; error: string };

/**
 * บันทึกหรือแก้ไขผลการตรวจของวันนี้
 * - ครูต้อง login และเป็นเจ้าของผลตรวจเดิม (ถ้ามี)
 * - รูปต้องอยู่ใน path ของวันนี้และห้องนี้เท่านั้น
 * - trigger ในฐานข้อมูลคำนวณคะแนนและ audit log ให้อัตโนมัติ
 */
export async function saveInspection(input: unknown): Promise<SaveResult> {
  const parsed = SaveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ข้อมูลไม่ถูกต้อง" };

  const { roomCode, mode, reason, violations } = parsed.data;
  if (!isValidRoomCode(roomCode)) return { ok: false, error: "รหัสห้องไม่ถูกต้อง" };

  const today = todayInBangkok();

  if (mode === "unavailable") {
    if (!reason || !(UNAVAILABLE_REASONS as readonly string[]).includes(reason)) {
      return { ok: false, error: "กรุณาเลือกเหตุผลที่ตรวจไม่ได้" };
    }
    if (violations.length > 0) {
      return { ok: false, error: "ห้องที่ตรวจไม่ได้ต้องไม่มีข้อผิดพลาด" };
    }
  }

  for (const item of violations) {
    if (!isViolationType(item.type)) return { ok: false, error: "ประเภทปัญหายังไม่ถูกต้อง" };
    if (!isEvidencePath(item.path, today, roomCode)) {
      return { ok: false, error: "รูปหลักฐานไม่ถูกต้อง" };
    }
  }

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "กรุณาเข้าสู่ระบบใหม่" };

  const { data: existing } = await supabase
    .from("inspections")
    .select("id, inspected_by")
    .eq("room_code", roomCode)
    .eq("inspection_date", today)
    .maybeSingle();

  if (existing && existing.inspected_by !== user.id) {
    return { ok: false, error: "ผลการตรวจวันนี้ถูกบันทึกโดยครูคนอื่น" };
  }

  let inspectionId = existing?.id as string | undefined;
  const unavailableReason = mode === "unavailable" ? reason ?? null : null;

  if (inspectionId) {
    const { error } = await supabase
      .from("inspections")
      .update({ status: mode, unavailable_reason: unavailableReason })
      .eq("id", inspectionId);

    if (error) return { ok: false, error: "บันทึกผลการตรวจไม่สำเร็จ กรุณาลองใหม่" };
  } else {
    const { data, error } = await supabase
      .from("inspections")
      .insert({
        room_code: roomCode,
        inspection_date: today,
        status: mode,
        unavailable_reason: unavailableReason,
        inspected_by: user.id,
      })
      .select("id")
      .single();

    if (error || !data) return { ok: false, error: "บันทึกผลการตรวจไม่สำเร็จ กรุณาลองใหม่" };
    inspectionId = data.id as string;
  }

  const { data: current } = await supabase
    .from("violations")
    .select("id, photo_path")
    .eq("inspection_id", inspectionId);

  const wanted = new Set(violations.map((item) => item.path));
  const existingPaths = new Set((current ?? []).map((item) => item.photo_path));

  const toDelete = (current ?? [])
    .filter((item) => !wanted.has(item.photo_path))
    .map((item) => item.id);
  const toInsert = violations.filter((item) => !existingPaths.has(item.path));

  const removedPaths = (current ?? [])
    .filter((item) => !wanted.has(item.photo_path))
    .map((item) => item.photo_path);

  if (toDelete.length) {
    const { error } = await supabase.from("violations").delete().in("id", toDelete);
    if (error) return { ok: false, error: "ลบข้อผิดพลาดเดิมไม่สำเร็จ" };
  }

  // ลบรูปที่ไม่ได้ใช้แล้วออกจาก Storage เพื่อไม่ให้เปลืองพื้นที่ (ไม่ทำให้การบันทึกล้มเหลว)
  const removable = removedPaths.filter((path) => isEvidencePath(path, today, roomCode));
  if (removable.length) {
    const admin = createAdminClient();
    if (admin) await admin.storage.from("evidence").remove(removable);
  }

  if (toInsert.length) {
    const { error } = await supabase.from("violations").insert(
      toInsert.map((item) => ({
        inspection_id: inspectionId,
        type: item.type,
        photo_path: item.path,
      })),
    );
    if (error) return { ok: false, error: "บันทึกข้อผิดพลาดไม่สำเร็จ" };
  }

  const parts = parseRoomCode(roomCode);
  revalidatePath("/inspect");
  if (parts) revalidatePath(`/inspect/building/${parts.building}`);
  revalidatePath(`/inspect/room/${roomCode}`);
  revalidatePath("/ranking");

  return { ok: true };
}
