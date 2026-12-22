import Link from "next/link";
import { Scale } from "lucide-react";
import { RequireRole } from "@/components/auth/require-role";
import { NoticeBanner } from "@/components/ui";

export function DisputeDetailView() {
  return <RequireRole title="Hồ sơ khiếu nại">
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex items-center gap-3 mb-6">
        <Scale className="h-5 w-5 text-[#FF5C5C]" />
        <h1 className="text-xl font-bold text-[#F0F2F5] tracking-tight">Hồ sơ khiếu nại</h1>
      </div>
      <NoticeBanner variant="warning" className="mb-8">
        Chức năng xem hồ sơ và phản hồi khiếu nại chưa khả dụng. Bạn có thể xem trạng thái đơn và khoản ký quỹ trong chi tiết đơn đặt lịch.
      </NoticeBanner>
      <Link href="/bookings" className="underline">Về đơn đặt lịch</Link>
    </div>
  </RequireRole>;
}
