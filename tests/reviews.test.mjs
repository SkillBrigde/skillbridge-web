import test from "node:test";
import assert from "node:assert/strict";
import { editable, findPending, reviewInput, rememberReview, savedReview } from "../src/features/reviews/review.ts";

const ratings = {expertise:1,communication:2,helpfulness:3,overall:4};
const item = {bookingId:"11111111-1111-1111-1111-111111111111",sessionId:"s",mentorId:"mentor"};

test("review submission maps all four scores and enforces backend limits",()=>{
  assert.deepEqual(reviewInput(ratings," Tốt "),{
    expertiseRating:1,communicationRating:2,helpfulnessRating:3,overallRating:4,comment:"Tốt",
  });
  for (const score of [0,6,2.5,undefined]) assert.throws(()=>reviewInput({...ratings,overall:score},"Tốt"));
  assert.throws(()=>reviewInput(ratings,"    "));
  assert.throws(()=>reviewInput(ratings,"a".repeat(4001)));
  assert.equal(reviewInput(ratings,"a".repeat(4000)).comment.length,4000);
});

test("edit window is exclusive at 48 hours from creation",()=>{
  const created = "2026-01-01T08:00:00+07:00";
  const now = Date.parse(created);
  assert.equal(editable(created,now-1),false);
  assert.equal(editable(created,now),true);
  assert.equal(editable(created,now+48*3600000-1),true);
  assert.equal(editable(created,now+48*3600000),false);
});

test("pending API uses totalPages and exact booking or Learning session IDs",async()=>{
  const read = async page=>({page,totalPages:2,items:page===2 ? [item] : []});
  assert.equal(await findPending("s",read),item);
  assert.equal(await findPending(item.bookingId,read),item);
  assert.equal(await findPending("1111",read),undefined);
});

test("review lookups isolate users, retain only IDs and tolerate blocked storage",t=>{
  const data = new Map();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  t.after(()=>{
    if (descriptor) Object.defineProperty(globalThis,"localStorage",descriptor);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),
  }});
  const id = "22222222-2222-2222-2222-222222222222";
  rememberReview("a",item,{id,comment:"private draft"});
  assert.equal(savedReview("b","s"),undefined);
  assert.deepEqual(savedReview("a",item.bookingId),{bookingId:item.bookingId,id});
  assert.equal(savedReview("a","s").id,id);
  for (const value of data.values()) assert.deepEqual(JSON.parse(value),{bookingId:item.bookingId,id});
  Object.defineProperty(globalThis,"localStorage",{configurable:true,get(){throw Error("blocked");}});
  rememberReview("a",item,{id});
  assert.equal(savedReview("a","s"),undefined);
});
