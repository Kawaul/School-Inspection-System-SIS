"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "ภาพรวม" },
  { href: "/admin/appeals", label: "คำร้อง" },
  { href: "/admin/users", label: "บัญชีครู" },
  { href: "/admin/calendar", label: "ปฏิทิน" },
  { href: "/admin/notifications", label: "แจ้งเตือน" },
  { href: "/admin/reports", label: "รายงาน" },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="tabs admin-nav" aria-label="เมนูผู้ดูแลระบบ">
      {LINKS.map((link) => {
        const active =
          link.href === "/admin" ? pathname === "/admin" : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`chip${active ? " chip-active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
