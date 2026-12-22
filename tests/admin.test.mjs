import test from "node:test";
import assert from "node:assert/strict";
import {
  BOOKING_STATUS_OPTIONS,
  canToggleUserStatus,
  clampPage,
  formatMoney,
  getBookingStatusMeta,
  getVerificationMeta,
  hasNextUsersPage,
  isMentorVerificationStatus,
  isSafeHttpsUrl,
  isVerificationActionDisabled,
  resolveSelectedId,
  VERIFICATION_ACTION_LABELS,
  VERIFICATION_FILTER_OPTIONS,
  VERIFICATION_STATUSES,
} from "../src/features/admin/admin.ts";

test("verification status contract supports only Unverified, Pending, Verified (never Rejected)", () => {
  assert.deepEqual(VERIFICATION_STATUSES, ["Unverified", "Pending", "Verified"]);
  assert.equal(isMentorVerificationStatus("Verified"), true);
  assert.equal(isMentorVerificationStatus("Pending"), true);
  assert.equal(isMentorVerificationStatus("Unverified"), true);
  assert.equal(isMentorVerificationStatus("Rejected"), false);
  assert.equal(isMentorVerificationStatus(null), false);

  assert.equal(VERIFICATION_ACTION_LABELS.Verified, "Xác minh hồ sơ mentor");
  assert.equal(VERIFICATION_ACTION_LABELS.Pending, "Chuyển sang chờ xác minh");
  assert.equal(VERIFICATION_ACTION_LABELS.Unverified, "Đặt lại chưa xác minh");

  assert.equal(getVerificationMeta("Verified").variant, "escrow");
  assert.equal(getVerificationMeta("Pending").variant, "pending");
  assert.equal(getVerificationMeta("Unverified").variant, "neutral");

  assert.equal(VERIFICATION_FILTER_OPTIONS[0].value, "Pending");
  assert.ok(VERIFICATION_FILTER_OPTIONS.some((item) => item.value === "Unverified"));
  assert.ok(VERIFICATION_FILTER_OPTIONS.some((item) => item.value === ""));
});

test("verification buttons disable matching status and while loading or submitting", () => {
  assert.equal(isVerificationActionDisabled("Pending", "Pending", false, false), true);
  assert.equal(isVerificationActionDisabled("Pending", "Verified", false, false), false);
  assert.equal(isVerificationActionDisabled("Pending", "Unverified", false, false), false);

  assert.equal(isVerificationActionDisabled("Pending", "Verified", true, false), true);
  assert.equal(isVerificationActionDisabled("Pending", "Verified", false, true), true);
  assert.equal(isVerificationActionDisabled("Rejected", "Verified", false, false), true);
  assert.equal(isVerificationActionDisabled(undefined, "Verified", false, false), true);
});

test("page clamping and selection stay consistent when items leave filtered page", () => {
  assert.equal(clampPage(3, 2), 2);
  assert.equal(clampPage(0, 2), 1);
  assert.equal(clampPage(2, 0), 1);

  const remaining = [{ id: "mentor-2" }, { id: "mentor-3" }];
  assert.equal(resolveSelectedId(remaining, "mentor-1"), "mentor-2");
  assert.equal(resolveSelectedId(remaining, "mentor-3"), "mentor-3");
  assert.equal(resolveSelectedId([], "mentor-1"), "");
});

test("certificate URLs allow only valid https URLs", () => {
  assert.equal(isSafeHttpsUrl("https://www.credly.com/badges/123"), true);
  assert.equal(isSafeHttpsUrl("http://example.com/cert"), false);
  assert.equal(isSafeHttpsUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpsUrl("data:text/html,<script>"), false);
  assert.equal(isSafeHttpsUrl("not-a-url"), false);
  assert.equal(isSafeHttpsUrl(""), false);
  assert.equal(isSafeHttpsUrl(null), false);
});

test("user status toggle separates userId from mentorId and prevents self-deactivation", () => {
  const adminUserId = "user-admin-1";
  const otherUserId = "user-mentor-1";

  // Admin cannot deactivate themselves
  assert.equal(canToggleUserStatus(adminUserId, adminUserId, false, false), false);
  // Admin can reactivate (though active admin is already active) and can lock/unlock others
  assert.equal(canToggleUserStatus(otherUserId, adminUserId, false, false), true);
  assert.equal(canToggleUserStatus(otherUserId, adminUserId, true, false), true);
  // Busy state locks all toggles
  assert.equal(canToggleUserStatus(otherUserId, adminUserId, false, true), false);
  assert.equal(canToggleUserStatus("", adminUserId, false, false), false);
});

test("users pagination checks page and totalPages without assuming hasNextPage", () => {
  assert.equal(hasNextUsersPage(1, 3), true);
  assert.equal(hasNextUsersPage(3, 3), false);
  assert.equal(hasNextUsersPage(1, 0), false);
});

test("money formatting and booking status mapping never invent missing amounts", () => {
  assert.equal(formatMoney(undefined, "VND"), "—");
  assert.equal(formatMoney(null, "VND"), "—");
  assert.equal(formatMoney(Number.NaN, "USD"), "—");
  assert.match(formatMoney(500000, "VND"), /500/);
  assert.match(formatMoney(120, "USD"), /120/);

  assert.equal(BOOKING_STATUS_OPTIONS.length, 8);
  assert.equal(getBookingStatusMeta("Completed").variant, "escrow");
  assert.equal(getBookingStatusMeta("RefundReview").variant, "dispute");
  assert.equal(getBookingStatusMeta("PendingPayment").variant, "pending");
});
