"use client";

import { useCallback, useState } from "react";
import { Download, FileText, Trash2 } from "lucide-react";
import { Button, Input, Textarea, NoticeBanner } from "@/components/ui";
import { allPages, message } from "@/lib/api-results";
import { addActionItem, addSessionNote, completeActionItem, deleteSessionMaterial, deleteSessionNote,
  downloadMaterial, getActionItems, getSessionMaterials, getSessionNotes, updateSessionNote,
  uploadSessionMaterial } from "@/services";
import type { SessionNoteResponse } from "@/types/api";
import { validateFile } from "./session";
import { useRemote } from "./useRemote";

type Props = {id:string; userId:string; writable:boolean};
const box = "rounded-xl p-3 border border-white/10 bg-[#14171D] text-sm space-y-2 break-words";
const row = "flex items-center gap-2 flex-wrap";

function Status({error,loading,retry}: {error:string;loading:boolean;retry:()=>void}) {
  if (error) return <NoticeBanner variant="error">{error} <button className="underline" onClick={retry}>Tải lại</button></NoticeBanner>;
  return loading ? <p role="status">Đang tải…</p> : null;
}

export function Notes({id,userId,writable}:Props) {
  const load = useCallback(() => allPages(p => getSessionNotes(id,p)),[id]);
  const {data,error,run,refresh,busy} = useRemote(load,20000);
  const [editing,setEditing] = useState<SessionNoteResponse>();
  const [text,setText] = useState("");
  const [personal,setPersonal] = useState(true);
  function reset() { setEditing(undefined); setText(""); setPersonal(true); }
  return <div className="space-y-3">
    <Status error={error} loading={!data} retry={refresh} />
    {writable && <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      const note = {content:text.trim(),isPrivate:personal};
      if (!note.content) return;
      void run(() => editing ? updateSessionNote(id,editing.id,note) : addSessionNote(id,note),reset);
    }}>
      <Textarea rows={5} required maxLength={10000} disabled={busy} value={text} onChange={event => setText(event.target.value)} placeholder="Nhập ghi chú cho buổi học…" />
      <div className={row}>
        <label className="mr-auto text-xs"><input type="checkbox" disabled={busy} checked={personal} onChange={e => setPersonal(e.target.checked)} /> {personal ? "Chỉ mình tôi" : "Chia sẻ với người cùng học"}</label>
        {editing && <Button variant="ghost" type="button" disabled={busy} onClick={reset}>Hủy sửa</Button>}
        <Button disabled={busy || !text.trim()}>{editing ? "Lưu thay đổi" : "Lưu ghi chú"}</Button>
      </div>
    </form>}
    {data?.length === 0 && <p>Chưa có ghi chú.</p>}
    {data?.filter(n => !n.isPrivate || n.authorId === userId).map(n => <article className={box} key={n.id}>
      <p className="text-xs text-[#9BA1B0]">{n.authorId === userId ? "Bạn" : "Người cùng học"} · {n.isPrivate ? "Riêng tư" : "Đã chia sẻ"} · {new Date(n.updatedAtUtc).toLocaleString("vi-VN")}</p>
      <p className="whitespace-pre-wrap">{n.content}</p>
      {writable && n.authorId === userId && <div className={row}>
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => {setEditing(n); setText(n.content); setPersonal(n.isPrivate);}}>Sửa</Button>
        <Button variant="destructive" size="sm" disabled={busy} onClick={() => {
          if (confirm("Xóa ghi chú này?")) void run(() => deleteSessionNote(id,n.id),() => {if (editing?.id === n.id) reset();});
        }}>Xóa</Button>
      </div>}
    </article>)}
  </div>;
}

