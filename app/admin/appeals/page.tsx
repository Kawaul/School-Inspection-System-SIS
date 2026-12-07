import Link from "next/link";
import { SetupNotice } from "@/components/ui/setup-notice";
import { AppealStatusBadge, type AppealStatus } from "@/components/admin/appeal-status";
import { AppealDecisionForm } from "@/components/admin/appeal-decision-form";
import { checklistItem } from "@/lib/domain/checklist";
import { thaiDate } from "@/lib/domain/period";
import { BUILDINGS, parseRoomCode } from "@/lib/domain/rooms";
import { createAdminClient } from "@/lib/supabase/admin";

type SearchParams = Promise<{ status?: string; done?: string }>;

const TABS: { id: AppealStatus | "all"; label: string }[] = [
  { id: "pending", label: "รออนุมัติ" },
  { id: "approved", label: "อนุมัติแล้ว" },
  { id: "rejected", label: "ไม่อนุมัติ" },
  { id: "all", label: "ทั้งหมด" },
];

type AppealRow = {
  id: string;
  reference: string;
  room_code: string;
  reason: string;
  status: AppealStatus;
  created_at: string;
  decided_at: string | null;
  decision_note: string | null;
  inspection_id: string;
  inspections: { inspection_date: string; status: "done" | "unavailable" } | null;
  appeal_files: { path: string; mime: string }[];
};

type ViolationRow = {
  inspection_id: string;
  type: string;
  photo_path: string;
};

function normalizeStatus(value: string | undefined): AppealStatus | "all" {
  return value === "pending" || value === "approved" || value === "rejected" || value === "all"
    ? value
    : "pending";
}

function statusHref(status: AppealStatus | "all") {
  return `/admin/appeals?status=${status}`;
}

