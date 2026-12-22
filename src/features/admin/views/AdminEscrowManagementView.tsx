"use client";

import { useCallback, useRef, useState } from "react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  NoticeBanner,
} from "@/components/ui";
import { StatCard } from "@/components/ui/stat-card";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/data-table";
import { CopyButton } from "@/components/ui/copy-button";
import { Pagination } from "@/components/ui/pagination";
import {
  Wallet,
  ShieldCheck,
  TrendingUp,
  ArrowUpRight,
  CreditCard,
  Filter,
  RefreshCw,
  Eye,
  History,
  BookOpen,
  Download,
  FileText,
  CheckSquare,
  StickyNote,
} from "lucide-react";
import { message } from "@/lib/api-results";
import { useRemote } from "@/features/learning/useRemote";
import {
  downloadMaterial,
  getActionItems,
  getBooking,
  getBookingAuditLogs,
  getLearningSession,
  getSessionMaterials,
  getSessionNotes,
  listBookings,
  listLearningSessions,
} from "@/services";
import type {
  ActionItemResponse,
  BookingApiStatus,
  BookingAuditLogResponse,
  BookingResponse,
  LearningSessionResponse,
  PagedResult,
  SessionMaterialResponse,
  SessionNoteResponse,
} from "@/types/api";
import {
  BOOKING_STATUS_OPTIONS,
  clampPage,
  formatDateTime,
  formatMoney,
  getBookingStatusMeta,
  isSafeHttpsUrl,
} from "../admin";

const PAGE_SIZE = 10;

interface BookingDetailState {
  booking: BookingResponse;
  auditLogs: PagedResult<BookingAuditLogResponse>;
  sessions: PagedResult<LearningSessionResponse>;
}

interface LearningDetailState {
  session: LearningSessionResponse;
  notes: PagedResult<SessionNoteResponse>;
  materials: PagedResult<SessionMaterialResponse>;
  actionItems: PagedResult<ActionItemResponse>;
}

