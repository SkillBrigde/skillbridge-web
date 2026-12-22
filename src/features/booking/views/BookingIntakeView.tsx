"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Calendar } from "lucide-react";
import { RequireRole } from "@/components/auth/require-role";
import { Card, Textarea, NoticeBanner } from "@/components/ui";
import { getBooking } from "@/services";
import type { BookingResponse } from "@/types/api";
import { message } from "@/lib/api-results";
import { useSession } from "@/lib/store";
import { amount, sessionTime } from "../orders";

export function BookingIntakeView() {
  const { bookingId } = useParams<{bookingId:string}>();
  const { user } = useSession();
  return <RequireRole title="Khảo sát đầu vào">
    {user && <Intake key={user.id + bookingId} id={bookingId} />}
  </RequireRole>;
}

function Intake({id}: {id:string}) {
  const [order,setOrder] = useState<BookingResponse>();
  const [error,setError] = useState("");
  useEffect(() => {
    let active = true;
    getBooking(id).then(data => {if (active) setOrder(data);})
      .catch(e => {if (active) setError(message(e));});
    return () => {active=false;};
  },[id]);
  if (error) return <NoticeBanner variant="error" message={error} />;
  if (!order) return <div className="sb-page-state">Đang tải khảo sát…</div>;
  return <div className="mx-auto max-w-3xl px-4 py-10 space-y-6">
    <Link href={"/bookings/"+id} className="flex items-center gap-2"><ArrowLeft size={16}/> Đơn #{order.bookingCode}</Link>
    <Card className="p-5">
      <h1 className="text-lg font-semibold">{order.serviceSnapshot.title} ({order.serviceSnapshot.durationMinutes} phút/buổi)</h1>
      <p className="text-[#27C98F]">{amount(order.totalAmount,order.currency)}</p>
    </Card>
    <NoticeBanner variant="info" message="Nội dung khảo sát đã được lưu khi tạo đơn." />
    <Card className="p-5 space-y-4">
      <label className="block">1. Vấn đề hoặc mục tiêu kỹ thuật<Textarea readOnly value={order.intakeForm.coreQuestion} /></label>
      <label className="block">2. Link đính kèm<Textarea readOnly value={order.intakeForm.attachedLinks} /></label>
      <label className="block">3. Kỳ vọng kết quả<Textarea readOnly value={order.intakeForm.targetGoals} /></label>
    </Card>
    <Card className="p-5 space-y-2">
      <h2 className="flex items-center gap-2"><Calendar size={16}/> Khung giờ đã chọn</h2>
      {order.sessions.map(s => <p key={s.id}>Buổi {s.sessionNumber} · {sessionTime(s)}</p>)}
    </Card>
    <Link className="sb-button" href={"/bookings/"+id}>Quản lý đơn đặt lịch</Link>
  </div>;
}

export default BookingIntakeView;
