"use client";

import Link from "next/link";
import { useCallback } from "react";
import { getMyPendingReviews } from "@/services";
import { useRemote } from "@/features/learning/useRemote";
import { findPending, savedReview } from "./review";

export function ReviewAction({userId,bookingId}:{userId:string;bookingId:string}) {
  const load = useCallback(async () => {
    if (savedReview(userId,bookingId)) return {reference:bookingId,label:"Xem đánh giá"};
    const pending = await findPending(bookingId,page=>getMyPendingReviews({page,pageSize:50}));
    return pending ? {reference:pending.sessionId,label:"Đánh giá"} : null;
  },[userId,bookingId]);
  const {data,error,refresh} = useRemote(load);
  if (error) return <button onClick={refresh} className="underline">Tải lại thông tin đánh giá</button>;
  if (data === undefined) return <span>Đang kiểm tra đánh giá…</span>;
  if (!data) return <span className="self-center text-xs text-[#9BA1B0]">Không có đánh giá đang chờ</span>;
  return <Link className="self-center underline" href={"/reviews/" + data.reference}>{data.label}</Link>;
}