export function AdminEscrowManagementView() {
  const [statusFilter, setStatusFilter] = useState<"" | BookingApiStatus>("");
  const [page, setPage] = useState(1);
  const [reloading, setReloading] = useState(false);

  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [detail, setDetail] = useState<BookingDetailState | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [learningDetail, setLearningDetail] = useState<LearningDetailState | null>(null);
  const [learningLoading, setLearningLoading] = useState(false);
  const [learningError, setLearningError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const detailSeqRef = useRef(0);
  const learningSeqRef = useRef(0);

  const currentQueryKey = `${page}|${statusFilter}`;

  const readBookings = useCallback(async () => {
    const query = {
      status: statusFilter || undefined,
      page,
      pageSize: PAGE_SIZE,
    };
    const first = await listBookings(query);
    if (first.totalPages > 0 && page > first.totalPages) {
      const clamped = clampPage(page, first.totalPages);
      const next = await listBookings({ ...query, page: clamped });
      return { res: next, effectivePage: clamped, key: currentQueryKey };
    }
    return { res: first, effectivePage: page, key: currentQueryKey };
  }, [page, statusFilter, currentQueryKey]);

  const {
    data: bookingsResult,
    error: listError,
    refresh: refreshBookings,
  } = useRemote(readBookings);

  const bookingsData = bookingsResult?.res ?? null;
  const bookings = bookingsData?.items ?? [];
  const totalCount = bookingsData?.totalCount ?? 0;
  const totalPages = bookingsData?.totalPages ?? 1;
  const effectivePage = bookingsResult?.effectivePage ?? page;
  const loading =
    reloading || (!listError && bookingsResult?.key !== currentQueryKey);

  const handleRefresh = async () => {
    setReloading(true);
    try {
      await refreshBookings();
    } finally {
      setReloading(false);
    }
  };

  const loadBookingDetail = async (bookingId: string) => {
    const seq = ++detailSeqRef.current;
    setDetailLoading(true);
    setDetailError("");
    setDetail(null);

    learningSeqRef.current++;
    setSelectedSessionId(null);
    setLearningDetail(null);
    setLearningError("");
    setDownloadError("");

    try {
      const [booking, auditLogs, sessions] = await Promise.all([
        getBooking(bookingId),
        getBookingAuditLogs(bookingId, { page: 1, pageSize: 50 }),
        listLearningSessions({ bookingId, page: 1, pageSize: 20 }),
      ]);
      if (seq !== detailSeqRef.current) return;
      setDetail({ booking, auditLogs, sessions });
    } catch (err) {
      if (seq !== detailSeqRef.current) return;
      setDetailError(message(err));
    } finally {
      if (seq === detailSeqRef.current) {
        setDetailLoading(false);
      }
    }
  };

  const openBookingDetail = (bookingId: string) => {
    setSelectedBookingId(bookingId);
    void loadBookingDetail(bookingId);
  };

  const closeBookingDetail = () => {
    detailSeqRef.current++;
    learningSeqRef.current++;
    setSelectedBookingId(null);
    setDetail(null);
    setDetailError("");
    setSelectedSessionId(null);
    setLearningDetail(null);
    setLearningError("");
    setDownloadError("");
  };

  const inspectLearningSession = async (sessionId: string) => {
    const seq = ++learningSeqRef.current;
    setSelectedSessionId(sessionId);
    setLearningLoading(true);
    setLearningError("");
    setDownloadError("");
    setLearningDetail(null);
    try {
      const [session, notes, materials, actionItems] = await Promise.all([
        getLearningSession(sessionId),
        getSessionNotes(sessionId, { page: 1, pageSize: 50 }),
        getSessionMaterials(sessionId, { page: 1, pageSize: 50 }),
        getActionItems(sessionId, { page: 1, pageSize: 50 }),
      ]);
      if (seq !== learningSeqRef.current) return;
      setLearningDetail({ session, notes, materials, actionItems });
    } catch (err) {
      if (seq !== learningSeqRef.current) return;
      setLearningError(message(err));
    } finally {
      if (seq === learningSeqRef.current) {
        setLearningLoading(false);
      }
    }
  };

  const handleDownloadMaterial = async (
    sessionId: string,
    material: SessionMaterialResponse,
  ) => {
    if (downloadingId) return;
    setDownloadingId(material.id);
    setDownloadError("");
    try {
      await downloadMaterial(sessionId, material);
    } catch (err) {
      setDownloadError(message(err));
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Wallet className="h-5 w-5 text-[#5E6AD2]" />
          <div>
            <h1 className="text-xl font-bold text-[#F0F2F5] tracking-tight">
              Giám Sát Escrow Toàn Sàn &amp; Tra Cứu Đơn Đặt Lịch
            </h1>
            <p className="text-xs text-[#9BA1B0] mt-0.5">
              Số liệu Escrow toàn sàn chưa khả dụng; bảng bên dưới hiển thị dữ liệu tra cứu đơn đặt lịch thực từ hệ thống.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => void handleRefresh()}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled
            title="Chức năng đối soát chưa khả dụng vì chưa có API toàn sàn"
          >
            Đối Soát Sổ Cái (Chưa khả dụng)
          </Button>
        </div>
      </div>

      {/* ── Backend Dependency Notice ── */}
      <div className="mb-8">
        <NoticeBanner variant="warning">
          <div className="space-y-1">
            <p className="font-semibold">
              Phạm vi Escrow toàn sàn đang chờ bổ sung API backend:
            </p>
            <p>
              Hiện endpoint <code>/api/v1/payments/bookings/&#123;bookingId&#125;/escrow</code> chỉ cho phép mentee hoặc mentor của đơn truy cập. Hệ thống chưa có quyền đọc Escrow toàn sàn cho Admin, số liệu tổng hợp theo loại tiền, danh sách bút toán sổ cái phân trang, API đối soát PayOS/VNPay và nhật ký thao tác tài chính.
            </p>
          </div>
        </NoticeBanner>
      </div>

      {/* ── Top Summary Metrics (Unavailable whole-platform aggregates) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        <StatCard
          label="Tổng tiền đang giữ trong Escrow"
          value="—"
          icon={<ShieldCheck className="h-4 w-4" />}
          variant="emerald"
          sublabel="Chưa có API toàn sàn"
        />
        <StatCard
          label="Doanh thu phí sàn lũy kế"
          value="—"
          icon={<TrendingUp className="h-4 w-4" />}
          variant="default"
          sublabel="Chưa có API toàn sàn"
        />
        <StatCard
          label="Cổng PayOS / VNPay"
          value="—"
          icon={<CreditCard className="h-4 w-4" />}
          variant="default"
          sublabel="Chưa có API toàn sàn"
        />
        <StatCard
          label="Payout đã giải ngân"
          value="—"
          icon={<ArrowUpRight className="h-4 w-4" />}
          variant="amber"
          sublabel="Chưa có API toàn sàn"
        />
      </div>

      {/* ── Real Data Section: Booking Lookup ── */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#F0F2F5]">
              Tra cứu đơn đặt lịch
            </h2>
            <p className="text-xs text-[#9BA1B0] mt-0.5">
              Tổng cộng {totalCount} đơn theo bộ lọc hiện tại (chỉ đọc).
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3 p-3 rounded-xl bg-[#14171D] border border-white/[0.08]">
            <Filter className="h-4 w-4 text-[#5D6474] mb-2" />
            <Select
              label="Lọc trạng thái đơn"
              placeholder=""
              options={BOOKING_STATUS_OPTIONS}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val as "" | BookingApiStatus);
                setPage(1);
              }}
              className="w-56"
            />
          </div>
        </div>

        {listError && (
          <NoticeBanner variant="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Không thể tải danh sách đơn đặt lịch: {listError}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleRefresh()}
              >
                Thử lại
              </Button>
            </div>
          </NoticeBanner>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>MÃ ĐƠN</TableHead>
              <TableHead>TRẠNG THÁI BOOKING</TableHead>
              <TableHead>DỊCH VỤ</TableHead>
              <TableHead className="text-right">GIÁ TRỊ ĐƠN</TableHead>
              <TableHead>NGÀY TẠO</TableHead>
              <TableHead className="text-right">CHI TIẾT</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && bookings.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center py-10 text-xs text-[#9BA1B0]"
                >
                  Đang tải danh sách đơn đặt lịch…
                </TableCell>
              </TableRow>
            ) : bookings.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8">
                  <EmptyState
                    icon={<Wallet className="h-5 w-5" />}
                    title="Không có đơn đặt lịch"
                    description="Chưa có đơn nào khớp trạng thái đang lọc."
                  />
                </TableCell>
              </TableRow>
            ) : (
              bookings.map((row) => {
                const statusMeta = getBookingStatusMeta(row.status);
                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="flex items-center gap-2 font-mono text-xs text-[#F0F2F5]">
                        <span>{row.bookingCode}</span>
                        <CopyButton text={row.bookingCode} label="" />
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusMeta.variant}>
                        {statusMeta.label} ({row.status})
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-[#E3E2E5] max-w-xs">
                      <div className="font-medium truncate">
                        {row.serviceSnapshot?.title || "—"}
                      </div>
                      <div className="text-[11px] text-[#9BA1B0] font-mono">
                        {row.serviceSnapshot?.serviceType} ·{" "}
                        {row.serviceSnapshot?.totalSessions ?? 0} buổi
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold text-[#F0F2F5]">
                      {formatMoney(row.totalAmount, row.currency)}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-[#9BA1B0]">
                      {formatDateTime(row.createdAtUtc)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openBookingDetail(row.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <span className="text-xs text-[#9BA1B0]">
              Trang {effectivePage}/{totalPages} • Tổng {totalCount} đơn
            </span>
            <Pagination
              currentPage={effectivePage}
              totalPages={totalPages}
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          </div>
        )}
      </div>

      {/* ── Read-Only Booking Detail Modal (Audit Logs + Learning Sessions) ── */}
      <Modal
        isOpen={Boolean(selectedBookingId)}
        onClose={closeBookingDetail}
        title={
          detail?.booking
            ? `Chi tiết đơn ${detail.booking.bookingCode} (Chỉ đọc)`
            : "Chi tiết đơn đặt lịch (Chỉ đọc)"
        }
        description="Thông tin đơn, Lịch sử đơn và nội dung buổi học được phép tra cứu bởi Admin."
        className="max-w-4xl max-h-[90vh] overflow-y-auto"
      >
        {detailLoading && (
          <p className="text-sm text-[#9BA1B0] py-6">
            Đang tải chi tiết đơn, lịch sử đơn và danh sách buổi học…
          </p>
        )}

        {detailError && (
          <NoticeBanner variant="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Không thể tải chi tiết đơn: {detailError}</span>
              {selectedBookingId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadBookingDetail(selectedBookingId)}
                >
                  Thử lại
                </Button>
              )}
            </div>
          </NoticeBanner>
        )}

        {detail && (
          <div className="space-y-6 text-xs">
            {/* Booking Summary */}
            <Card className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-[#F0F2F5]">
                    {detail.booking.bookingCode}
                  </span>
                  <CopyButton text={detail.booking.id} label="Chép Booking ID" />
                </div>
                <Badge variant={getBookingStatusMeta(detail.booking.status).variant}>
                  {getBookingStatusMeta(detail.booking.status).label} (
                  {detail.booking.status})
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
                <div>
                  <span className="text-[#9BA1B0]">Dịch vụ:</span>
                  <p className="text-[#F0F2F5] font-medium mt-0.5">
                    {detail.booking.serviceSnapshot.title}
                  </p>
                  <p className="text-[#9BA1B0] font-mono">
                    {detail.booking.serviceSnapshot.serviceType} ·{" "}
                    {detail.booking.serviceSnapshot.durationMinutes} phút/buổi ·{" "}
                    {detail.booking.serviceSnapshot.totalSessions} buổi
                  </p>
                </div>
                <div>
                  <span className="text-[#9BA1B0]">Giá trị đơn:</span>
                  <p className="text-[#F0F2F5] font-mono font-semibold text-sm mt-0.5">
                    {formatMoney(
                      detail.booking.totalAmount,
                      detail.booking.currency,
                    )}
                  </p>
                  <p className="text-[#9BA1B0]">
                    Tạo lúc: {formatDateTime(detail.booking.createdAtUtc)}
                  </p>
                </div>
                <div>
                  <span className="text-[#9BA1B0]">Mentee User ID:</span>
                  <p className="font-mono text-[#E3E2E5] break-all">
                    {detail.booking.menteeUserId}
                  </p>
                </div>
                <div>
                  <span className="text-[#9BA1B0]">Mentor Profile ID / User ID:</span>
                  <p className="font-mono text-[#E3E2E5] break-all">
                    {detail.booking.mentorId} /{" "}
                    {detail.booking.serviceSnapshot.mentorUserId}
                  </p>
                </div>
              </div>

              {detail.booking.intakeForm && (
                <div className="pt-2 border-t border-white/[0.06] space-y-1">
                  <span className="text-[#9BA1B0] font-medium">
                    Thông tin Intake:
                  </span>
                  <p className="text-[#E3E2E5]">
                    Câu hỏi trọng tâm: {detail.booking.intakeForm.coreQuestion || "—"}
                  </p>
                  <p className="text-[#E3E2E5]">
                    Mục tiêu: {detail.booking.intakeForm.targetGoals || "—"}
                  </p>
                  {detail.booking.intakeForm.attachedLinks && (
                    <p className="text-[#E3E2E5] break-all">
                      Liên kết:{" "}
                      {isSafeHttpsUrl(detail.booking.intakeForm.attachedLinks) ? (
                        <a
                          href={detail.booking.intakeForm.attachedLinks}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#5E6AD2] hover:underline"
                        >
                          {detail.booking.intakeForm.attachedLinks}
                        </a>
                      ) : (
                        detail.booking.intakeForm.attachedLinks
                      )}
                    </p>
                  )}
                </div>
              )}

              {(detail.booking.mentorNote || detail.booking.cancellationReason) && (
                <div className="pt-2 border-t border-white/[0.06] space-y-1">
                  {detail.booking.mentorNote && (
                    <p className="text-[#E3E2E5]">
                      Ghi chú mentor: {detail.booking.mentorNote}
                    </p>
                  )}
                  {detail.booking.cancellationReason && (
                    <p className="text-[#FF5C5C]">
                      Lý do hủy: {detail.booking.cancellationReason}
                    </p>
                  )}
                </div>
              )}
            </Card>

            {/* Booking Audit Logs ("Lịch sử đơn") */}
            <Card className="p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[#F0F2F5] flex items-center gap-2">
                <History className="h-4 w-4 text-[#5E6AD2]" />
                Lịch sử đơn ({detail.auditLogs.totalCount})
              </h3>
              {detail.auditLogs.items.length === 0 ? (
                <p className="text-[#9BA1B0]">Chưa có ghi nhận lịch sử đơn.</p>
              ) : (
                <div className="space-y-2">
                  {detail.auditLogs.items.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg bg-[#0B0C0E] border border-white/[0.06] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="font-mono text-[#F0F2F5]">
                          {log.oldStatus ? `${log.oldStatus} → ` : ""}
                          {log.newStatus}
                        </div>
                        {log.reason && (
                          <div className="text-[#9BA1B0]">{log.reason}</div>
                        )}
                        {log.changedByUserId && (
                          <div className="font-mono text-[11px] text-[#5D6474]">
                            Thực hiện bởi: {log.changedByUserId}
                          </div>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-[#9BA1B0] shrink-0">
                        {formatDateTime(log.createdAtUtc)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Read-only Learning Sessions */}
            <Card className="p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[#F0F2F5] flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#5E6AD2]" />
                Buổi học liên quan ({detail.sessions.totalCount})
              </h3>

              {detail.sessions.items.length === 0 ? (
                <p className="text-[#9BA1B0]">
                  Đơn này chưa có buổi học nào được tạo trong Learning.
                </p>
              ) : (
                <div className="space-y-2">
                  {detail.sessions.items.map((session) => {
                    const isOpen = selectedSessionId === session.id;
                    return (
                      <div
                        key={session.id}
                        className="rounded-lg bg-[#0B0C0E] border border-white/[0.06] p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-[#F0F2F5]">
                              Buổi #{session.sessionNumber}
                            </span>{" "}
                            <Badge variant="neutral">{session.status}</Badge>
                            <div className="text-[11px] text-[#9BA1B0] font-mono mt-0.5">
                              {formatDateTime(session.scheduledStartUtc)} –{" "}
                              {formatDateTime(session.scheduledEndUtc)}
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={learningLoading && isOpen}
                            onClick={() =>
                              void inspectLearningSession(session.id)
                            }
                          >
                            {learningLoading && isOpen
                              ? "Đang tải…"
                              : isOpen
                                ? "Tải lại nội dung"
                                : "Xem nội dung buổi học"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {learningError && (
                <NoticeBanner variant="error">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>Không thể tải nội dung buổi học: {learningError}</span>
                    {selectedSessionId && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void inspectLearningSession(selectedSessionId)
                        }
                      >
                        Thử lại
                      </Button>
                    )}
                  </div>
                </NoticeBanner>
              )}

              {downloadError && (
                <NoticeBanner variant="error" message={downloadError} />
              )}

              {learningDetail && selectedSessionId === learningDetail.session.id && (
                <div className="rounded-xl bg-[#0D0E10] border border-[#5E6AD2]/30 p-4 space-y-4 mt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
                    <span className="font-semibold text-[#F0F2F5]">
                      Nội dung buổi #{learningDetail.session.sessionNumber} (Chỉ đọc)
                    </span>
                    <span className="font-mono text-[11px] text-[#9BA1B0]">
                      Session ID: {learningDetail.session.id}
                    </span>
                  </div>

                  {/* Notes */}
                  <div className="space-y-2">
                    <h4 className="font-medium text-[#E3E2E5] flex items-center gap-1.5">
                      <StickyNote className="h-3.5 w-3.5 text-[#5E6AD2]" />
                      Ghi chú ({learningDetail.notes.totalCount})
                    </h4>
                    {learningDetail.notes.items.length === 0 ? (
                      <p className="text-[#5D6474]">Không có ghi chú.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {learningDetail.notes.items.map((note) => (
                          <li
                            key={note.id}
                            className="rounded-lg bg-[#14171D] border border-white/[0.06] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-mono text-[10px] text-[#9BA1B0]">
                                Tác giả: {note.authorId}
                              </span>
                              <div className="flex items-center gap-2">
                                <Badge variant="neutral">
                                  {note.isPrivate ? "Riêng tư" : "Chia sẻ"}
                                </Badge>
                                <span className="font-mono text-[10px] text-[#5D6474]">
                                  {formatDateTime(note.createdAtUtc)}
                                </span>
                              </div>
                            </div>
                            <p className="text-[#E3E2E5] whitespace-pre-wrap">
                              {note.content}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Materials */}
                  <div className="space-y-2">
                    <h4 className="font-medium text-[#E3E2E5] flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-[#5E6AD2]" />
                      Tài liệu ({learningDetail.materials.totalCount})
                    </h4>
                    {learningDetail.materials.items.length === 0 ? (
                      <p className="text-[#5D6474]">Không có tài liệu.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {learningDetail.materials.items.map((mat) => (
                          <li
                            key={mat.id}
                            className="rounded-lg bg-[#14171D] border border-white/[0.06] p-2.5 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <p className="text-[#F0F2F5] font-medium">
                                {mat.fileName}
                              </p>
                              <p className="font-mono text-[10px] text-[#9BA1B0]">
                                {(mat.fileSizeBytes / 1024).toFixed(1)} KB ·{" "}
                                {mat.contentType}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={downloadingId === mat.id}
                              onClick={() =>
                                void handleDownloadMaterial(
                                  learningDetail.session.id,
                                  mat,
                                )
                              }
                            >
                              <Download className="h-3.5 w-3.5" />
                              {downloadingId === mat.id ? "Đang tải…" : "Tải xuống"}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Action Items */}
                  <div className="space-y-2">
                    <h4 className="font-medium text-[#E3E2E5] flex items-center gap-1.5">
                      <CheckSquare className="h-3.5 w-3.5 text-[#5E6AD2]" />
                      Đầu việc ({learningDetail.actionItems.totalCount})
                    </h4>
                    {learningDetail.actionItems.items.length === 0 ? (
                      <p className="text-[#5D6474]">Không có đầu việc.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {learningDetail.actionItems.items.map((item) => (
                          <li
                            key={item.id}
                            className="rounded-lg bg-[#14171D] border border-white/[0.06] p-2.5 flex flex-wrap items-start justify-between gap-2"
                          >
                            <div>
                              <p className="font-medium text-[#F0F2F5]">
                                {item.title}
                              </p>
                              {item.description && (
                                <p className="text-[#9BA1B0] mt-0.5">
                                  {item.description}
                                </p>
                              )}
                            </div>
                            <Badge variant={item.isCompleted ? "escrow" : "pending"}>
                              {item.isCompleted ? "Đã xong" : "Chưa xong"}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
}