export function Materials({id,userId,writable}:Props) {
  const load = useCallback(() => allPages(p => getSessionMaterials(id,p)),[id]);
  const {data,error,run,refresh,busy} = useRemote(load,20000);
  const [file,setFile] = useState<File>();
  const [issue,setIssue] = useState("");
  return <div className="space-y-3">
    <Status error={error} loading={!data} retry={refresh} />
    {issue && <NoticeBanner variant="error" message={issue} />}
    {writable && <form className={box} onSubmit={e => {
      e.preventDefault();
      const form = e.currentTarget;
      if (!file || validateFile(file)) return;
      void run(() => uploadSessionMaterial(id,file),() => { form.reset(); setFile(undefined); });
    }}>
      <label className="block text-xs">Tài liệu chung · PDF, PNG, JPEG, TXT UTF-8 · tối đa 10 MiB
        <input required type="file" disabled={busy} accept=".pdf,.png,.jpg,.jpeg,.txt" className="block mt-3 w-full file:rounded-lg file:bg-[#252944] file:mr-3 file:px-3 file:py-2" onChange={e => {
          const selected = e.target.files?.[0];
          setFile(selected);
          setIssue(selected ? validateFile(selected) : "");
        }} />
      </label>
      <Button disabled={!file || !!validateFile(file) || busy}>{busy ? "Đang xử lý…" : "Tải tài liệu lên"}</Button>
    </form>}
    {data?.length === 0 && <p>Chưa có tài liệu.</p>}
    {data?.map(item => <div className={box} key={item.id}>
      <div className={row}><FileText size={16}/><span className="break-all">{item.fileName}</span></div>
      <p className="text-xs text-[#9BA1B0]">{item.fileSizeBytes.toLocaleString("vi-VN")} byte · {new Date(item.createdAtUtc).toLocaleString("vi-VN")}</p>
      <div className={row}>
        <Button variant="secondary" size="sm" onClick={async () => {
          setIssue("");
          try {await downloadMaterial(id,item);} catch(e) {setIssue(message(e));}
        }}><Download size={14}/>Tải xuống</Button>
        {writable && item.uploadedBy === userId && <Button variant="destructive" size="sm" disabled={busy} onClick={() => {
          if (confirm("Xóa tài liệu " + item.fileName + "?")) void run(() => deleteSessionMaterial(id,item.id));
        }}><Trash2 size={14}/>Xóa</Button>}
      </div>
    </div>)}
  </div>;
}

export function Tasks({id,userId,writable,mentor,menteeId}:Props & {mentor:boolean;menteeId:string}) {
  const load = useCallback(() => allPages(p => getActionItems(id,p)),[id]);
  const {data,error,run,refresh,busy} = useRemote(load,20000);
  return <div className="space-y-3">
    <Status error={error} loading={!data} retry={refresh} />
    {mentor && writable && <form className={box} onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      const due = String(values.get("due"));
      void run(async () => {
        if (due && Date.parse(due) <= Date.now()) throw new Error("Hãy chọn hạn nộp trong tương lai.");
        const title = String(values.get("title")).trim();
        if (!title) throw new Error("Hãy nhập tên nhiệm vụ.");
        return addActionItem(id,{assignedTo:menteeId,title,description:String(values.get("description")).trim(),
          dueDate:due ? new Date(due).toISOString() : null});
      },() => form.reset());
    }}>
      <fieldset disabled={busy} className="space-y-2 min-w-0">
        <Input name="title" maxLength={200} required placeholder="Tên nhiệm vụ" />
        <Textarea name="description" maxLength={4000} placeholder="Mô tả (tùy chọn)" />
        <label className="text-xs block">Hạn nộp theo giờ địa phương (tùy chọn)<Input className="[color-scheme:dark]" type="datetime-local" name="due" /></label>
        <Button>Giao cho học viên</Button>
      </fieldset>
    </form>}
    {data?.length === 0 && <p>Chưa có nhiệm vụ.</p>}
    {data?.map(item => <article className={box} key={item.id}>
      <h3 className="font-semibold">{item.title}</h3>
      <p className="whitespace-pre-wrap">{item.description}</p>
      {item.dueDate && <p>Hạn nộp · {new Date(item.dueDate).toLocaleString("vi-VN")}</p>}
      <p className="text-xs">{item.isCompleted ? "Đã hoàn thành" : "Chưa hoàn thành"}</p>
      {writable && !mentor && item.assignedTo === userId && <Button size="sm" disabled={busy} onClick={() =>
        void run(() => completeActionItem(id,item.id,{isCompleted:!item.isCompleted}))
      }>{item.isCompleted ? "Đánh dấu chưa xong" : "Hoàn thành"}</Button>}
    </article>)}
  </div>;
}
