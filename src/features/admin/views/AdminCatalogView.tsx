"use client";

import { useCallback, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  Input,
  Modal,
  NoticeBanner,
  Textarea,
} from "@/components/ui";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/data-table";
import { Pagination } from "@/components/ui/pagination";
import {
  FolderTree,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Search,
  Tag,
  Wrench,
} from "lucide-react";
import { message } from "@/lib/api-results";
import { useRemote } from "@/features/learning/useRemote";
import {
  createCategory,
  createSkill,
  createTag,
  deleteCategory,
  getCategories,
  getSkill,
  getSkills,
  getTags,
  updateCategory,
  updateSkill,
} from "@/services";
import type { CategoryResponse, SkillResponse } from "@/types/api";
import { clampPage, formatDateTime } from "../admin";

const SKILL_PAGE_SIZE = 10;

type CatalogTab = "categories" | "skills" | "tags";

interface CategoryFormState {
  mode: "create" | "edit";
  id?: string;
  name: string;
  description: string;
  parentId: string;
  iconUrl: string;
  sortOrder: string;
  isActive: boolean;
}

interface SkillFormState {
  mode: "create" | "edit";
  id?: string;
  categoryId: string;
  name: string;
  description: string;
  isActive: boolean;
  tagIds: string[];
}

export function AdminCatalogView() {
  const [activeTab, setActiveTab] = useState<CatalogTab>("categories");

  const [skillCategoryFilter, setSkillCategoryFilter] = useState("");
  const [skillSearchInput, setSkillSearchInput] = useState("");
  const [skillSearch, setSkillSearch] = useState("");
  const [skillPage, setSkillPage] = useState(1);

  const [reloadingCategories, setReloadingCategories] = useState(false);
  const [reloadingTags, setReloadingTags] = useState(false);
  const [reloadingSkills, setReloadingSkills] = useState(false);

  const [categoryForm, setCategoryForm] = useState<CategoryFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CategoryResponse | null>(null);
  const [skillForm, setSkillForm] = useState<SkillFormState | null>(null);
  const [skillFormLoading, setSkillFormLoading] = useState(false);

  const [newTagName, setNewTagName] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackSuccess, setFeedbackSuccess] = useState("");

  const readCategories = useCallback(() => getCategories(false), []);
  const readTags = useCallback(() => getTags(), []);

  const currentSkillKey = `${skillPage}|${skillCategoryFilter}|${skillSearch.trim()}`;
  const readSkills = useCallback(async () => {
    const query = {
      categoryId: skillCategoryFilter || undefined,
      search: skillSearch.trim() || undefined,
      page: skillPage,
      pageSize: SKILL_PAGE_SIZE,
    };
    const first = await getSkills(query);
    if (first.totalPages > 0 && skillPage > first.totalPages) {
      const clamped = clampPage(skillPage, first.totalPages);
      const next = await getSkills({ ...query, page: clamped });
      return { res: next, effectivePage: clamped, key: currentSkillKey };
    }
    return { res: first, effectivePage: skillPage, key: currentSkillKey };
  }, [skillPage, skillCategoryFilter, skillSearch, currentSkillKey]);

  const {
    data: categoriesData,
    error: categoriesError,
    refresh: refreshCategories,
  } = useRemote(readCategories);

  const {
    data: tagsData,
    error: tagsError,
    refresh: refreshTags,
  } = useRemote(readTags);

  const {
    data: skillsResult,
    error: skillsError,
    refresh: refreshSkills,
  } = useRemote(readSkills);

  const categories = categoriesData?.items ?? [];
  const categoriesLoading =
    reloadingCategories || (categoriesData === undefined && !categoriesError);

  const tags = tagsData?.items ?? [];
  const tagsLoading = reloadingTags || (tagsData === undefined && !tagsError);

  const skillsData = skillsResult?.res ?? null;
  const skills = skillsData?.items ?? [];
  const skillTotalPages = skillsData?.totalPages ?? 1;
  const skillTotalCount = skillsData?.totalCount ?? 0;
  const effectiveSkillPage = skillsResult?.effectivePage ?? skillPage;
  const skillsLoading =
    reloadingSkills || (!skillsError && skillsResult?.key !== currentSkillKey);

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  const handleRefreshCategories = async () => {
    setReloadingCategories(true);
    try {
      await refreshCategories();
    } finally {
      setReloadingCategories(false);
    }
  };

  const handleRefreshTags = async () => {
    setReloadingTags(true);
    try {
      await refreshTags();
    } finally {
      setReloadingTags(false);
    }
  };

  const handleRefreshSkills = async () => {
    setReloadingSkills(true);
    try {
      await refreshSkills();
    } finally {
      setReloadingSkills(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm || busy) return;
    const trimmedName = categoryForm.name.trim();
    if (!trimmedName) {
      setFeedbackError("Tên danh mục không được để trống.");
      return;
    }

    const parsedOrder = Number.parseInt(categoryForm.sortOrder, 10);
    const sortOrder = Number.isFinite(parsedOrder) ? parsedOrder : 0;

    setBusy(true);
    setFeedbackError("");
    setFeedbackSuccess("");
    try {
      if (categoryForm.mode === "create") {
        await createCategory({
          name: trimmedName,
          description: categoryForm.description.trim() || null,
          parentId: categoryForm.parentId || null,
          iconUrl: categoryForm.iconUrl.trim() || null,
          sortOrder,
        });
        setFeedbackSuccess(`Đã tạo danh mục "${trimmedName}".`);
      } else if (categoryForm.id) {
        await updateCategory(categoryForm.id, {
          name: trimmedName,
          description: categoryForm.description.trim() || null,
          parentId: categoryForm.parentId || null,
          iconUrl: categoryForm.iconUrl.trim() || null,
          sortOrder,
          isActive: categoryForm.isActive,
        });
        setFeedbackSuccess(`Đã cập nhật danh mục "${trimmedName}".`);
      }
      setCategoryForm(null);
      await refreshCategories();
    } catch (err) {
      setFeedbackError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (!deleteTarget || busy) return;
    setBusy(true);
    setFeedbackError("");
    setFeedbackSuccess("");
    try {
      await deleteCategory(deleteTarget.id);
      setFeedbackSuccess(`Đã xóa danh mục "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await refreshCategories();
    } catch (err) {
      setFeedbackError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const openEditSkill = async (skill: SkillResponse) => {
    setFeedbackError("");
    setFeedbackSuccess("");
    setSkillFormLoading(true);
    setSkillForm({
      mode: "edit",
      id: skill.id,
      categoryId: skill.categoryId,
      name: skill.name,
      description: skill.description ?? "",
      isActive: skill.isActive,
      tagIds: [],
    });
    try {
      const details = await getSkill(skill.id);
      setSkillForm({
        mode: "edit",
        id: details.id,
        categoryId: details.categoryId,
        name: details.name,
        description: details.description ?? "",
        isActive: details.isActive,
        tagIds: details.tags.map((t) => t.id),
      });
    } catch (err) {
      setFeedbackError(message(err));
      setSkillForm(null);
    } finally {
      setSkillFormLoading(false);
    }
  };

  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillForm || busy || skillFormLoading) return;
    const trimmedName = skillForm.name.trim();
    if (!trimmedName || !skillForm.categoryId) {
      setFeedbackError("Cần nhập tên kỹ năng và chọn danh mục.");
      return;
    }

    setBusy(true);
    setFeedbackError("");
    setFeedbackSuccess("");
    try {
      if (skillForm.mode === "create") {
        await createSkill({
          categoryId: skillForm.categoryId,
          name: trimmedName,
          description: skillForm.description.trim() || null,
          tagIds: skillForm.tagIds,
        });
        setFeedbackSuccess(`Đã tạo kỹ năng "${trimmedName}".`);
      } else if (skillForm.id) {
        await updateSkill(skillForm.id, {
          categoryId: skillForm.categoryId,
          name: trimmedName,
          description: skillForm.description.trim() || null,
          isActive: skillForm.isActive,
          tagIds: skillForm.tagIds,
        });
        setFeedbackSuccess(`Đã cập nhật kỹ năng "${trimmedName}".`);
      }
      setSkillForm(null);
      await refreshSkills();
    } catch (err) {
      setFeedbackError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const trimmed = newTagName.trim();
    if (!trimmed) {
      setFeedbackError("Tên thẻ không được để trống.");
      return;
    }
    setBusy(true);
    setFeedbackError("");
    setFeedbackSuccess("");
    try {
      await createTag({ name: trimmed });
      setNewTagName("");
      setFeedbackSuccess(`Đã tạo thẻ "${trimmed}".`);
      await refreshTags();
    } catch (err) {
      setFeedbackError(message(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <FolderTree className="h-5 w-5 text-[#5E6AD2]" />
          <div>
            <h1 className="text-xl font-bold text-[#F0F2F5] tracking-tight">
              Quản Lý Danh Mục, Kỹ Năng &amp; Thẻ
            </h1>
            <p className="text-xs text-[#9BA1B0] mt-0.5">
              Quản trị dữ liệu Catalog đúng phạm vi API hiện có (không hỗ trợ xóa kỹ năng hoặc sửa/xóa thẻ).
            </p>
          </div>
        </div>

        <Tabs
          activeId={activeTab}
          onChange={(id) => {
            setActiveTab(id as CatalogTab);
            setFeedbackError("");
            setFeedbackSuccess("");
          }}
          items={[
            { id: "categories", label: "Danh mục", badge: categories.length },
            { id: "skills", label: "Kỹ năng", badge: skillTotalCount },
            { id: "tags", label: "Thẻ (Tags)", badge: tags.length },
          ]}
        />
      </div>

      {feedbackError && (
        <div className="mb-6">
          <NoticeBanner variant="error" message={feedbackError} />
        </div>
      )}

      {feedbackSuccess && (
        <div className="mb-6">
          <NoticeBanner variant="success" message={feedbackSuccess} />
        </div>
      )}

      {/* ── Categories Tab ── */}
      {activeTab === "categories" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#9BA1B0]">
              Tổng cộng {categories.length} danh mục
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={categoriesLoading}
                onClick={() => void handleRefreshCategories()}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${categoriesLoading ? "animate-spin" : ""}`}
                />
                Làm mới
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setFeedbackError("");
                  setFeedbackSuccess("");
                  setCategoryForm({
                    mode: "create",
                    name: "",
                    description: "",
                    parentId: "",
                    iconUrl: "",
                    sortOrder: "0",
                    isActive: true,
                  });
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo danh mục
              </Button>
            </div>
          </div>

          {categoriesError && (
            <NoticeBanner variant="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>Không thể tải danh mục: {categoriesError}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleRefreshCategories()}
                >
                  Thử lại
                </Button>
              </div>
            </NoticeBanner>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>TÊN DANH MỤC</TableHead>
                <TableHead>DANH MỤC CHA</TableHead>
                <TableHead>THỨ TỰ</TableHead>
                <TableHead>TRẠNG THÁI</TableHead>
                <TableHead>NGÀY TẠO</TableHead>
                <TableHead className="text-right">THAO TÁC</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categoriesLoading && categories.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="text-center py-10 text-xs text-[#9BA1B0]"
                  >
                    Đang tải danh mục…
                  </TableCell>
                </TableRow>
              ) : categories.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8">
                    <EmptyState
                      icon={<FolderTree className="h-5 w-5" />}
                      title="Chưa có danh mục nào"
                      description="Nhấn Tạo danh mục để thêm danh mục mới."
                    />
                  </TableCell>
                </TableRow>
              ) : (
                categories.map((cat) => (
                  <TableRow key={cat.id}>
                    <TableCell>
                      <div className="font-medium text-[#F0F2F5]">{cat.name}</div>
                      <div className="font-mono text-[11px] text-[#5D6474]">
                        {cat.slug}
                      </div>
                      {cat.description && (
                        <div className="text-xs text-[#9BA1B0] mt-0.5 max-w-md truncate">
                          {cat.description}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-[#9BA1B0]">
                      {cat.parentId
                        ? categoryNameById.get(cat.parentId) ?? cat.parentId
                        : "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-[#E3E2E5]">
                      {cat.sortOrder}
                    </TableCell>
                    <TableCell>
                      <Badge variant={cat.isActive ? "escrow" : "neutral"}>
                        {cat.isActive ? "Hiển thị" : "Ẩn"}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-[#9BA1B0]">
                      {formatDateTime(cat.createdAtUtc)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-2 justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setFeedbackError("");
                            setFeedbackSuccess("");
                            setCategoryForm({
                              mode: "edit",
                              id: cat.id,
                              name: cat.name,
                              description: cat.description ?? "",
                              parentId: cat.parentId ?? "",
                              iconUrl: cat.iconUrl ?? "",
                              sortOrder: String(cat.sortOrder),
                              isActive: cat.isActive,
                            });
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            setFeedbackError("");
                            setFeedbackSuccess("");
                            setDeleteTarget(cat);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* ── Skills Tab ── */}
      {activeTab === "skills" && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex flex-wrap items-end gap-3">
                <Select
                  label="Danh mục"
                  placeholder=""
                  options={[
                    { value: "", label: "Tất cả danh mục" },
                    ...categories.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  value={skillCategoryFilter}
                  onChange={(val) => {
                    setSkillCategoryFilter(val);
                    setSkillPage(1);
                  }}
                  className="w-56"
                />

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setSkillPage(1);
                    setSkillSearch(skillSearchInput);
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative w-56">
                    <Search className="h-3.5 w-3.5 text-[#5D6474] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={skillSearchInput}
                      onChange={(e) => setSkillSearchInput(e.target.value)}
                      placeholder="Tìm kỹ năng..."
                      className="pl-8 h-10 text-xs"
                    />
                  </div>
                  <Button type="submit" variant="outline" size="sm">
                    Tìm
                  </Button>
                </form>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={skillsLoading}
                  onClick={() => void handleRefreshSkills()}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${skillsLoading ? "animate-spin" : ""}`}
                  />
                  Làm mới
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={categories.length === 0}
                  onClick={() => {
                    setFeedbackError("");
                    setFeedbackSuccess("");
                    setSkillForm({
                      mode: "create",
                      categoryId: categories[0]?.id ?? "",
                      name: "",
                      description: "",
                      isActive: true,
                      tagIds: [],
                    });
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tạo kỹ năng
                </Button>
              </div>
            </div>
          </Card>

          {skillsError && (
            <NoticeBanner variant="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>Không thể tải kỹ năng: {skillsError}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleRefreshSkills()}
                >
                  Thử lại
                </Button>
              </div>
            </NoticeBanner>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>KỸ NĂNG</TableHead>
                <TableHead>DANH MỤC</TableHead>
                <TableHead>TRẠNG THÁI</TableHead>
                <TableHead>NGÀY TẠO</TableHead>
                <TableHead className="text-right">THAO TÁC</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {skillsLoading && skills.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="text-center py-10 text-xs text-[#9BA1B0]"
                  >
                    Đang tải danh sách kỹ năng…
                  </TableCell>
                </TableRow>
              ) : skills.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8">
                    <EmptyState
                      icon={<Wrench className="h-5 w-5" />}
                      title="Không có kỹ năng phù hợp"
                      description="Thử bỏ bộ lọc hoặc tạo kỹ năng mới."
                    />
                  </TableCell>
                </TableRow>
              ) : (
                skills.map((skill) => (
                  <TableRow key={skill.id}>
                    <TableCell>
                      <div className="font-medium text-[#F0F2F5]">
                        {skill.name}
                      </div>
                      <div className="font-mono text-[11px] text-[#5D6474]">
                        {skill.slug}
                      </div>
                      {skill.description && (
                        <div className="text-xs text-[#9BA1B0] mt-0.5 max-w-md truncate">
                          {skill.description}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-[#E3E2E5]">
                      {categoryNameById.get(skill.categoryId) ?? skill.categoryId}
                    </TableCell>
                    <TableCell>
                      <Badge variant={skill.isActive ? "escrow" : "neutral"}>
                        {skill.isActive ? "Hoạt động" : "Tạm ẩn"}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-[#9BA1B0]">
                      {formatDateTime(skill.createdAtUtc)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void openEditSkill(skill)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {skillTotalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-[#9BA1B0]">
                Trang {effectiveSkillPage}/{skillTotalPages} • Tổng{" "}
                {skillTotalCount} kỹ năng
              </span>
              <Pagination
                currentPage={effectiveSkillPage}
                totalPages={skillTotalPages}
                onPageChange={(nextPage) => setSkillPage(nextPage)}
              />
            </div>
          )}
        </div>
      )}

      {/* ── Tags Tab ── */}
      {activeTab === "tags" && (
        <div className="space-y-6">
          <Card className="p-4">
            <form
              onSubmit={(e) => void handleCreateTag(e)}
              className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
            >
              <div className="flex-1">
                <label className="block text-xs font-medium text-[#E3E2E5] mb-1.5">
                  Tạo thẻ mới (Tag)
                </label>
                <Input
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="Ví dụ: System Design, Backend, Career Switch..."
                  disabled={busy}
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                disabled={busy || !newTagName.trim()}
              >
                <Plus className="h-4 w-4" />
                {busy ? "Đang tạo…" : "Thêm thẻ"}
              </Button>
            </form>
          </Card>

          {tagsError && (
            <NoticeBanner variant="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>Không thể tải danh sách thẻ: {tagsError}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleRefreshTags()}
                >
                  Thử lại
                </Button>
              </div>
            </NoticeBanner>
          )}

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F0F2F5] flex items-center gap-2">
                <Tag className="h-4 w-4 text-[#5E6AD2]" />
                Danh sách thẻ hiện có ({tags.length})
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={tagsLoading}
                onClick={() => void handleRefreshTags()}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${tagsLoading ? "animate-spin" : ""}`}
                />
                Làm mới
              </Button>
            </div>

            {tagsLoading && tags.length === 0 ? (
              <p className="text-xs text-[#9BA1B0]">Đang tải thẻ…</p>
            ) : tags.length === 0 ? (
              <p className="text-xs text-[#5D6474]">Chưa có thẻ nào.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <Badge key={tag.id} variant="neutral">
                    {tag.name}
                    {tag.slug ? ` (${tag.slug})` : ""}
                  </Badge>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Category Create/Edit Modal */}
      <Modal
        isOpen={Boolean(categoryForm)}
        onClose={() => {
          if (!busy) setCategoryForm(null);
        }}
        title={
          categoryForm?.mode === "create"
            ? "Tạo danh mục mới"
            : "Cập nhật danh mục"
        }
      >
        {categoryForm && (
          <form onSubmit={(e) => void handleSaveCategory(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#E3E2E5] mb-1.5">
                Tên danh mục *
              </label>
              <Input
                value={categoryForm.name}
                onChange={(e) =>
                  setCategoryForm({ ...categoryForm, name: e.target.value })
                }
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E3E2E5] mb-1.5">
                Mô tả
              </label>
              <Textarea
                rows={3}
                value={categoryForm.description}
                onChange={(e) =>
                  setCategoryForm({
                    ...categoryForm,
                    description: e.target.value,
                  })
                }
              />
            </div>

            <Select
              label="Danh mục cha"
              placeholder=""
              options={[
                { value: "", label: "Không có danh mục cha" },
                ...categories
                  .filter((c) => c.id !== categoryForm.id)
                  .map((c) => ({ value: c.id, label: c.name })),
              ]}
              value={categoryForm.parentId}
              onChange={(val) =>
                setCategoryForm({ ...categoryForm, parentId: val })
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#E3E2E5] mb-1.5">
                  Thứ tự hiển thị
                </label>
                <Input
                  type="number"
                  value={categoryForm.sortOrder}
                  onChange={(e) =>
                    setCategoryForm({
                      ...categoryForm,
                      sortOrder: e.target.value,
                    })
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E3E2E5] mb-1.5">
                  Icon URL
                </label>
                <Input
                  value={categoryForm.iconUrl}
                  onChange={(e) =>
                    setCategoryForm({
                      ...categoryForm,
                      iconUrl: e.target.value,
                    })
                  }
                  placeholder="https://..."
                />
              </div>
            </div>

            {categoryForm.mode === "edit" && (
              <Checkbox
                label="Hiển thị danh mục (isActive)"
                checked={categoryForm.isActive}
                onChange={(e) =>
                  setCategoryForm({
                    ...categoryForm,
                    isActive: e.target.checked,
                  })
                }
              />
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setCategoryForm(null)}
              >
                Hủy
              </Button>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy
                  ? "Đang lưu…"
                  : categoryForm.mode === "create"
                    ? "Tạo danh mục"
                    : "Lưu thay đổi"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Category Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!busy) setDeleteTarget(null);
        }}
        title="Xác nhận xóa danh mục"
        description="Nếu danh mục còn danh mục con hoặc kỹ năng trực thuộc, máy chủ sẽ từ chối xóa và giữ nguyên dữ liệu."
      >
        {deleteTarget && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg bg-[#0B0C0E] border border-white/[0.08] p-3.5 space-y-1">
              <p className="font-semibold text-[#F0F2F5]">{deleteTarget.name}</p>
              <p className="font-mono text-[#5D6474]">{deleteTarget.id}</p>
            </div>

            {feedbackError && (
              <NoticeBanner variant="error" message={feedbackError} />
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setDeleteTarget(null)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => void handleDeleteCategory()}
              >
                {busy ? "Đang xóa…" : "Xác nhận xóa"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Skill Create/Edit Modal */}
      <Modal
        isOpen={Boolean(skillForm)}
        onClose={() => {
          if (!busy) setSkillForm(null);
        }}
        title={
          skillForm?.mode === "create" ? "Tạo kỹ năng mới" : "Cập nhật kỹ năng"
        }
      >
        {skillForm && (
          <form onSubmit={(e) => void handleSaveSkill(e)} className="space-y-4">
            {skillFormLoading && (
              <p className="text-xs text-[#9BA1B0]">
                Đang tải chi tiết thẻ gắn với kỹ năng…
              </p>
            )}

            <Select
              label="Danh mục *"
              placeholder=""
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              value={skillForm.categoryId}
              onChange={(val) =>
                setSkillForm({ ...skillForm, categoryId: val })
              }
            />

            <div>
              <label className="block text-xs font-medium text-[#E3E2E5] mb-1.5">
                Tên kỹ năng *
              </label>
              <Input
                value={skillForm.name}
                onChange={(e) =>
                  setSkillForm({ ...skillForm, name: e.target.value })
                }
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#E3E2E5] mb-1.5">
                Mô tả
              </label>
              <Textarea
                rows={3}
                value={skillForm.description}
                onChange={(e) =>
                  setSkillForm({ ...skillForm, description: e.target.value })
                }
              />
            </div>

            {tags.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#E3E2E5]">
                  Thẻ (Tags)
                </span>
                <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto rounded-xl bg-[#0B0C0E] border border-white/[0.08] p-3">
                  {tags.map((tag) => {
                    const checked = skillForm.tagIds.includes(tag.id);
                    return (
                      <Checkbox
                        key={tag.id}
                        label={tag.name}
                        checked={checked}
                        onChange={(e) => {
                          const nextIds = e.target.checked
                            ? [...skillForm.tagIds, tag.id]
                            : skillForm.tagIds.filter((id) => id !== tag.id);
                          setSkillForm({ ...skillForm, tagIds: nextIds });
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {skillForm.mode === "edit" && (
              <Checkbox
                label="Kích hoạt kỹ năng (isActive)"
                checked={skillForm.isActive}
                onChange={(e) =>
                  setSkillForm({ ...skillForm, isActive: e.target.checked })
                }
              />
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setSkillForm(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={busy || skillFormLoading}
              >
                {busy
                  ? "Đang lưu…"
                  : skillForm.mode === "create"
                    ? "Tạo kỹ năng"
                    : "Lưu thay đổi"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
