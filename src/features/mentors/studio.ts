import type { MentorServiceRequest, MentorServiceResponse, ServiceType } from "@/types/api";

export const tiers = [
  { type: "Tier1_ReviewCV", name: "Review CV" },
  { type: "Tier2_MockInterview", name: "Mock Interview" },
  { type: "Tier3_Roadmap", name: "Roadmap" },
] as const;

export type Draft = Omit<MentorServiceRequest, "deliverables"> & {
  original?: MentorServiceResponse;
  deliverables: string[];
  dirty: boolean;
};

export function draft(type: ServiceType, item?: MentorServiceResponse): Draft {
  return {
    original: item, serviceType: type, title: item?.title ?? "", description: item?.description ?? "",
    price: item?.price ?? 0, currency: item?.currency ?? "VND", durationMinutes: item?.durationMinutes ?? 60,
    totalSessions: item?.totalSessions ?? 1, isActive: item?.isActive ?? false,
    deliverables: item?.deliverables.split(/\r?\n/) ?? [""], dirty: false,
  };
}

export function arrange(items: MentorServiceResponse[]) {
  return tiers.flatMap(tier => {
    const rows = items.filter(item => item.serviceType === tier.type);
    return rows.length ? rows.map(row => draft(tier.type, row)) : [draft(tier.type)];
  });
}

export function payload(s: Draft): MentorServiceRequest {
  const deliverables = s.deliverables.map(d => d.trim()).filter(Boolean).join("\n");
  if (!s.title.trim() || !s.description.trim() || !deliverables || deliverables.length > 4000)
    throw new Error("Hãy nhập tên, mô tả và ít nhất một cam kết đầu ra (tối đa 4.000 ký tự).");
  if (s.price <= 0 || (s.currency === "VND" ? !Number.isInteger(s.price) || s.price > 100000000 : s.price > 5000 || Number(s.price.toFixed(2)) !== s.price))
    throw new Error("Giá phải lớn hơn 0 và không vượt 100 triệu VND hoặc 5.000 USD.");
  if (!Number.isInteger(s.totalSessions) || s.totalSessions < 1 || s.totalSessions > 52 ||
      !Number.isInteger(s.durationMinutes) || s.durationMinutes < 15 || s.durationMinutes > 240)
    throw new Error("Mỗi gói cần 1–52 buổi, mỗi buổi từ 15 đến 240 phút.");
  return { title: s.title.trim(), description: s.description.trim(), serviceType: s.serviceType,
    price: s.price, currency: s.currency, totalSessions: s.totalSessions, durationMinutes: s.durationMinutes,
    isActive: s.isActive, deliverables };
}
