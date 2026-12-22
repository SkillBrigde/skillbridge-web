"use client";

import Link from "next/link";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Input,
  NoticeBanner,
} from "@/components/ui";
import { Stepper } from "@/components/ui/stepper";
import { Select } from "@/components/ui/select";
import { ShieldCheck, CheckCircle2, ArrowRight, Clock } from "lucide-react";
import { RequireRole } from "@/components/auth/require-role";
import { useSession } from "@/lib/store";
import { getMentorProfile } from "@/services";
import { useRemote } from "@/features/learning/useRemote";
import { getVerificationMeta } from "@/features/admin/admin";

const STEPS = [
  { number: 1, label: "Thông tin chuyên môn" },
  { number: 2, label: "Trạng thái hồ sơ" },
  { number: 3, label: "Xác minh eKYC (Sắp có)" },
  { number: 4, label: "Kết quả thẩm định" },
];

const BANKS = [
  { value: "MB Bank", label: "MB Bank (Ngân hàng Quân Đội)" },
  { value: "Vietcombank", label: "Vietcombank" },
  { value: "Techcombank", label: "Techcombank" },
  { value: "TPBank", label: "TPBank" },
  { value: "ACB", label: "ACB" },
];

export function MentorOnboardingView() {
  const { user, role } = useSession();

  return (
    <RequireRole
      role="mentor"
      title="Xác Thực Mentor eKYC"
      description="Chỉ tài khoản Mentor mới có thể xem trạng thái xác minh hồ sơ."
    >
      {user && role === "mentor" ? (
        <MentorOnboardingContent key={user.id} fullName={user.name} />
      ) : null}
    </RequireRole>
  );
}

