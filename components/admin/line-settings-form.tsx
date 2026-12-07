"use client";

import { useActionState } from "react";
import { saveLineConfiguration, type LineActionState } from "@/app/admin/notifications/actions";
import {
  LINE_FEATURES,
  LINE_FEATURE_INFO,
  LINE_TIME_KEYS,
  LINE_TIME_INFO,
  type LineSettings,
} from "@/lib/domain/line-settings";

type Props = {
  settings: LineSettings;
  hasToken: boolean;
  tokenHint: string;
  disabled: boolean;
};

export function LineSettingsForm({ settings, hasToken, tokenHint, disabled }: Props) {
  const [state, action, pending] = useActionState<LineActionState, FormData>(
    saveLineConfiguration,
    {},
  );

  return (
    <form action={action} className="stack">
      <label className="choice">
        <input type="checkbox" name="enabled" defaultChecked={settings.enabled} disabled={disabled} />
        <span>
          <strong>เปิดใช้งานระบบแจ้งเตือน LINE</strong>
          <span className="field-hint">
            ปิดสวิตช์นี้ = ระบบจะไม่ส่งและไม่บันทึกข้อความใด ๆ
          </span>
        </span>
      </label>

      <label className="choice">
        <input type="checkbox" name="dryRun" defaultChecked={settings.dryRun} disabled={disabled} />
        <span>
          <strong>โหมดทดสอบ (dry run)</strong>
          <span className="field-hint">
            เปิดไว้ = ระบบบันทึกข้อความไว้ให้ตรวจ แต่ไม่ส่งจริง และไม่แก้ปฏิทินหรือคะแนน
          </span>
        </span>
      </label>

      <label className="field">
        <span>Channel access token</span>
        <input
          name="channelAccessToken"
          type="password"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          placeholder={
            hasToken
              ? `บันทึกไว้แล้ว ${tokenHint} — เว้นว่างเพื่อใช้ค่าเดิม`
              : "วาง token จาก LINE Developers Console"
          }
        />
      </label>

      {hasToken ? (
        <label className="choice">
          <input type="checkbox" name="clearToken" disabled={disabled} />
          <span>ลบ token ที่บันทึกไว้</span>
        </label>
      ) : null}

      <label className="field">
        <span>Group ID ของกลุ่มครูเวร</span>
        <input
          name="groupTargetId"
          defaultValue={settings.groupTargetId}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          placeholder="ขึ้นต้นด้วย C"
        />
        <span className="field-hint">คัดลอกจาก LINE Developers หรือจาก log ของ webhook</span>
      </label>

      <label className="field">
        <span>User ID ของผู้ดูแลระบบ (รับข้อความส่วนตัว)</span>
        <input
          name="adminUserId"
          defaultValue={settings.adminUserId}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          placeholder="ขึ้นต้นด้วย U"
        />
        <span className="field-hint">
          ใช้รับแจ้งเตือนวันหยุดอัตโนมัติและห้องที่ยังไม่ตรวจ
        </span>
      </label>

      <div>
        <p style={{ fontWeight: 700, marginBottom: 8 }}>เปิด/ปิดแต่ละรายการ</p>
        <div className="choice-list">
          {LINE_FEATURES.map((key) => (
            <label className="choice" key={key}>
              <input
                type="checkbox"
                name={`feature_${key}`}
                defaultChecked={settings.features[key]}
                disabled={disabled}
              />
              <span>
                <strong>{LINE_FEATURE_INFO[key].label}</strong>
                <span className="field-hint">{LINE_FEATURE_INFO[key].description}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <p style={{ fontWeight: 700, marginBottom: 8 }}>เวลา (เขตเวลาไทย)</p>
        <div className="time-grid">
          {LINE_TIME_KEYS.map((key) => (
            <label className="field" key={key}>
              <span>{LINE_TIME_INFO[key].label}</span>
              <input
                type="time"
                name={`time_${key}`}
                defaultValue={settings.times[key]}
                required
                disabled={disabled}
              />
              <span className="field-hint">{LINE_TIME_INFO[key].description}</span>
            </label>
          ))}
        </div>
      </div>

      {state.error ? <p className="banner banner-danger">{state.error}</p> : null}
      {state.ok ? <p className="banner banner-success">{state.ok}</p> : null}

      <button className="btn btn-primary" type="submit" disabled={pending || disabled}>
        {pending ? "กำลังบันทึก…" : "บันทึกการตั้งค่า"}
      </button>
    </form>
  );
}
