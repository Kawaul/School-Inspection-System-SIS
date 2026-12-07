"use client";

import { useActionState } from "react";
import { saveCalendarDay, type CalendarActionState } from "@/app/admin/calendar/actions";

export type CalendarKind = "auto" | "school" | "holiday" | "exam" | "event";

const OPTIONS: { value: CalendarKind; label: string; hint?: string }[] = [
  { value: "auto", label: "ใช้ค่าเริ่มต้น", hint: "จ.–ศ. = เปิดเรียน, ส.–อา. = หยุด" },
  { value: "school", label: "วันเปิดเรียน (บังคับ)", hint: "ใช้เมื่อวันเสาร์–อาทิตย์มีเรียนชดเชย" },
  { value: "holiday", label: "วันหยุด", hint: "ระบบจะไม่แจ้งเตือนและไม่นับคะแนน" },
  { value: "exam", label: "วันสอบ" },
  { value: "event", label: "วันกิจกรรม" },
];

export function CalendarDayForm({
  date,
  kind,
  note,
  isAuto,
}: {
  date: string;
  kind: CalendarKind;
  note: string;
  isAuto: boolean;
}) {
  const [state, action, pending] = useActionState<CalendarActionState, FormData>(
    saveCalendarDay,
    {},
  );

  return (
    <form action={action} className="stack" style={{ marginTop: 12 }}>
      <input type="hidden" name="date" value={date} />

      {isAuto ? (
        <p className="banner banner-warn">
          วันนี้ถูกตั้งเป็นวันหยุดอัตโนมัติ เพราะไม่มีการตรวจ หากต้องการให้เป็นวันเปิดเรียน
          ให้เลือก &quot;วันเปิดเรียน (บังคับ)&quot;
        </p>
      ) : null}

      <div className="choice-list">
        {OPTIONS.map((option) => (
          <label className="choice" key={option.value}>
            <input
              type="radio"
              name="kind"
              value={option.value}
              defaultChecked={kind === option.value}
            />
            <span>
              <strong>{option.label}</strong>
              {option.hint ? <span className="field-hint">{option.hint}</span> : null}
            </span>
          </label>
        ))}
      </div>

      <label className="field">
        <span>หมายเหตุ (ไม่บังคับ)</span>
        <input name="note" defaultValue={note} maxLength={200} placeholder="เช่น วันหยุดชดเชย" />
      </label>

      {state.error ? <p className="banner banner-danger">{state.error}</p> : null}
      {state.ok ? <p className="banner banner-success">{state.ok}</p> : null}

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "บันทึกปฏิทิน"}
      </button>
    </form>
  );
}
