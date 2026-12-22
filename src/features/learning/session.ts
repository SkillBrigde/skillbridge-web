import type { LearningSessionResponse, MessageResponse } from "@/types/api";

export const sessionLabels = {
  Scheduled:"Đã lên lịch", InProgress:"Đang học", Completed:"Đã kết thúc", Cancelled:"Đã hủy",
};

export function meetUrl(value: string | null) {
  if (!value || value.length > 500 || !/^https:\/\/meet\.google\.com(?::443)?\/[a-z0-9-]+$/i.test(value)) return null;
  return value;
}

export function sessionAccess(s: LearningSessionResponse, mentor: boolean, now: number) {
  const start = Date.parse(s.scheduledStartUtc);
  const end = Date.parse(s.scheduledEndUtc);
  const live = s.status === "InProgress";
  return {
    start: mentor && s.status === "Scheduled" && now >= start && now < end,
    update: mentor && live,
    end: mentor && live && now >= end,
    join: live && now >= start && now < end + 30*60000,
    writable: s.status !== "Cancelled",
  };
}

export function chooseSession(rows: LearningSessionResponse[], selected: string | null, now: number) {
  if (selected) return rows.find(s => s.id === selected || s.bookingSessionId === selected);
  return rows.find(s => s.status === "InProgress")
    ?? rows.find(s => s.status === "Scheduled" && Date.parse(s.scheduledEndUtc) > now)
    ?? rows.at(-1);
}

export function validateFile(file: Pick<File,"name"|"size">) {
  if (!file.size || file.size > 10*1024*1024) return "Tệp phải có nội dung và không vượt quá 10 MiB.";
  if (file.name.length > 150 || file.name !== file.name.trim() || /[\\/:]/.test(file.name)) return "Tên tệp không hợp lệ hoặc dài quá 150 ký tự.";
  if (!/\.(pdf|png|jpe?g|txt)$/i.test(file.name)) return "Chỉ nhận PDF, PNG, JPEG và TXT UTF-8.";
  return "";
}

export function mergeMessages(id:string, existing:MessageResponse[], incoming:MessageResponse[]) {
  const rows = new Map<string,MessageResponse>();
  for (const row of [...existing,...incoming]) {
    if (row.conversationId !== id) continue;
    const previous = rows.get(row.id);
    if (previous?.isDeleted || (!row.isDeleted && previous?.editedAtUtc && (!row.editedAtUtc || previous.editedAtUtc > row.editedAtUtc))) continue;
    rows.set(row.id,row);
  }
  return [...rows.values()].sort((a,b) => a.sequence - b.sequence);
}
