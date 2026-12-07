import { LineSettingsForm } from "@/components/admin/line-settings-form";
import { RunNowForm, SendTestForm, TestConnectionForm } from "@/components/admin/line-actions";
import { SetupNotice } from "@/components/ui/setup-notice";
import { fetchDiscoveredContacts, fetchRecentLogs, loadLineSettings } from "@/lib/data/line";
import { maskSecret, type LineSettings } from "@/lib/domain/line-settings";
import {
  NOTIFICATION_KIND_LABELS,
  type NotificationKind,
} from "@/lib/domain/notifications";
import { thaiDate } from "@/lib/domain/period";
import { missingCredentials, resolveLineCredentials } from "@/lib/line/credentials";
import { previewNotifications } from "@/lib/notifications/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE_URL } from "@/lib/supabase/env";

const LOG_STATUS_LABELS: Record<string, { label: string; className: string }> = {
  sent: { label: "ส่งแล้ว", className: "status-approved" },
  dry_run: { label: "ซ้อม (ไม่ส่งจริง)", className: "status-pending" },
  failed: { label: "ล้มเหลว", className: "status-rejected" },
  skipped: { label: "ข้าม", className: "status-rejected" },
  sending: { label: "กำลังส่ง", className: "status-pending" },
};

const BangkokTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function logStatus(payload: Record<string, unknown> | null): string {
  if (!payload) return "sent";
  return typeof payload.status === "string" ? payload.status : "sent";
}

