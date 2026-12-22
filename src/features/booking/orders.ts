import type { AvailabilitySlotResponse, BookingResponse, BookingSessionResponse, RescheduleRequestResponse } from "@/types/api";

export function permissions(b: BookingResponse, user: string, role: string | null, now: number) {
  const mentee = role === "mentee" && b.menteeUserId === user;
  const mentor = role === "mentor" && b.serviceSnapshot.mentorUserId === user;
  const participant = mentee || mentor;
  const applying = b.rescheduleRequests.some(r => r.status === "Applying");
  const started = b.sessions.some(s => s.startAtUtc && Date.parse(s.startAtUtc) <= now);
  const paid = b.status === "AwaitingMentor" || b.status === "Confirmed";
  const close = b.sessions.some(s => s.startAtUtc && Date.parse(s.startAtUtc) < now + 86400000);
  const expired = ["Holding","PendingPayment"].includes(b.status) && Date.parse(b.heldUntilUtc) <= now;
  const active = participant && !applying && b.status === "Confirmed";
  return {
    mentor, mentee, expired,
    pay: mentee && b.status === "PendingPayment" && Date.parse(b.heldUntilUtc) > now,
    confirm: mentor && b.status === "AwaitingMentor" && !started,
    cancel: participant && (paid || b.status === "Holding" || b.status === "PendingPayment") &&
      !expired && !applying && !started && !(mentee && paid && close),
    complete: active && b.sessions.length > 0 && b.sessions.every(s => s.endAtUtc && Date.parse(s.endAtUtc) <= now),
    move: (s: BookingSessionResponse) => active && b.rescheduleRequests.length < 100 &&
      Date.parse(s.startAtUtc ?? "") > now && !b.rescheduleRequests.some(r => r.bookingSessionId === s.id && r.status === "Pending"),
    respond: (r: RescheduleRequestResponse) => active && r.status === "Pending" && r.requestedByUserId !== user,
  };
}

export function eligibleSlots(b: BookingResponse, sessionId: string, slots: AvailabilitySlotResponse[], now: number) {
  return slots.filter(slot => {
    const start = Date.parse(slot.startAtUtc);
    const end = Date.parse(slot.endAtUtc);
    return slot.status === "Available" && slot.mentorId === b.mentorId && start > now &&
      end - start === b.serviceSnapshot.durationMinutes * 60000 &&
      !b.sessions.some(s => s.slotId === slot.id || (s.id !== sessionId &&
        Date.parse(s.startAtUtc ?? "") < end && Date.parse(s.endAtUtc ?? "") > start));
  });
}

export function amount(value: number, currency: string) {
  return new Intl.NumberFormat("vi-VN", {style:"currency",currency}).format(value);
}

export function sessionTime(s: {startAtUtc: string | null; endAtUtc: string | null}) {
  if (!s.startAtUtc || !s.endAtUtc) return "Chưa xác định khung giờ";
  return new Intl.DateTimeFormat("vi-VN", {dateStyle:"short", timeStyle:"short", timeZone:"Asia/Ho_Chi_Minh"})
    .formatRange(Date.parse(s.startAtUtc), Date.parse(s.endAtUtc)) + " (GMT+7)";
}
