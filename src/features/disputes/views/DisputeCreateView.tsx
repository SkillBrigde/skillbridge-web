import Link from "next/link";
import { Scale, Upload } from "lucide-react";
import { RequireRole } from "@/components/auth/require-role";
import { Select } from "@/components/ui/select";
import { RadioGroup } from "@/components/ui/radio-group";
import { Button, NoticeBanner, Textarea } from "@/components/ui";

export function DisputeCreateView() {
  return <RequireRole role="mentee" title="Khởi tạo khiếu nại">
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex items-center gap-3 mb-6">
        <Scale className="h-5 w-5 text-[#FF5C5C]" />
        <h1 className="text-xl font-bold text-[#F0F2F5] tracking-tight">Khởi Tạo Khiếu Nại Buổi Học</h1>
      </div>
      <NoticeBanner variant="warning" className="mb-8">
        Chức năng gửi khiếu nại chưa khả dụng. Hệ thống chưa tiếp nhận hồ sơ hoặc bằng chứng. Trạng thái ký quỹ không thay đổi khi mở trang này.
      </NoticeBanner>
      <fieldset disabled className="space-y-8 opacity-60 text-sm">
        <Select label="Lý do chính" options={[]} placeholder="Chọn lý do" disabled/>
        <label className="block">Mô tả chi tiết sự việc<Textarea className="mt-2" rows={4}/></label>
        <div className="flex justify-center gap-2 border border-dashed border-white/20 rounded-xl py-8">
          <Upload size={18}/>Đính kèm bằng chứng
        </div>
        <RadioGroup name="resolution" label="Lựa chọn mong muốn giải quyết" options={[
          {value:"full_refund",label:"Hoàn lại 100% tiền về ví"},
          {value:"reschedule",label:"Đặt lại lịch học"},
        ]}/>
      </fieldset>
      <div className="flex items-center justify-between gap-4 pt-8 mt-8 border-t border-white/[0.06]">
        <Link href="/bookings">← Về đơn đặt lịch</Link>
        <Button variant="destructive" size="lg" disabled>Gửi Khiếu Nại</Button>
      </div>
    </div>
  </RequireRole>;
}
