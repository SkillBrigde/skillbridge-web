"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Button,
  Card,
  Tabs,
  EmptyState,
  NoticeBanner,
} from "@/components/ui";
import { CountdownTimer } from "@/components/ui/countdown-timer";
import { EscrowShield } from "@/components/ui/escrow-shield";
import {
  QrCode,
  Loader2,
  ExternalLink,
  CheckCircle2,
  ArrowRight,
  Info,
} from "lucide-react";
import { RequireRole } from "@/components/auth/require-role";
import { useSession } from "@/lib/store";
import { getBooking } from "@/services/booking.service";
import { createPayment } from "@/services/payments.service";
import type { BookingResponse, CreatePaymentResponse, PaymentGateway } from "@/types/api";

import { QRCodeSVG } from "qrcode.react";
import { callbackUrls, checkoutState, paymentConfirmed, resolveBooking, statusLabels } from "../checkout";

export function BookingCheckoutView() {
  const {user} = useSession();
  return <RequireRole role="mentee" title="Thanh toán đơn đặt lịch">
    {user && <Checkout key={user.id} userId={user.id} />}
  </RequireRole>;
}

function Checkout({userId}: {userId:string}) {
  const params = useParams<{ bookingId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const bookingId = params.bookingId;

  const [booking, setBooking] = useState<BookingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [gatewayLock,setGatewayLock] = useState<string | null>(null);
  const [paymentTab, setPaymentTab] = useState("vnpay");
  const [payOsData, setPayOsData] = useState<CreatePaymentResponse | null>(null);
  const [expired, setExpired] = useState(false);
  const [checking, setChecking] = useState(false);
  const [initialSeconds, setInitialSeconds] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const query = searchParams.toString();
  const returned = bookingId === "result";
  const cancelled = bookingId === "cancel" || searchParams.get("cancel") === "true" ||
    (searchParams.has("vnp_ResponseCode") && searchParams.get("vnp_ResponseCode") !== "00");

  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    let attempts = 0;

    async function load() {
      try {
        const id = resolveBooking(bookingId, new URLSearchParams(query), sessionStorage);
        if (!id) throw new Error("Không tìm thấy giao dịch trong thẻ này. Vui lòng mở lại đơn đặt lịch.");
        const current = await getBooking(id);
        if (!active) return;
        if (current.menteeUserId !== userId) throw new Error("Đơn không thuộc tài khoản này.");
        const saved = sessionStorage.getItem("sb.gateway." + current.id);
        if (saved === "vnpay" || saved === "payos") {
          setGatewayLock(saved);
          setPaymentTab(saved);
        }
        const state = checkoutState(current.status, current.heldUntilUtc, Date.now());
        setBooking(current);
        setInitialSeconds(state.remaining);
        setExpired(state.expired);
        const poll = (state.payable && ((returned && !cancelled) || !!payOsData)) ||
          current.status === "Holding";
        setChecking(poll);
        if (poll && ++attempts < 60) {
          timeout = setTimeout(load, 3000);
        } else if (poll) {
          setErrorMsg("Chưa có xác nhận từ máy chủ. Hãy tải lại trang để kiểm tra trước khi thanh toán tiếp.");
        } else {
          setErrorMsg(cancelled && state.payable ? "Giao dịch đã hủy hoặc chưa hoàn tất." : "");
        }
      } catch (error) {
        if (active) {
          setChecking(true);
          setErrorMsg(error instanceof Error ? error.message : "Không thể kiểm tra đơn.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [bookingId, query, returned, cancelled, payOsData, refresh, userId]);

  async function startPayment(gateway: PaymentGateway) {
    if (gatewayLock && gateway.toLowerCase() !== gatewayLock) return;
    if (!booking || processing || checking || !checkoutState(booking.status, booking.heldUntilUtc, Date.now()).payable) return;
    setProcessing(true);
    setErrorMsg("");
    try {
      const payment = await createPayment({
        bookingId: booking.id,
        gateway,
        amount: booking.totalAmount,
        ...callbackUrls(window.location.origin),
        description: "Thanh toan don SB " + booking.bookingCode,
      }, "checkout-" + booking.id + "-" + gateway);
      if (payment.gateway !== gateway || payment.amount !== booking.totalAmount || payment.currency !== booking.currency || !(Date.parse(payment.expiresAtUtc) > Date.now())) {
        throw new Error("Thông tin thanh toán không khớp hoặc đã hết hạn. Vui lòng kiểm tra lại đơn.");
      }
      setGatewayLock(gateway.toLowerCase());
      sessionStorage.setItem("sb.gateway." + booking.id, gateway.toLowerCase());
      sessionStorage.setItem("sb.checkout." + payment.orderCode, booking.id);
      if (gateway === "PayOS" && payment.qrCode) {
        setChecking(true);
        setPayOsData(payment);
        return;
      }
      if (!payment.paymentUrl || new URL(payment.paymentUrl).protocol !== "https:") {
        throw new Error("Cổng thanh toán chưa trả về đường dẫn hợp lệ.");
      }
      window.location.assign(payment.paymentUrl);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Không thể khởi tạo thanh toán.");
    } finally {
      setProcessing(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3 text-[var(--sb-muted)]">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--sb-purple)]" />
        <p className="text-sm">Đang tải thông tin thanh toán…</p>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20">
        <EmptyState
          title="Không thể tải đơn thanh toán"
          description={errorMsg || "Đơn thanh toán không tồn tại hoặc đã hết hạn giữ chỗ."}
          action={{
            label: "Xem danh sách lịch học",
            onClick: () => router.push("/bookings"),
          }}
        />
      </div>
    );
  }

  const isConfirmed = paymentConfirmed(booking.status);
  const canPay = booking.status === "PendingPayment" && !expired && !checking && initialSeconds > 0;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      {/* ── Countdown Timer Banner ── */}
      {booking.status === "PendingPayment" && !expired && initialSeconds > 0 && (
        <CountdownTimer
          initialSeconds={initialSeconds}
          slotKey={booking.bookingCode}
          deadline={booking.heldUntilUtc}
          onExpire={() => {
            setExpired(true);
            setRefresh((value) => value + 1);
          }}
          className="mb-8"
        />
      )}

      {errorMsg && (
        <div className="mb-6">
          <NoticeBanner variant="error" message={errorMsg} />
          <Button variant="secondary" size="sm" onClick={() => setRefresh(n => n+1)}>Kiểm tra lại đơn</Button>
        </div>
      )}

      {expired && (
        <NoticeBanner variant="warning">
          Đã hết thời gian giữ chỗ.{" "}
          <button className="underline" onClick={() => router.push("/slot-expired?booking=" + booking.id)}>Chọn lịch mới</button>
        </NoticeBanner>
      )}
      {checking && !errorMsg && <NoticeBanner variant="info" message="Đang chờ máy chủ xác nhận giao dịch…" />}
      {isConfirmed && (
        <div className="mb-8 rounded-2xl bg-[#e8f8f0] border border-[#27C98F]/40 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-8 h-8 text-[#27C98F] flex-shrink-0" />
            <div>
              <h3 className="font-bold text-[#14532d] text-base">
                Thanh toán thành công
              </h3>
              <p className="text-xs text-[#166534] mt-0.5">
                Đơn đặt lịch #{booking.bookingCode} đã chuyển sang trạng thái{" "}
                <strong>
                  {booking.status === "Confirmed" ? "Đã Xác Nhận" : "Chờ Mentor Phê Duyệt"}
                </strong>
                .
              </p>
            </div>
          </div>
          <Button
            onClick={() => router.push("/bookings/" + booking.id)}
            className="bg-[#27C98F] text-white hover:bg-[#20ab78] px-6 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 flex-shrink-0"
          >
            Xem chi tiết đơn <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      )}

      {/* ── Two-Column Layout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* ── Left Column: Payment Method (3/5) ── */}
        <div className="lg:col-span-3 space-y-6">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-[var(--sb-ink)] tracking-tight">
              Cổng Thanh Toán Ký Quỹ Escrow
            </h1>
            <span className="text-xs text-[var(--sb-muted)]">
              Mã đơn: <strong className="font-mono text-[var(--sb-purple)]">{booking.bookingCode}</strong>
            </span>
          </div>

          <Tabs
            items={[
              { id: "vnpay", label: "VNPAY" },
              { id: "payos", label: "PayOS VietQR (NAPAS 24/7)" },
            ]}
            activeId={paymentTab}
            onChange={tab => {
              if (processing) return;
              if (gatewayLock && tab !== gatewayLock) {
                setErrorMsg("Đơn đã có giao dịch. Hãy tiếp tục với cổng thanh toán đã chọn.");
              } else setPaymentTab(tab);
            }}
          />

          {paymentTab === "vnpay" && (
            <Card className="p-6 bg-white border-[var(--sb-line)] space-y-6">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-[#faf9f6] border border-[var(--sb-line)]">
                <Info className="w-5 h-5 text-[var(--sb-purple)] flex-shrink-0 mt-0.5" />
                <div className="text-xs text-[var(--sb-muted)] leading-relaxed">
                  <p className="font-semibold text-[var(--sb-ink)] mb-1">
                    Thanh toán qua VNPAY
                  </p>
                  <p>
                    Bạn sẽ được chuyển đến VNPAY. Sau khi giao dịch, hãy quay lại đây để kiểm tra trạng thái đơn.
                  </p>
                </div>
              </div>

              <Button
                onClick={() => startPayment("VnPay")}
                disabled={processing || !canPay}
                className="w-full py-3.5 bg-[var(--sb-purple)] text-white hover:bg-[var(--sb-purple)]/90 rounded-xl font-medium text-sm flex items-center justify-center gap-2 shadow-sm"
              >
                {processing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang kết nối cổng VNPAY…
                  </>
                ) : isConfirmed ? (
                  "Đơn Hàng Đã Thanh Toán"
                ) : (
                  <>
                    Chuyển Hướng Đến VNPAY <ExternalLink className="w-4 h-4" />
                  </>
                )}
              </Button>
            </Card>
          )}

          {paymentTab === "payos" && (
            <Card className="p-6 bg-white border-[var(--sb-line)] space-y-6">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-[#faf9f6] border border-[var(--sb-line)]">
                <Info className="w-5 h-5 text-[var(--sb-purple)] flex-shrink-0 mt-0.5" />
                <div className="text-xs text-[var(--sb-muted)] leading-relaxed">
                  <p className="font-semibold text-[var(--sb-ink)] mb-1">
                    Cổng Thanh Toán PayOS VietQR
                  </p>
                  <p>
                    Chuyển khoản trực tiếp qua ngân hàng bằng mã VietQR tiêu chuẩn NAPAS 24/7. Trạng thái được cập nhật khi máy chủ xác nhận.
                  </p>
                </div>
              </div>

              {payOsData?.qrCode && !isConfirmed && !expired && booking.status === "PendingPayment" ? (
                <div className="flex flex-col items-center justify-center p-6 bg-[#faf9f6] rounded-xl border border-[var(--sb-line)]">
                  <div className="w-48 h-48 bg-white p-2 rounded-xl border border-[var(--sb-line)] flex items-center justify-center mb-4">
                    <QRCodeSVG value={payOsData.qrCode} marginSize={4} className="w-full h-full" />
                  </div>
                  <div className="text-xs font-mono text-center space-y-1 text-[var(--sb-ink)]">
                    <p>Số TK: <strong>{payOsData.accountNumber}</strong></p>
                    <p>Chủ TK: <strong>{payOsData.accountName}</strong></p>
                  </div>
                </div>
              ) : (
                <div className="text-center py-6">
                  <Button
                    onClick={() => startPayment("PayOS")}
                    disabled={processing || !canPay}
                    className="py-3 px-6 bg-[var(--sb-purple)] text-white hover:bg-[var(--sb-purple)]/90 rounded-xl font-medium text-xs flex items-center gap-2 mx-auto"
                  >
                    {processing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <QrCode className="w-4 h-4" />
                    )}
                    Tạo Mã VietQR PayOS
                  </Button>
                </div>
              )}
            </Card>
          )}
        </div>

        {/* ── Right Column: Order Summary & Escrow (2/5) ── */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-6 bg-white border-[var(--sb-line)] shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-[var(--sb-ink)] border-b border-[var(--sb-line)] pb-3">
              Chi Tiết Đơn Đặt Lịch
            </h2>

            <div>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-[var(--sb-purple)]/10 text-[var(--sb-purple)] font-medium">
                {booking.serviceSnapshot.title}
              </span>
              <p className="text-xs text-[var(--sb-muted)] mt-2">
                {booking.serviceSnapshot.description}
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-[var(--sb-line)] text-xs text-[var(--sb-ink)]">
              <div className="flex justify-between">
                <span className="text-[var(--sb-muted)]">Số buổi học:</span>
                <span className="font-semibold">{booking.serviceSnapshot.totalSessions} buổi</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--sb-muted)]">Thời lượng:</span>
                <span className="font-semibold">{booking.serviceSnapshot.durationMinutes} phút / buổi</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--sb-muted)]">Trạng thái:</span>
                <span className="font-semibold text-[var(--sb-purple)]">
                  {statusLabels[booking.status]}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--sb-line)] flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--sb-ink)]">Tổng Học Phí:</span>
              <span className="text-xl font-bold text-[var(--sb-purple)]">
                {new Intl.NumberFormat("vi-VN", {
                  style: "currency",
                  currency: booking.currency || "VND",
                }).format(booking.totalAmount)}
              </span>
            </div>
          </Card>

          <EscrowShield description="Theo dõi khoản ký quỹ và trạng thái xử lý trong chi tiết đơn." />
          <Button variant="secondary" onClick={() => router.push("/bookings/" + booking.id)}>Chi tiết đơn và ký quỹ</Button>
        </div>
      </div>
    </div>
  );
}

export default BookingCheckoutView;
