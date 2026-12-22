"use client";

import React from "react";
import { CheckCircle, Clock, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  isVerificationActionDisabled,
  VERIFICATION_ACTION_LABELS,
  type MentorVerificationStatus,
} from "../admin";

export interface AdminKycActionButtonsProps {
  currentStatus?: string | null;
  loading?: boolean;
  busy?: boolean;
  onSelectStatus: (status: MentorVerificationStatus) => void;
}

export function AdminKycActionButtons({
  currentStatus,
  loading = false,
  busy = false,
  onSelectStatus,
}: AdminKycActionButtonsProps) {
  const disableVerified = isVerificationActionDisabled(
    currentStatus,
    "Verified",
    loading,
    busy,
  );
  const disablePending = isVerificationActionDisabled(
    currentStatus,
    "Pending",
    loading,
    busy,
  );
  const disableUnverified = isVerificationActionDisabled(
    currentStatus,
    "Unverified",
    loading,
    busy,
  );

  return (
    <div className="flex flex-wrap items-center gap-2.5 h-auto p-3 rounded-xl bg-[#14171D] border border-white/[0.08]">
      <Button
        type="button"
        variant="outline"
        disabled={disableVerified}
        className="h-auto min-h-[40px] py-2 px-4 inline-flex items-center justify-center gap-2 whitespace-nowrap border-[#27C98F]/30 text-[#27C98F] hover:bg-[#27C98F]/10 flex-1 sm:flex-none"
        onClick={() => onSelectStatus("Verified")}
      >
        <CheckCircle className="h-4 w-4 shrink-0" />
        <span className="whitespace-nowrap">
          {VERIFICATION_ACTION_LABELS.Verified}
        </span>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={disablePending}
        className="h-auto min-h-[40px] py-2 px-4 inline-flex items-center justify-center gap-2 whitespace-nowrap border-[#F5A623]/30 text-[#F5A623] hover:bg-[#F5A623]/10 flex-1 sm:flex-none"
        onClick={() => onSelectStatus("Pending")}
      >
        <Clock className="h-4 w-4 shrink-0" />
        <span className="whitespace-nowrap">
          {VERIFICATION_ACTION_LABELS.Pending}
        </span>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={disableUnverified}
        className="h-auto min-h-[40px] py-2 px-4 inline-flex items-center justify-center gap-2 whitespace-nowrap border-white/[0.15] text-[#E3E2E5] hover:bg-white/[0.08] flex-1 sm:flex-none"
        onClick={() => onSelectStatus("Unverified")}
      >
        <RotateCcw className="h-4 w-4 shrink-0" />
        <span className="whitespace-nowrap">
          {VERIFICATION_ACTION_LABELS.Unverified}
        </span>
      </Button>
    </div>
  );
}

export { AdminKycActionButtons as default };
