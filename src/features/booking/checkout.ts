import type { BookingApiStatus } from "@/types/api";

export const statusLabels: Record<BookingApiStatus, string> = {
  Holding: "Đang giữ chỗ",
  PendingPayment: "Chờ thanh toán",
  AwaitingMentor: "Chờ mentor xác nhận",
  Confirmed: "Đã xác nhận",
  Completed: "Đã hoàn thành",
  Cancelled: "Đã hủy",
  RefundReview: "Đang xem xét hoàn tiền",
};

export function paymentConfirmed(status: BookingApiStatus) {
  return status === "AwaitingMentor" || status === "Confirmed";
}

export function checkoutState(status: BookingApiStatus, heldUntilUtc: string, now: number) {
  const pending = status === "PendingPayment";
  const remaining = Math.ceil((Date.parse(heldUntilUtc) - now) / 1000);
  return {
    paid: paymentConfirmed(status),
    payable: pending && remaining > 0,
    expired: pending && remaining <= 0,
    remaining,
  };
}

export function callbackUrls(origin: string) {
  const site = new URL(origin);
  if (site.protocol !== "https:") {
    throw new Error("Thanh toán yêu cầu mở SkillBridge qua HTTPS.");
  }
  return {
    returnUrl: site.origin + "/checkout/result",
    cancelUrl: site.origin + "/checkout/cancel",
  };
}

// Only restore the booking reference. The authenticated API decides its status.
export function resolveBooking(path: string, query: URLSearchParams, storage: Pick<Storage, "getItem">) {
  if (path !== "result" && path !== "cancel") return path;
  const code = query.get("vnp_TxnRef") || query.get("orderCode");
  if (!code || !/^\d+$/.test(code)) return null;
  return storage.getItem("sb.checkout." + code);
}
