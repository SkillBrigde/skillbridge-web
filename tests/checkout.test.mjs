import assert from "node:assert/strict";
import test from "node:test";
import {
  callbackUrls,
  checkoutState,
  resolveBooking,
  statusLabels,
} from "../src/features/booking/checkout.ts";

const expiry = "2026-10-01T12:00:00Z";
const deadline = Date.parse(expiry);

test("callbacks match the fixed HTTPS paths in the API allowlist", () => {
  assert.deepEqual(callbackUrls("https://web.example"), {
    returnUrl: "https://web.example/checkout/result",
    cancelUrl: "https://web.example/checkout/cancel",
  });
  assert.throws(() => callbackUrls("http://localhost:3000"), /HTTPS/);
});

test("only the booking API can confirm payment", () => {
  for (const status of Object.keys(statusLabels)) {
    const state = checkoutState(status, expiry, deadline - 500);
    assert.equal(state.paid, ["AwaitingMentor", "Confirmed"].includes(status));
    assert.equal(state.payable, status === "PendingPayment");
  }
});

test("expired or invalid holds never enable payment", () => {
  for (const time of [deadline, deadline + 1000]) {
    const state = checkoutState("PendingPayment", expiry, time);
    assert.equal(state.expired, true);
    assert.equal(state.payable, false);
  }
  assert.equal(checkoutState("PendingPayment", "", deadline).payable, false);
  assert.equal(checkoutState("Confirmed", expiry, deadline).expired, false);
});

test("gateway returns recover only the matching booking from this tab", () => {
  const storage = { getItem: key => key === "sb.checkout.42" ? "booking-A" : null };
  const resolve = (path, query) => resolveBooking(path, new URLSearchParams(query), storage);
  assert.equal(resolve("result", "vnp_TxnRef=42&vnp_ResponseCode=00"), "booking-A");
  assert.equal(resolve("cancel", "orderCode=42"), "booking-A");
  assert.equal(resolve("result", "orderCode=43&status=success"), null);
  assert.equal(resolve("result", "status=success&bookingId=booking-A"), null);
  assert.equal(resolve("booking-B", "orderCode=42"), "booking-B");
});
