"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RequireRole } from "@/components/auth/require-role";
import { Badge, Button, Card, NoticeBanner } from "@/components/ui";
import { EscrowShield } from "@/components/ui/escrow-shield";
import { getBooking, getBookingAuditLogs, getBookingEscrow } from "@/services";
import { useSession } from "@/lib/store";
import { allPages, message } from "@/lib/api-results";
import { ApiError } from "@/lib/http-auth-client";
import type { BookingResponse, BookingAuditLogResponse, EscrowResponse } from "@/types/api";
import { OrderActions } from "../components/OrderActions";
import { statusLabels } from "../checkout";
import { amount } from "../orders";

export function BookingDetailView({id}:{id:string}) {
  const {user,role} = useSession();
  return <RequireRole title="Chi tiết đơn đặt lịch">
    {user && <Detail key={id + user.id} id={id} userId={user.id} role={role} />}
  </RequireRole>;
}

function Detail({id,userId,role}:{id:string;userId:string;role:string|null}) {
  const [order,setOrder] = useState<BookingResponse>();
  const [history,setHistory] = useState<BookingAuditLogResponse[]>([]);
  const [escrow,setEscrow] = useState<EscrowResponse | null>(null);
  const [error,setError] = useState("");
  const [warning,setWarning] = useState("");
  const [notice,setNotice] = useState("");
  const [revision,setRevision] = useState(0);
  function reload(info:string) {
    setNotice(info);
    setError("");
    setWarning("");
    setOrder(undefined);
    setRevision(n => n+1);
  }

  useEffect(() => {
    let active = true;
    async function read() {
      const booking = await getBooking(id);
      if (!active) return;
      const [audit, payment] = await Promise.allSettled([
        allPages<BookingAuditLogResponse>(params => getBookingAuditLogs(id,params)),
        getBookingEscrow(id),
      ]);
      if (!active) return;
      const issues = [];
      if (audit.status === "rejected") issues.push("Không tải được lịch sử đơn.");
      if (payment.status === "rejected" && !(payment.reason instanceof ApiError && payment.reason.status === 404))
        issues.push("Không tải được trạng thái ký quỹ.");
      setWarning(issues.join(" "));
      setHistory(audit.status === "fulfilled" ? audit.value : []);
      setEscrow(payment.status === "fulfilled" ? payment.value : null);
      setOrder(booking);
    }
    read().catch(e => { if (active) setError(message(e)); });
    return () => {active = false;};
  },[id,revision]);

  return <div className="mx-auto max-w-4xl px-4 py-10 space-y-5 text-sm">
    <div className="flex justify-between items-center gap-3">
      <Link href="/bookings">← Danh sách đơn</Link>
      <Button size="sm" disabled={!error && !order} onClick={() => reload("")}>Tải lại</Button>
    </div>
    {error && <NoticeBanner variant="error" message={error} />}
    {warning && <NoticeBanner variant="warning" message={warning} />}
    {notice && <NoticeBanner variant="info" message={notice} />}
    {!order && !error && <p role="status">Đang tải chi tiết đơn…</p>}
    {order && <>
      <Card className="p-5 space-y-3 break-words">
        <div className="flex flex-wrap justify-between gap-3">
          <h1 className="text-xl font-bold">{order.serviceSnapshot.title}</h1>
          <Badge variant="brand">{statusLabels[order.status]}</Badge>
        </div>
        <p>#{order.bookingCode} · {order.sessions.length} buổi · {order.serviceSnapshot.durationMinutes} phút/buổi · {amount(order.totalAmount,order.currency)}</p>
        <p className="whitespace-pre-wrap">{order.serviceSnapshot.description}</p>
        <p className="whitespace-pre-wrap">Cam kết đầu ra · {order.serviceSnapshot.deliverables}</p>
        <Link className="inline-block underline" href={"/mentors/" + order.mentorId}>Hồ sơ mentor</Link>
        {order.mentorNote && <p>Ghi chú của mentor · {order.mentorNote}</p>}
        {order.cancellationReason && <p>Lý do hủy · {order.cancellationReason}</p>}
        {order.status === "RefundReview" && <NoticeBanner variant="warning" message="Đơn đã hủy và đang chờ xem xét hoàn tiền." />}
        {escrow ? <EscrowShield amount={amount(escrow.totalAmount,escrow.currency)}
          description={(escrow.status === "ReviewRequired" ? "Khoản ký quỹ cần đối soát." : "Đang giữ tiền ký quỹ.") +
            (escrow.disbursementLocked ? " Giải ngân đang bị khóa." : "")} /> :
          !warning.includes("ký quỹ") && <p>Chưa có bản ghi ký quỹ.</p>}
      </Card>
      <OrderActions order={order} role={role} userId={userId} reload={reload} />
      <Card className="p-5 space-y-3 whitespace-pre-wrap break-words">
        <Link className="font-semibold underline" href={"/bookings/" + order.id + "/intake"}>Nội dung khảo sát đầu vào</Link>
        <p>{order.intakeForm.coreQuestion}</p>
        <p>{order.intakeForm.targetGoals}</p>
        {order.intakeForm.attachedLinks.split(/[,\n]/).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s)).map((url,i) =>
          <a key={i} className="block underline" href={url} target="_blank" rel="noopener noreferrer">{url}</a>)}
      </Card>
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Lịch sử đơn</h2>
        {history.map(entry => <div key={entry.id} className="border-t border-white/10 pt-2 break-words">
          <p className="text-xs text-[#9BA1B0]">{new Date(entry.createdAtUtc).toLocaleString("vi-VN")} · {statusLabels[entry.newStatus as keyof typeof statusLabels] ?? entry.newStatus}</p>
          <p>{entry.reason}</p>
        </div>)}
      </Card>
    </>}
  </div>;
}
