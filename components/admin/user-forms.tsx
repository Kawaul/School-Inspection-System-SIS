"use client";

import { useActionState } from "react";
import {
  createTeacherAccount,
  resetTeacherPassword,
  toggleTeacherActive,
  type UserActionState,
} from "@/app/admin/users/actions";

export function CreateTeacherForm() {
  const [state, action, pending] = useActionState<UserActionState, FormData>(
    createTeacherAccount,
    {},
  );

  return (
    <form action={action} className="stack" style={{ marginTop: 12 }}>
      <label className="field">
        <span>ชื่อผู้ใช้ (สำหรับเข้าสู่ระบบ)</span>
        <input
          name="username"
          required
          minLength={3}
          maxLength={32}
          autoCapitalize="none"
          autoCorrect="off"
          placeholder="เช่น teacher.somsri"
        />
      </label>
      <label className="field">
        <span>ชื่อที่แสดง</span>
        <input name="displayName" required minLength={2} maxLength={100} placeholder="เช่น ครูสมศรี" />
      </label>
      <label className="field">
        <span>รหัสผ่านเริ่มต้น</span>
        <input
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={200}
          autoComplete="new-password"
        />
      </label>
      <label className="field">
        <span>บทบาท</span>
        <select name="role" defaultValue="teacher">
          <option value="teacher">ครูเวร</option>
          <option value="admin">ผู้ดูแลระบบ</option>
        </select>
      </label>

      {state.error ? <p className="banner banner-danger">{state.error}</p> : null}
      {state.ok ? <p className="banner banner-success">{state.ok}</p> : null}

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "กำลังสร้างบัญชี…" : "สร้างบัญชี"}
      </button>
    </form>
  );
}

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState<UserActionState, FormData>(
    resetTeacherPassword,
    {},
  );

  return (
    <form action={action} className="stack" style={{ marginTop: 10 }}>
      <input type="hidden" name="userId" value={userId} />
      <label className="field">
        <span>รหัสผ่านใหม่</span>
        <input
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={200}
          autoComplete="new-password"
        />
      </label>
      {state.error ? <p className="banner banner-danger">{state.error}</p> : null}
      {state.ok ? <p className="banner banner-success">{state.ok}</p> : null}
      <button className="btn btn-outline" type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "ตั้งรหัสผ่านใหม่"}
      </button>
    </form>
  );
}

export function ToggleActiveButton({
  userId,
  active,
  disabled,
}: {
  userId: string;
  active: boolean;
  disabled?: boolean;
}) {
  return (
    <form action={toggleTeacherActive}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="nextActive" value={active ? "false" : "true"} />
      <button
        className={`btn ${active ? "btn-ghost" : "btn-outline"}`}
        type="submit"
        style={{ width: "auto", minHeight: 44 }}
        disabled={disabled}
      >
        {active ? "ปิดการใช้งาน" : "เปิดการใช้งาน"}
      </button>
    </form>
  );
}
