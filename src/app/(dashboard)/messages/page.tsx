"use client";

import { useState } from "react";
import Link from "next/link";
import { RequireRole } from "@/components/auth/require-role";
import { Badge, Card, NoticeBanner } from "@/components/ui";
import { Conversation } from "@/features/messaging/Conversation";
import { useRemote } from "@/features/learning/useRemote";
import { useSession } from "@/lib/store";
import { allPages } from "@/lib/api-results";
import { listConversations, unreadCount } from "@/services";

async function inbox() {
  const [rows,unread] = await Promise.all([allPages(listConversations),unreadCount()]);
  return {rows,unread:unread.count};
}

export default function MessagesPage() {
  const {user} = useSession();
  return <RequireRole title="Tin nhắn">{user && <Inbox key={user.id} userId={user.id}/>}</RequireRole>;
}

function Inbox({userId}:{userId:string}) {
  const {data,error,refresh} = useRemote(inbox,15000);
  const [id,setId] = useState("");
  return <div className="mx-auto max-w-6xl py-10 px-4 space-y-4">
    <h1 className="text-2xl font-bold">Tin nhắn {data && <Badge variant="brand">{data.unread} chưa đọc</Badge>}</h1>
    {error && <NoticeBanner variant="error">{error} <button onClick={refresh}>Thử lại</button></NoticeBanner>}
    <div className="grid gap-4 md:grid-cols-3">
      <Card className="p-3 space-y-2 min-w-0 max-h-[65vh] overflow-y-auto">
        {!data && !error && "Đang tải hội thoại…"}
        {data?.rows.length === 0 && <p>Chưa có hội thoại. <Link href="/bookings" className="underline">Xem đơn đặt lịch</Link></p>}
        {data?.rows.map(c => <button key={c.id} onClick={() => setId(c.id)} className={"block text-left w-full p-3 rounded-lg " + (id === c.id ? "bg-[#333878]" : "bg-[#1C2028]")}>
          <span className="text-xs">Tài khoản · {c.participantId.slice(-8)} {c.unreadCount > 0 && <Badge variant="brand">{c.unreadCount}</Badge>}</span>
          <p className="truncate text-sm">{c.lastMessagePreview || "Chưa có tin nhắn"}</p>
          {c.lastMessageAtUtc && <span className="text-xs text-[#9BA1B0]">{new Date(c.lastMessageAtUtc).toLocaleString("vi-VN")}</span>}
        </button>)}
      </Card>
      <Card className="p-4 md:col-span-2 min-w-0">
        {id ? <Conversation key={id} id={id} userId={userId} onRead={refresh} /> : "Chọn một hội thoại để xem tin nhắn."}
      </Card>
    </div>
  </div>;
}
