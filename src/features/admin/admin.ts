import type { BookingApiStatus } from "@/types/api/booking.types";

export type MentorVerificationStatus = "Unverified" | "Pending" | "Verified";

export const VERIFICATION_STATUSES: readonly MentorVerificationStatus[] = [
  "Unverified",
  "Pending",
  "Verified",
];

export type BadgeVariant = "escrow" | "pending" | "dispute" | "neutral" | "brand";

export const VERIFICATION_META: Record<
  MentorVerificationStatus,
  { label: string; variant: BadgeVariant }
> = {
  Verified: { label: "Đã xác minh", variant: "escrow" },
  Pending: { label: "Chờ xác minh", variant: "pending" },
  Unverified: { label: "Chưa xác minh", variant: "neutral" },
};

export const VERIFICATION_ACTION_LABELS: Record<MentorVerificationStatus, string> = {
  Verified: "Xác minh hồ sơ mentor",
  Pending: "Chuyển sang chờ xác minh",
  Unverified: "Đặt lại chưa xác minh",
};

export const VERIFICATION_FILTER_OPTIONS: {
  value: "" | MentorVerificationStatus;
  label: string;
}[] = [
  { value: "Pending", label: "Chờ xác minh" },
  { value: "Unverified", label: "Chưa xác minh" },
  { value: "Verified", label: "Đã xác minh" },
  { value: "", label: "Tất cả" },
];

export function isMentorVerificationStatus(
  value: string | null | undefined,
): value is MentorVerificationStatus {
  return value === "Unverified" || value === "Pending" || value === "Verified";
}

export function getVerificationMeta(status: string | null | undefined): {
  label: string;
  variant: BadgeVariant;
} {
  if (isMentorVerificationStatus(status)) {
    return VERIFICATION_META[status];
  }
  return { label: status || "Không xác định", variant: "neutral" };
}

export function isVerificationActionDisabled(
  currentStatus: string | null | undefined,
  targetStatus: MentorVerificationStatus,
  loading: boolean,
  busy: boolean,
): boolean {
  if (loading || busy) return true;
  if (!isMentorVerificationStatus(currentStatus)) return true;
  return currentStatus === targetStatus;
}

export function resolveSelectedId<T extends { id: string }>(
  items: readonly T[],
  currentId: string,
): string {
  if (items.length === 0) return "";
  if (currentId && items.some((item) => item.id === currentId)) return currentId;
  return items[0].id;
}

export function clampPage(page: number, totalPages: number): number {
  const safeTotal = Math.max(1, totalPages || 1);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.floor(page), safeTotal);
}

export function isSafeHttpsUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function canToggleUserStatus(
  targetUserId: string,
  currentUserId: string | null | undefined,
  nextIsActive: boolean,
  busy: boolean,
): boolean {
  if (busy || !targetUserId) return false;
  if (currentUserId && targetUserId === currentUserId && !nextIsActive) {
    return false;
  }
  return true;
}

export function hasNextUsersPage(page: number, totalPages: number): boolean {
  return totalPages > 0 && page < totalPages;
}

export const BOOKING_STATUS_OPTIONS: {
  value: "" | BookingApiStatus;
  label: string;
}[] = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "Holding", label: "Đang giữ slot" },
  { value: "PendingPayment", label: "Chờ thanh toán" },
  { value: "AwaitingMentor", label: "Chờ mentor xác nhận" },
  { value: "Confirmed", label: "Đã xác nhận" },
  { value: "Completed", label: "Hoàn thành" },
  { value: "Cancelled", label: "Đã hủy" },
  { value: "RefundReview", label: "Chờ xem xét hoàn tiền" },
];

const BOOKING_STATUS_META: Record<
  BookingApiStatus,
  { label: string; variant: BadgeVariant }
> = {
  Holding: { label: "Đang giữ slot", variant: "pending" },
  PendingPayment: { label: "Chờ thanh toán", variant: "pending" },
  AwaitingMentor: { label: "Chờ mentor xác nhận", variant: "pending" },
  Confirmed: { label: "Đã xác nhận", variant: "brand" },
  Completed: { label: "Hoàn thành", variant: "escrow" },
  Cancelled: { label: "Đã hủy", variant: "neutral" },
  RefundReview: { label: "Xem xét hoàn tiền", variant: "dispute" },
};

export function getBookingStatusMeta(status: string | null | undefined): {
  label: string;
  variant: BadgeVariant;
} {
  if (status && status in BOOKING_STATUS_META) {
    return BOOKING_STATUS_META[status as BookingApiStatus];
  }
  return { label: status || "Không xác định", variant: "neutral" };
}

export function formatMoney(
  amount: number | null | undefined,
  currency: string | null | undefined,
): string {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return "—";
  const code = (currency || "VND").trim().toUpperCase() || "VND";
  try {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: code,
      maximumFractionDigits: code === "VND" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString("vi-VN")} ${code}`;
  }
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(time);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
  }).format(time);
}
