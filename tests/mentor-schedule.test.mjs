import test from "node:test";
import assert from "node:assert/strict";
import { planRules, upcoming } from "../src/features/mentors/schedule.ts";

const sunday = { id: "a", mentorId: "m", dayOfWeek: 0, startTime: "08:00:00", endTime: "10:00:00", isActive: true };
const later = { ...sunday, id: "b", startTime: "10:00:00", endTime: "12:00:00" };

test("unchanged rules are not rewritten, and Sunday stays zero", () => {
  assert.deepEqual(planRules([sunday], [{ ...sunday, startTime:"08:00" }]), []);
  assert.deepEqual(planRules([], [{ ...sunday, id: undefined, endTime: "10:00" }]), [
    { kind:"create", data:{dayOfWeek:0, startTime:"08:00:00", endTime:"10:00:00"} },
  ]);
});

test("disabling a window preserves its ID, deletion is explicit", () => {
  assert.deepEqual(planRules([sunday, later], [{...sunday,isActive:false}]), [
    {kind:"update",id:"a",data:{dayOfWeek:0,startTime:"08:00:00",endTime:"10:00:00",isActive:false}},
    {kind:"delete",id:"b"},
  ]);
});

test("detect invalid or overlapping windows before saving, allow adjacent ones", () => {
  assert.throws(() => planRules([], [{...sunday, endTime:"07:00"}]));
  assert.throws(() => planRules([], [{...sunday, startTime:""}]));
  assert.throws(() => planRules([], [sunday, {...later, startTime:"09:59"}]));
  assert.deepEqual(planRules([sunday,later],[sunday,later]), []);
});

test("moving an interval frees its old range before another edit occupies it", () => {
  const steps = planRules([sunday,later], [{...sunday,endTime:"11:00"}, {...later,startTime:"11:00"}]);
  assert.equal(steps[0].id,"b");
  assert.equal(steps[0].data.isActive,false);
  assert.deepEqual(steps.slice(1).map(s => s.data.isActive),[true,true]);
});

test("upcoming sessions exclude expired, cancelled and other mentors' bookings", () => {
  const booking = {
    id:"b",mentorId:"m",status:"Confirmed",currency:"VND",totalAmount:300000,
    serviceSnapshot:{title:"Tư vấn",durationMinutes:60},
    intakeForm:{attachedLinks:"https://example.org, javascript:bad"},
    sessions:[1,3,2].map(id => ({id, startAtUtc:new Date(id*1000).toISOString(), endAtUtc:new Date(id*1000+500).toISOString()})),
  };
  const result = upcoming([booking,{...booking,status:"Cancelled"},{...booking,mentorId:"other"}],"m",1600);
  assert.deepEqual(result.map(s => s.sessionId),[2,3]);
  assert.deepEqual(result[0].intake.links,["https://example.org"]);
});
