"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useClickOutside } from "@/hooks/useClickOutside";
export interface UserDropdownProps {
  userAvatar: string | null;
}
export function UserDropdown(props: UserDropdownProps) {
  void props;
  const { user, role, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  if (!user) return null;
  const destination =
    role === "mentor"
      ? "/mentor/studio"
      : role === "admin"
        ? "/admin/kyc"
        : "/bookings";
  return (
    <div className="sb-user-menu" ref={ref}>
      <button
        className="sb-user-trigger"
        type="button"
        aria-expanded={open}
        aria-label="Menu tài khoản"
        onClick={() => setOpen(!open)}
      >
        <span className="sb-user-initial">{user.name.charAt(0)}</span>
        <span>{user.name}</span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="sb-user-popover">
          <strong>{user.name}</strong>
          <small>{user.email}</small>
          <Link href={destination} onClick={() => setOpen(false)}>
            Không gian của tôi
          </Link>
          {role === "mentor" && <>
            <Link href="/mentor/profile" onClick={() => setOpen(false)}>Hồ sơ mentor</Link>
            <Link href="/bookings" onClick={() => setOpen(false)}>Đơn đặt lịch</Link>
            <Link href="/mentor/schedule" onClick={() => setOpen(false)}>Lịch dạy</Link>
            <Link href="/mentor/reputation" onClick={() => setOpen(false)}>Uy tín & đánh giá</Link>
          </>}
          {role === "admin" && <>
            <Link href="/admin/kyc" onClick={() => setOpen(false)}>Xác minh Mentor</Link>
            <Link href="/admin/escrow" onClick={() => setOpen(false)}>Escrow &amp; Tra cứu đơn</Link>
            <Link href="/admin/users" onClick={() => setOpen(false)}>Quản lý tài khoản</Link>
            <Link href="/admin/catalog" onClick={() => setOpen(false)}>Quản lý danh mục</Link>
            <Link href="/admin/disputes" onClick={() => setOpen(false)}>Tranh chấp SLA</Link>
          </>}
          {(role === "mentor" || role === "mentee") && <Link href="/messages" onClick={() => setOpen(false)}>Tin nhắn</Link>}
          {(role === "mentor" || role === "mentee") && <Link href={role === "mentor" ? "/mentor/wallet" : "/wallet"} onClick={() => setOpen(false)}>Ví của tôi</Link>}
          <button
            type="button"
            onClick={async () => {
              await logout();
              setOpen(false);
              router.push("/");
            }}
          >
            <LogOut size={16} /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}
