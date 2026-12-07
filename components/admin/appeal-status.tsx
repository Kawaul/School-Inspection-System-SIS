export type AppealStatus = "pending" | "approved" | "rejected";

const LABELS: Record<AppealStatus, string> = {
  pending: "รออนุมัติ",
  approved: "อนุมัติแล้ว",
  rejected: "ไม่อนุมัติ",
};

export function AppealStatusBadge({ status }: { status: AppealStatus }) {
  return <span className={`status-badge status-${status}`}>{LABELS[status]}</span>;
}
