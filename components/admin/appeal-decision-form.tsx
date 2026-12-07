"use client";

import { useActionState } from "react";
import { decideAppeal, type AppealDecisionState } from "@/app/admin/appeals/actions";

export function AppealDecisionForm({ appealId }: { appealId: string }) {
  const [state, action, pending] = useActionState<AppealDecisionState, FormData>(decideAppeal, {});

  return (
    <form action={action} className="stack" style={{ marginTop: 12 }}>
      <input type="hidden" name="appealId" value={appealId} />
      <label className="field">
        <span>หมายเหตุการตัดสิน (ไม่บังคับ)</span>
        <textarea
          name="note"
          rows={2}
          maxLength={1000}
          placeholder="เช่น ตรวจสอบแล้วพบว่าแอร์ชำรุดจริง"
        />
      </label>
      {state.error ? <p className="banner banner-danger">{state.error}</p> : null}
      <div className="filter-row">
        <button
          className="btn btn-primary"
          type="submit"
          name="decision"
          value="approved"
          style={{ width: "auto", flex: 1 }}
          disabled={pending}
        >
          {pending ? "กำลังบันทึก…" : "อนุมัติและคืนคะแนน"}
        </button>
        <button
          className="btn btn-outline"
          type="submit"
          name="decision"
          value="rejected"
          style={{ width: "auto", flex: 1 }}
          disabled={pending}
        >
          ไม่อนุมัติ
        </button>
      </div>
    </form>
  );
}
