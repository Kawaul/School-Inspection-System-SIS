"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminProfileOrNull } from "@/lib/auth/admin";
import { creditForInspection } from "@/lib/domain/appeals";
import { createAdminClient } from "@/lib/supabase/admin";

export type AppealDecisionState = { error?: string };

export async function decideAppeal(
  _prev: AppealDecisionState,
  formData: FormData,
): Promise<AppealDecisionState> {
  const profile = await adminProfileOrNull();
  if (!profile) return { error: "ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่" };

  const appealId = String(formData.get("appealId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!appealId) return { error: "ไม่พบคำร้องที่ต้องการตัดสิน" };
  if (decision !== "approved" && decision !== "rejected") {
    return { error: "กรุณาเลือกอนุมัติหรือไม่อนุมัติ" };
  }
  if (note.length > 1000) return { error: "หมายเหตุยาวเกินไป (ไม่เกิน 1,000 ตัวอักษร)" };

  const admin = createAdminClient();
  if (!admin) return { error: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูล" };

  const { data: appeal, error: appealError } = await admin
    .from("appeals")
    .select("id, status, room_code, inspection_id")
    .eq("id", appealId)
    .maybeSingle();

  if (appealError) return { error: "เชื่อมต่อฐานข้อมูลไม่ได้ กรุณาลองใหม่" };
  if (!appeal) return { error: "ไม่พบคำร้องนี้" };
  if (appeal.status !== "pending") return { error: "คำร้องนี้ถูกตัดสินไปแล้ว" };

  const decidedAt = new Date().toISOString();

  if (decision === "rejected") {
    const { error } = await admin
      .from("appeals")
      .update({
        status: "rejected",
        decided_by: profile.id,
        decided_at: decidedAt,
        decision_note: note || null,
      })
      .eq("id", appealId)
      .eq("status", "pending");

    if (error) return { error: "บันทึกผลการตัดสินไม่สำเร็จ กรุณาลองใหม่" };

    finish(appeal.room_code);
    redirect("/admin/appeals?status=pending&done=rejected");
  }

  // อนุมัติ: คืนคะแนนตามที่ถูกหักจริงของผลตรวจนั้น
  const { data: inspection, error: inspectionError } = await admin
    .from("inspections")
    .select("id, room_code, inspection_date, status")
    .eq("id", appeal.inspection_id)
    .maybeSingle();

  if (inspectionError || !inspection) {
    return { error: "ไม่พบผลการตรวจของคำร้องนี้" };
  }

  const [{ data: scores }, { count: violationCount }] = await Promise.all([
    admin
      .from("score_entries")
      .select("points")
      .eq("inspection_id", inspection.id)
      .in("source", ["inspection", "unavailable"]),
    admin
      .from("violations")
      .select("id", { count: "exact", head: true })
      .eq("inspection_id", inspection.id),
  ]);

  const chargedPoints =
    scores && scores.length
      ? scores.reduce((total, row) => total + Number(row.points), 0)
      : null;

  const credit = creditForInspection({
    status: inspection.status === "unavailable" ? "unavailable" : "done",
    chargedPoints,
    violationCount: violationCount ?? 0,
  });

  if (credit <= 0) {
    return { error: "ผลการตรวจนี้ไม่มีคะแนนให้คืน (อาจถูกคืนไปแล้ว)" };
  }

  // กันคืนซ้ำด้วย unique index บน score_entries.appeal_id
  const { error: creditError } = await admin.from("score_entries").insert({
    room_code: inspection.room_code,
    entry_date: inspection.inspection_date,
    points: -credit,
    source: "appeal_credit",
    appeal_id: appeal.id,
  });

  if (creditError) {
    return { error: "คืนคะแนนไม่สำเร็จ (อาจมีการอนุมัติซ้ำ) กรุณาตรวจสอบอีกครั้ง" };
  }

  const { data: updated, error: updateError } = await admin
    .from("appeals")
    .update({
      status: "approved",
      decided_by: profile.id,
      decided_at: decidedAt,
      decision_note: note || null,
    })
    .eq("id", appealId)
    .eq("status", "pending")
    .select("id");

  if (updateError || !updated?.length) {
    // ย้อนรายการคืนคะแนน เพื่อไม่ให้คะแนนถูกคืนโดยไม่มีคำร้องที่อนุมัติ
    await admin.from("score_entries").delete().eq("appeal_id", appeal.id);
    return { error: "บันทึกผลการตัดสินไม่สำเร็จ กรุณาลองใหม่" };
  }

  finish(inspection.room_code);
  redirect("/admin/appeals?status=pending&done=approved");
}

function finish(roomCode: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/appeals");
  revalidatePath("/ranking");
  revalidatePath(`/room/${roomCode}`);
}
