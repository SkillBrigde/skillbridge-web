import test from "node:test";
import assert from "node:assert/strict";
import { permissions, eligibleSlots } from "../src/features/booking/orders.ts";

const now = Date.parse("2027-01-01T10:00:00Z");
const hour = 3600000;
const at = hours => new Date(now + hours * hour).toISOString();
const session = {id:"s",slotId:"old",startAtUtc:at(24),endAtUtc:at(25)};
const booking = {
  mentorId:"profile", menteeUserId:"a", status:"Confirmed", heldUntilUtc:at(1),
  serviceSnapshot:{mentorUserId:"b",durationMinutes:60},
  sessions:[session],rescheduleRequests:[],
};
const learner = (data, time=now) => permissions(data,"a","mentee",time);
const mentor = (data, time=now) => permissions(data,"b","mentor",time);

test("only the paying mentee can start checkout before hold expiry", () => {
  const pending = {...booking,status:"PendingPayment"};
  assert.ok(learner(pending).pay);
  assert.ok(!mentor(pending).pay);
  assert.ok(!learner(pending,now+hour).pay);
  assert.ok(!learner(booking).pay);
});

test("only the assigned mentor confirms a paid booking before the first session", () => {
  const paid = {...booking,status:"AwaitingMentor"};
  assert.ok(mentor(paid).confirm);
  assert.ok(!learner(paid).confirm);
  assert.ok(!permissions(paid,"other","mentor",now).confirm);
  assert.ok(!mentor(paid,now+24*hour).confirm);
  assert.ok(!mentor(booking).confirm);
});

test("paid cancellations enforce the 24 hour boundary for mentees", () => {
  assert.ok(learner(booking).cancel);
  assert.ok(!learner(booking,now+1).cancel);
  assert.ok(mentor(booking,now+1).cancel);
  assert.ok(!mentor(booking,now+24*hour).cancel);
  assert.ok(!mentor({...booking,status:"RefundReview"}).cancel);
});

test("requests need the other party and prevent duplicate changes to a session", () => {
  const request = {bookingSessionId:"s",requestedByUserId:"a",status:"Pending"};
  const pending = {...booking,rescheduleRequests:[request]};
  assert.ok(learner(booking).move(session));
  assert.ok(!learner(pending).move(session));
  assert.ok(!learner(pending).respond(request));
  assert.ok(mentor(pending).respond(request));
  assert.ok(!permissions(pending,"other","mentor",now).respond(request));
  const applying = {...booking,rescheduleRequests:[{...request,status:"Applying"}]};
  assert.ok(!mentor(applying).cancel);
  assert.ok(!learner(applying).move(session));
});

test("replacement slots must match mentor and duration and avoid other sessions", () => {
  const slot = {id:"new",mentorId:"profile",status:"Available",startAtUtc:at(30),endAtUtc:at(31)};
  const order = {...booking,sessions:[session,{id:"s2",slotId:"second",startAtUtc:at(31),endAtUtc:at(32)}]};
  const slots = [slot,{...slot,id:"old"},{...slot,status:"Booked"},{...slot,mentorId:"another"},
    {...slot,endAtUtc:at(32)},{...slot,startAtUtc:at(30.5),endAtUtc:at(31.5)},{...slot,startAtUtc:at(-1),endAtUtc:at(0)}];
  assert.deepEqual(eligibleSlots(order,"s",slots,now),[slot]);
});

test("completion is offered only after all sessions end and no change is applying", () => {
  assert.ok(!learner(booking).complete);
  assert.ok(learner(booking,now+25*hour).complete);
  assert.ok(!mentor({...booking,rescheduleRequests:[{status:"Applying"}]},now+25*hour).complete);
});
