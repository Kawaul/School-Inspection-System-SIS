"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitAppeal, type AppealState } from "./actions";

export type AppealOption = {
  id: string;
  label: string;
  status: "done" | "unavailable";
  violations: number;
};

const initialState: AppealState = {};

export function AppealForm({
  roomCode,
  options,
}: {
  roomCode: string;
  options: AppealOption[];
}) {
  const [state, formAction, pending] = useActionState(submitAppeal, initialState);

  if (state.reference) {
    return (
      <div className="card" style={{ marginTop: 14 }}>
        <p className="banner banner-success" role="status">
          ส่งคำร้องเรียบร้อยแล้ว
        </p>
        <p className="muted small" style={{ marginTop: 12 }}>
          เลขที่คำร้อง
        </p>
        <p className="reference">{state.reference}</p>
        <p className="muted small">
          เก็บเลขนี้ไว้ติดตามกับผู้ดูแลระบบ · สถานะคำร้องเห็นได้เฉพาะผู้ดูแลระบบ
        </p>
        <Link className="btn btn-outline" href={`/room/${roomCode}`} style={{ marginTop: 14 }}>
          กลับหน้าห้อง {roomCode}
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="card" style={{ marginTop: 14 }}>
      <input type="hidden" name="roomCode" value={roomCode} />

      <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8 }}>
          เลือกวันที่ต้องการขอคืนคะแนน
        </legend>
        <div className="choice-list">
          {options.map((option, index) => (
            <label className="choice" key={option.id}>
              <input
                type="radio"
                name="inspectionId"
                value={option.id}
                defaultChecked={index === 0}
                required
              />
              <span>
                <strong>{option.label}</strong>
                <span className="muted small" style={{ display: "block" }}>
                  {option.status === "unavailable"
                    ? "ตรวจไม่ได้ · 1 ครั้ง"
                    : `พบ ${option.violations} ข้อ`}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="field" style={{ marginTop: 18 }}>
        <span>เหตุผลที่ขอคืนคะแนน</span>
        <textarea
          name="reason"
          rows={4}
          minLength={10}
          maxLength={2000}
          required
          placeholder="อธิบายสาเหตุ เช่น แอร์ชำรุด ปิดไม่ได้ และแจ้งซ่อมแล้ว"
        />
      </label>

      <label className="field">
        <span>หลักฐาน (รูปภาพ 1 รูป)</span>
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required />
        <p className="muted small" style={{ marginTop: 6 }}>
          รองรับ JPG, PNG หรือ WEBP ขนาดไม่เกิน 5 MB
        </p>
      </label>

      {state.error ? (
        <p className="banner banner-danger" role="alert">
          {state.error}
        </p>
      ) : null}

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "กำลังส่งคำร้อง..." : "ส่งคำร้อง"}
      </button>
    </form>
  );
}
