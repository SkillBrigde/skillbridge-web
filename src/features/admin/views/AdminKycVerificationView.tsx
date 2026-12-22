"use client";

import { useCallback, useRef, useState } from "react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  NoticeBanner,
} from "@/components/ui";
import { CopyButton } from "@/components/ui/copy-button";
import { Pagination } from "@/components/ui/pagination";
import {
  Award,
  BarChart3,
  Briefcase,
  ExternalLink,
  FileImage,
  Landmark,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { message } from "@/lib/api-results";
import { useRemote } from "@/features/learning/useRemote";
import {
  getMentorMetrics,
  getPublicMentorProfile,
  searchPublicMentors,
  updateMentorVerification,
} from "@/services";
import type {
  MentorMetricsResponse,
  PublicMentorProfileResponse,
} from "@/types/api";
import {
  clampPage,
  formatDate,
  formatDateTime,
  formatMoney,
  getVerificationMeta,
  isSafeHttpsUrl,
  resolveSelectedId,
  VERIFICATION_ACTION_LABELS,
  VERIFICATION_FILTER_OPTIONS,
  type MentorVerificationStatus,
} from "../admin";
import { AdminKycActionButtons } from "../components/AdminKycActionButtons";

const PAGE_SIZE = 10;

interface ConfirmDialogState {
  mentorId: string;
  headline: string;
  currentStatus: string;
  targetStatus: MentorVerificationStatus;
}

export function AdminKycVerificationView() {
  const [statusFilter, setStatusFilter] = useState<"" | MentorVerificationStatus>("Pending");
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState("");
  const [manualReloading, setManualReloading] = useState(false);

  const [metricsState, setMetricsState] = useState<{
    mentorId: string;
    data: MentorMetricsResponse | null;
    loading: boolean;
    error: string;
  }>({ mentorId: "", data: null, loading: false, error: "" });
  const metricsSeqRef = useRef(0);

  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [savedWithReloadFailure, setSavedWithReloadFailure] = useState(false);

  const currentQueryKey = `${page}|${statusFilter}|${searchTerm.trim()}`;

  const readMentors = useCallback(async () => {
    const query = {
      verificationStatus: statusFilter || undefined,
      searchTerm: searchTerm.trim() || undefined,
      page,
      pageSize: PAGE_SIZE,
    };
    const first = await searchPublicMentors(query);
    if (first.totalPages > 0 && page > first.totalPages) {
      const clamped = clampPage(page, first.totalPages);
      const next = await searchPublicMentors({ ...query, page: clamped });
      return { res: next, effectivePage: clamped, key: currentQueryKey };
    }
    return { res: first, effectivePage: page, key: currentQueryKey };
  }, [page, statusFilter, searchTerm, currentQueryKey]);

  const {
    data: listResult,
    error: listError,
    refresh: refreshList,
  } = useRemote(readMentors);

  const listData = listResult?.res ?? null;
  const items = listData?.items ?? [];
  const totalCount = listData?.totalCount ?? 0;
  const totalPages = listData?.totalPages ?? 1;
  const effectivePage = listResult?.effectivePage ?? page;
  const listLoading =
    manualReloading || (!listError && listResult?.key !== currentQueryKey);

  const effectiveSelectedId = resolveSelectedId(items, selectedId);

  const readDetail = useCallback(async (): Promise<{
    mentorId: string;
    profile: PublicMentorProfileResponse | null;
  }> => {
    if (!effectiveSelectedId) {
      return { mentorId: "", profile: null };
    }
    const profile = await getPublicMentorProfile(effectiveSelectedId);
    return { mentorId: effectiveSelectedId, profile };
  }, [effectiveSelectedId]);

  const {
    data: detailResult,
    error: detailError,
    refresh: refreshDetail,
  } = useRemote(readDetail);

  const detail =
    detailResult && detailResult.mentorId === effectiveSelectedId
      ? detailResult.profile
      : null;
  const detailLoading =
    Boolean(effectiveSelectedId) &&
    !detailError &&
    detailResult?.mentorId !== effectiveSelectedId;

  const activeSummary =
    items.find((item) => item.id === effectiveSelectedId) ?? null;
  const displayStatus =
    detail?.verificationStatus ?? activeSummary?.verificationStatus ?? null;
  const statusMeta = getVerificationMeta(displayStatus);

  const metrics =
    metricsState.mentorId === effectiveSelectedId ? metricsState.data : null;
  const metricsLoading =
    metricsState.mentorId === effectiveSelectedId && metricsState.loading;
  const metricsError =
    metricsState.mentorId === effectiveSelectedId ? metricsState.error : "";

  const handleLoadMetrics = async () => {
    if (!effectiveSelectedId || metricsLoading) return;
    const targetId = effectiveSelectedId;
    const seq = ++metricsSeqRef.current;
    setMetricsState({ mentorId: targetId, data: null, loading: true, error: "" });
    try {
      const res = await getMentorMetrics(targetId);
      if (seq !== metricsSeqRef.current) return;
      setMetricsState({ mentorId: targetId, data: res, loading: false, error: "" });
    } catch (err) {
      if (seq !== metricsSeqRef.current) return;
      setMetricsState({
        mentorId: targetId,
        data: null,
        loading: false,
        error: message(err),
      });
    }
  };

  const handleReloadAll = async () => {
    setManualReloading(true);
    setSavedWithReloadFailure(false);
    try {
      await Promise.all([refreshList(), refreshDetail()]);
    } finally {
      setManualReloading(false);
    }
  };

  const handleConfirmUpdate = async () => {
    if (!confirmState || submitting) return;
    const target = confirmState;
    setSubmitting(true);
    setSubmitError("");
    setSuccessMsg("");
    setSavedWithReloadFailure(false);

    try {
      await updateMentorVerification(target.mentorId, {
        verificationStatus: target.targetStatus,
      });
    } catch (err) {
      setSubmitError(message(err));
      setSubmitting(false);
      return;
    }

    setConfirmState(null);
    setSubmitting(false);
    setSuccessMsg(
      `Đã cập nhật trạng thái hồ sơ ${target.mentorId} sang ${getVerificationMeta(target.targetStatus).label} (${target.targetStatus}).`,
    );

    setManualReloading(true);
    try {
      await Promise.all([refreshList(), refreshDetail()]);
    } finally {
      setManualReloading(false);
      setSavedWithReloadFailure(true);
    }
  };

  const hasReloadError = Boolean(listError || detailError);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      {/* ── Filter & Search Bar ── */}
      <div className="mb-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-[#5D6474] uppercase tracking-wider mr-1">
              Trạng thái:
            </span>
            {VERIFICATION_FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.value;
              return (
                <button
                  key={opt.value || "ALL"}
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setStatusFilter(opt.value);
                    setPage(1);
                    setSuccessMsg("");
                    setSavedWithReloadFailure(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-all cursor-pointer ${
                    active
                      ? "bg-[#5E6AD2]/20 border-[#5E6AD2] text-white"
                      : "bg-[#14171D] border-white/[0.08] text-[#9BA1B0] hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setSearchTerm(searchInput);
              }}
              className="flex items-center gap-2"
            >
              <div className="relative w-64">
                <Search className="h-3.5 w-3.5 text-[#5D6474] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Tìm theo tiêu đề hồ sơ..."
                  className="pl-8 h-9 text-xs"
                />
              </div>
              <Button type="submit" variant="outline" size="sm" disabled={listLoading}>
                Tìm
              </Button>
              {searchTerm && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchInput("");
                    setSearchTerm("");
                    setPage(1);
                  }}
                >
                  Xóa lọc
                </Button>
              )}
            </form>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={listLoading || submitting}
              onClick={() => void handleReloadAll()}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${listLoading ? "animate-spin" : ""}`}
              />
              Làm mới
            </Button>
          </div>
        </div>

        {/* Queue Selector */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <span className="text-xs font-mono text-[#5D6474] uppercase tracking-wider flex-shrink-0">
            Hồ sơ Mentor ({totalCount}):
          </span>
          {listLoading && items.length === 0 ? (
            <span className="text-xs text-[#9BA1B0]">Đang tải danh sách…</span>
          ) : items.length === 0 ? (
            <span className="text-xs text-[#9BA1B0]">
              Không có hồ sơ nào trong bộ lọc này.
            </span>
          ) : (
            items.map((item) => {
              const itemMeta = getVerificationMeta(item.verificationStatus);
              const isSelected = item.id === effectiveSelectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setSubmitError("");
                    setSavedWithReloadFailure(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-mono border transition-all flex items-center gap-1.5 flex-shrink-0 cursor-pointer ${
                    isSelected
                      ? "bg-[#5E6AD2]/20 border-[#5E6AD2] text-white font-bold"
                      : "bg-[#14171D] border-white/[0.08] text-[#9BA1B0] hover:text-white"
                  }`}
                >
                  <span>#{item.id.slice(0, 8)}</span>
                  <span className="font-sans max-w-[160px] truncate">
                    {item.headline || "Chưa có tiêu đề"}
                  </span>
                  <span
                    className={`text-[10px] ${
                      itemMeta.variant === "escrow"
                        ? "text-[#27C98F]"
                        : itemMeta.variant === "pending"
                          ? "text-[#F5A623]"
                          : "text-[#9BA1B0]"
                    }`}
                  >
                    ({item.verificationStatus})
                  </span>
                </button>
              );
            })
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-[#9BA1B0]">
              Trang {effectivePage}/{totalPages} • Tổng {totalCount} hồ sơ
            </span>
            <Pagination
              currentPage={effectivePage}
              totalPages={totalPages}
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          </div>
        )}
      </div>

      {listError && (
        <div className="mb-6">
          <NoticeBanner variant="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Không thể tải danh sách hồ sơ: {listError}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleReloadAll()}
              >
                Thử lại
              </Button>
            </div>
          </NoticeBanner>
        </div>
      )}

      {submitError && (
        <div className="mb-6">
          <NoticeBanner variant="error" message={submitError} />
        </div>
      )}

      {successMsg && (
        <div className="mb-6">
          <NoticeBanner variant="success" message={successMsg} />
        </div>
      )}

      {savedWithReloadFailure && hasReloadError && (
        <div className="mb-6">
          <NoticeBanner variant="warning">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                Trạng thái xác minh đã được lưu (204), nhưng tải lại dữ liệu gặp lỗi. Nhấn tải lại để đồng bộ hiển thị mà không gửi lại yêu cầu cập nhật.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleReloadAll()}
              >
                Tải lại dữ liệu
              </Button>
            </div>
          </NoticeBanner>
        </div>
      )}

      {!listLoading && items.length === 0 && !listError ? (
        <Card className="p-8">
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6" />}
            title="Chưa có hồ sơ phù hợp"
            description="Không tìm thấy hồ sơ mentor nào ở bộ lọc hiện tại. Bạn có thể chuyển sang Chưa xác minh hoặc Tất cả để kiểm tra."
            action={
              statusFilter !== "Unverified"
                ? {
                    label: "Xem hồ sơ Chưa xác minh",
                    onClick: () => {
                      setStatusFilter("Unverified");
                      setPage(1);
                    },
                  }
                : {
                    label: "Xem tất cả hồ sơ",
                    onClick: () => {
                      setStatusFilter("");
                      setPage(1);
                    },
                  }
            }
          />
        </Card>
      ) : (
        <>
          {/* ── Header ── */}
          <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <ShieldCheck className="h-5 w-5 text-[#5E6AD2] shrink-0" />
              <h1 className="text-xl font-bold text-[#F0F2F5] tracking-tight truncate">
                Xác Minh Hồ Sơ Mentor{" "}
                {effectiveSelectedId ? `#${effectiveSelectedId.slice(0, 8)}` : ""}
              </h1>
            </div>
            {displayStatus && (
              <Badge variant={statusMeta.variant}>
                {statusMeta.label} ({displayStatus})
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA1B0] mb-8">
            <span>ID hồ sơ:</span>
            <code className="font-mono text-[#E3E2E5]">
              {effectiveSelectedId || "—"}
            </code>
            {effectiveSelectedId && (
              <CopyButton text={effectiveSelectedId} label="Chép ID" />
            )}
            {detail?.createdAtUtc && (
              <span>• Tạo lúc: {formatDateTime(detail.createdAtUtc)}</span>
            )}
            {detail?.updatedAtUtc && (
              <span>• Cập nhật: {formatDateTime(detail.updatedAtUtc)}</span>
            )}
          </div>

          {detailError && (
            <div className="mb-6">
              <NoticeBanner variant="error">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>Không thể tải chi tiết hồ sơ: {detailError}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void refreshDetail()}
                  >
                    Thử lại
                  </Button>
                </div>
              </NoticeBanner>
            </div>
          )}

          {/* ── Two-Pane Layout ── */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 mb-10">
            {/* Left Pane: Public Mentor Profile & Metrics (2/5) */}
            <div className="lg:col-span-2 space-y-4">
              <Card className="p-5">
                {detailLoading && !detail ? (
                  <p className="text-sm text-[#9BA1B0]">
                    Đang tải thông tin hồ sơ mentor…
                  </p>
                ) : detail ? (
                  <>
                    <div className="flex items-start gap-3 mb-5">
                      <Avatar
                        src={detail.avatarUrl || undefined}
                        alt={detail.headline || "Mentor"}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold text-[#F0F2F5] break-words">
                          {detail.headline || "Chưa có tiêu đề chuyên môn"}
                        </h2>
                        <p className="text-xs text-[#9BA1B0] mt-1">
                          {detail.isAcceptingMentees
                            ? "Đang nhận học viên mới"
                            : "Tạm ngưng nhận học viên"}
                        </p>
                      </div>
                    </div>

                    {detail.bio && (
                      <p className="text-xs text-[#E3E2E5] leading-relaxed mb-4 whitespace-pre-wrap break-words">
                        {detail.bio}
                      </p>
                    )}

                    <div className="space-y-2.5 text-sm">
                      <div className="flex justify-between gap-3 py-2 border-b border-white/[0.06]">
                        <span className="text-[#9BA1B0]">Đơn giá giờ</span>
                        <span className="text-[#E3E2E5] font-mono">
                          {formatMoney(detail.hourlyRate, detail.currency)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3 py-2 border-b border-white/[0.06]">
                        <span className="text-[#9BA1B0]">Múi giờ</span>
                        <span className="text-[#E3E2E5] font-mono text-xs">
                          {detail.timezone || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3 py-2 border-b border-white/[0.06]">
                        <span className="text-[#9BA1B0]">Đánh giá / Buổi học</span>
                        <span className="text-[#E3E2E5] font-mono text-xs">
                          {detail.ratingAverage.toFixed(1)}★ ({detail.totalReviews} đánh giá) •{" "}
                          {detail.totalSessions} buổi
                        </span>
                      </div>
                    </div>

                    {/* Skills */}
                    <div className="pt-4 mt-4 border-t border-white/[0.06]">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-[#5D6474] mb-2">
                        Kỹ năng ({detail.skills.length})
                      </p>
                      {detail.skills.length === 0 ? (
                        <p className="text-xs text-[#5D6474]">
                          Chưa khai báo kỹ năng.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {detail.skills.map((skill) => (
                            <Badge key={skill.id} variant="neutral">
                              {skill.name} · {skill.proficiencyLevel} ({skill.yearsOfExperience}n)
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Experiences */}
                    <div className="pt-4 mt-4 border-t border-white/[0.06]">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-[#5D6474] mb-2 flex items-center gap-1.5">
                        <Briefcase className="h-3 w-3" />
                        Kinh nghiệm ({detail.experiences.length})
                      </p>
                      {detail.experiences.length === 0 ? (
                        <p className="text-xs text-[#5D6474]">
                          Chưa có thông tin kinh nghiệm.
                        </p>
                      ) : (
                        <ul className="space-y-2.5 text-xs">
                          {detail.experiences.map((exp) => (
                            <li
                              key={exp.id}
                              className="rounded-lg bg-[#0B0C0E] border border-white/[0.06] p-2.5"
                            >
                              <div className="font-medium text-[#F0F2F5]">
                                {exp.position} @ {exp.company}
                              </div>
                              <div className="text-[#9BA1B0] mt-0.5">
                                {formatDate(exp.startDate)} –{" "}
                                {exp.isCurrent
                                  ? "Hiện tại"
                                  : formatDate(exp.endDate)}
                              </div>
                              {exp.description && (
                                <p className="text-[#9BA1B0] mt-1 whitespace-pre-wrap">
                                  {exp.description}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Certifications */}
                    <div className="pt-4 mt-4 border-t border-white/[0.06]">
                      <p className="text-[10px] font-mono uppercase tracking-wider text-[#5D6474] mb-2 flex items-center gap-1.5">
                        <Award className="h-3 w-3" />
                        Chứng chỉ ({detail.certifications.length})
                      </p>
                      {detail.certifications.length === 0 ? (
                        <p className="text-xs text-[#5D6474]">
                          Chưa có chứng chỉ nào được khai báo.
                        </p>
                      ) : (
                        <ul className="space-y-2.5 text-xs">
                          {detail.certifications.map((cert) => {
                            const safeUrl = isSafeHttpsUrl(cert.credentialUrl);
                            return (
                              <li
                                key={cert.id}
                                className="rounded-lg bg-[#0B0C0E] border border-white/[0.06] p-2.5 space-y-1"
                              >
                                <div className="font-medium text-[#F0F2F5]">
                                  {cert.name}
                                </div>
                                <div className="text-[#9BA1B0]">
                                  Tổ chức cấp: {cert.issuingOrganization}
                                </div>
                                <div className="text-[#9BA1B0]">
                                  Ngày cấp: {formatDate(cert.issueDate)}
                                  {cert.expiryDate
                                    ? ` • Hết hạn: ${formatDate(cert.expiryDate)}`
                                    : ""}
                                </div>
                                {cert.credentialId && (
                                  <div className="font-mono text-[11px] text-[#9BA1B0]">
                                    Mã chứng chỉ: {cert.credentialId}
                                  </div>
                                )}
                                {safeUrl && cert.credentialUrl && (
                                  <a
                                    href={cert.credentialUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[#5E6AD2] hover:underline pt-0.5"
                                  >
                                    Xem chứng chỉ HTTPS
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#9BA1B0]">
                    Chọn một hồ sơ mentor để xem chi tiết.
                  </p>
                )}
              </Card>

              {/* On-demand Recommendations Metrics (separated from KYC verification) */}
              <Card className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#F0F2F5] flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[#5E6AD2]" />
                    Chỉ số hiệu suất Mentor
                  </h3>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!effectiveSelectedId || metricsLoading}
                    onClick={() => void handleLoadMetrics()}
                  >
                    {metricsLoading
                      ? "Đang tải…"
                      : metrics
                        ? "Tải lại chỉ số"
                        : "Xem chỉ số"}
                  </Button>
                </div>
                <p className="text-[11px] text-[#9BA1B0]">
                  Dữ liệu thống kê từ hệ thống gợi ý, tách biệt hoàn toàn với kết quả xác minh hồ sơ.
                </p>

                {metricsError && (
                  <NoticeBanner variant="warning" message={metricsError} />
                )}

                {metrics && (
                  <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
                    <div className="rounded-lg bg-[#0B0C0E] border border-white/[0.06] p-2.5">
                      <span className="text-[#9BA1B0]">Tỉ lệ nhận đơn</span>
                      <p className="font-mono font-semibold text-[#F0F2F5] mt-0.5">
                        {metrics.acceptanceRate !== null
                          ? `${(metrics.acceptanceRate * 100).toFixed(1)}%`
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#0B0C0E] border border-white/[0.06] p-2.5">
                      <span className="text-[#9BA1B0]">Tỉ lệ hoàn thành</span>
                      <p className="font-mono font-semibold text-[#F0F2F5] mt-0.5">
                        {metrics.completionRate !== null
                          ? `${(metrics.completionRate * 100).toFixed(1)}%`
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#0B0C0E] border border-white/[0.06] p-2.5">
                      <span className="text-[#9BA1B0]">Phản hồi TB</span>
                      <p className="font-mono font-semibold text-[#F0F2F5] mt-0.5">
                        {metrics.averageResponseTimeMinutes !== null
                          ? `${Math.round(metrics.averageResponseTimeMinutes)} phút`
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#0B0C0E] border border-white/[0.06] p-2.5">
                      <span className="text-[#9BA1B0]">Học viên quay lại</span>
                      <p className="font-mono font-semibold text-[#F0F2F5] mt-0.5">
                        {metrics.repeatMenteeCount}
                      </p>
                    </div>
                    <div className="col-span-2 text-[11px] text-[#5D6474] font-mono">
                      Tổng buổi: {metrics.totalSessions} • Đánh giá:{" "}
                      {metrics.averageRating !== null
                        ? metrics.averageRating.toFixed(2)
                        : "—"}{" "}
                      ({metrics.totalReviews}) • Cập nhật:{" "}
                      {formatDateTime(metrics.lastCalculatedAtUtc)}
                    </div>
                  </div>
                )}
              </Card>
            </div>

            {/* Right Pane: KYC Documents & Bank Verification (3/5) */}
            <div className="lg:col-span-3 space-y-4">
              {/* National ID */}
              <Card className="p-5 space-y-4">
                <h3 className="text-sm font-semibold text-[#F0F2F5] flex items-center gap-2">
                  <FileImage className="h-4 w-4 text-[#5E6AD2]" />
                  Căn Cước Công Dân (eKYC)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#0B0C0E] border border-white/[0.08] h-36 flex flex-col items-center justify-center p-4 text-center">
                    <span className="text-xs font-medium text-[#9BA1B0]">
                      Mặt trước CCCD
                    </span>
                    <span className="text-xs text-[#5D6474] mt-1">
                      Chưa có dữ liệu xác minh từ hệ thống
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#0B0C0E] border border-white/[0.08] h-36 flex flex-col items-center justify-center p-4 text-center">
                    <span className="text-xs font-medium text-[#9BA1B0]">
                      Mặt sau CCCD
                    </span>
                    <span className="text-xs text-[#5D6474] mt-1">
                      Chưa có dữ liệu xác minh từ hệ thống
                    </span>
                  </div>
                </div>
              </Card>

              {/* Payout Bank */}
              <Card className="p-5 space-y-2">
                <h3 className="text-sm font-semibold text-[#F0F2F5] flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-[#5E6AD2]" />
                  Tài khoản thụ hưởng Payout
                </h3>
                <p className="text-xs text-[#9BA1B0]">
                  Chưa có dữ liệu xác minh từ hệ thống. DTO hồ sơ mentor công khai không bao gồm thông tin tài khoản hoặc ngân hàng.
                </p>
              </Card>

              {/* Auto Verification Assessment */}
              <NoticeBanner variant="info">
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-sm">
                    Đối Soát Giấy Tờ &amp; Danh Tính: Chưa có dữ liệu xác minh từ hệ thống
                  </p>
                  <p>
                    Backend hiện chưa lưu trữ giấy tờ CCCD, tài khoản ngân hàng hoặc liên kết trực tiếp userId trên hồ sơ công khai. Thao tác bên dưới chỉ cập nhật trạng thái xác minh hồ sơ mentor (`Verified`, `Pending`, `Unverified`).
                  </p>
                </div>
              </NoticeBanner>
            </div>
          </div>

          {/* ── Action Bar ── */}
          <AdminKycActionButtons
            currentStatus={displayStatus}
            loading={detailLoading || listLoading}
            busy={submitting}
            onSelectStatus={(targetStatus) => {
              if (!effectiveSelectedId || !displayStatus) return;
              setSubmitError("");
              setConfirmState({
                mentorId: effectiveSelectedId,
                headline: detail?.headline || activeSummary?.headline || "",
                currentStatus: displayStatus,
                targetStatus,
              });
            }}
          />
        </>
      )}

      {/* Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmState)}
        onClose={() => {
          if (!submitting) setConfirmState(null);
        }}
        title="Xác nhận cập nhật trạng thái hồ sơ Mentor"
        description="Kiểm tra kỹ mã hồ sơ và trạng thái mới trước khi gửi lên máy chủ."
      >
        {confirmState && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-[#0B0C0E] border border-white/[0.08] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9BA1B0]">ID hồ sơ:</span>
                <code className="font-mono text-[#F0F2F5]">
                  {confirmState.mentorId}
                </code>
              </div>
              {confirmState.headline && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9BA1B0]">Tiêu đề:</span>
                  <span className="text-[#E3E2E5] text-right truncate max-w-[260px]">
                    {confirmState.headline}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                <span className="text-[#9BA1B0]">Trạng thái hiện tại:</span>
                <Badge variant={getVerificationMeta(confirmState.currentStatus).variant}>
                  {getVerificationMeta(confirmState.currentStatus).label} (
                  {confirmState.currentStatus})
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9BA1B0]">Trạng thái mới:</span>
                <Badge variant={getVerificationMeta(confirmState.targetStatus).variant}>
                  {getVerificationMeta(confirmState.targetStatus).label} (
                  {confirmState.targetStatus})
                </Badge>
              </div>
            </div>

            {submitError && (
              <NoticeBanner variant="error" message={submitError} />
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                disabled={submitting}
                onClick={() => setConfirmState(null)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={submitting}
                onClick={() => void handleConfirmUpdate()}
              >
                {submitting
                  ? "Đang cập nhật…"
                  : VERIFICATION_ACTION_LABELS[confirmState.targetStatus]}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
