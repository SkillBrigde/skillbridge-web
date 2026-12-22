"use client";

import { Suspense, useCallback, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { LogOut, Video, MessageSquare } from "lucide-react";
import { EscrowShield } from "@/components/ui/escrow-shield";
import { amount } from "@/features/booking/orders";
import { Avatar, Badge, Button, NoticeBanner, Tabs } from "@/components/ui";
import { RequireRole } from "@/components/auth/require-role";
import { SessionTimer } from "@/components/ui/session-timer";
import { useSession, useNow } from "@/lib/store";
import { allPages } from "@/lib/api-results";
import { getBookingEscrow, getBooking, listLearningSessions, getLearningSession, startLearningSession,
  joinLearningSession, leaveLearningSession, endLearningSession } from "@/services";
import { RoomConversation } from "@/features/messaging/Conversation";
import { Notes, Materials, Tasks } from "./SessionContent";
import { chooseSession, meetUrl, sessionAccess, sessionLabels } from "./session";
import { useRemote } from "./useRemote";

const tabs = [
  {id:"notes",label:"Ghi chú & Scratchpad"}, {id:"chat",label:"Tin nhắn"},
  {id:"files",label:"Tài liệu"}, {id:"tasks",label:"Action items"},
  {id:"escrow",label:"Nghiệm thu Escrow"},
];

type Participant = {mentor:boolean; userId:string; name:string; bookingId:string};

export function LearningRoom({mentor}:{mentor:boolean}) {
  const {user} = useSession();
  const {bookingId} = useParams<{bookingId:string}>();
  return <RequireRole role={mentor ? "mentor" : "mentee"}>
    <Suspense fallback="Đang mở phòng…">
      {user && <RoomRoute key={bookingId + user.id} bookingId={bookingId} userId={user.id} name={user.name} mentor={mentor}/>}
    </Suspense>
  </RequireRole>;
}

function RoomRoute(props:Participant) {
  const query = useSearchParams();
  return <Room key={query.toString()} {...props}/>;
}

function Room(props:Participant) {
  const {bookingId,mentor,userId} = props;
  const query = useSearchParams();
  const requested = query.get("session");
  const load = useCallback(async () => {
    const order = await getBooking(bookingId);
    if ((mentor ? order.serviceSnapshot.mentorUserId : order.menteeUserId) !== userId)
      throw new Error("Bạn không thuộc phòng học này.");
    const target = mentor ? order.menteeUserId : order.serviceSnapshot.mentorUserId;
    const rows = await allPages(p => listLearningSessions({...p,bookingId}));
    const sessions = rows.filter(s => s.bookingId === order.id).sort((a,b) => Date.parse(a.scheduledStartUtc)-Date.parse(b.scheduledStartUtc));
    return {order,target,sessions,initial:chooseSession(sessions,requested,Date.now())?.id};
  },[bookingId,mentor,userId,requested]);
  const {data,error,refresh} = useRemote(load);
  const router = useRouter();
  const id = data?.initial;
  function select(next:string) {
    const params = new URLSearchParams(query.toString());
    params.set("session",next);
    router.replace("?" + params.toString(),{scroll:false});
  }
  const back = "/bookings/" + bookingId;
  if (!data || !id) return <section className="sb-page-state">
    {error || (data ? "Chưa tìm thấy buổi học tương ứng với đơn này." : "Đang tải phòng học…")}
    {(error || data) && <button onClick={refresh}>Tải lại</button>}
    <Link href={back}>Chi tiết đơn</Link>
    {data && query.get("tab") === "chat" && <RoomConversation target={data.target} userId={userId}/>}
  </section>;
  return <Session key={id} {...props} id={id} chat={query.get("tab")==="chat"} target={data.target}
    title={data.order.serviceSnapshot.title} code={data.order.bookingCode} back={back}
    picker={data.sessions.map(s => <option key={s.id} value={s.id}>Buổi {s.sessionNumber}</option>)} select={select}/>;
}

function Session({id,mentor,userId,name,title,code,back,target,chat,picker,select,bookingId}:Participant & {
  id:string; title:string; code:string; back:string; target:string; chat:boolean;
  picker:React.ReactNode; select:(id:string)=>void;
}) {
  const router = useRouter();
  const now = useNow("second");
  const read = useCallback(async () => {
    const row = await getLearningSession(id);
    if (row.bookingId !== bookingId || row.id !== id) throw new Error("Buổi học không khớp với đơn.");
    return row;
  },[id,bookingId]);
  const {data:s,error,busy,run,refresh} = useRemote(read,10000);
  const [joined,setJoined] = useState(false);
  const [link,setLink] = useState<string>();
  const [tab,setTab] = useState(chat ? "chat" : "notes");
  const [open,setOpen] = useState(!mentor || chat);
  if (!s) return <div className="sb-page-state">{error || "Đang tải buổi học…"}
    {error && <button onClick={refresh}>Thử lại</button>}<Link href={back}>Chi tiết đơn</Link></div>;

  const access = sessionAccess(s,mentor,now);
  const live = s.status === "InProgress";
  const url = meetUrl(s.roomUrl);
  const input = link ?? s.roomUrl ?? "";
  const start = new Date(s.scheduledStartUtc);
  const end = new Date(s.scheduledEndUtc);
  const elapsed = s.actualStartUtc ? (s.actualEndUtc ? Date.parse(s.actualEndUtc) : now) - Date.parse(s.actualStartUtc) : 0;
  const content = {id,userId,writable:access.writable};
  function leave(done:()=>void) {
    if (!live) return done();
    void run(() => leaveLearningSession(id), () => { setJoined(false); done(); });
  }

  return <div className="flex flex-col min-h-[calc(100vh-4rem)] lg:h-[calc(100vh-4rem)] bg-[#0B0C0E] text-[#F0F2F5]">
    <header className="flex flex-wrap items-center justify-between px-4 sm:px-6 min-h-12 gap-3 border-b border-white/[0.08] bg-[#0D0E10] shrink-0 text-sm">
      <SessionTimer key={s.status + s.actualStartUtc + s.actualEndUtc} initialSeconds={Math.max(0,Math.floor(elapsed/1000))}
        running={live} maxDuration={(end.getTime()-start.getTime())/1000}/>
      <Badge variant="brand" dot pulse={live}>{sessionLabels[s.status]}</Badge>
      <button disabled={busy} onClick={()=>leave(()=>router.push(back))} className="underline">{code}</button>
      <select aria-label="Buổi học" className="bg-[#14171D] p-2 rounded" value={id} disabled={busy}
        onChange={e => {const next=e.target.value; if (joined) leave(()=>select(next)); else select(next);}}>{picker}</select>
      <button className="text-red-400 flex gap-2 items-center" disabled={busy} onClick={()=>leave(()=>router.push(back))}><LogOut size={16}/>Rời phòng</button>
    </header>
    <div className={"flex flex-1 min-h-0 flex-col " + (mentor ? "overflow-y-auto" : "lg:flex-row")}>
      <main className={"flex flex-col p-4 gap-4 " + (mentor ? "w-full mx-auto max-w-4xl flex-1" : "lg:w-[58%] overflow-y-auto")}>
        <div className="relative flex flex-col flex-1 items-center justify-center min-h-80 bg-[#14171D] border border-white/[0.08] rounded-2xl p-6 pt-20 text-center gap-3">
          <div className="absolute right-5 top-4 flex items-center gap-2 text-xs"><Avatar alt={name} size="sm"/>Bạn</div>
          <Avatar size="xl" alt={mentor ? "Học viên" : "Mentor"}/>
          <h1 className="text-lg font-semibold">{title}</h1>
          <p className="text-sm text-[#9BA1B0]">{start.toLocaleString("vi-VN")} – {end.toLocaleTimeString("vi-VN")}</p>
          {(access.start || access.update) && <form className="flex flex-wrap gap-2 justify-center w-full" onSubmit={e=>{
            e.preventDefault();
            const roomUrl = meetUrl(input.trim());
            if (roomUrl) void run(()=>startLearningSession(id,{roomUrl}),()=>setLink(undefined));
          }}>
            <input className="bg-black/30 border border-white/15 rounded-lg p-2 w-full max-w-xs" aria-label="Liên kết Google Meet"
              type="url" required maxLength={500} placeholder="https://meet.google.com/…" value={input} onChange={e=>setLink(e.target.value)}/>
            <Button type="submit" disabled={busy || !meetUrl(input.trim()) || input.trim()===url && live}>{live ? "Cập nhật Meet" : "Bắt đầu buổi học"}</Button>
          </form>}
          {(access.start || access.update) && input && !meetUrl(input.trim()) && <p className="text-sm text-red-300">Dùng liên kết https://meet.google.com/ với mã phòng, bỏ phần sau dấu ? hoặc #.</p>}
          {s.status==="Scheduled" && !access.start && <p>{mentor ? "Chỉ có thể bắt đầu trong giờ đã đặt." : "Chờ mentor bắt đầu buổi học."}</p>}
          {access.join && !joined && <Button disabled={busy || !url} onClick={()=>run(()=>joinLearningSession(id),()=>setJoined(true))}>Vào buổi học</Button>}
          {joined && live && url && <a className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3" target="_blank" rel="noopener noreferrer" href={url}><Video size={18}/>Mở Google Meet</a>}
          {live && <p className="text-xs text-[#9BA1B0]">Dùng nút Rời phòng khi học xong để ghi nhận thời gian tham dự.</p>}
          {access.end && <Button disabled={busy} onClick={()=>{if(window.confirm("Kết thúc buổi học cho cả hai người?")) void run(()=>endLearningSession(id),()=>setJoined(false));}}>Kết thúc buổi học</Button>}
          {error && <NoticeBanner variant="error">{error} <button onClick={refresh}>Tải lại</button></NoticeBanner>}
        </div>
        <div className="flex flex-wrap mx-auto justify-center gap-5 items-center text-sm bg-[#14171D] rounded-full border border-white/10 py-3 px-5">
          <button onClick={()=>{setOpen(!mentor || !open || tab!=="chat");setTab("chat");}} className="flex gap-2"><MessageSquare size={18}/>Tin nhắn</button>
          {mentor && <button onClick={()=>{setOpen(!open || tab==="chat");setTab("notes");}}>Tài liệu & ghi chú</button>}
          <button disabled={busy} onClick={()=>leave(()=>router.push(back))} className="underline">Chi tiết đơn</button>
        </div>
      </main>
      <aside hidden={!open} className={"bg-[#0D0E10] border-white/[0.08] p-4 space-y-4 " + (mentor ? "border-t w-full max-w-4xl mx-auto" : "lg:w-[42%] border-l overflow-y-auto")}>
        <Tabs items={tabs} activeId={tab} onChange={setTab} className="flex-wrap max-w-full"/>
        <div hidden={tab!=="notes"}><Notes {...content}/></div>
        {tab==="files" && <Materials {...content}/>}
        {tab==="tasks" && <Tasks {...content} mentor={mentor} menteeId={s.menteeId}/>}
        {tab==="escrow" && <Escrow bookingId={bookingId} />}
        {open && tab==="chat" && <RoomConversation target={target} userId={userId}/>}
      </aside>
    </div>
  </div>;
}

function Escrow({bookingId}:{bookingId:string}) {
  const read = useCallback(()=>getBookingEscrow(bookingId),[bookingId]);
  const {data,error,refresh} = useRemote(read,30000);
  if (error) return <NoticeBanner variant="error">{error} <button onClick={refresh}>Thử lại</button></NoticeBanner>;
  if (!data) return <p>Đang tải trạng thái ký quỹ…</p>;
  const status = data.releasedAtUtc ? "Đã giải ngân." : data.status === "ReviewRequired" ? "Cần đối soát." : data.status === "Holding" ? "Đang giữ tiền ký quỹ." : data.status;
  return <div className="space-y-3 text-sm">
    <EscrowShield amount={amount(data.totalAmount,data.currency)} description={status + (data.disbursementLocked ? " Giải ngân đang bị khóa." : "")}/>
    <p>Xem kết quả từng buổi trong Ghi chú và Tài liệu. Khi tất cả buổi học đã kết thúc, mở Chi tiết đơn để kiểm tra điều kiện hoàn thành.</p>
  </div>;
}
