import test from "node:test";
import assert from "node:assert/strict";
import { arrange, draft, payload } from "../src/features/mentors/studio.ts";

const service = {
  id: "service-a", version: 9, title: "CV", serviceType: "Tier1_ReviewCV",
  price: 120000, currency: "VND", durationMinutes: 75, totalSessions: 2,
  description: "Góp ý CV", deliverables: "PDF\nGhi chú", isActive: false,
};

test("empty tiers are unsaved drafts and multiple services per tier are retained", () => {
  const empty = arrange([]);
  assert.equal(empty.length, 3);
  assert.ok(empty.every(item => !item.original && !item.dirty && !item.title));
  const rows = arrange([service, {...service, id:"service-b"}]);
  assert.equal(rows.length, 4);
  assert.equal(rows[1].original.id, "service-b");
});

test("service edits preserve real terms and exclude version and UI metadata from JSON", () => {
  const row = draft(service.serviceType, service);
  assert.equal(row.original.version, 9);
  assert.deepEqual(row.deliverables, ["PDF", "Ghi chú"]);
  assert.deepEqual({ ...payload(row), id:row.original.id, version:row.original.version }, service);
});

test("do not send drafts with missing deliverables, invalid durations or invalid prices", () => {
  const row = draft(service.serviceType, service);
  for (const changes of [{price:1.5}, {durationMinutes:241}, {totalSessions:0}, {deliverables:[" "]}, {currency:"USD",price:5001}]) {
    assert.throws(() => payload({...row,...changes}));
  }
  assert.equal(payload({...row,currency:"USD",price:99.99}).price,99.99);
});
