/**
 * Identity Users API service — calls BFF proxy `/api/v1/identity/users/*`
 */
import { http } from "@/lib/http-auth-client";
import type {
  UsersResponse,
  UserDetailsResponse,
  UpdateUserStatusRequest,
} from "@/types/api";

const BASE = "/api/v1/identity/users";

export function listUsers(params?: {
  page?: number;
  pageSize?: number;
  search?: string;
  role?: string;
  isActive?: boolean;
}) {
  return http.get<UsersResponse>(BASE, {
    params: params as Record<string, string | number | boolean | undefined>,
  });
}

export function getUser(userId: string) {
  return http.get<UserDetailsResponse>(`${BASE}/${userId}`);
}

export function updateUserStatus(
  userId: string,
  data: UpdateUserStatusRequest,
) {
  return http.put<void>(`${BASE}/${userId}/status`, data);
}
