"use client";

import { useCallback, useRef, useState } from "react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  NoticeBanner,
} from "@/components/ui";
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
  Users,
  Search,
  RefreshCw,
  Eye,
  Lock,
  Unlock,
} from "lucide-react";
import { useSession } from "@/lib/store";
import { message } from "@/lib/api-results";
import { useRemote } from "@/features/learning/useRemote";
import { getUser, listUsers, updateUserStatus } from "@/services";
import type { UserDetailsResponse, UserSummaryResponse } from "@/types/api";
import {
  canToggleUserStatus,
  clampPage,
  formatDateTime,
  hasNextUsersPage,
} from "../admin";

const PAGE_SIZE = 10;

const ROLE_OPTIONS = [
  { value: "", label: "Tất cả vai trò" },
  { value: "Mentee", label: "Mentee" },
  { value: "Mentor", label: "Mentor" },
  { value: "Admin", label: "Admin" },
];

const ACTIVE_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "true", label: "Đang hoạt động" },
  { value: "false", label: "Đã khóa" },
];

interface StatusConfirmState {
  user: UserSummaryResponse;
  nextIsActive: boolean;
}

export function AdminUsersView() {
  const { user: currentUser } = useSession();

  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [reloading, setReloading] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<UserDetailsResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [confirmState, setConfirmState] = useState<StatusConfirmState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const detailSeqRef = useRef(0);
  const currentQueryKey = `${page}|${searchTerm.trim()}|${roleFilter}|${activeFilter}`;

  const readUsers = useCallback(async () => {
    const query = {
      page,
      pageSize: PAGE_SIZE,
      search: searchTerm.trim() || undefined,
      role: roleFilter || undefined,
      isActive:
        activeFilter === "true"
          ? true
          : activeFilter === "false"
            ? false
            : undefined,
    };
    const first = await listUsers(query);
    if (first.totalPages > 0 && page > first.totalPages) {
      const clamped = clampPage(page, first.totalPages);
      const next = await listUsers({ ...query, page: clamped });
      return { res: next, key: currentQueryKey };
    }
    return { res: first, key: currentQueryKey };
  }, [page, searchTerm, roleFilter, activeFilter, currentQueryKey]);

  const {
    data: usersResult,
    error: listError,
    refresh: refreshUsers,
  } = useRemote(readUsers);

  const usersData = usersResult?.res ?? null;
  const items = usersData?.items ?? [];
  const currentPage = usersData?.page ?? page;
  const totalPages = usersData?.totalPages ?? 1;
  const totalCount = usersData?.totalCount ?? 0;
  const loading =
    reloading || (!listError && usersResult?.key !== currentQueryKey);

  const handleRefresh = async () => {
    setReloading(true);
    try {
      await refreshUsers();
    } finally {
      setReloading(false);
    }
  };

  const loadUserDetail = async (userId: string) => {
    const seq = ++detailSeqRef.current;
    setDetailLoading(true);
    setDetailError("");
    try {
      const res = await getUser(userId);
      if (seq !== detailSeqRef.current) return;
      setDetail(res);
    } catch (err) {
      if (seq !== detailSeqRef.current) return;
      setDetail(null);
      setDetailError(message(err));
    } finally {
      if (seq === detailSeqRef.current) {
        setDetailLoading(false);
      }
    }
  };

  const openDetail = (userId: string) => {
    setSelectedUserId(userId);
    setDetail(null);
    void loadUserDetail(userId);
  };

  const closeDetail = () => {
    detailSeqRef.current++;
    setSelectedUserId(null);
    setDetail(null);
    setDetailError("");
  };

  const handleConfirmToggle = async () => {
    if (!confirmState || submitting) return;
    const { user, nextIsActive } = confirmState;
    if (!canToggleUserStatus(user.id, currentUser?.id, nextIsActive, submitting)) {
      return;
    }

    setSubmitting(true);
    setActionError("");
    setSuccessMsg("");
    try {
      await updateUserStatus(user.id, { isActive: nextIsActive });
    } catch (err) {
      setActionError(message(err));
      setSubmitting(false);
      return;
    }

    setConfirmState(null);
    setSubmitting(false);
    setSuccessMsg(
      nextIsActive
        ? `Đã kích hoạt lại tài khoản ${user.email}.`
        : `Đã khóa tài khoản ${user.email}.`,
    );

    await refreshUsers();
    if (selectedUserId === user.id) {
      await loadUserDetail(user.id);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Users className="h-5 w-5 text-[#5E6AD2]" />
          <div>
            <h1 className="text-xl font-bold text-[#F0F2F5] tracking-tight">
              Quản Lý Tài Khoản Người Dùng
            </h1>
            <p className="text-xs text-[#9BA1B0] mt-0.5">
              Tra cứu, xem chi tiết và khóa hoặc kích hoạt tài khoản Identity (tách biệt với ID hồ sơ mentor).
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={loading}
          onClick={() => void handleRefresh()}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setSearchTerm(searchInput);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative w-full sm:w-72">
              <Search className="h-3.5 w-3.5 text-[#5D6474] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm theo họ tên hoặc email..."
                className="pl-8 h-10 text-xs"
              />
            </div>
            <Button type="submit" variant="primary" size="sm" disabled={loading}>
              Tìm kiếm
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
                Xóa từ khóa
              </Button>
            )}
          </form>

          <div className="flex flex-wrap items-end gap-3">
            <Select
              label="Vai trò"
              placeholder=""
              options={ROLE_OPTIONS}
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
              className="w-40"
            />
            <Select
              label="Trạng thái"
              placeholder=""
              options={ACTIVE_OPTIONS}
              value={activeFilter}
              onChange={(val) => {
                setActiveFilter(val);
                setPage(1);
              }}
              className="w-44"
            />
          </div>
        </div>
      </Card>

      {listError && (
        <div className="mb-6">
          <NoticeBanner variant="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Không thể tải danh sách tài khoản: {listError}</span>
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
        </div>
      )}

      {actionError && (
        <div className="mb-6">
          <NoticeBanner variant="error" message={actionError} />
        </div>
      )}

      {successMsg && (
        <div className="mb-6">
          <NoticeBanner variant="success" message={successMsg} />
        </div>
      )}

      {/* Table */}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>NGƯỜI DÙNG</TableHead>
            <TableHead>VAI TRÒ</TableHead>
            <TableHead>TRẠNG THÁI</TableHead>
            <TableHead>NGÀY TẠO</TableHead>
            <TableHead className="text-right">THAO TÁC</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && items.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={5}
                className="text-center py-10 text-xs text-[#9BA1B0]"
              >
                Đang tải danh sách tài khoản…
              </TableCell>
            </TableRow>
          ) : items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="py-8">
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="Không tìm thấy tài khoản"
                  description="Thử thay đổi từ khóa hoặc bộ lọc vai trò, trạng thái."
                />
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => {
              const isSelf = currentUser?.id === item.id;
              const nextIsActive = !item.isActive;
              const canToggle = canToggleUserStatus(
                item.id,
                currentUser?.id,
                nextIsActive,
                submitting,
              );
              return (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="space-y-0.5">
                      <div className="font-medium text-[#F0F2F5] flex items-center gap-2">
                        <span>{item.fullName}</span>
                        {isSelf && <Badge variant="brand">Bạn</Badge>}
                      </div>
                      <div className="text-xs text-[#9BA1B0]">{item.email}</div>
                      <div className="font-mono text-[10px] text-[#5D6474]">
                        User ID: {item.id}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        item.role === "Admin"
                          ? "brand"
                          : item.role === "Mentor"
                            ? "escrow"
                            : "neutral"
                      }
                    >
                      {item.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={item.isActive ? "escrow" : "dispute"}>
                      {item.isActive ? "Hoạt động" : "Đã khóa"}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-[#9BA1B0]">
                    {formatDateTime(item.createdAtUtc)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-2 justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openDetail(item.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Chi tiết
                      </Button>
                      <Button
                        type="button"
                        variant={item.isActive ? "destructive" : "outline"}
                        size="sm"
                        disabled={!canToggle}
                        title={
                          !canToggle && isSelf
                            ? "Không thể tự khóa tài khoản đang đăng nhập"
                            : undefined
                        }
                        onClick={() => {
                          setActionError("");
                          setConfirmState({ user: item, nextIsActive });
                        }}
                      >
                        {item.isActive ? (
                          <>
                            <Lock className="h-3.5 w-3.5" />
                            Khóa
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3.5 w-3.5" />
                            Mở khóa
                          </>
                        )}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
        <span className="text-xs text-[#9BA1B0]">
          Trang {currentPage}/{Math.max(1, totalPages)} • Tổng {totalCount} tài khoản
          {hasNextUsersPage(currentPage, totalPages) ? " • Còn trang tiếp theo" : ""}
        </span>
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={(nextPage) => setPage(nextPage)}
        />
      </div>

      {/* User Detail Modal */}
      <Modal
        isOpen={Boolean(selectedUserId)}
        onClose={closeDetail}
        title="Chi tiết tài khoản Identity"
        description="Thông tin tài khoản đăng nhập (User ID tách biệt với Mentor Profile ID)."
      >
        {detailLoading && (
          <p className="text-sm text-[#9BA1B0] py-4">
            Đang tải chi tiết tài khoản…
          </p>
        )}

        {detailError && (
          <NoticeBanner variant="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Không thể tải chi tiết tài khoản: {detailError}</span>
              {selectedUserId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadUserDetail(selectedUserId)}
                >
                  Thử lại
                </Button>
              )}
            </div>
          </NoticeBanner>
        )}

        {detail && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-[#0B0C0E] border border-white/[0.08] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9BA1B0]">User ID:</span>
                <div className="flex items-center gap-1.5">
                  <code className="font-mono text-[#F0F2F5]">{detail.id}</code>
                  <CopyButton text={detail.id} label="" />
                </div>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Họ và tên:</span>
                <span className="text-[#F0F2F5] font-medium">
                  {detail.fullName}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Email:</span>
                <span className="text-[#E3E2E5]">{detail.email}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Vai trò:</span>
                <Badge variant="neutral">{detail.role}</Badge>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Trạng thái:</span>
                <Badge variant={detail.isActive ? "escrow" : "dispute"}>
                  {detail.isActive ? "Hoạt động" : "Đã khóa"}
                </Badge>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Bảo mật 2 lớp (2FA):</span>
                <span className="text-[#E3E2E5]">
                  {detail.twoFactorEnabled ? "Đang bật" : "Chưa bật"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Số lần đăng nhập sai:</span>
                <span className="font-mono text-[#E3E2E5]">
                  {detail.accessFailedCount}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Khóa tạm thời tới:</span>
                <span className="font-mono text-[#E3E2E5]">
                  {formatDateTime(detail.lockoutEndUtc)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Ngày tạo:</span>
                <span className="font-mono text-[#E3E2E5]">
                  {formatDateTime(detail.createdAtUtc)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Cập nhật lần cuối:</span>
                <span className="font-mono text-[#E3E2E5]">
                  {formatDateTime(detail.updatedAtUtc)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Lock/Unlock Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmState)}
        onClose={() => {
          if (!submitting) setConfirmState(null);
        }}
        title={
          confirmState?.nextIsActive
            ? "Xác nhận mở khóa tài khoản"
            : "Xác nhận khóa tài khoản"
        }
        description="Thay đổi trạng thái tài khoản chỉ tác động đến quyền đăng nhập, không tự động đổi trạng thái xác minh hồ sơ mentor."
      >
        {confirmState && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg bg-[#0B0C0E] border border-white/[0.08] p-3.5 space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">User ID:</span>
                <code className="font-mono text-[#F0F2F5]">
                  {confirmState.user.id}
                </code>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#9BA1B0]">Tài khoản:</span>
                <span className="text-[#F0F2F5]">
                  {confirmState.user.fullName} ({confirmState.user.email})
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-1 border-t border-white/[0.06]">
                <span className="text-[#9BA1B0]">Trạng thái mới:</span>
                <Badge
                  variant={confirmState.nextIsActive ? "escrow" : "dispute"}
                >
                  {confirmState.nextIsActive
                    ? "Hoạt động (isActive: true)"
                    : "Khóa tài khoản (isActive: false)"}
                </Badge>
              </div>
            </div>

            {actionError && (
              <NoticeBanner variant="error" message={actionError} />
            )}

            <div className="flex justify-end gap-2 pt-1">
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
                variant={confirmState.nextIsActive ? "primary" : "destructive"}
                disabled={submitting}
                onClick={() => void handleConfirmToggle()}
              >
                {submitting
                  ? "Đang xử lý…"
                  : confirmState.nextIsActive
                    ? "Xác nhận mở khóa"
                    : "Xác nhận khóa"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
