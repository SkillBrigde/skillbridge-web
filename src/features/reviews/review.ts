import type { PendingReviewItem, PendingReviewPage, PublicReviewResponse, UpdateReviewRequest } from "@/types/api";

// The pending endpoint returns page and totalPages, without hasNextPage.
export async function findPending(reference: string, read: (page:number)=>Promise<PendingReviewPage>) {
  for (let page = 1; ; page++) {
    const result = await read(page);
    const match = result.items.find(item => item.bookingId === reference || item.sessionId === reference);
    if (match || page >= result.totalPages) return match;
  }
}

export function editable(createdAtUtc: string, now: number) {
  const age = now - Date.parse(createdAtUtc);
  return age >= 0 && age < 48 * 3600000;
}

export function reviewInput(ratings: Record<string,number>, comment:string): Required<UpdateReviewRequest> {
  const scores = [ratings.overall,ratings.communication,ratings.expertise,ratings.helpfulness];
  if (scores.some(score => !Number.isInteger(score) || score < 1 || score > 5))
    throw new Error("Vui lòng chấm từ 1 đến 5 sao cho từng tiêu chí.");
  if (!comment.trim() || comment.length > 4000)
    throw new Error("Nhận xét bắt buộc và không được vượt quá 4.000 ký tự.");
  return {
    overallRating:ratings.overall, communicationRating:ratings.communication,
    expertiseRating:ratings.expertise, helpfulnessRating:ratings.helpfulness, comment:comment.trim(),
  };
}

// Public reviews omit ownership and booking IDs. Remember only the lookup IDs
// returned on submission. Content and update permissions always come from the API.
function key(user:string, reference:string) {
  return "skillbridge:review:" + user + ":" + reference;
}

export function rememberReview(user:string, item:PendingReviewItem, review:PublicReviewResponse) {
  try {
    const lookup = JSON.stringify({bookingId:item.bookingId,id:review.id});
    localStorage.setItem(key(user,item.bookingId),lookup);
    localStorage.setItem(key(user,item.sessionId),lookup);
  } catch { /* Storage can be disabled. The current form retains the saved review. */ }
}

export function savedReview(user:string, reference:string) {
  try {
    const value = JSON.parse(localStorage.getItem(key(user,reference)) || "null");
    const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
    if (guid.test(value?.id) && guid.test(value?.bookingId))
      return {id:String(value.id),bookingId:String(value.bookingId)};
  } catch { /* Ignore invalid or unavailable browser storage. */ }
}