export default async function AdminNotificationsPage() {
  const admin = createAdminClient();
  if (!admin) return <SetupNotice />;

  const [snapshot, preview, logs, contacts] = await Promise.all([
    loadLineSettings(admin),
    previewNotifications(),
    fetchRecentLogs(admin, 20),
    fetchDiscoveredContacts(admin),
  ]);

  const settings = snapshot.settings;
  const credentials = resolveLineCredentials(settings);
  const missing = missingCredentials(settings, credentials);
  const formSettings: LineSettings = { ...settings, channelAccessToken: "" };

  return (
    <>
      <div className="card" style={{ marginTop: 14 }}>
        <h1 style={{ fontSize: 24 }}>แจ้งเตือน LINE</h1>
        <p className="muted small">
          ระบบเริ่มต้นในสถานะปิดใช้งานและโหมดทดสอบ — ต้องเปิดเองเมื่อพร้อมใช้งานจริง
        </p>

        <div style={{ marginTop: 12 }}>
          {!snapshot.installed ? (
            <p className="banner banner-danger">
              ยังไม่ได้ติดตั้งตารางตั้งค่า — กรุณารันไฟล์{" "}
              <code>supabase/migrations/20261207120000_line_notifications.sql</code> ใน Supabase
              SQL Editor ก่อน ระบบจะยังส่งอะไรไม่ได้จนกว่าจะติดตั้งเสร็จ
            </p>
          ) : snapshot.error ? (
            <p className="banner banner-danger">{snapshot.error}</p>
          ) : !settings.enabled ? (
            <p className="banner banner-info">
              ระบบปิดอยู่ — ไม่มีการส่งข้อความใด ๆ ทั้งอัตโนมัติและ manual
            </p>
          ) : settings.dryRun ? (
            <p className="banner banner-warn">
              เปิดใช้งานในโหมดทดสอบ — ระบบบันทึกข้อความไว้ให้ตรวจ แต่ยังไม่ส่งจริง
              และไม่แก้ปฏิทินหรือคะแนน
            </p>
          ) : missing.length ? (
            <p className="banner banner-danger">
              ยังขาดการตั้งค่า: {missing.join(", ")} — ระบบจะบันทึกว่าข้าม ไม่ส่งจริง
            </p>
          ) : (
            <p className="banner banner-success">
              เปิดส่งจริงแล้ว — ข้อความจะออกตามเวลาที่ตั้งไว้ (เขตเวลาไทย)
            </p>
          )}
        </div>

        <p className="muted small" style={{ marginTop: 10 }}>
          {credentials.token
            ? `Token: ${maskSecret(credentials.token)}${settings.channelAccessToken ? "" : " (จาก env)"}`
            : "Token: ยังไม่ได้ตั้งค่า"}
          {" · "}
          {credentials.groupId ? "มี Group ID" : "ยังไม่มี Group ID"}
          {" · "}
          {credentials.adminUserId ? "มี User ID ผู้ดูแลระบบ" : "ยังไม่มี User ID ผู้ดูแลระบบ"}
        </p>
      </div>

      <h2 className="section-title">ตั้งค่าการเชื่อมต่อและเวลา</h2>
      <div className="card">
        <LineSettingsForm
          settings={formSettings}
          hasToken={Boolean(settings.channelAccessToken)}
          tokenHint={maskSecret(settings.channelAccessToken)}
          disabled={!snapshot.installed}
        />
      </div>

      <h2 className="section-title">หา Group ID / User ID อัตโนมัติ</h2>
      <div className="card stack">
        <p className="muted small">
          LINE ไม่มีหน้าจอให้คัดลอก Group ID ระบบจึงรับค่าจาก webhook
          เมื่อบอทถูกเชิญเข้ากลุ่มหรือมีคนพิมพ์หาบอท วิธีใช้:
        </p>
        <ol className="muted small" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
          <li>
            ตั้ง Webhook URL ใน LINE Developers Console เป็น{" "}
            <code>{SITE_URL}/api/line/webhook</code> (ต้องเป็น HTTPS ที่เข้าถึงจาก internet ได้)
          </li>
          <li>เปิด &quot;Use webhook&quot; และตั้ง <code>LINE_CHANNEL_SECRET</code> ใน .env.local</li>
          <li>เชิญบอทเข้ากลุ่มครูเวร แล้วพิมพ์ข้อความใดก็ได้ในกลุ่ม</li>
          <li>กลับมาหน้านี้ จะเห็น Group ID ให้คัดลอกไปวางด้านบน</li>
        </ol>

        {contacts.groups.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Group ID ที่พบ</th>
                  <th>เวลา</th>
                </tr>
              </thead>
              <tbody>
                {contacts.groups.map((contact) => (
                  <tr key={contact.id}>
                    <td>
                      <code>{contact.id}</code>
                    </td>
                    <td>{BangkokTime.format(new Date(contact.lastSeen))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="banner banner-info">ยังไม่พบ Group ID จาก webhook</p>
        )}

        {contacts.users.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>User ID ที่พบ</th>
                  <th>เวลา</th>
                </tr>
              </thead>
              <tbody>
                {contacts.users.map((contact) => (
                  <tr key={contact.id}>
                    <td>
                      <code>{contact.id}</code>
                    </td>
                    <td>{BangkokTime.format(new Date(contact.lastSeen))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="banner banner-info">
            ยังไม่พบ User ID — เพิ่มบอทเป็นเพื่อนแล้วส่งข้อความหาบอทจากบัญชี LINE ของผู้ดูแลระบบ
          </p>
        )}
      </div>

      <h2 className="section-title">ตรวจสอบและทดสอบ</h2>
      <div className="card stack">
        <RunNowForm />
        <TestConnectionForm />
        <SendTestForm
          disabled={!settings.enabled || settings.dryRun || missing.length > 0}
        />
        <p className="muted small">
          ปุ่มทดสอบจะไม่ทำงานในโหมดทดสอบ เพื่อกันข้อความหลุดเข้ากลุ่มโดยไม่ตั้งใจ
        </p>
      </div>

      <h2 className="section-title">ข้อความที่จะส่งในตอนนี้</h2>
      {preview && preview.dates.length ? (
        <div className="stack">
          {preview.dates.map(({ date, plan }) => (
            <div className="card" key={date}>
              <strong>
                {date === preview.today ? "วันนี้ · " : ""}
                {thaiDate(date)}
              </strong>
              {plan.note ? <p className="muted small">{plan.note}</p> : null}
              {plan.actions.length ? (
                <p className="muted small">
                  การทำงานอัตโนมัติ:{" "}
                  {plan.actions
                    .map((action) =>
                      action.type === "set_auto_holiday"
                        ? "ตั้งวันหยุดอัตโนมัติ"
                        : action.type === "cancel_auto_holiday"
                          ? "ยกเลิกวันหยุดอัตโนมัติ"
                          : "บันทึกคะแนนห้องที่ไม่ถูกตรวจ",
                    )
                    .join(" · ")}
                </p>
              ) : null}

              {plan.messages.length ? (
                plan.messages.map((message, index) => (
                  <div key={`${message.kind}-${index}`} style={{ marginTop: 12 }}>
                    <span
                      className={`status-badge ${
                        message.target === "admin" ? "status-pending" : "status-approved"
                      }`}
                    >
                      {message.target === "admin" ? "ส่งหาผู้ดูแลระบบ" : "ส่งเข้ากลุ่มครูเวร"}
                    </span>
                    <p className="muted small" style={{ marginTop: 4 }}>
                      {NOTIFICATION_KIND_LABELS[message.kind]} · {message.text.length} ตัวอักษร
                    </p>
                    <pre className="line-preview">{message.text}</pre>
                  </div>
                ))
              ) : (
                <p className="muted small" style={{ marginTop: 8 }}>
                  ยังไม่มีข้อความที่ถึงเวลาส่ง
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="banner banner-info">ยังไม่มีข้อมูลให้พรีวิว</p>
      )}

      <h2 className="section-title">ประวัติการแจ้งเตือนล่าสุด</h2>
      {logs?.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>วันที่</th>
                <th>เวลา</th>
                <th>รายการ</th>
                <th>สถานะ</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const status = logStatus(log.payload);
                const badge = LOG_STATUS_LABELS[status] ?? {
                  label: status,
                  className: "status-pending",
                };
                return (
                  <tr key={`${log.sent_date}-${log.kind}`}>
                    <td>{thaiDate(log.sent_date, false)}</td>
                    <td>{BangkokTime.format(new Date(log.sent_at))}</td>
                    <td>
                      {NOTIFICATION_KIND_LABELS[log.kind as NotificationKind] ?? log.kind}
                    </td>
                    <td>
                      <span className={`status-badge ${badge.className}`}>{badge.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="banner banner-info">ยังไม่มีประวัติการแจ้งเตือน</p>
      )}

      <p className="muted small">
        รายการที่เป็น &quot;ซ้อม&quot; หรือ &quot;ข้าม&quot; จะไม่ถูกนับว่าส่งแล้ว
        ระบบจะลองใหม่ในรอบถัดไปเมื่อปิดโหมดทดสอบหรือตั้งค่าครบแล้ว
        รายการที่ส่งจริงแล้วจะไม่ถูกส่งซ้ำ
      </p>
    </>
  );
}
