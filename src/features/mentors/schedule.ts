import type { AvailabilityRuleResponse, UpdateAvailabilityRuleRequest, BookingResponse } from "@/types/api";

export type WindowDraft = UpdateAvailabilityRuleRequest & {id?: string};
type Change =
  | {kind:"delete"; id:string}
  | {kind:"update"; id:string; data:UpdateAvailabilityRuleRequest}
  | {kind:"create"; data:Omit<UpdateAvailabilityRuleRequest,"isActive">};

function time(value: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)) throw new Error("Hãy nhập đủ giờ bắt đầu và kết thúc.");
  return value.length === 5 ? value + ":00" : value;
}

function overlaps(a: WindowDraft, b: WindowDraft) {
  return a.dayOfWeek === b.dayOfWeek && a.startTime < b.endTime && b.startTime < a.endTime;
}

export function planRules(original: AvailabilityRuleResponse[], drafts: WindowDraft[]) {
  const steps: Change[] = [];
  const rows = drafts.filter(r => r.id || r.isActive).map(r => {
    const row = {...r, startTime: time(r.startTime), endTime: time(r.endTime)};
    if (row.startTime >= row.endTime) throw new Error("Giờ kết thúc phải sau giờ bắt đầu trong cùng ngày.");
    return row;
  });
  const active = rows.filter(row => row.isActive);
  if (active.some((row, i) => active.slice(i + 1).some(other => overlaps(row, other))))
    throw new Error("Có khoảng giờ bị trùng trong cùng ngày. Hãy kiểm tra lại lịch.");
  const updates: Change[] = [];
  for (const old of original) {
    const next = rows.find(row => row.id === old.id);
    if (!next) {
      steps.push({kind:"delete",id:old.id});
      continue;
    }
    const {dayOfWeek, startTime, endTime, isActive} = next;
    const data = {dayOfWeek, startTime, endTime, isActive};
    if (dayOfWeek === old.dayOfWeek && startTime === old.startTime && endTime === old.endTime && isActive === old.isActive) continue;
    // Release a previous interval before another edited window takes its place.
    if (old.isActive && isActive && active.some(r => r.id !== old.id && overlaps(r,old)))
      steps.push({kind:"update",id:old.id,data:{...data,isActive:false}});
    (isActive ? updates : steps).push({kind:"update",id:old.id,data});
  }
  steps.push(...updates);
  for (const {id, dayOfWeek, startTime, endTime} of active) {
    if (!id) steps.push({kind:"create",data:{dayOfWeek,startTime,endTime}});
  }
  return steps;
}

export function upcoming(orders: BookingResponse[], mentorId: string, now: number) {
  return orders.filter(b => b.mentorId === mentorId && ["Confirmed","AwaitingMentor"].includes(b.status))
    .flatMap(b => b.sessions.flatMap(session => {
      const startMs = Date.parse(session.startAtUtc ?? "");
      const endMs = Date.parse(session.endAtUtc ?? "");
      if (!(endMs > now && startMs < endMs)) return [];
      return [{
        id: b.id, sessionId: session.id, startMs, endMs, code:b.bookingCode, status:b.status,
        amount: new Intl.NumberFormat("vi-VN",{style:"currency",currency:b.currency}).format(b.totalAmount),
        serviceName: b.serviceSnapshot.title, durationLabel: b.serviceSnapshot.durationMinutes + " phút",
        intake: {coreIssue:b.intakeForm.coreQuestion, expectation:b.intakeForm.targetGoals,
          links:b.intakeForm.attachedLinks.split(/[\n,]/).map(link => link.trim()).filter(link => /^https?:\/\//i.test(link))},
      }];
    })).sort((a,b) => a.startMs - b.startMs);
}
