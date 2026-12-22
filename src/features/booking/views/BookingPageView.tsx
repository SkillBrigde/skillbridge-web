"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Tabs, NoticeBanner } from "@/components/ui";
import { BookingCard, type BookingStatus } from "@/components/booking-card";
import { RequireRole } from "@/components/auth/require-role";
import { useNow, useSession } from "@/lib/store";
import { relativeFuture } from "@/lib/domain";
import { allPages, message } from "@/lib/api-results";
import { listBookings } from "@/services";
import type { BookingResponse, BookingApiStatus } from "@/types/api";
import { Clock } from "lucide-react";
import { statusLabels } from "../checkout";
import { permissions, sessionTime, amount } from "../orders";

const styles: Record<BookingApiStatus,BookingStatus> = {
  Holding:"pending_payment", PendingPayment:"pending_payment", AwaitingMentor:"pending_review",
  Confirmed:"confirmed", Completed:"completed", Cancelled:"cancelled", RefundReview:"disputed",
};

export function BookingPageView() {
  const {user,role} = useSession();
  return <RequireRole title="Đơn đặt lịch">
    {user && <Orders key={user.id} userId={user.id} role={role} />}
  </RequireRole>;
}

function Orders({userId,role}: {userId:string; role:string | null}) {
  const router = useRouter();
  const now = useNow("second");
  const [activeTab,setActiveTab] = useState("all");
  const [orders,setOrders] = useState<BookingResponse[]>();
  const [error,setError] = useState("");
  const [retry,setRetry] = useState(0);
  const [page,setPage] = useState(1);
  useEffect(() => {
    let active = true;
    allPages(listBookings).then(rows => { if (active) setOrders(rows); })
      .catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  },[retry]);

  const groups = [
    {id:"all",label:"Tất cả",statuses:[]},
    {id:"pay",label:"Chờ thanh toán",statuses:["Holding","PendingPayment"]},
    {id:"await",label:"Chờ xác nhận",statuses:["AwaitingMentor"]},
    {id:"confirmed",label:"Đã xác nhận",statuses:["Confirmed"]},
    {id:"completed",label:"Đã hoàn thành",statuses:["Completed"]},
    {id:"cancel",label:"Hủy / Hoàn tiền",statuses:["Cancelled","RefundReview"]},
  ];
  const matches = (group: typeof groups[number], b: BookingResponse) =>
    group.id === "all" || (permissions(b,userId,role,now).expired ? group.id === "cancel" : group.statuses.includes(b.status));
  const tabItems = groups.map(g => ({id:g.id,label:g.label,badge:orders?.filter(b => matches(g,b)).length}));
  const filtered = orders?.filter(b => matches(groups.find(g => g.id === activeTab)!,b)) ?? [];
  const mentor = role === "mentor";
  return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10">
        {/* ── Header ── */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-[var(--sb-ink)] tracking-tight">
              {mentor ? "Đơn đặt lịch của tôi" : "Lịch Học Của Tôi"}
            </h1>
            <p className="text-xs text-[#9BA1B0] mt-1">
              Theo dõi lịch học, thanh toán và các yêu cầu đổi lịch.
            </p>
          </div>
          {role === "mentee" && <Link href="/mentors">
            <Button variant="primary" size="sm">
              + Đặt Buổi Mới
            </Button>
          </Link>}
        </div>

        {/* ── Status Filter Tabs ── */}
        <Tabs
          items={tabItems}
          activeId={activeTab}
          onChange={id => { setActiveTab(id); setPage(1); }}
          className="mb-8 flex-wrap max-w-full"
        />

        {/* ── Booking List ── */}
        <div className="space-y-4">
          {error ? <><NoticeBanner variant="error" message={error} /><Button onClick={() => {setError(""); setRetry(n => n+1);}}>Thử lại</Button></> : !orders ? <p role="status">Đang tải đơn đặt lịch…</p> : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border border-white/[0.08] bg-[#14171D] p-8">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0D0E10] border border-white/[0.08] text-[#5D6474] mb-4">
                <Clock className="h-6 w-6" />
              </div>
              <h3 className="text-base font-semibold text-[#F0F2F5] mb-1">
                Không có buổi học nào trong mục này
              </h3>
              <p className="text-sm text-[#9BA1B0] max-w-sm mb-4">
                Bạn chưa có đơn đặt lịch nào thuộc trạng thái này.
              </p>
              {role === "mentee" && <Link href="/mentors">
                <Button variant="primary" size="sm">
                  Khám Phá Mentors Ngay
                </Button>
              </Link>}
            </div>
          ) : (
            filtered.slice((page-1)*10,page*10).map(b => {
              const rights = permissions(b,userId,role,now);
              const next = b.sessions.filter(s => Date.parse(s.endAtUtc ?? "") > now)
                .sort((a,c) => Date.parse(a.startAtUtc!) - Date.parse(c.startAtUtc!))[0] ?? b.sessions.at(-1);
              const detail = {label:rights.confirm ? "Xem và xác nhận" : "Chi tiết đơn",onClick:() => router.push("/bookings/" + b.id)};
              const pending = b.rescheduleRequests.some(r => r.status === "Pending");
              return <BookingCard key={b.id} bookingCode={"#" + b.bookingCode}
                status={rights.expired ? "cancelled" : styles[b.status]}
                statusLabel={rights.expired ? "Hết hạn giữ chỗ" : statusLabels[b.status] + (pending ? " · Chờ đổi lịch" : "")}
                mentorName={b.serviceSnapshot.title}
                service={b.sessions.length + " buổi · " + b.serviceSnapshot.durationMinutes + " phút/buổi · " + amount(b.totalAmount,b.currency)}
                time={next ? sessionTime(next) : "Chưa xác định khung giờ"}
                countdown={b.status === "Confirmed" && next?.startAtUtc && Date.parse(next.startAtUtc) > now ? relativeFuture(Date.parse(next.startAtUtc),now) : undefined}
                primaryAction={rights.pay ? {label:"Thanh toán ngay",onClick:() => router.push("/checkout/" + b.id)} : detail}
                secondaryAction={rights.pay ? detail : rights.mentee && (rights.expired || b.status === "Completed" || b.status === "Cancelled")
                  ? {label:"Đặt lại",onClick:() => router.push("/mentors/" + b.mentorId)} : undefined} />;
            })
          )}
          {filtered.length > 10 && <div className="flex justify-center gap-3">
            <Button disabled={page === 1} onClick={() => setPage(page-1)}>Trang trước</Button>
            <span>{page} / {Math.ceil(filtered.length / 10)}</span>
            <Button disabled={page*10 >= filtered.length} onClick={() => setPage(page+1)}>Trang sau</Button>
          </div>}
        </div>
      </div>
  );
}

export default BookingPageView;
