"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RequireRole } from "@/components/auth/require-role";
import { ADMIN_NAV } from "@/constants/navigation";
import { useSession } from "@/lib/store";

function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const navItems = ADMIN_NAV.filter((item) => item.href.startsWith("/admin/"));

  return (
    <>
      <div className="border-b border-white/[0.06] bg-[#0D0E10]/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <nav
            aria-label="Điều hướng quản trị"
            className="flex items-center gap-1 overflow-x-auto py-2.5"
          >
            {navItems.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-[#5E6AD2]/15 text-white border border-[#5E6AD2]/40"
                      : "text-[#9BA1B0] hover:text-[#F0F2F5] hover:bg-[#14171D]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
      {children}
    </>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, role } = useSession();

  return (
    <RequireRole
      role="admin"
      title="Khu vực Quản trị"
      description="Chỉ Quản trị viên mới có quyền truy cập khu vực này."
    >
      {user && role === "admin" ? (
        <AdminShell key={user.id}>{children}</AdminShell>
      ) : null}
    </RequireRole>
  );
}
