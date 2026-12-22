export interface NavItem {
  href: string;
  label: string;
}

export const MENTEE_NAV: NavItem[] = [
  { href: "/mentors", label: "Tìm Mentor" },
  { href: "/bookings", label: "Lịch học" },
  { href: "/wallet", label: "Ví cá nhân" },
];

export const MENTOR_NAV: NavItem[] = [
  { href: "/mentor/profile", label: "Hồ sơ" },
  { href: "/mentor/studio", label: "Dịch vụ" },
  { href: "/bookings", label: "Đơn đặt lịch" },
  { href: "/mentor/schedule", label: "Lịch dạy" },
  { href: "/mentor/wallet", label: "Doanh thu" },
  { href: "/mentor/reputation", label: "Đánh giá" },
  { href: "/mentors", label: "Tìm Mentor" },
];

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin/kyc", label: "Xác minh Mentor" },
  { href: "/admin/escrow", label: "Escrow & Tra cứu đơn" },
  { href: "/admin/users", label: "Tài khoản" },
  { href: "/admin/catalog", label: "Danh mục" },
  { href: "/admin/disputes", label: "Tranh chấp SLA" },
  { href: "/mentors", label: "Sàn Mentors" },
];

export function getNavItemsForRole(role: string): NavItem[] {
  if (role === "admin") return ADMIN_NAV;
  if (role === "mentor") return MENTOR_NAV;
  return MENTEE_NAV;
}
