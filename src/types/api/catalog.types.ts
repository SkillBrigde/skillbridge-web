/**
 * Catalog Module DTOs — `/api/v1/catalog`
 *
 * Maps to .NET `SkillBridge.Modules.Catalog` response shapes.
 */

/* ------------------------------------------------------------------ */
/*  Categories                                                        */
/* ------------------------------------------------------------------ */

export interface CategoryResponse {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId?: string | null;
  iconUrl?: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAtUtc: string;
  children?: CategoryResponse[];
}

export interface CategoryDetailsResponse extends Omit<CategoryResponse, "children"> {
  skills: TagResponse[];
}

export interface CreateCategoryRequest {
  name: string;
  description?: string | null;
  parentId?: string | null;
  iconUrl?: string | null;
  sortOrder?: number;
}

export interface UpdateCategoryRequest {
  name: string;
  description?: string | null;
  parentId?: string | null;
  iconUrl?: string | null;
  sortOrder?: number;
  isActive: boolean;
}

/* ------------------------------------------------------------------ */
/*  Skills                                                            */
/* ------------------------------------------------------------------ */

export interface SkillResponse {
  id: string;
  name: string;
  description: string | null;
  categoryId: string;
  slug: string;
  isActive: boolean;
  createdAtUtc: string;
}

export interface SkillDetailsResponse extends SkillResponse {
  tags: TagResponse[];
}

export interface CreateSkillRequest {
  name: string;
  description?: string | null;
  categoryId: string;
  tagIds?: string[];
}

export interface UpdateSkillRequest {
  name: string;
  description?: string | null;
  categoryId: string;
  isActive: boolean;
  tagIds?: string[];
}

/* ------------------------------------------------------------------ */
/*  Tags                                                              */
/* ------------------------------------------------------------------ */

export interface TagResponse {
  id: string;
  name: string;
  slug?: string;
}

export interface CreateTagRequest {
  name: string;
}

/* ------------------------------------------------------------------ */
/*  Mentor Services (Productized Services — Tier 1-3)                 */
/* ------------------------------------------------------------------ */

export type ServiceType =
  | "Tier1_ReviewCV"
  | "Tier2_MockInterview"
  | "Tier3_Roadmap";

export interface MentorServiceResponse {
  id: string;
  mentorId: string;
  title: string;
  description: string;
  serviceType: ServiceType;
  durationMinutes: number;
  price: number;
  currency: string;
  totalSessions: number;
  deliverables: string;
  isActive: boolean;
  version: number;
  createdAtUtc: string;
  updatedAtUtc?: string | null;
}

export interface MentorServiceRequest {
  title: string;
  description: string;
  serviceType: ServiceType;
  durationMinutes: number;
  price: number;
  currency: string;
  totalSessions: number;
  deliverables: string;
  isActive: boolean;
}