export default async function AdminAppealsPage({ searchParams }: { searchParams: SearchParams }) {
  const { status: statusParam, done } = await searchParams;
  const status = normalizeStatus(statusParam);

  const admin = createAdminClient();
  if (!admin) return <SetupNotice />;

  const baseQuery = admin
    .from("appeals")
    .select(
      "id, reference, room_code, reason, status, created_at, decided_at, decision_note, inspection_id, inspections(inspection_date, status), appeal_files(path, mime)",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  const filtered = status === "all" ? baseQuery : baseQuery.eq("status", status);

  const [{ data: appealData }, ...countResults] = await Promise.all([
    filtered,
    ...(["pending", "approved", "rejected"] as const).map((value) =>
      admin.from("appeals").select("id", { count: "exact", head: true }).eq("status", value),
    ),
  ]);

  const counts: Record<AppealStatus, number> = {
    pending: countResults[0]?.count ?? 0,
    approved: countResults[1]?.count ?? 0,
    rejected: countResults[2]?.count ?? 0,
  };

  const appeals = (appealData ?? []) as unknown as AppealRow[];
  const inspectionIds = appeals.map((appeal) => appeal.inspection_id);

  const { data: violationData } = inspectionIds.length
    ? await admin
        .from("violations")
        .select("inspection_id, type, photo_path")
        .in("inspection_id", inspectionIds)
    : { data: [] as ViolationRow[] };

  const violationsByInspection = new Map<string, ViolationRow[]>();
  for (const row of (violationData ?? []) as ViolationRow[]) {
    const list = violationsByInspection.get(row.inspection_id) ?? [];
    list.push(row);
    violationsByInspection.set(row.inspection_id, list);
  }

  const appealPaths = appeals.flatMap((appeal) =>
    appeal.appeal_files.map((file) => file.path),
  );
  const evidencePaths = [...violationsByInspection.values()].flatMap((rows) =>
    rows.map((row) => row.photo_path),
  );

  const [appealUrls, evidenceUrls] = await Promise.all([
    appealPaths.length
      ? admin.storage.from("appeals").createSignedUrls(appealPaths, 3600)
      : Promise.resolve({ data: [] as { path: string | null; signedUrl: string | null }[] }),
    evidencePaths.length
      ? admin.storage.from("evidence").createSignedUrls(evidencePaths, 3600)
      : Promise.resolve({ data: [] as { path: string | null; signedUrl: string | null }[] }),
  ]);

  const appealUrlMap = new Map<string, string>();
  for (const item of appealUrls.data ?? []) {
    if (item.path && item.signedUrl) appealUrlMap.set(item.path, item.signedUrl);
  }
  const evidenceUrlMap = new Map<string, string>();
  for (const item of evidenceUrls.data ?? []) {
    if (item.path && item.signedUrl) evidenceUrlMap.set(item.path, item.signedUrl);
  }

  return (
    <>
      <div className="card" style={{ marginTop: 14 }}>
        <h1 style={{ fontSize: 24 }}>คำร้องขอคืนคะแนน</h1>
        <p className="muted small">
          นักเรียนยื่นได้ภายใน 7 วันหลังการตรวจ · สถานะคำร้องเห็นเฉพาะผู้ดูแลระบบ
        </p>
      </div>

      {done === "approved" ? (
        <p className="banner banner-success" style={{ marginTop: 12 }}>
          อนุมัติคำร้องและคืนคะแนนเรียบร้อยแล้ว
        </p>
      ) : null}
      {done === "rejected" ? (
        <p className="banner banner-info" style={{ marginTop: 12 }}>
          บันทึกผลว่าไม่อนุมัติแล้ว
        </p>
      ) : null}

      <nav className="tabs" style={{ marginTop: 14 }} aria-label="กรองสถานะคำร้อง">
        {TABS.map((tab) => {
          const count = tab.id === "all" ? undefined : counts[tab.id];
          const active = tab.id === status;
          return (
            <Link
              key={tab.id}
              href={statusHref(tab.id)}
              className={`chip${active ? " chip-active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              {tab.label}
              {count !== undefined ? ` (${count})` : ""}
            </Link>
          );
        })}
      </nav>

      {appeals.length === 0 ? (
        <p className="banner banner-info" style={{ marginTop: 14 }}>
          ไม่มีคำร้องในสถานะนี้
        </p>
      ) : (
        <div className="stack" style={{ marginTop: 14 }}>
          {appeals.map((appeal) => {
            const parts = parseRoomCode(appeal.room_code);
            const violations = violationsByInspection.get(appeal.inspection_id) ?? [];
            const photos = appeal.appeal_files
              .map((file) => ({ path: file.path, url: appealUrlMap.get(file.path) }))
              .filter((item) => item.url);

            return (
              <article className="card" id={`appeal-${appeal.id}`} key={appeal.id}>
                <div className="filter-row" style={{ justifyContent: "space-between" }}>
                  <strong style={{ fontSize: 20 }}>ห้อง {appeal.room_code}</strong>
                  <AppealStatusBadge status={appeal.status} />
                </div>
                <p className="muted small" style={{ marginTop: 2 }}>
                  เลขที่ {appeal.reference} ·{" "}
                  {appeal.inspections ? thaiDate(appeal.inspections.inspection_date) : "-"} ·{" "}
                  {parts ? `${BUILDINGS[parts.building].name} ชั้น ${parts.floor}` : ""}
                </p>

                <p style={{ marginTop: 12, whiteSpace: "pre-wrap" }}>{appeal.reason}</p>

                {photos.length ? (
                  <>
                    <h2 className="section-title" style={{ marginTop: 14, fontSize: 17 }}>
                      หลักฐานจากผู้ยื่นคำร้อง
                    </h2>
                    <div className="evidence-grid">
                      {photos.map((photo) => (
                        <figure className="evidence-item" key={photo.path}>
                          <a href={photo.url ?? undefined} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              className="evidence-photo"
                              src={photo.url ?? ""}
                              alt={`หลักฐานคำร้อง ${appeal.reference}`}
                              loading="lazy"
                            />
                          </a>
                          <figcaption className="small muted">เปิดรูปเต็ม</figcaption>
                        </figure>
                      ))}
                    </div>
                  </>
                ) : null}

                <h2 className="section-title" style={{ marginTop: 14, fontSize: 17 }}>
                  ผลการตรวจที่ถูกโต้แย้ง
                </h2>
                {appeal.inspections?.status === "unavailable" ? (
                  <p className="banner banner-warn" style={{ marginTop: 8 }}>
                    ผลตรวจนี้เป็น &quot;ตรวจไม่ได้&quot; และถูกนับเป็นข้อผิดพลาด 1 ครั้ง
                  </p>
                ) : null}
                {violations.length ? (
                  <div className="evidence-grid" style={{ marginTop: 8 }}>
                    {violations.map((violation, index) => {
                      const url = evidenceUrlMap.get(violation.photo_path);
                      return (
                        <figure className="evidence-item" key={`${violation.photo_path}-${index}`}>
                          {url ? (
                            <a href={url} target="_blank" rel="noreferrer">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                className="evidence-photo"
                                src={url}
                                alt={checklistItem(violation.type)?.label ?? violation.type}
                                loading="lazy"
                              />
                            </a>
                          ) : (
                            <div className="evidence-photo evidence-photo-empty">ไม่มีรูป</div>
                          )}
                          <figcaption className="small muted">
                            {checklistItem(violation.type)?.label ?? violation.type}
                          </figcaption>
                        </figure>
                      );
                    })}
                  </div>
                ) : appeal.inspections?.status !== "unavailable" ? (
                  <p className="muted small" style={{ marginTop: 6 }}>
                    ไม่มีข้อผิดพลาดในผลการตรวจนี้
                  </p>
                ) : null}

                {appeal.status === "pending" ? (
                  <AppealDecisionForm appealId={appeal.id} />
                ) : (
                  <div style={{ marginTop: 14 }}>
                    <p className="muted small">
                      ตัดสินเมื่อ {appeal.decided_at ? new Date(appeal.decided_at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }) : "-"}
                    </p>
                    {appeal.decision_note ? (
                      <p style={{ marginTop: 6 }}>
                        <strong>หมายเหตุ:</strong> {appeal.decision_note}
                      </p>
                    ) : null}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
