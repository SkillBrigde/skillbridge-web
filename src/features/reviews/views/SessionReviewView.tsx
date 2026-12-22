"use client";

import { useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Avatar, Button, Textarea, Checkbox, EmptyState, NoticeBanner } from "@/components/ui";
import { StarRating } from "@/components/ui/star-rating";
import { useSession, useNow } from "@/lib/store";
import { useRemote } from "@/features/learning/useRemote";
import { createReview, getBooking, getMyPendingReviews, getPublicMentorProfile, getReview, updateReview } from "@/services";
import { message } from "@/lib/api-results";
import { editable, findPending, rememberReview, reviewInput, savedReview } from "../review";

async function loadReview(userId:string, reference:string) {
  const saved = savedReview(userId,reference);
  const pending = saved ? undefined : await findPending(reference,page => getMyPendingReviews({page,pageSize:50}));
  const id = saved?.bookingId ?? pending?.bookingId;
  if (!id) return null;
  const booking = await getBooking(id);
  if (booking.menteeUserId !== userId || booking.status !== "Completed" ||
      (pending && pending.mentorId !== booking.mentorId)) return null;
  const [mentor,review] = await Promise.all([
    getPublicMentorProfile(booking.mentorId).catch(()=>null),
    saved ? getReview(saved.id) : undefined,
  ]);
  if (review && review.mentorId !== booking.mentorId) return null;
  return {booking,mentor,review,pending};
}

export function SessionReviewView() {
  const {sessionId} = useParams<{sessionId:string}>();
  const {user} = useSession();
  return user && <ReviewPage key={user.id + sessionId} reference={sessionId} userId={user.id}/>;
}

function ReviewPage({reference,userId}:{reference:string;userId:string}) {
  const router = useRouter();
  const read = useCallback(()=>loadReview(userId,reference),[userId,reference]);
  const {data,error,refresh} = useRemote(read);
  if (error) return <div className="sb-page-state"><NoticeBanner variant="error">{error}</NoticeBanner>
    <Button onClick={refresh}>Thử lại</Button></div>;
  if (data === undefined) return <div className="sb-page-state">Đang tải đánh giá…</div>;
  if (!data) return <div className="mx-auto max-w-2xl px-4 py-20">
    <EmptyState title="Không có đánh giá đang chờ"
      description="Mỗi gói đã hoàn tất được đánh giá một lần. Nếu đã gửi, hãy mở lại trên trình duyệt đã dùng để sửa trong 48 giờ."
      action={{label:"Về đơn đặt lịch",onClick:()=>router.push("/bookings")}}/>
  </div>;
  return <ReviewForm {...data} userId={userId}/>;
}

function ReviewForm({booking,mentor,review,pending,userId}:NonNullable<Awaited<ReturnType<typeof loadReview>>> & {userId:string}) {
  const router = useRouter();
  const now = useNow("second");
  const [existing,setExisting] = useState(review);
  const [ratings,setRatings] = useState<Record<string,number>>({
    expertise:review?.expertiseRating ?? 0, communication:review?.communicationRating ?? 0,
    helpfulness:review?.helpfulnessRating ?? 0, overall:review?.overallRating ?? 0,
  });
  const [comment,setComment] = useState(review?.comment ?? "");
  const [confirmed,setConfirmed] = useState(false);
  const [busy,setBusy] = useState(false);
  const [success,setSuccess] = useState(false);
  const [errorMsg,setErrorMsg] = useState("");
  const closed = !!existing && !editable(existing.createdAtUtc,now);
  const locked = busy || closed || success;
  const back = "/bookings/" + booking.id;

  async function handleSubmit() {
    if (locked || !confirmed) return;
    setErrorMsg("");
    setBusy(true);
    try {
      const input = reviewInput(ratings,comment);
      if (existing) {
        await updateReview(existing.id,input);
      } else if (pending) {
        const saved = await createReview({...pending,...input});
        rememberReview(userId,pending,saved);
        setExisting(saved);
      } else return;
      setComment(input.comment);
      setSuccess(true);
    } catch (e) { setErrorMsg(message(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-10">
      {/* ── Modal-style Card ── */}
      <div className="rounded-xl bg-[#14171D] border border-white/[0.08] overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-white/[0.06]">
          <div className="flex items-center gap-3 mb-2">
            <Avatar src={mentor?.avatarUrl} alt={mentor?.fullName ?? ""} size="md" />
            <div>
              <h1 className="text-lg font-semibold text-[#F0F2F5] tracking-tight">
                Đánh Giá Buổi Học Với Mentor {mentor?.fullName ?? ""}
              </h1>
              <p className="text-xs text-[#5D6474] font-mono">
                Booking #{booking.bookingCode} — {booking.serviceSnapshot.title}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {closed && <NoticeBanner variant="warning">Đã hết thời hạn chỉnh sửa 48 giờ.</NoticeBanner>}
          {errorMsg && <NoticeBanner variant="error" message={errorMsg} />}
          {success && (
            <NoticeBanner
              variant="success"
              message="Cảm ơn bạn! Đánh giá đã được ghi nhận vào hồ sơ uy tín của Mentor."
            />
          )}

          {/* 4 Rating Criteria */}
          {CRITERIA.map((criterion) => (
            <div key={criterion.id}>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-[#E3E2E5]">
                  {criterion.label}
                </label>
                <span className="text-xs font-mono text-[#F5A623]">
                  {ratings[criterion.id]}/5
                </span>
              </div>
              <StarRating
                readOnly={locked}
                value={ratings[criterion.id]}
                onChange={(val) =>
                  setRatings((prev) => ({ ...prev, [criterion.id]: val }))
                }
                size="md"
              />
            </div>
          ))}

          {/* Comment */}
          <div>
            <label className="block text-sm font-medium text-[#E3E2E5] mb-2">
              Nhận xét chi tiết của bạn (Chia sẻ với cộng đồng)
            </label>
            <Textarea
              disabled={locked} maxLength={4000} value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={4}
              placeholder="Chia sẻ cảm nhận về buổi học..."
            />
          </div>

          <p className="text-xs text-[#9BA1B0]">Mỗi đơn được đánh giá một lần. Bạn có thể sửa trong 48 giờ trên trình duyệt đã gửi.</p>
          <Checkbox
            label="Tôi đồng ý công khai đánh giá trên hồ sơ mentor"
            disabled={locked} checked={confirmed || closed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-white/[0.06]">
          <Button variant="ghost" disabled={busy} onClick={() => router.push(back)}>
            Về đơn đặt lịch
          </Button>
          {success && !closed ? <Button onClick={()=>{setConfirmed(false);setSuccess(false);}}>Sửa đánh giá</Button> : !closed && <Button variant="primary" disabled={locked || !confirmed} onClick={handleSubmit}>
            {busy ? "Đang lưu…" : existing ? "Lưu thay đổi" : "Gửi Đánh Giá & Hoàn Tất"}
          </Button>}
        </div>
      </div>
    </div>
  );
}

const CRITERIA = [
  { id: "expertise", label: "Chuyên Môn & Kiến Thức (Expertise)" },
  { id: "communication", label: "Kỹ Năng Sư Phạm & Truyền Đạt (Communication)" },
  { id: "helpfulness", label: "Độ Hữu Ích So Với Kỳ Vọng (Helpfulness)" },
  { id: "overall", label: "Đánh Giá Tổng Quan (Overall Rating)" },
];
