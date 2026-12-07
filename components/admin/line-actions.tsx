"use client";

import { useActionState } from "react";
import {
  runNotificationsNow,
  sendTestMessage,
  testLineConnection,
  type LineActionState,
} from "@/app/admin/notifications/actions";

function Feedback({ state }: { state: LineActionState }) {
  return (
    <>
      {state.error ? <p className="banner banner-danger">{state.error}</p> : null}
      {state.ok ? <p className="banner banner-success">{state.ok}</p> : null}
      {state.detail ? <p className="muted small">{state.detail}</p> : null}
    </>
  );
}

export function RunNowForm() {
  const [state, action, pending] = useActionState<LineActionState, FormData>(
    runNotificationsNow,
    {},
  );

  return (
    <form action={action} className="stack">
      <p style={{ fontWeight: 700 }}>ตรวจการแจ้งเตือนเดี๋ยวนี้</p>
      <p className="muted small">
        ใช้เมื่อสงสัยว่ารอบอัตโนมัติพลาด ระบบจะตรวจว่าถึงเวลาส่งอะไรหรือยัง
        และไม่ส่งซ้ำรายการที่ส่งไปแล้ว
      </p>
      <Feedback state={state} />
      <button className="btn btn-outline" type="submit" disabled={pending}>
        {pending ? "กำลังตรวจ…" : "ตรวจเดี๋ยวนี้"}
      </button>
    </form>
  );
}

export function TestConnectionForm() {
  const [state, action, pending] = useActionState<LineActionState, FormData>(
    testLineConnection,
    {},
  );

  return (
    <form action={action} className="stack">
      <p style={{ fontWeight: 700 }}>ทดสอบการเชื่อมต่อ LINE</p>
      <p className="muted small">ตรวจว่า token ใช้ได้ และได้ชื่อบอทกลับมา (ไม่ส่งข้อความ)</p>
      <Feedback state={state} />
      <button className="btn btn-outline" type="submit" disabled={pending}>
        {pending ? "กำลังตรวจสอบ…" : "ทดสอบการเชื่อมต่อ"}
      </button>
    </form>
  );
}

export function SendTestForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<LineActionState, FormData>(
    sendTestMessage,
    {},
  );

  return (
    <form
      action={action}
      className="stack"
      onSubmit={(event) => {
        if (!window.confirm("ส่งข้อความทดสอบเข้ากลุ่มครูเวรจริงหรือไม่?")) {
          event.preventDefault();
        }
      }}
    >
      <p style={{ fontWeight: 700 }}>ส่งข้อความทดสอบเข้ากลุ่ม</p>
      <p className="muted small">
        ส่งได้เฉพาะเมื่อปิดโหมดทดสอบและตั้งค่า token + Group ID ครบแล้วเท่านั้น
      </p>
      <Feedback state={state} />
      <button className="btn btn-outline" type="submit" disabled={pending || disabled}>
        {pending ? "กำลังส่ง…" : "ส่งข้อความทดสอบ"}
      </button>
    </form>
  );
}
