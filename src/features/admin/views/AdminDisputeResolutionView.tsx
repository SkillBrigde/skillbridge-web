import { Scale } from "lucide-react";
import { RequireRole } from "@/components/auth/require-role";
import { Card, NoticeBanner } from "@/components/ui";

export function AdminDisputeResolutionView() {
  return <RequireRole role="admin" title="Quản lý tranh chấp">
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <Card className="p-6 space-y-4">
        <h1 className="text-base font-semibold text-[#F0F2F5] flex items-center gap-3">
          <Scale className="h-5 w-5 text-[#FF5C5C]"/>Quản lý tranh chấp & SLA
        </h1>
        <NoticeBanner variant="warning">
          Chức năng tiếp nhận hồ sơ, theo dõi thời hạn và ra phán quyết chưa khả dụng.
        </NoticeBanner>
      </Card>
    </div>
  </RequireRole>;
}
