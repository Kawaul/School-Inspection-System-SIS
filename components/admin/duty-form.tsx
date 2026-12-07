"use client";

import { useActionState } from "react";
import { saveDuty, type CalendarActionState } from "@/app/admin/calendar/actions";
import type { TeacherOption } from "@/lib/data/line";

export function DutyForm({
  date,
  teachers,
  selected,
}: {
  date: string;
  teachers: TeacherOption[];
  selected: string[];
}) {
  const [state, action, pending] = useActionState<CalendarActionState, FormData>(saveDuty, {});

  if (!teachers.length) {
    return (
      <p className="banner banner-info">
        ยังไม่มีบัญชีครูที่ใช้งานอยู่ — เพิ่มบัญชีที่หน้าบัญชีครูก่อน
      </p>
    );
  }

  return (
    <form action={action} className="stack" style={{ marginTop: 12 }}>
      <input type="hidden" name="date" value={date} />

      <div className="choice-list">
        {teachers.map((teacher) => (
          <label className="choice" key={teacher.id}>
            <input
              type="checkbox"
              name="teacherIds"
              value={teacher.id}
              defaultChecked={selected.includes(teacher.id)}
            />
            <span>
              <strong>{teacher.displayName}</strong>
              <span className="field-hint">@{teacher.username}</span>
            </span>
          </label>
        ))}
      </div>

      {state.error ? <p className="banner banner-danger">{state.error}</p> : null}
      {state.ok ? <p className="banner banner-success">{state.ok}</p> : null}

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "บันทึกครูเวรของวันนี้"}
      </button>
    </form>
  );
}