function MentorOnboardingContent({ fullName }: { fullName: string }) {
  const { data: profile, error, refresh } = useRemote(getMentorProfile);

  const status = profile?.verificationStatus;
  const meta = getVerificationMeta(status);
  const currentStep =
    status === "Verified" ? 4 : status === "Pending" ? 2 : 1;

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10">
      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-[#5E6AD2]" />
          <h1 className="text-xl font-bold text-[#F0F2F5] tracking-tight">
            Trạng Thái Xác Minh Mentor
          </h1>
        </div>
        {status && (
          <Badge variant={meta.variant}>
            {meta.label} ({status})
          </Badge>
        )}
      </div>
      <p className="text-sm text-[#9BA1B0] mb-6">
        Theo dõi trạng thái xác minh hồ sơ từ hệ thống và cập nhật đầy đủ kỹ năng, kinh nghiệm, chứng chỉ chuyên môn.
      </p>

      <div className="flex flex-wrap items-center gap-4 mb-6">
        <Link
          href="/mentor/profile"
          className="text-sm text-[#5E6AD2] hover:underline"
        >
          Chỉnh sửa hồ sơ chuyên môn →
        </Link>
        <Link
          href="/mentor/studio"
          className="text-sm text-[#9BA1B0] hover:text-white"
        >
          Quản lý gói dịch vụ →
        </Link>
      </div>

      {/* ── Step Indicator ── */}
      <Stepper steps={STEPS} currentStep={currentStep} className="mb-8" />

      {error && (
        <div className="mb-6">
          <NoticeBanner variant="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Không thể tải hồ sơ mentor: {error}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refresh()}
              >
                Thử lại
              </Button>
            </div>
          </NoticeBanner>
        </div>
      )}

      {!profile && !error && (
        <Card className="p-6 mb-8 text-sm text-[#9BA1B0]">
          Đang tải trạng thái xác minh hồ sơ từ máy chủ…
        </Card>
      )}

      {status === "Verified" && (
        <div className="rounded-2xl border border-[#27C98F]/30 bg-[#27C98F]/10 p-6 mb-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#27C98F]/20 text-[#27C98F]">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-white">
            Hồ Sơ Của Bạn Đã Được Xác Minh
          </h2>
          <p className="text-sm text-[#9BA1B0] max-w-md mx-auto">
            Hồ sơ Mentor #{profile?.id.slice(0, 8)} đang ở trạng thái Verified. Bạn có thể quản lý gói dịch vụ và lịch mở đặt lịch ngay.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link href="/mentor/studio">
              <Button variant="primary">
                Vào Studio Thiết Lập Gói Dịch Vụ
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </Link>
          </div>
        </div>
      )}

      {status === "Pending" && (
        <div className="rounded-2xl border border-[#F5A623]/30 bg-[#F5A623]/10 p-6 mb-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5A623]/20 text-[#F5A623]">
            <Clock className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-white">
            Hồ Sơ Đang Ở Trạng Thái Chờ Xác Minh (Pending)
          </h2>
          <p className="text-sm text-[#9BA1B0] max-w-md mx-auto">
            Quản trị viên sẽ xem xét thông tin chuyên môn, kinh nghiệm và chứng chỉ công khai trên hồ sơ của bạn.
          </p>
          <div className="pt-1 font-mono text-xs text-[#5D6474]">
            Mã hồ sơ: {profile?.id}
          </div>
        </div>
      )}

      {status === "Unverified" && (
        <NoticeBanner variant="info" className="mb-8">
          Hồ sơ Mentor của bạn hiện ở trạng thái Chưa xác minh (Unverified). Hãy cập nhật đầy đủ tiêu đề, mô tả, kỹ năng, kinh nghiệm và chứng chỉ trong mục Hồ sơ chuyên môn.
        </NoticeBanner>
      )}

      {/* ── Unavailable eKYC Upload Notice ── */}
      <NoticeBanner variant="warning" className="mb-6">
        Chức năng nộp giấy tờ CCCD và liên kết tài khoản ngân hàng eKYC hiện chưa khả dụng vì backend chưa cung cấp API nộp hồ sơ định danh. Mọi cập nhật hồ sơ chuyên môn vẫn hoạt động bình thường tại trang{" "}
        <Link href="/mentor/profile" className="underline font-medium">
          Hồ sơ mentor
        </Link>
        .
      </NoticeBanner>

      {/* Disabled placeholder sections matching existing layout */}
      <fieldset disabled className="opacity-60 pointer-events-none space-y-8">
        <section>
          <h2 className="text-base font-semibold text-[#F0F2F5] mb-2">
            1. Căn cước công dân (CCCD 2 mặt)
          </h2>
          <p className="text-xs text-[#5D6474] mb-4">
            Chưa có API tải lên giấy tờ định danh từ hệ thống.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card className="p-5 text-center text-xs text-[#9BA1B0] border-dashed">
              CCCD — Mặt trước (Chưa khả dụng)
            </Card>
            <Card className="p-5 text-center text-xs text-[#9BA1B0] border-dashed">
              CCCD — Mặt sau (Chưa khả dụng)
            </Card>
          </div>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F0F2F5] mb-2">
            2. Bằng cấp &amp; Chứng chỉ đính kèm (eKYC)
          </h2>
          <div className="space-y-3">
            <Input
              readOnly
              value=""
              placeholder="Nộp file chứng chỉ eKYC chưa khả dụng — vui lòng thêm chứng chỉ tại Hồ sơ mentor"
            />
          </div>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#F0F2F5] mb-2">
            3. Tài khoản ngân hàng nhận tiền (KYC Payout)
          </h2>
          <div className="space-y-4">
            <Select
              label="Tên ngân hàng"
              options={BANKS}
              value=""
              onChange={() => {}}
              disabled
            />
            <div>
              <label className="block text-sm font-medium text-[#E3E2E5] mb-1.5">
                Số tài khoản
              </label>
              <Input readOnly value="" placeholder="Chưa khả dụng" />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#E3E2E5] mb-1.5">
                Tên chủ tài khoản
              </label>
              <Input
                readOnly
                value={fullName.toUpperCase()}
                className="uppercase font-mono"
              />
            </div>
          </div>
        </section>

        <Checkbox
          label="Cam kết tuân thủ SLA phòng học (chỉ kích hoạt khi có API nộp hồ sơ eKYC)."
          checked={false}
          onChange={() => {}}
          disabled
        />

        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full"
          disabled
        >
          Nộp Hồ Sơ eKYC (Chưa khả dụng)
        </Button>
      </fieldset>
    </div>
  );
}
