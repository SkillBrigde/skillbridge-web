"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { Button, NoticeBanner, Textarea } from "@/components/ui";
import { deleteMessage, editMessage, getMessages, markConversationRead, openConversation, sendMessage } from "@/services";
import type { MessageResponse } from "@/types/api";
import { mergeMessages } from "@/features/learning/session";
import { useRemote } from "@/features/learning/useRemote";
import { message } from "@/lib/api-results";

export function RoomConversation({target,userId}: {target:string;userId:string}) {
  const read = useCallback(async () => {
    const result = await openConversation(target);
    if (result.participantId !== target) throw new Error("Không xác định được người nhận.");
    return result;
  },[target]);
  const {data,error,refresh} = useRemote(read);
  if (error) return <NoticeBanner variant="error">{error} <button onClick={refresh}>Thử lại</button></NoticeBanner>;
  if (!data) return <p>Đang mở hội thoại…</p>;
  return <>
    <p className="text-xs text-[#9BA1B0] mb-3">Hội thoại chung cho các buổi học giữa hai người. <Link href="/messages" className="underline">Hộp thư</Link></p>
    <Conversation key={data.id} id={data.id} userId={userId} />
  </>;
}

export function Conversation({id,userId,onRead}: {id:string;userId:string;onRead?:()=>void}) {
  const [text,setText] = useState("");
  const [editing,setEditing] = useState<string>();
  const [readError,setReadError] = useState("");
  const [history,setHistory] = useState<MessageResponse[]>([]);
  const [older,setOlder] = useState<string | null>();
  const [loadingOlder,setLoadingOlder] = useState(false);
  const [olderError,setOlderError] = useState("");
  const readThrough = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const scroll = useRef(true);
  const cache = useRef<MessageResponse[]>([]);
  const read = useCallback(async () => {
    const first = await getMessages(id);
    const previous = cache.current;
    const newest = previous.at(-1);
    let page = first;
    const items = [...first.items];
    // Recover any gap after the tab has been in the background.
    while (newest && page.nextCursor && Number(page.nextCursor) > newest.sequence) {
      page = await getMessages(id,page.nextCursor);
      items.push(...page.items);
    }
    const rows = mergeMessages(id,previous,items);
    cache.current = rows;
    return {rows, cursor:page.nextCursor ? String(rows[0]?.sequence) : null};
  },[id]);
  const {data,error,busy,run,refresh} = useRemote(read,4000);
  const rows = mergeMessages(id,history,data?.rows ?? []);
  const cursor = older === undefined ? data?.cursor : older;
  const last = rows.at(-1);
  const latestIncoming = data?.rows.findLast(row => row.senderId !== userId && !row.isDeleted);

  useEffect(() => {
    const node = list.current;
    if (node && scroll.current) node.scrollTop = node.scrollHeight;
  },[last?.sequence]);

  useEffect(() => {
    if (!latestIncoming || latestIncoming.sequence <= readThrough.current || document.hidden) return;
    const node = list.current;
    if (node && node.scrollHeight - node.scrollTop - node.clientHeight > 48) return;
    let active = true;
    markConversationRead(id,latestIncoming.id).then(() => {
      if (!active) return;
      readThrough.current = latestIncoming.sequence;
      setReadError("");
      onRead?.();
    }).catch(e => { if (active) setReadError(message(e)); });
    return () => {active=false;};
  },[id,latestIncoming,onRead]);

  async function loadEarlier() {
    if (!cursor || loadingOlder) return;
    setLoadingOlder(true);
    setOlderError("");
    try {
      const page = await getMessages(id,cursor);
      const node = list.current;
      const height = node?.scrollHeight ?? 0;
      setHistory(old => mergeMessages(id,old,page.items));
      setOlder(page.nextCursor);
      requestAnimationFrame(() => {
        if (node) node.scrollTop += node.scrollHeight - height;
      });
    } catch(e) {setOlderError(message(e));}
    finally {setLoadingOlder(false);}
  }

  function clear() { setText(""); setEditing(undefined); }

  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = text.trim();
    if (!content || busy) return;
    void run(async () => {
      const sent = editing ? await editMessage(id,editing,content) : await sendMessage(id,content);
      if (editing) {
        cache.current = cache.current.map(m => m.id === editing ? sent : m);
        setHistory(old => old.map(m => m.id === editing ? sent : m));
      }
      else scroll.current = true;
    },clear);
  }

  return <div className="flex flex-col gap-3 text-sm text-[#E3E2E5]">
    {(error || readError || olderError) && <NoticeBanner variant="error">{error || readError || olderError} <button onClick={refresh}>Tải lại</button></NoticeBanner>}
    <div ref={list} className="space-y-3 h-[40vh] min-h-44 overflow-y-auto px-1" onScroll={e => {
      const node = e.currentTarget;
      scroll.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
    }}>
      {cursor && <Button size="sm" variant="secondary" onClick={loadEarlier} disabled={loadingOlder}>Xem tin trước</Button>}
      {!data && !error && <p>Đang tải tin nhắn…</p>}
      {data && rows.length === 0 && <p className="text-[#9BA1B0]">Chưa có tin nhắn.</p>}
      {rows.map(m => {
        const mine = m.senderId === userId;
        return <article key={m.id} className={"w-fit max-w-[88%] rounded-xl px-3 py-2 " + (mine ? "ml-auto bg-[#333878]" : "bg-[#1C2028]")}>
          <p className="whitespace-pre-wrap break-words">{m.isDeleted ? "Tin nhắn đã xóa" : m.content}</p>
          <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-[#BDC2FF]">
            <span>{new Date(m.createdAtUtc).toLocaleString("vi-VN")}{m.isEdited && !m.isDeleted ? " · Đã sửa" : ""}</span>
            {mine && !m.isDeleted && <>
              <button disabled={busy} onClick={() => {setText(m.content);setEditing(m.id);}}>Sửa</button>
              <button disabled={busy} onClick={() => {
                if (confirm("Xóa tin nhắn này?")) void run(async () => {
                  await deleteMessage(id,m.id);
                  const deleted = {...m,isDeleted:true,content:""};
                  cache.current = mergeMessages(id,cache.current,[deleted]);
                  setHistory(old => old.map(row => row.id === m.id ? deleted : row));
                  if (editing === m.id) clear();
                });
              }}>Xóa</button>
            </>}
          </div>
        </article>;
      })}
    </div>
    <form onSubmit={submit} className="space-y-2">
      <Textarea disabled={busy} value={text} maxLength={4000} className="min-h-16" placeholder="Nhập tin nhắn…" onChange={e=>setText(e.target.value)} />
      <div className="flex justify-end gap-2">
        {editing && <Button type="button" variant="ghost" onClick={clear}>Hủy sửa</Button>}
        <Button disabled={busy || !text.trim()}><Send size={15}/>{editing ? "Lưu chỉnh sửa" : "Gửi"}</Button>
      </div>
    </form>
  </div>;
}
