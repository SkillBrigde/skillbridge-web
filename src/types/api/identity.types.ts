/**
 * Identity Module DTOs — `/api/v1/identity/users`
 *
 * Maps to .NET `SkillBridge.Modules.Identity` response and request shapes.
 */

export type IdentityUserRole = "Mentee" | "Mentor" | "Admin";

export interface UserSummaryResponse {
  id: string;
  email: string;
  fullName: string;
  role: IdentityUserRole | string;
  isActive: boolean;
  createdAtUtc: string;
}

export interface UsersResponse {
  items: UserSummaryResponse[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface UserDetailsResponse {
  id: string;
  email: string;
  fullName: string;
  role: IdentityUserRole | string;
  isActive: boolean;
  twoFactorEnabled: boolean;
  lockoutEndUtc: string | null;
  accessFailedCount: number;
  createdAtUtc: string;
  updatedAtUtc: string | null;
}

export interface UpdateUserStatusRequest {
  isActive: boolean;
}
