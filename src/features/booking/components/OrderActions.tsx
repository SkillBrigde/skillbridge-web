"use client";

import { ReviewAction } from "@/features/reviews/ReviewAction";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, Card, Input, Modal, NoticeBanner, Textarea } from "@/components/ui";
import { Select } from "@/components/ui/select";
import { availableMentorSlots, cancelBooking, completeBooking, confirmBooking, requestReschedule, respondReschedule } from "@/services";
import { useNow } from "@/lib/store";
import { message } from "@/lib/api-results";
import type { AvailabilitySlotResponse, BookingResponse } from "@/types/api";
import { eligibleSlots, permissions, sessionTime } from "../orders";

const labels = {
  confirm:"Xác nhận đơn", cancel:"Hủy đơn", complete:"Hoàn thành đơn",
  move:"Gửi yêu cầu đổi lịch", approve:"Đồng ý đổi lịch", reject:"Từ chối đổi lịch",
};
type Action = {kind:keyof typeof labels; sessionId?:string; requestId?:string};
const responseLabels = {Pending:"Đang chờ phản hồi", Applying:"Đang áp dụng", Approved:"Đã đồng ý", Rejected:"Đã từ chối"};

export function OrderActions({order:b, userId, role, reload}: {
  order:BookingResponse; userId:string; role:string | null; reload:(notice:string) => void;
}) {
  const now = useNow("second");
  const rights = permissions(b,userId,role,now);
  const room = (b.status === "Confirmed" || b.status === "Completed") && (rights.mentee || rights.mentor)
    ? rights.mentor ? "/mentor/sessions/" + b.id : "/bookings/" + b.id + "/room" : null;
  const [action,setAction] = useState<Action>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [slots,setSlots] = useState<AvailabilitySlotResponse[]>();
  const [slotError,setSlotError] = useState("");
  const needSlots = action?.kind === "move" || b.rescheduleRequests.some(r => r.status === "Pending");
  useEffect(() => {
    if (!needSlots) return;
    let active = true;
    const today = Date.now();
    const date = (offset:number) => new Date(today + offset * 86400000).toISOString().slice(0,10);
    availableMentorSlots(b.mentorId,date(-1),date(364)).then(rows => {
      if (active) { setSlots(rows); setSlotError(""); }
    }).catch(e => { if (active) setSlotError(message(e)); });
    return () => {active = false;};
  },[needSlots,b.mentorId]);

  const options = action?.sessionId ? eligibleSlots(b,action.sessionId,slots ?? [],now) : [];
  const session = b.sessions.find(s => s.id === action?.sessionId);
  const request = b.rescheduleRequests.find(r => r.id === action?.requestId);
  const mandatory = action?.kind === "move" || action?.kind === "cancel";
  const paid = b.status === "AwaitingMentor" || b.status === "Confirmed";

  function open(next:Action) {
    setError("");
    if (next.kind === "move" && !needSlots) { setSlots(undefined); setSlotError(""); }
    setAction(next);
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    const form = new FormData(event.currentTarget);
    const text = String(form.get("note") ?? "").trim();
    const slotId = String(form.get("slot") ?? "");
    if (mandatory && !text) return setError("Vui lòng nhập lý do.");
    setBusy(true);
    setError("");
    try {
      const current = permissions(b,userId,role,now);
      const stale = new Error("Đơn hoặc khung giờ đã thay đổi. Hãy tải lại chi tiết đơn.");
      switch (action.kind) {
        case "confirm":
          if (!current.confirm) throw stale;
          await confirmBooking(b.id,{mentorNote:text || undefined});
          break;
        case "cancel":
          if (!current.cancel) throw stale;
          await cancelBooking(b.id,{reason:text});
          break;
        case "complete":
          if (!current.complete) throw stale;
          await completeBooking(b.id);
          break;
        case "move":
          if (!session || !current.move(session) || !eligibleSlots(b,session.id,slots ?? [],now).some(s => s.id === slotId)) throw stale;
          await requestReschedule(b.id,{bookingSessionId:session.id,newSlotId:slotId,reason:text});
          break;
        case "approve":
        case "reject":
          if (!request || !current.respond(request)) throw stale;
          if (action.kind === "approve" && (!session || Date.parse(session.startAtUtc ?? "") <= now ||
            !eligibleSlots(b,session.id,slots ?? [],now).some(s => s.id === request.newSlotId))) throw stale;
          await respondReschedule(request.id,{isApproved:action.kind === "approve",responseNote:text || undefined});
          break;
      }
      reload("Máy chủ đã tiếp nhận thao tác. Trạng thái mới được hiển thị bên dưới.");
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }

  return <>
    <Card className="p-5 space-y-4">
      <h2 className="font-semibold">Lịch các buổi học</h2>
      {b.sessions.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-3">
        <span>Buổi {s.sessionNumber} · {sessionTime(s)}</span>
        {room && <Link href={room + "?session=" + s.id} className="underline">Phòng học</Link>}
        {rights.move(s) && <Button size="sm" variant="secondary" onClick={() => open({kind:"move",sessionId:s.id})}>Đổi lịch</Button>}
      </div>)}
      <div className="flex flex-wrap gap-3">
        {rights.pay && <Link className="sb-button sb-button-small" href={"/checkout/" + b.id}>Thanh toán ngay</Link>}
        {rights.expired && rights.mentee && <Link href={"/slot-expired?booking=" + b.id}>Chọn lịch mới</Link>}
        {rights.confirm && <Button onClick={() => open({kind:"confirm"})}>Xác nhận đơn</Button>}
        {rights.complete && <Button onClick={() => open({kind:"complete"})}>Hoàn thành đơn</Button>}
        {rights.cancel && <Button variant="destructive" onClick={() => open({kind:"cancel"})}>Hủy đơn</Button>}
        {rights.mentee && room && <span className="self-center text-xs text-[#9BA1B0]">Khiếu nại chưa khả dụng</span>}
        {rights.mentee && b.status === "Completed" && <ReviewAction key={userId + b.id} userId={userId} bookingId={b.id}/>}
        {room && <Link className="self-center underline" href={room + "?tab=chat"}>Nhắn tin</Link>}
      </div>
      {paid && rights.mentee && <p className="text-xs text-[#9BA1B0]">Học viên chỉ có thể hủy gói đã thanh toán trước buổi đầu ít nhất 24 giờ.</p>}
    </Card>
    {b.rescheduleRequests.length > 0 && <Card className="p-5 space-y-4">
      <h2 className="font-semibold">Yêu cầu đổi lịch</h2>
      {slotError && <NoticeBanner variant="error" message={slotError} />}
      {b.rescheduleRequests.map(r => {
        const original = b.sessions.find(s => s.id === r.bookingSessionId);
        const proposed = eligibleSlots(b,r.bookingSessionId,slots ?? [],now).find(s => s.id === r.newSlotId);
        return <div className="space-y-2 border-t border-white/10 pt-3" key={r.id}>
          <p>Buổi {original?.sessionNumber} · {r.requestedByUserId === userId ? "Bạn gửi" : rights.mentor ? "Học viên gửi" : "Mentor gửi"} · {responseLabels[r.status]}</p>
          {r.status === "Pending" && <p>Giờ đề xuất · {proposed ? sessionTime(proposed) : slotError ? "Chưa xác minh" : slots ? "Không còn khả dụng" : "Đang kiểm tra…"}</p>}
          <p className="whitespace-pre-wrap break-words">{r.reason}</p>
          {r.responseNote && <p>Phản hồi · {r.responseNote}</p>}
          {rights.respond(r) && <div className="flex gap-2">
            <Button disabled={!proposed || !original || Date.parse(original.startAtUtc ?? "") <= now} onClick={() => open({kind:"approve",requestId:r.id,sessionId:r.bookingSessionId})}>Đồng ý</Button>
            <Button variant="destructive" onClick={() => open({kind:"reject",requestId:r.id,sessionId:r.bookingSessionId})}>Từ chối</Button>
          </div>}
        </div>;
      })}
    </Card>}
    {action && <Modal isOpen onClose={() => {if (!busy) setAction(undefined);}} title={labels[action.kind]}>
      <form className="space-y-4" onSubmit={submit}>
        <p>#{b.bookingCode} · {b.serviceSnapshot.title}</p>
        {session && <p>Buổi {session.sessionNumber} · {sessionTime(session)}</p>}
        {action.kind === "cancel" && <NoticeBanner variant="warning" message={paid ?
          "Hủy toàn bộ gói sẽ chuyển đơn sang trạng thái xem xét hoàn tiền. Số tiền hoàn chưa được xác định." :
          "Hủy toàn bộ gói và giải phóng các khung giờ đã giữ."} />}
        {action.kind === "complete" && <p>Máy chủ sẽ kiểm tra tất cả buổi học trước khi hoàn thành đơn. Thao tác này không tự động giải ngân.</p>}
        {action.kind === "move" && <>
          {slotError ? <NoticeBanner variant="error" message={slotError} /> :
            !slots ? <p>Đang tải lịch trống…</p> : options.length === 0 ? <p>Chưa có giờ trống phù hợp với thời lượng buổi học.</p> :
            <Select label="Chọn giờ mới" name="slot" required defaultValue="" options={options.map(s => ({value:s.id,label:sessionTime(s)}))} />}
          <p className="text-xs">Lịch hiện tại được giữ đến khi bên còn lại đồng ý và máy chủ đổi lịch thành công.</p>
        </>}
        {request && <p>Đề xuất · {options.filter(s => s.id === request.newSlotId).map(sessionTime)[0] ?? "Không còn khả dụng"}</p>}
        {mandatory ? <Textarea name="note" required maxLength={2000} placeholder="Lý do (bắt buộc)" /> :
          action.kind !== "complete" && <Input name="note" maxLength={2000} placeholder="Ghi chú (không bắt buộc)" />}
        {error && <NoticeBanner variant="error" message={error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setAction(undefined)}>Đóng</Button>
          <Button type="submit" disabled={busy || (action.kind === "move" && (!options.length || !!slotError))}
            variant={action.kind === "cancel" || action.kind === "reject" ? "destructive" : "primary"}>
            {busy ? "Đang gửi…" : labels[action.kind]}
          </Button>
        </div>
      </form>
    </Modal>}
  </>;
}
