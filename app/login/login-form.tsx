"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";

const initialState: LoginState = { error: "" };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signIn, initialState);

  return (
    <form action={formAction} className="stack" noValidate>
      <label className="field">
        <span>ชื่อผู้ใช้</span>
        <input
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          placeholder="กรอกชื่อผู้ใช้"
          required
        />
      </label>

      <label className="field">
        <span>รหัสผ่าน</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="กรอกรหัสผ่าน"
          required
        />
      </label>

      {state.error ? (
        <p className="banner banner-danger" role="alert">
          {state.error}
        </p>
      ) : null}

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
      </button>
    </form>
  );
}
