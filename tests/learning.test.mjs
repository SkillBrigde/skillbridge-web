import test from "node:test";
import assert from "node:assert/strict";
import { sessionAccess, meetUrl, validateFile, chooseSession, mergeMessages } from "../src/features/learning/session.ts";

const scheduled = {
  id:"s", bookingSessionId:"b", status:"Scheduled",
  scheduledStartUtc:"2026-12-21T09:00:00Z", scheduledEndUtc:"2026-12-21T10:00:00Z",
};
const live = {...scheduled,id:"l",bookingSessionId:"c",status:"InProgress"};
const start = Date.parse(scheduled.scheduledStartUtc);
const end = Date.parse(scheduled.scheduledEndUtc);

test("learning access follows participant role and attendance boundaries",()=>{
  assert.equal(sessionAccess(scheduled,true,start-1).start,false);
  assert.equal(sessionAccess(scheduled,true,start).start,true);
  assert.equal(sessionAccess(scheduled,false,start).start,false);
  assert.equal(sessionAccess(scheduled,true,end).start,false);
  assert.equal(sessionAccess(live,true,end-1).end,false);
  assert.equal(sessionAccess(live,true,end).end,true);
  assert.equal(sessionAccess(live,false,end).end,false);
  assert.equal(sessionAccess(live,false,end+1799999).join,true);
  assert.equal(sessionAccess(live,true,end+1800000).join,false);
  assert.equal(sessionAccess({...live,status:"Cancelled"},true,start).writable,false);
});

test("room selection supports both booking and learning IDs",()=>{
  assert.equal(chooseSession([scheduled,live],"b",start),scheduled);
  assert.equal(chooseSession([scheduled,live],"s",start),scheduled);
  assert.equal(chooseSession([scheduled,live],null,start),live);
  assert.equal(chooseSession([scheduled,live],"unknown",start),undefined);
  assert.equal(chooseSession([],null,start),undefined);
});

test("meeting navigation and material input validation",()=>{
  const link = "https://meet.google.com/abc-defg-hij";
  assert.equal(meetUrl(link),link);
  for (const url of [null,"http://meet.google.com/test","https://meet.google.com.example.org/test",link+"?x=1"])
    assert.equal(meetUrl(url),null);
  const file = {name:"Bài tập.PDF",size:10*1024*1024};
  assert.equal(validateFile(file),"");
  assert.ok(validateFile({...file,size:0}));
  assert.ok(validateFile({...file,size:file.size+1}));
  assert.ok(validateFile({...file,name:"unsafe.html"}));
});

test("messages remain ordered and isolated across overlapping pages, edits and deletions",()=>{
  const row = {conversationId:"a",id:"1",sequence:1,content:"old"};
  const edit = {...row,editedAtUtc:"2026-12-21T09:00:00Z",content:"edited"};
  const removed = {...row,isDeleted:true,content:""};
  const second = {...row,id:"2",sequence:2};
  assert.deepEqual(mergeMessages("a",[second,edit],[row,second,{...row,conversationId:"b"}]),[edit,second]);
  assert.deepEqual(mergeMessages("a",[removed],[edit]),[removed]);
});
